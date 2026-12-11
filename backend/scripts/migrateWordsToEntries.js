// Migrate flat `words` into `entries` (entry -> senses), driven by Tino's decisions per group.
//   node backend/scripts/migrateWordsToEntries.js            dry-run (read only; writes only planning/*.md|tsv reports)
//   node backend/scripts/migrateWordsToEntries.js --apply    backup JSON, then write ONLY into `entries`
//   --words=words_test --entries=entries_test                  run the same thing on test copies (default: words / entries)
// Decisions: planning/decisions-groupes-final.tsv (key, decision, note).
//   fusionner     one entry, ONE sense (primary word + everything kept in sense.merged)
//   deux sens     one entry, one sense per word
//   deux entrees  distinct entries (homograph 1, 2, ...), one per word
//   plus tard     one entry, one sense per word, entry.toReview = true
// Groups of 3+ words: words with identical gloss AND languages are fused first (unless the decision is
// "fusionner"), then the decision is applied literally and the entry is flagged toReview.
// MONGO_URI comes from process.env, else from ../visual-dico/.env (never printed). `words` is only ever read.
// Idempotent through senses.legacyWordId / senses.merged[].legacyWordId.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { isFrenchToken, isDoubtfulToken } from '../utils/frenchTokens.js';
import { normalizeKey, entryRef, stripDiacritics, stripKikongo, nonAsciiLeft } from '../utils/normalizeKey.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_FALLBACK = path.join(os.homedir(), 'OneDrive/Documents/Javascript/visual-dico/.env');
const PLANNING = path.resolve(__dirname, '../../planning');
const DECISIONS_PATH = path.join(PLANNING, 'decisions-groupes-final.tsv');
const REPORT_PATH = path.join(PLANNING, 'rapport-dry-run-decisions.md');
const THREE_PLUS_PATH = path.join(PLANNING, 'groupes-3plus-a-regarder.tsv');
const BACKUP_DIR = path.join(os.homedir(), 'backups/dicovisu');

// Figures computed by hand from the decisions file (2026-12-11): the dry-run must reproduce them exactly.
// 2430 words, 2340 distinct keys; +18 extra entries from "deux entrees" (13 pairs, meno +1, longa +1, bedi +3);
// 34 words folded into a sense: 28 "fusionner" pairs + noka (2 pairs) + mutu + meno + bedi + baluka (1 each).
// 2430 - 34 = 2396 senses; 2340 + 18 = 2358 entries (Tino's final decisions, 2026-12-11).
export const EXPECTED = { words: 2430, entries: 2358, senses: 2396 };

// Final layouts decided by Tino for 3+ groups: how words are folded into senses (unit) and senses into entries (entry).
const gl = (w) => normalizeKey(w.meaning || '');
export const LAYOUTS = {
    noka: { unit: (w) => gl(w) },                                       // 2 senses: pleuvoir, transpirer
    baluka: { unit: (w) => (gl(w).startsWith('tourner') ? 'tourner' : gl(w)) }, // 2 senses: se retourner, tourner
    longa: { entry: (w) => (gl(w) === 'assiette' ? 'nom' : 'verbe') },  // entries: verb (enseigner + eduquer), noun (assiette)
};

// Language code corrections decided by Tino (applied to the fused sense; the old code stays in sense.merged).
export const LANGUAGE_FIXES = { nena: { G42: 'H131' } };

// Groups flagged toReview although they have fewer than 3 words (decision note cannot be mapped onto the data).
const EXTRA_REVIEW = {
    vukidi: "Les deux mots ont la même glose (il/elle s'est rasé); la note de Tino distingue vuka (o bref, couper) et vuka (o long, ton montant-descendant, rassembler): à rattacher aux bons homographes.",
};

// Tone remarks copied from Tino's notes into sense.note, matched on the normalised gloss.
const TONE_NOTES = {
    mbongo: { recolte: 'o bref (récolte, production champêtre)', argent: 'o long (argent)' },
    noka: { transpirer: 'o long (transpirer)', pleuvoir: 'o bref (pleuvoir)' },
};

const hasTone = (s) => /[̀-ͯ]/.test((s || '').normalize('NFD'));
const stripTone = stripDiacritics;
const createdOf = (w) => (w.createdAt ? new Date(w.createdAt).getTime() : w._id.getTimestamp().getTime());
const byAge = (a, b) => createdOf(a) - createdOf(b) || String(a._id).localeCompare(String(b._id));
const squash = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const uniq = (arr) => [...new Set(arr)];

export function wordToSense(w) {
    const sense = {
        meaning: w.meaning,
        description: w.description || '',
        language: w.language || [],
        translations: w.translations || [],
        example: w.example,
        tonalForm: hasTone(w.word) ? w.word : '',
        relatedWords: w.relatedWords || [],
        legacyWordId: w._id,
        createdAt: w.createdAt || w._id.getTimestamp(),
    };
    if (w.audio && Object.keys(w.audio).length) sense.audio = w.audio;
    return sense;
}

