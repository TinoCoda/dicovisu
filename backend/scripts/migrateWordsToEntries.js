// Migrate flat `words` into `entries` (entry -> senses).
//   node backend/scripts/migrateWordsToEntries.js            dry-run (read only, writes the TSV report)
//   node backend/scripts/migrateWordsToEntries.js --apply    backup JSON, then write ONLY into `entries`
// MONGO_URI comes from process.env, else from ../visual-dico/.env (never printed).
// `words` is only ever read. Idempotent through senses.legacyWordId.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { normalizeKey } from '../utils/normalizeKey.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_FALLBACK = path.join(os.homedir(), 'OneDrive/Documents/Javascript/visual-dico/.env');
const TSV_PATH = path.resolve(__dirname, '../../planning/groupes-a-valider.tsv');
const BACKUP_DIR = path.join(os.homedir(), 'backups/dicovisu');

const hasTone = (s) => /[̀-ͯ]/.test((s || '').normalize('NFD'));
const createdOf = (w) => (w.createdAt ? new Date(w.createdAt).getTime() : w._id.getTimestamp().getTime());
const byAge = (a, b) => createdOf(a) - createdOf(b) || String(a._id).localeCompare(String(b._id));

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

// Groups words by key. Pure function. `existing` = already migrated entries (for idempotence).
export function buildPlan(words, existing = []) {
    const done = new Set();
    const byKey = new Map(existing.map((e) => [e.key, e]));
    for (const e of existing) for (const s of e.senses || []) if (s.legacyWordId) done.add(String(s.legacyWordId));

    const groups = new Map();
    for (const w of [...words].sort(byAge)) {
        const key = normalizeKey(w.word);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(w);
    }

    const creates = [];
    const appends = []; // { key, senses }
    const groupReport = [];
    let skipped = 0;
    for (const [key, ws] of groups) {
        const todo = ws.filter((w) => !done.has(String(w._id)));
        skipped += ws.length - todo.length;
        if (ws.length > 1) {
            const glosses = ws.map((w) => normalizeKey(w.meaning || ''));
            const same = glosses.every((g) => g === glosses[0]);
            groupReport.push({
                key,
                ids: ws.map((w) => String(w._id)),
                graphies: ws.map((w) => w.word),
                langues: ws.map((w) => (w.language || []).join(',')),
                gloses: ws.map((w) => w.meaning),
                same_meaning: same ? 'oui' : 'non',
                proposition: same ? 'fusion' : 'sens séparés',
            });
        }
        if (!todo.length) continue;
        const ex = byKey.get(key);
        if (ex) {
            appends.push({ key, senses: todo.map(wordToSense) });
        } else {
            const headword = ws[0].word; // oldest
            const variants = [...new Set(ws.map((w) => w.word))].filter((v) => v !== headword);
            creates.push({ key, headword, variants, senses: todo.map(wordToSense) });
        }
    }
    return { creates, appends, groupReport, skipped, groupCount: groups.size };
}

const tsvCell = (v) => String(Array.isArray(v) ? v.join(' | ') : v).replace(/[\t\r\n]+/g, ' ');
export function toTsv(report) {
    const cols = ['key', 'ids', 'graphies', 'langues', 'gloses', 'same_meaning', 'proposition'];
    const lines = [cols.join('\t'), ...report.map((r) => cols.map((c) => tsvCell(r[c])).join('\t'))];
    return '﻿' + lines.join('\n') + '\n';
}

function readMongoUri() {
    if (process.env.MONGO_URI) return process.env.MONGO_URI;
    const m = fs.readFileSync(ENV_FALLBACK, 'utf8').match(/^\s*MONGO_URI\s*=\s*(.*)\s*$/m);
    if (!m) throw new Error('MONGO_URI not found');
    return m[1].trim().replace(/^["']|["']$/g, '');
}

async function main() {
    const apply = process.argv.includes('--apply');
    await mongoose.connect(readMongoUri());
    const db = mongoose.connection.db;
    try {
        const words = await db.collection('words').find({}).toArray();
        const existing = await db.collection('entries').find({}).toArray();
        const plan = buildPlan(words, existing);
        const newSenses = plan.creates.reduce((n, e) => n + e.senses.length, 0)
            + plan.appends.reduce((n, e) => n + e.senses.length, 0);
        console.log(`mode: ${apply ? 'APPLY' : 'dry-run'}`);
        console.log(`words: ${words.length} | existing entries: ${existing.length}`);
        console.log(`entries to create: ${plan.creates.length} | entries to extend: ${plan.appends.length} | senses to write: ${newSenses} | already migrated: ${plan.skipped}`);
        console.log(`distinct keys: ${plan.groupCount} | groups with >1 word: ${plan.groupReport.length}`);

        fs.writeFileSync(TSV_PATH, toTsv(plan.groupReport), 'utf8');
        console.log(`TSV written: ${path.relative(process.cwd(), TSV_PATH)}`);

        if (!apply) return console.log('dry-run: nothing written to the database.');

        fs.mkdirSync(BACKUP_DIR, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = path.join(BACKUP_DIR, `words-entries-before-migration-${stamp}.json`);
        fs.writeFileSync(backupFile, JSON.stringify({ words, entries: existing }), 'utf8');
        console.log(`backup: ${backupFile}`);

        const now = new Date();
        const entries = db.collection('entries');
        await entries.createIndex({ key: 1 }, { unique: true });
        const ops = [
            ...plan.creates.map((e) => ({ insertOne: { document: { ...e, createdAt: now, updatedAt: now } } })),
            ...plan.appends.map((a) => ({ updateOne: { filter: { key: a.key }, update: { $push: { senses: { $each: a.senses.map((s) => ({ _id: new mongoose.Types.ObjectId(), ...s })) } }, $set: { updatedAt: now } } } })),
        ];
        // senses of new entries need their own _id too
        for (const op of ops) if (op.insertOne) op.insertOne.document.senses = op.insertOne.document.senses.map((s) => ({ _id: new mongoose.Types.ObjectId(), ...s }));
        if (ops.length) await entries.bulkWrite(ops, { ordered: true });

        const after = await entries.find({}).toArray();
        const wordIds = new Set(words.map((w) => String(w._id)));
        const migrated = new Set(after.flatMap((e) => e.senses.map((s) => String(s.legacyWordId))).filter((id) => wordIds.has(id)));
        const totalSenses = after.reduce((n, e) => n + e.senses.length, 0);
        const ok = migrated.size === words.length && totalSenses === words.length;
        console.log(`verify: senses=${totalSenses} words=${words.length} migrated-ids=${migrated.size} -> ${ok ? 'OK' : 'MISMATCH'}`);
        if (!ok) process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