// ---- decisions -------------------------------------------------------------------------------------------
const DECISION_ALIASES = { 'fusionner': 'fusionner', 'deux sens': 'deux sens', 'deux entrees': 'deux entrees', 'deux entrées': 'deux entrees', 'plus tard': 'plus tard' };

export function parseDecisions(tsvText) {
    const map = new Map();
    const lines = tsvText.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
    for (const line of lines.slice(1)) {
        const [rawKey, rawDecision = '', note = ''] = line.split('\t');
        const key = normalizeKey(rawKey);
        const decision = DECISION_ALIASES[rawDecision.trim().toLowerCase()];
        if (!key || !decision) throw new Error(`Invalid decision line: ${line}`);
        if (map.has(key)) throw new Error(`Duplicate decision for key "${key}"`);
        map.set(key, { decision, note: note.trim() });
    }
    return map;
}

// ---- fusion ----------------------------------------------------------------------------------------------
const hasExample = (w) => !!(w.example && w.example.trim());

// Primary word of a fused sense. 1) the form named in Tino's note (longest graphie contained in the note,
// else a "(suffix)" the note talks about), 2) a word with an example, 3) the longest description, 4) the oldest.
export function choosePrimary(ws, note = '') {
    const sorted = [...ws].sort(byAge);
    const nl = squash(note);
    if (nl) {
        const named = sorted.filter((w) => nl.includes(squash(w.word)));
        if (named.length) return named.sort((a, b) => squash(b.word).length - squash(a.word).length)[0];
        const bySuffix = sorted.filter((w) => {
            const m = /\(([^)]+)\)\s*$/.exec(w.word);
            return m && new RegExp(`(^|[^\\p{L}])${m[1].trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(nl);
        });
        if (bySuffix.length === 1) return bySuffix[0];
    }
    const pool = sorted.some(hasExample) ? sorted.filter(hasExample) : sorted;
    return [...pool].sort((a, b) => (b.description || '').length - (a.description || '').length || byAge(a, b))[0];
}

// Example of a fused sense: the primary's example + the example lines of the others that are not already there.
export function mergeExamples(primary, others) {
    const base = primary.example || '';
    const seen = new Set(base.split(/\r?\n/).map(squash).filter(Boolean));
    const extra = [];
    for (const o of others) {
        for (const line of (o.example || '').split(/\r?\n/)) {
            const k = squash(line);
            if (!k || seen.has(k)) continue;
            seen.add(k);
            extra.push(line.trim());
        }
    }
    if (!extra.length) return primary.example;
    return [base.replace(/\s+$/, ''), ...extra].filter(Boolean).join('\n');
}

const relKey = (r) => `${r.wordId || ''}|${squash(r.word)}|${r.relationshipType}`;

const mergedRecord = (w) => {
    const r = { legacyWordId: w._id, word: w.word, meaning: w.meaning, description: w.description || '', example: w.example || '', language: w.language || [], translations: w.translations || [] };
    if (w.relatedWords && w.relatedWords.length) r.relatedWords = w.relatedWords;
    if (w.audio && Object.keys(w.audio).length) r.audio = w.audio;
    return r;
};

// Fuses several words into ONE sense. Returns { sense, primary, droppedLanguages }.
// A note such as "G42 n'est pas correct ici, virer l'accent" removes the quoted language code and the tone marks.
export function fuseWords(ws, note = '', langFix = {}) {
    const sorted = [...ws].sort(byAge);
    const primary = choosePrimary(sorted, note);
    const others = sorted.filter((w) => w !== primary);
    const noTone = /virer l.accent/i.test(note);

    const sense = wordToSense(primary);
    // primary languages first, then the others in order of appearance
    sense.language = uniq([...(primary.language || []), ...others.flatMap((w) => w.language || [])].map((c) => langFix[c] || c));//).filter((c) => !dropCodes.includes(c));
    sense.translations = uniq([...(primary.translations || []), ...others.flatMap((w) => w.translations || [])]);
    sense.example = mergeExamples(primary, others);
    const rel = new Map();
    for (const r of [...(primary.relatedWords || []), ...others.flatMap((w) => w.relatedWords || [])]) if (!rel.has(relKey(r))) rel.set(relKey(r), r);
    sense.relatedWords = [...rel.values()];
    if (!sense.audio) {
        const a = others.find((w) => w.audio && Object.keys(w.audio).length);
        if (a) sense.audio = a.audio;
    }
    const toned = sense.tonalForm || (others.find((w) => hasTone(w.word)) || {}).word || '';
    sense.tonalForm = noTone ? '' : toned;
    sense.merged = sorted.map(mergedRecord);
    return { sense, primary, droppedLanguages: Object.entries(langFix).filter(([c]) => sorted.some((w) => (w.language || []).includes(c))).map(([c, to]) => `${c} -> ${to}`) };
}

// ---- groups ----------------------------------------------------------------------------------------------
const sameSense = (a, b) => squash(stripTone(a.meaning)) === squash(stripTone(b.meaning))
    && [...(a.language || [])].sort().join(',') === [...(b.language || [])].sort().join(',');

// Sub-groups of strictly identical words (same gloss ignoring case/accents AND same languages), in order of age.
export function identicalUnits(ws) {
    const units = [];
    for (const w of [...ws].sort(byAge)) {
        const u = units.find((x) => sameSense(x[0], w));
        if (u) u.push(w); else units.push([w]);
    }
    return units;
}

const variantsOf = (ws, headword, clean = (x) => x) => uniq(ws.map((w) => clean(w.word))).filter((v) => v !== headword);

// Entry level is clean: Kikongo tokens of headword and variants carry no accent/tone mark (French tokens keep theirs). The exact original spelling stays
// in sense.tonalForm and sense.merged[].word. `changes` collects every headword that was modified.
export function cleanEntryForms(entry, changes = [], kept = [], simplifiedList = []) {
    let simplified = false;
    const clean = (form, role) => {
        const r = stripKikongo(form);
        if (r.simplified) simplified = true;
        if (r.french.length) kept.push({ key: entry.key, homograph: entry.homograph, form, role, kind: 'francais', tokens: r.french });
        if (r.doubtful.length) kept.push({ key: entry.key, homograph: entry.homograph, form, role, kind: 'douteux', tokens: r.doubtful });
        return r.text;
    };
    const originKey = entry.key;
    const head = clean(entry.headword, 'headword');
    if (head !== entry.headword) changes.push({ key: entry.key, homograph: entry.homograph, from: entry.headword, to: head });
    const before = entry.headword;
    entry.headword = head;
    entry.variants = uniq((entry.variants || []).map((v) => clean(v, 'variante'))).filter((v) => v !== head);
    if (simplified) {
        entry.key = normalizeKey(head); // the key follows the simplified headword
        simplifiedList.push({ origin: originKey, key: entry.key, from: before, to: head });
    }
    return entry;
}

export const LONG_VOWEL_NOTE = (spelling) => `Graphie d'origine : ${spelling} (voyelle longue = ton montant puis descendant sur une même voyelle)`;

// For every sense whose original word had a doubled vowel: exact spelling in tonalForm + one fixed explanatory sentence in note.
export function annotateLongVowels(entry, wordsById) {
    for (const s of entry.senses) {
        const originals = s.merged ? s.merged.map((m) => m.word) : [(wordsById.get(String(s.legacyWordId)) || {}).word].filter(Boolean);
        const doubled = uniq(originals.filter((o) => stripKikongo(o, { simplify: false }).text !== stripKikongo(o).text));
        if (!doubled.length) continue;
        if (!s.tonalForm) s.tonalForm = doubled[0];
        const sentences = doubled.map(LONG_VOWEL_NOTE).join(' ; ');
        s.note = [s.note, sentences].filter(Boolean).join(' ; ');
    }
}

function applyToneNotes(key, senses) {
    const t = TONE_NOTES[key];
    if (!t) return;
    for (const s of senses) {
        const n = t[normalizeKey(s.meaning)];
        if (n) s.note = n;
    }
}

const idsOfSense = (s) => uniq([...(s.legacyWordId ? [String(s.legacyWordId)] : []), ...(s.merged || []).map((m) => String(m.legacyWordId))]);
export const idsOfEntry = (e) => (e.senses || []).flatMap(idsOfSense);

// Builds the entries of one group of words that share a key. Pure.
export function planGroup(key, words, decision, note = '') {
    const ws = [...words].sort(byAge);
    const n = ws.length;
    const info = { key, decision, note, size: n, fused: [], dropped: [], reviewReason: '' };
    // Tino has ruled on the 3+ groups: only "plus tard" and groups with an unmappable note stay toReview.
    const flag = decision === 'plus tard' ? 'decision "plus tard"' : EXTRA_REVIEW[key] || '';
    info.reviewReason = flag;
    const base = (extra) => ({ key, homograph: 1, note, toReview: !!flag, ...extra });
    const layout = LAYOUTS[key] || {};

    if (decision === 'fusionner') {
        const { sense, primary, droppedLanguages } = fuseWords(ws, note, LANGUAGE_FIXES[key] || {});
        const headword = primary.word;
        info.fused.push({ primary: primary.word, words: ws.map((w) => w.word) });
        info.dropped = droppedLanguages;
        if (ws.length === 1) delete sense.merged;
        return { entries: [base({ headword, variants: variantsOf(ws, headword), senses: [sense] })], info };
    }

    // deux sens / deux entrees / plus tard: words are folded into units (explicit layout, else identical gloss + languages for 3+ words)
    let units;
    if (layout.unit) {
        const map = new Map();
        for (const w of ws) { const id = layout.unit(w); if (!map.has(id)) map.set(id, []); map.get(id).push(w); }
        units = [...map.values()];
    } else units = n >= 3 ? identicalUnits(ws) : ws.map((w) => [w]);
    const build = (unit) => {
        if (unit.length === 1) return { sense: wordToSense(unit[0]), head: unit[0], unit };
        const f = fuseWords(unit, '');
        info.fused.push({ primary: f.primary.word, words: unit.map((w) => w.word) });
        return { sense: f.sense, head: f.primary, unit };
    };
    const built = units.map(build);
    for (const b of built) applyToneNotes(key, [b.sense]);

    if (decision === 'deux entrees') {
        // entries: one per unit, or per explicit layout.entry group (several senses in one entry)
        let groups;
        if (layout.entry) {
            const map = new Map();
            for (const b of built) { const id = layout.entry(b.unit[0]); if (!map.has(id)) map.set(id, []); map.get(id).push(b); }
            groups = [...map.values()];
        } else groups = built.map((b) => [b]);
        const entries = groups.map((g, i) => {
            const head = g[0].head;
            return base({ homograph: i + 1, headword: head.word, variants: variantsOf(g.flatMap((b) => b.unit), head.word), senses: g.map((b) => b.sense) });
        });
        return { entries, info };
    }
    const headword = ws[0].word; // oldest graphie
    return { entries: [base({ headword, variants: variantsOf(ws, headword), senses: built.map((b) => b.sense) })], info };
}

// After simplification (doubled vowels) two entries from different groups may share a key. They are NEVER merged:
// they get distinct homographs (after those of the group that naturally owns the key) and toReview = true.
function resolveCollisions(creates, existing) {
    const byKey = new Map();
    for (const e of creates) { if (!byKey.has(e.key)) byKey.set(e.key, []); byKey.get(e.key).push(e); }
    const out = [];
    for (const [key, list] of byKey) {
        const origins = uniq(list.map((e) => e.__origin));
        const maxExisting = Math.max(0, ...existing.filter((x) => x.key === key).map((x) => x.homograph || 1));
        if (origins.length > 1 || (maxExisting && !list.some((e) => e.homograph > maxExisting))) {
            const age = (o) => Math.min(...list.filter((e) => e.__origin === o).flatMap((e) => e.senses.map((s) => new Date(s.createdAt).getTime())));
            const order = [...origins].sort((a, b) => (a === key ? -1 : b === key ? 1 : 0) || age(a) - age(b));
            let next = maxExisting;
            for (const o of order) {
                for (const e of list.filter((x) => x.__origin === o).sort((a, b) => a.homograph - b.homograph)) { e.homograph = ++next; }
            }
            if (origins.length > 1) {
                for (const e of list) e.toReview = true;
                out.push({ key, entries: list.map((e) => ({ ref: entryRef(e.key, e.homograph), headword: e.headword, origin: e.__origin, glosses: e.senses.map((s) => s.meaning), languages: uniq(e.senses.flatMap((s) => s.language)), tonalForms: e.senses.map((s) => s.tonalForm).filter(Boolean) })) });
            }
        }
    }
    for (const e of creates) delete e.__origin;
    return out;
}

// Whole plan. `decisions` = Map key -> {decision, note}. `existing` = entries already in the database.
export function buildPlan(words, existing = [], decisions = new Map()) {
    const covered = new Map(); // legacy id -> existing entry
    for (const e of existing) for (const id of idsOfEntry(e)) covered.set(id, e);
    const existingBy = new Map(existing.map((e) => [`${e.key}#${e.homograph || 1}`, e]));

    const groups = new Map();
    for (const w of [...words].sort(byAge)) {
        const key = normalizeKey(w.word);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(w);
    }

    const creates = [];
    const headChanges = [];
    const headKept = [];
    const simplifiedList = [];
    const wordsById = new Map(words.map((w) => [String(w._id), w]));
    const appends = [];
    const conflicts = [];
    const groupInfos = [];
    const groupReport = [];
    let skipped = 0;

    for (const [key, ws] of groups) {
        const d = decisions.get(key);
        if (ws.length > 1) {
            const same = ws.every((w) => squash(w.meaning) === squash(ws[0].meaning));
            groupReport.push({ key, ids: ws.map((w) => String(w._id)), graphies: ws.map((w) => w.word), langues: ws.map((w) => (w.language || []).join(',')), gloses: ws.map((w) => w.meaning), same_meaning: same ? 'oui' : 'non', proposition: same ? 'fusion' : 'sens séparés' });
        }
        let planned;
        if (d && ws.length > 1) {
            planned = planGroup(key, ws, d.decision, d.note);
            groupInfos.push(planned.info);
        } else {
            // no decision (single word, or an undecided group): one entry, one sense per word.
            // Words already migrated are skipped; new ones are appended to the existing entry of that key.
            const info = { key, decision: ws.length > 1 ? 'sans decision' : 'inchange', size: ws.length, fused: [], dropped: [] };
            if (ws.length > 1) groupInfos.push(info);
            const todo = ws.filter((w) => !covered.has(String(w._id)));
            skipped += ws.length - todo.length;
            if (!todo.length) continue;
            if (existingBy.get(`${key}#1`)) { appends.push({ key, homograph: 1, senses: todo.map(wordToSense) }); continue; }
            const headword = todo[0].word;
            creates.push(cleanEntryForms({ key, homograph: 1, headword, variants: variantsOf(todo, headword), senses: todo.map(wordToSense), note: '', toReview: false }, headChanges, headKept, simplifiedList));
            annotateLongVowels(creates[creates.length - 1], wordsById);
            creates[creates.length - 1].__origin = key;
            continue;
        }
        for (const entry of planned.entries) {
            cleanEntryForms(entry, headChanges, headKept, simplifiedList);
            annotateLongVowels(entry, wordsById);
            const ids = idsOfEntry(entry);
            const done = ids.filter((id) => covered.has(id));
            skipped += done.length;
            if (done.length === ids.length) continue; // already migrated
            if (done.length) { conflicts.push({ key, reason: 'entry partially migrated', ids }); continue; }
            const clash = existingBy.get(`${entry.key}#${entry.homograph}`);
            if (clash) {
                conflicts.push({ key, reason: `entry ${entryRef(entry.key, entry.homograph)} already exists`, ids });
                continue;
            }
            entry.__origin = key;
            creates.push(entry);
        }
    }
    const collisions = resolveCollisions(creates, existing);
    return { creates, appends, conflicts, groupReport, groupInfos, headChanges, headKept, simplifiedList, collisions, skipped, groupCount: groups.size };
}

// ---- invariants -------------------------------------------------------------------------------------------
// Every word id of `words` appears exactly once in `entries` (as sense.legacyWordId or in sense.merged),
// no unknown id, no duplicated (key, homograph), every entry has senses with meaning + language.
export function checkInvariants(words, entries) {
    const errors = [];
    const warnings = [];
    const wordIds = new Set(words.map((w) => String(w._id)));
    const seen = new Map();
    const refs = new Set();
    for (const e of entries) {
        const ref = `${e.key}#${e.homograph || 1}`;
        if (refs.has(ref)) errors.push(`duplicate (key, homograph): ${ref}`);
        refs.add(ref);
        if (!e.senses || !e.senses.length) errors.push(`entry without sense: ${ref}`);
        for (const s of e.senses || []) {
            if (!s.meaning) errors.push(`sense without meaning in ${ref}`);
            if (!s.language || !s.language.length) warnings.push(`sense without language in ${ref} (empty in words)`);
            for (const id of idsOfSense(s)) seen.set(id, (seen.get(id) || 0) + 1);
        }
    }
    const lost = [...wordIds].filter((id) => !seen.has(id));
    const twice = [...seen].filter(([, n]) => n > 1).map(([id]) => id);
    const unknown = [...seen.keys()].filter((id) => !wordIds.has(id));
    if (lost.length) errors.push(`${lost.length} word(s) lost: ${lost.slice(0, 5).join(', ')}`);
    if (twice.length) errors.push(`${twice.length} word(s) present more than once: ${twice.slice(0, 5).join(', ')}`);
    if (unknown.length) errors.push(`${unknown.length} unknown legacy id(s): ${unknown.slice(0, 5).join(', ')}`);
    const senses = entries.reduce((n, e) => n + (e.senses || []).length, 0);
    return { ok: !errors.length, errors, warnings, entries: entries.length, senses, words: words.length };
}

// ---- reports ----------------------------------------------------------------------------------------------
const tsvCell = (v) => String(Array.isArray(v) ? v.join(' | ') : v ?? '').replace(/[\t\r\n]+/g, ' ');
export function toTsv(report, cols = ['key', 'ids', 'graphies', 'langues', 'gloses', 'same_meaning', 'proposition']) {
    const lines = [cols.join('\t'), ...report.map((r) => cols.map((c) => tsvCell(r[c])).join('\t'))];
    return '﻿' + lines.join('\n') + '\n';
}

// Questions for Tino on the 3+ groups (hand written, numbered options).
export const QUESTIONS = {
    meno: "Décidé par Tino : 2 entrées, meno (moi, meno + Meno fusionnés) et meno#2 (dents, graphie mêno).",
    mutu: "Décidé par Tino : garder 2 sens (Mùtú en H131,H16c ; mùtu + Mutu fusionnés).",
    noka: "Décidé par Tino : fusionner les deux « pleuvoir » ; 2 sens (pleuvoir, transpirer), avec note de ton (o bref / o long).",
    longa: "Décidé par Tino : 2 entrées, longa (verbe : enseigner + éduquer, 2 sens) et longa#2 (assiette, le nom).",
    baluka: "Décidé par Tino : fusionner les deux « Tourner » ; 2 sens (se retourner, tourner).",
    tunga: "Décidé par Tino : garder 3 sens (tisser, coudre, construire).",
    bedi: "Décidé par Tino : garder 4 entrées (bedi(wa) + bedi(ka) fusionnés car même glose « a été », puis tua, lua, ba).",
};

export function threePlusRows(plan, words, decisions) {
    const wordsByKey = new Map();
    for (const w of words) { const k = normalizeKey(w.word); if (!wordsByKey.has(k)) wordsByKey.set(k, []); wordsByKey.get(k).push(w); }
    return plan.groupInfos.filter((g) => g.size >= 3).map((g) => {
        const ws = [...wordsByKey.get(g.key)].sort(byAge);
        const ents = plan.creates.filter((e) => e.key === g.key);
        return {
            key: g.key,
            mots: ws.map((w) => `${w.word} [${(w.language || []).join(',')}] ${w.meaning}`).join(' | '),
            decision_tino: `${g.decision}${g.note ? ' (' + g.note + ')' : ''}`,
            applique: ents.map((e) => `${entryRef(e.key, e.homograph)} "${e.headword}": ${e.senses.map((s) => `${s.meaning}${s.merged ? ' (fusionne x' + s.merged.length + ')' : ''}`).join(' + ')}`).join(' ; '),
            question: QUESTIONS[g.key] || 'Question: a examiner.',
        };
    });
}

export function buildReport(plan, words, check, existingCount = 0) {
    const entries = plan.creates;
    const senses = entries.reduce((n, e) => n + e.senses.length, 0);
    const fusedSenses = entries.flatMap((e) => e.senses).filter((s) => s.merged && s.merged.length > 1);
    const merged = fusedSenses.reduce((n, s) => n + s.merged.length - 1, 0);
    const homographs = entries.filter((e) => e.homograph > 1);
    const homographKeys = uniq(entries.filter((e) => e.homograph > 1).map((e) => e.key));
    const review = entries.filter((e) => e.toReview);
    const byDecision = {};
    for (const g of plan.groupInfos) byDecision[g.decision] = (byDecision[g.decision] || 0) + 1;
    const exp = (label, got, want) => `| ${label} | ${want} | ${got} | ${got === want ? 'OK' : 'ÉCART'} |`;
    const L = [];
    L.push('# Rapport de dry-run - migration pilotée par les décisions', '');
    L.push(`Généré par \`migrateWordsToEntries.js\` le ${new Date().toISOString().slice(0, 10)}. Dry-run: aucune ecriture en base, \`words\` lue seulement.`, '');
    L.push('## Comptes', '', '| Mesure | Valeur |', '|---|---|');
    L.push(`| mots dans words | ${words.length} |`, `| entrées existantes déjà dans entries | ${existingCount} |`);
    L.push(`| clés normalisées distinctes | ${plan.groupCount} |`, `| groupes à plusieurs mots | ${plan.groupReport.length} |`);
    L.push(`| groupes par décision | ${Object.entries(byDecision).map(([k, v]) => `${k}: ${v}`).join(', ')} |`);
    L.push(`| entrées à créer | ${entries.length} |`, `| sens à créer | ${senses} |`);
    L.push(`| sens issus d'une fusion | ${fusedSenses.length} (${merged} mots repliés dans sense.merged) |`);
    L.push(`| entrées homographes (homograph > 1) | ${homographs.length}, sur ${homographKeys.length} clés |`);
    L.push(`| headwords modifiés (accents, tons, voyelles doublées, minuscules) | ${plan.headChanges.length} |`);
    L.push(`| entrées dont une voyelle doublée a été simplifiée | ${plan.simplifiedList.length} |`, `| collisions de clés après simplification | ${plan.collisions.length} |`);
    L.push(`| entrées toReview | ${review.length} |`, `| entrées à étendre (append) | ${plan.appends.length} |`, `| conflits | ${plan.conflicts.length} |`, '');
    L.push('## Compte attendu (chiffres calculés à la main avant le dry-run)', '', '| Mesure | Attendu | Obtenu | |', '|---|---|---|---|');
    L.push(exp('mots', words.length, EXPECTED.words), exp('entrées', entries.length + existingCount, EXPECTED.entries), exp('sens', senses, EXPECTED.senses), '');
    L.push('## Invariants', '');
    L.push(`- chaque legacyWordId de words apparaît exactement une fois (sense.legacyWordId ou sense.merged): ${check.ok ? 'OK' : 'ÉCHEC'}`);
    L.push(`- aucun mot perdu, aucun id inconnu, aucune clé (key, homograph) en double, tout sens a un meaning: ${check.ok ? 'OK' : 'ÉCHEC'}`);
    for (const e of check.errors) L.push(`  - ERREUR : ${e}`);
    for (const w of check.warnings) L.push(`  - avertissement : ${w}`);
    L.push(`- entrées contrôlées: ${check.entries}, sens: ${check.senses}, mots: ${check.words}`, '');
    L.push('## Fusions (sens primaire)', '', '| key | primaire | graphies fusionnées |', '|---|---|---|');
    for (const g of plan.groupInfos) for (const f of g.fused) L.push(`| ${g.key} | ${f.primary} | ${f.words.join(' ; ')} |`);
    L.push('');
    const dropped = plan.groupInfos.filter((g) => g.dropped && g.dropped.length);
    if (dropped.length) {
        L.push('## Codes de langue corrigés par Tino', '');
        for (const g of dropped) L.push(`- ${g.key}: ${g.dropped.join(', ')} remplacé dans le sens fusionné (l'ancien code reste dans sense.merged), accent retiré ("${g.note}")`);
        L.push('');
    }
    L.push('## Homographes (décision « deux entrees »)', '', '| entrée | headword | sens |', '|---|---|---|');
    for (const e of entries.filter((x) => x.homograph > 1 || entries.some((y) => y.key === x.key && y.homograph > 1))) L.push(`| ${entryRef(e.key, e.homograph)} | ${e.headword} | ${e.senses.map((s) => s.meaning).join(' + ')} |`);
    L.push('');
    const caseOnly = plan.headChanges.filter((c) => c.from.toLowerCase() === c.to);
    const real = plan.headChanges.filter((c) => c.from.toLowerCase() !== c.to);
    L.push('## Headwords sans accent ni ton, en minuscules', '', `${plan.headChanges.length} headword(s) modifié(s) dont ${caseOnly.length} par la seule mise en minuscules ; ${real.length} avec accent, ton ou voyelle doublée retiré (liste ci-dessous). Les variantes sont nettoyées de la même façon. La graphie exacte reste dans sense.tonalForm et sense.merged[].word.`, '');
    for (const c of real) L.push(`- ${entryRef(c.key, c.homograph)} : ${c.from} -> ${c.to}`);
    L.push('', '## Voyelles doublées simplifiées (mots kikongo)', '', `${plan.simplifiedList.length} entrée(s). La graphie d'origine est dans sense.tonalForm, avec la phrase fixe dans sense.note. La clé suit le headword simplifié.`, '');
    for (const c of plan.simplifiedList) L.push(`- ${c.from} -> ${c.to} (clé ${c.origin} -> ${c.key})`);
    L.push('', '## Collisions de clés après simplification (à décider par Tino, aucune fusion faite)', '');
    if (!plan.collisions.length) L.push('Aucune.');
    for (const c of plan.collisions) {
        L.push(`### ${c.key}`, '');
        for (const e of [...c.entries].sort((x, y) => x.ref.localeCompare(y.ref))) L.push(`- ${e.ref} « ${e.headword} » (groupe d'origine : ${e.origin}) : ${e.glosses.join(' + ')} [${e.languages.join(', ')}]${e.tonalForms.length ? ' ; graphie : ' + e.tonalForms.join(', ') : ''}`);
        L.push('');
    }
    const fr = plan.headKept.filter((k) => k.kind === 'francais'), dbt = plan.headKept.filter((k) => k.kind === 'douteux');
    L.push('', '## Jetons français conservés (accents gardés dans headword/variants)', '', 'Règle: l\'absence d\'accent ne vaut que pour les mots kikongo; liste explicite dans `backend/utils/frenchTokens.js`.', '');
    if (!fr.length) L.push('Aucun.'); else for (const k of fr) L.push(`- ${entryRef(k.key, k.homograph)} (${k.role}) : ${k.form} [${k.tokens.join(', ')}]`);
    L.push('', '## Cas douteux (laissés tels quels, accent conservé, à décider par Tino)', '');
    if (!dbt.length) L.push('Aucun.'); else for (const k of dbt) L.push(`- ${entryRef(k.key, k.homograph)} (${k.role}) : ${k.form} [${k.tokens.join(', ')}]`);
    const protectedOnly = (f) => stripKikongo(f).text.replace(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu, (t) => (isFrenchToken(t) || isDoubtfulToken(t) ? '' : t));
    const left = entries.flatMap((e) => [e.headword, ...e.variants].map((f) => [e, f, nonAsciiLeft(protectedOnly(f))])).filter(([, , c]) => c.length);
    L.push('', '## Caractères non-ASCII restants dans headword/variants (hors jetons français/douteux ci-dessus)', '');
    if (!left.length) L.push('Aucun.'); else for (const [e, f, c] of left) L.push(`- ${entryRef(e.key, e.homograph)} : ${f} (${c.join(' ')})`);
    L.push('', '## Entrées toReview', '');
    for (const e of review) L.push(`- ${entryRef(e.key, e.homograph)} (${e.headword})`);
    L.push('', 'Groupes de 3+ mots et décisions finales de Tino: `planning/groupes-3plus-a-regarder.tsv`.');
    for (const [k, why] of Object.entries(EXTRA_REVIEW)) L.push(`Hors 3+ : ${k} - ${why}`);
    L.push('');
    if (plan.conflicts.length) { L.push('## Conflits', ''); for (const c of plan.conflicts) L.push(`- ${c.key}: ${c.reason}`); L.push(''); }
    return L.join('\n');
}

// ---- main -------------------------------------------------------------------------------------------------
function readMongoUri() {
    if (process.env.MONGO_URI) return process.env.MONGO_URI;
    const m = fs.readFileSync(ENV_FALLBACK, 'utf8').match(/^\s*MONGO_URI\s*=\s*(.*)\s*$/m);
    if (!m) throw new Error('MONGO_URI not found');
    return m[1].trim().replace(/^["']|["']$/g, '');
}

async function main() {
    const apply = process.argv.includes('--apply');
    const opt = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=')[1] || def;
    const WORDS = opt('words', 'words');
    const ENTRIES = opt('entries', 'entries');
    if (ENTRIES === WORDS || ENTRIES === 'words' || /^words/.test(ENTRIES)) throw new Error('refusing to write into a words collection');
    const decisions = parseDecisions(fs.readFileSync(DECISIONS_PATH, 'utf8'));
    await mongoose.connect(readMongoUri());
    const db = mongoose.connection.db;
    try {
        const words = await db.collection(WORDS).find({}).toArray();
        const existing = await db.collection(ENTRIES).find({}).toArray();
        const plan = buildPlan(words, existing, decisions);
        const finalEntries = [...existing, ...plan.creates];
        const check = checkInvariants(words, finalEntries);
        const newSenses = plan.creates.reduce((n, e) => n + e.senses.length, 0);
        console.log(`mode: ${apply ? 'APPLY' : 'dry-run'} | source: ${WORDS} -> target: ${ENTRIES}`);
        console.log(`words: ${words.length} | existing entries: ${existing.length} | decisions: ${decisions.size}`);
        console.log(`entries to create: ${plan.creates.length} | entries to extend: ${plan.appends.length} | senses to write: ${newSenses} | already migrated words: ${plan.skipped} | conflicts: ${plan.conflicts.length}`);
        console.log(`expected entries/senses: ${EXPECTED.entries}/${EXPECTED.senses} | got ${finalEntries.length}/${finalEntries.reduce((n, e) => n + e.senses.length, 0)}`);
        console.log(`invariants: ${check.ok ? 'OK' : 'FAILED'}${check.errors.map((e) => '\n  ' + e).join('')}`);

        if (!apply && WORDS === 'words' && ENTRIES === 'entries') fs.writeFileSync(REPORT_PATH, buildReport(plan, words, check, existing.length), 'utf8');
        if (!apply && WORDS === 'words' && ENTRIES === 'entries') fs.writeFileSync(THREE_PLUS_PATH, toTsv(threePlusRows(plan, words, decisions), ['key', 'mots', 'decision_tino', 'applique', 'question']), 'utf8');
        if (!apply && WORDS === 'words' && ENTRIES === 'entries') console.log('reports written: planning/rapport-dry-run-decisions.md, planning/groupes-3plus-a-regarder.tsv');

        const expectedOk = finalEntries.length === EXPECTED.entries && finalEntries.reduce((n, e) => n + e.senses.length, 0) === EXPECTED.senses && words.length === EXPECTED.words;
        if (!check.ok || plan.conflicts.length || !expectedOk) { process.exitCode = 1; console.log('NOT OK: counts or invariants differ; nothing will be written.'); return; }
        if (!apply) return console.log('dry-run: nothing written to the database.');

        fs.mkdirSync(BACKUP_DIR, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = path.join(BACKUP_DIR, `${WORDS}-${ENTRIES}-before-migration-${stamp}.json`);
        fs.writeFileSync(backupFile, JSON.stringify({ words, entries: existing }), 'utf8');
        console.log(`backup: ${backupFile}`);

        const now = new Date();
        const entries = db.collection(ENTRIES);
        // key alone is no longer unique: replace the old index by the compound (key, homograph)
        const idx = await entries.indexes().catch(() => []);
        if (idx.some((i) => i.name === 'key_1')) await entries.dropIndex('key_1');
        await entries.createIndex({ key: 1, homograph: 1 }, { unique: true });
        const withIds = (list) => list.map((s) => ({ _id: new mongoose.Types.ObjectId(), ...s }));
        const ops = [
            ...plan.creates.map((e) => ({ insertOne: { document: { ...e, senses: withIds(e.senses), createdAt: now, updatedAt: now } } })),
            ...plan.appends.map((a) => ({ updateOne: { filter: { key: a.key, homograph: a.homograph }, update: { $push: { senses: { $each: withIds(a.senses) } }, $set: { updatedAt: now } } } })),
        ];
        if (ops.length) await entries.bulkWrite(ops, { ordered: true });

        const after = await entries.find({}).toArray();
        const post = checkInvariants(words, after);
        console.log(`verify: entries=${post.entries} senses=${post.senses} words=${post.words} -> ${post.ok ? 'OK' : 'MISMATCH'}`);
        if (!post.ok) { post.errors.forEach((e) => console.log('  ' + e)); process.exitCode = 1; }
    } finally {
        await mongoose.disconnect();
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
