import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildPlan, parseDecisions, checkInvariants, choosePrimary, mergeExamples, idsOfEntry } from '../scripts/migrateWordsToEntries.js';

let n = 0;
const w = (word, meaning, language = ['H131'], extra = {}) => ({ _id: new mongoose.Types.ObjectId(), word, meaning, language, description: '', createdAt: new Date(2024, 0, 1, 0, 0, ++n), ...extra });
const dec = (rows) => parseDecisions('﻿key\tdecision\tnote\n' + rows.map((r) => r.join('\t')).join('\n') + '\n');
const only = (plan, key) => plan.creates.filter((e) => e.key === key);

test('parseDecisions reads BOM, header, notes and rejects unknown decisions', () => {
    const m = dec([['bala', 'fusionner', 'bala(ku)'], ['sa musualu', 'deux sens', '']]);
    assert.deepEqual(m.get('bala'), { decision: 'fusionner', note: 'bala(ku)' });
    assert.equal(m.get('sa musualu').decision, 'deux sens');
    assert.throws(() => parseDecisions('key\tdecision\tnote\nx\tpeut-etre\t'));
});

test('fusionner: one entry, one sense, everything kept in sense.merged', () => {
    const a = w('kutu', 'Oreille', ['H131'], { example: 'a1\nb1', translations: ['ear'], description: 'court' });
    const b = w('Kutu', 'oreille', ['H16'], { example: 'b1\nc1', translations: ['ear', 'oreille'], description: 'plus longue description' });
    const p = buildPlan([a, b], [], dec([['kutu', 'fusionner', '']]));
    assert.equal(p.creates.length, 1);
    const [e] = p.creates;
    assert.equal(e.senses.length, 1);
    const s = e.senses[0];
    assert.equal(s.language[0], 'H16', 'primary (longest description) languages first');
    assert.deepEqual([...s.language].sort(), ['H131', 'H16']);
    assert.deepEqual([...s.translations].sort(), ['ear', 'oreille']);
    assert.equal(s.example.split('\n').filter((l) => l === 'b1').length, 1, 'example lines not duplicated');
    assert.ok(s.example.includes('c1') && s.example.includes('a1'));
    assert.equal(s.merged.length, 2);
    assert.deepEqual(s.merged.map((m) => m.word).sort(), ['Kutu', 'kutu']);
    assert.equal(e.variants.length, 0, 'headword and variants are lowercase, so kutu/Kutu collapse');
    assert.equal(e.headword, 'kutu');
});

test('fusionner: primary = form named in the note', () => {
    const a = w('bala(ku)', 'Penser', ['H131'], { example: 'x' });
    const b = w('Bala', 'Penser', ['H131'], { example: 'yy', description: 'longer description here' });
    assert.equal(choosePrimary([a, b], 'bala(ku)').word, 'bala(ku)');
    assert.equal(choosePrimary([a, b], '').word, 'Bala', 'without note: longest description among words with example');
    const p = buildPlan([b, a], [], dec([['bala', 'fusionner', 'bala(ku)']]));
    assert.equal(p.creates[0].headword, 'bala(ku)');
});

test('fusionner: primary from a (suffix) the note talks about; example beats no example', () => {
    const a = w('bimbidi', 'goûté', ['H131'], { example: 'ex' });
    const b = w('bimbidi(wa)', 'goûté', ['H131']);
    assert.equal(choosePrimary([a, b], 'le wa est pas mal, faut le garder.').word, 'bimbidi(wa)');
    assert.equal(choosePrimary([a, b], '').word, 'bimbidi');
    const p = buildPlan([a, b], [], dec([['bimbidi', 'fusionner', 'le wa est pas mal, faut le garder.']]));
    assert.equal(p.creates[0].headword, 'bimbidi(wa)');
    assert.equal(p.creates[0].senses[0].example, 'ex', 'example of the other word is kept');
});

test('fusionner: note "G42 pas correct, virer l\'accent" drops the code and the accent', () => {
    const a = w('Nêna', 'Cabiner', ['G42']);
    const b = w('nena(ku)', 'Aller à la selle', ['H131'], { example: 'e' });
    const p = buildPlan([a, b], [], dec([['nena', 'fusionner', "G42 n'est pas correct ici virer l'accent."]]));
    const [e] = p.creates;
    assert.deepEqual(e.senses[0].language, ['H131']);
    assert.equal(e.senses[0].tonalForm, '');
    assert.ok(![e.headword, ...e.variants].some((x) => /[êâ]/.test(x)));
    assert.equal(e.senses[0].merged.length, 2);
    assert.deepEqual(e.senses[0].merged.find((m) => m.word === 'Nêna').language, ['G42']);
});

test('mergeExamples keeps primary text and appends only new lines', () => {
    assert.equal(mergeExamples({ example: 'a\nb' }, [{ example: 'B\nc' }]), 'a\nb\nc');
    assert.equal(mergeExamples({ example: '' }, [{ example: 'x' }]), 'x');
    assert.equal(mergeExamples({ example: 'a' }, [{ example: 'a' }]), 'a');
});

test('deux sens: one entry, one sense per word', () => {
    const p = buildPlan([w('kanda(di)', 'main'), w('Kanda (di)', 'Famille')], [], dec([['kanda', 'deux sens', '']]));
    assert.equal(p.creates.length, 1);
    assert.equal(p.creates[0].senses.length, 2);
    assert.equal(p.creates[0].homograph, 1);
    assert.equal(p.creates[0].toReview, false);
});

test('deux entrees: homographs 1 and 2, same key, ordered by age', () => {
    const a = w('nunga', 'juste'), b = w('nunga(ku)', 'Gagner');
    const p = buildPlan([b, a], [], dec([['nunga', 'deux entrees', '-nunga (adjectif), nunga(ku, verbe)']]));
    const es = only(p, 'nunga');
    assert.deepEqual(es.map((e) => e.homograph), [1, 2]);
    assert.equal(es[0].headword, 'nunga');
    assert.equal(es[1].headword, 'nunga(ku)');
    assert.ok(es.every((e) => e.senses.length === 1));
    assert.equal(checkInvariants([a, b], p.creates).ok, true);
});

test('deux entrees with identical (gloss, languages) in a 3-word group: folded, entry flagged toReview', () => {
    const a = w('meno', 'moi'), b = w('mêno', 'dents'), c = w('Meno', 'Moi');
    const p = buildPlan([a, b, c], [], dec([['meno', 'deux entrees', 'meno pour dent et meno pour moi']]));
    const es = only(p, 'meno');
    assert.equal(es.length, 2);
    assert.equal(es[0].senses[0].merged.length, 2);
    assert.equal(es[1].headword, 'meno');
    assert.equal(es[1].senses[0].tonalForm, 'mêno');
    assert.ok(es.every((e) => !e.toReview), 'decided by Tino: no longer toReview');
    assert.equal(checkInvariants([a, b, c], p.creates).ok, true);
});

test('plus tard (moyo): one entry, one sense per word, toReview', () => {
    const p = buildPlan([w('moyo', 'ventre'), w('Moyo', 'ventre', ['H131', 'H16d'])], [], dec([['moyo', 'plus tard', 'note']]));
    assert.equal(p.creates.length, 1);
    assert.equal(p.creates[0].senses.length, 2);
    assert.equal(p.creates[0].toReview, true);
    assert.equal(p.creates[0].note, 'note');
});

test('tone notes are copied into the sense note (mbongo, noka)', () => {
    const p = buildPlan([w('Mbongo', 'Récolte'), w('Mbongo(ô)', 'Argent')], [], dec([['mbongo', 'deux sens', 'x']]));
    const s = p.creates[0].senses;
    assert.match(s.find((x) => x.meaning === 'Récolte').note, /bref/);
    assert.match(s.find((x) => x.meaning === 'Argent').note, /long/);
});

test('invariant: no word lost, each id exactly once; detects loss and duplication', () => {
    const ws = [w('a', 'x'), w('A', 'x'), w('b', 'y'), w('c', 'z'), w('C', 'q')];
    const p = buildPlan(ws, [], dec([['a', 'fusionner', ''], ['c', 'deux entrees', '']]));
    const ok = checkInvariants(ws, p.creates);
    assert.equal(ok.ok, true, ok.errors.join('; '));
    assert.equal(ok.words, 5);
    const ids = p.creates.flatMap(idsOfEntry);
    assert.equal(ids.length, 5);
    assert.equal(new Set(ids).size, 5);
    // lose a word
    const lost = checkInvariants(ws, p.creates.filter((e) => e.key !== 'b'));
    assert.equal(lost.ok, false);
    assert.match(lost.errors.join(), /lost/);
    // duplicate a word
    const dup = checkInvariants(ws, [...p.creates, { ...p.creates[0], homograph: 9 }]);
    assert.equal(dup.ok, false);
    assert.match(dup.errors.join(), /more than once/);
    // duplicate (key, homograph)
    const dupKey = checkInvariants(ws, [...p.creates, { ...p.creates[0] }]);
    assert.match(dupKey.errors.join(), /duplicate \(key, homograph\)/);
});

test('words without decision stay one entry, one sense each', () => {
    const p = buildPlan([w('zz', 'x'), w('yy', 'y')], [], dec([['bala', 'fusionner', '']]));
    assert.equal(p.creates.length, 2);
    assert.ok(p.creates.every((e) => e.senses.length === 1 && e.homograph === 1 && !e.toReview));
});

test('idempotent: a second run over its own output creates nothing', () => {
    const ws = [w('a', 'x'), w('A', 'x'), w('b', 'y'), w('b(ku)', 'z'), w('c', 'q'), w('c', 'r')];
    ws[5].word = 'C';
    const d = dec([['a', 'fusionner', ''], ['b', 'deux entrees', ''], ['c', 'deux sens', '']]);
    const first = buildPlan(ws, [], d);
    const second = buildPlan(ws, first.creates, d);
    assert.equal(second.creates.length, 0);
    assert.equal(second.appends.length, 0);
    assert.equal(second.conflicts.length, 0);
    assert.equal(second.skipped, 6);
    assert.equal(checkInvariants(ws, [...first.creates, ...second.creates]).ok, true);
});

test('partially migrated entry is a conflict, never silently extended', () => {
    const a = w('b', 'y'), b = w('b(ku)', 'z');
    const d = dec([['b', 'deux sens', '']]);
    const first = buildPlan([a], [], d); // no decision effect: single word
    const p = buildPlan([a, b], first.creates, d);
    assert.equal(p.conflicts.length, 1);
    assert.equal(p.creates.length, 0);
});

test('entry headword and variants carry no accent; exact spelling goes to tonalForm / merged', () => {
    const ws = [w('meno', 'moi'), w('mêno', 'dents'), w('Meno', 'Moi'), w('Mùtú', 'Tête', ['H131', 'H16c']), w('mùtu', 'tête'), w('Mutu', 'Tête'), w('kìkoba', 'lèvre'), w('Kikoba', 'Lèvre'), w('lönga(ku)', 'enseigner')];
    const p = buildPlan(ws, [], dec([['meno', 'deux entrees', ''], ['mutu', 'deux sens', ''], ['kikoba', 'fusionner', '']]));
    for (const e of p.creates) assert.ok(![e.headword, ...e.variants].some((f) => /[̀-ͯ]/.test(f.normalize('NFD'))), `${e.key}: ${e.headword}`);
    const meno = only(p, 'meno');
    assert.deepEqual(meno.map((e) => [e.homograph, e.headword, e.senses[0].meaning, e.senses[0].tonalForm]), [[1, 'meno', 'moi', ''], [2, 'meno', 'dents', 'mêno']]);
    assert.equal(only(p, 'mutu')[0].headword, 'mutu');
    assert.ok(only(p, 'mutu')[0].senses.some((s) => s.tonalForm === 'Mùtú'));
    const kik = only(p, 'kikoba')[0];
    assert.ok(kik.senses[0].merged.some((m) => m.word === 'kìkoba'), 'original spelling kept in merged');
    assert.equal(only(p, 'longa')[0].headword, 'longa(ku)');
    assert.equal(only(p, 'longa')[0].senses[0].tonalForm, 'lönga(ku)');
    assert.ok(p.headChanges.some((c) => c.from === 'mêno' && c.to === 'meno'));
    assert.equal(checkInvariants(ws, p.creates).ok, true);
});

test('French tokens keep their accents in headword/variants; Kikongo ones lose them', () => {
    const ws = [w('Mbele maçon', 'Truelle'), w('Bière', 'Bière'), w('mêno', 'dents'), w('Duté', 'Thé')];
    const p = buildPlan(ws, [], dec([]));
    const by = Object.fromEntries(p.creates.map((e) => [e.key, e.headword]));
    assert.equal(by['mbele macon'], 'mbele maçon');
    assert.equal(by['biere'], 'Bière');
    assert.equal(by['meno'], 'meno');
    assert.equal(by['dute'], 'Duté');
    assert.deepEqual(p.headKept.filter((k) => k.kind === 'francais').map((k) => k.tokens[0]).sort(), ['Bière', 'Duté', 'maçon']);
    assert.equal(p.headKept.filter((k) => k.kind === 'douteux').length, 0);
    assert.ok(p.headChanges.some((c) => c.from === 'mêno' && c.to === 'meno'));
    assert.ok(!p.headChanges.some((c) => /Bière|Duté/.test(c.from)));
});

const LONG = "voyelle longue = ton montant puis descendant sur une même voyelle";

test('doubled vowels: headword simplified, original spelling in tonalForm, fixed sentence in note', () => {
    const p = buildPlan([w('bòòma', 'peur', ['H16d'])], [], dec([]));
    const [e] = p.creates;
    assert.equal(e.headword, 'boma');
    assert.equal(e.key, 'boma');
    assert.equal(e.senses[0].tonalForm, 'bòòma');
    assert.equal(e.senses[0].note, `Graphie d'origine : bòòma (${LONG})`);
    assert.equal(p.simplifiedList.length, 1);
    assert.equal(e.__origin, undefined, 'no transient field leaks');
});

test('key collision after simplification: never merged, distinct homographs, toReview, reported', () => {
    const boma = w('boma', 'frapper'), booma = w('bòòma', 'peur');
    const ws = [w('meno', 'moi'), w('mêno', 'dents'), w('mèèno', 'dents (long)'), boma, booma];
    const p = buildPlan(ws, [], dec([['meno', 'deux entrees', '']]));
    const meno = only(p, 'meno').map((e) => [e.homograph, e.senses[0].meaning, e.toReview]);
    assert.deepEqual(meno, [[1, 'moi', true], [2, 'dents', true], [3, 'dents (long)', true]]);
    const bo = only(p, 'boma');
    assert.deepEqual(bo.map((e) => [e.homograph, e.senses[0].meaning, e.toReview]), [[1, 'frapper', true], [2, 'peur', true]]);
    assert.equal(p.collisions.length, 2);
    assert.ok(p.collisions[0].entries.every((e) => e.glosses.length && e.languages.length));
    const inv = checkInvariants(ws, p.creates);
    assert.equal(inv.ok, true, inv.errors.join('; '));
    assert.equal(buildPlan(ws, p.creates, dec([['meno', 'deux entrees', '']])).creates.length, 0, 'idempotent');
});

test('no collision: simplified entry alone is not toReview; French untouched', () => {
    const p = buildPlan([w('mèèno', 'dents'), w('Bière', 'Bière')], [], dec([]));
    assert.equal(p.collisions.length, 0);
    assert.ok(p.creates.every((e) => !e.toReview && e.homograph === 1));
    assert.equal(p.creates.find((e) => e.key === 'meno').headword, 'meno');
    assert.equal(p.creates.find((e) => e.key === 'biere').headword, 'Bière');
});

test('nena: G42 is replaced by H131 in the fused sense, the old code stays in merged', () => {
    const p = buildPlan([w('Nêna', 'Cabiner', ['G42']), w('nena(ku)', 'Aller à la selle', ['H131'], { example: 'e' })], [], dec([['nena', 'fusionner', 'x']]));
    const s = p.creates[0].senses[0];
    assert.deepEqual(s.language, ['H131']);
    assert.deepEqual(s.merged.find((m) => m.word === 'Nêna').language, ['G42']);
    assert.equal(p.creates[0].headword, 'nena(ku)');
    const only42 = buildPlan([w('Nêna', 'Cabiner', ['G42']), w('nena(ku)', 'Aller', ['H16'], { example: 'e' })], [], dec([['nena', 'fusionner', 'x']]));
    assert.deepEqual(only42.creates[0].senses[0].language.sort(), ['H131', 'H16']);
});

test('headword and variants are lowercase for Kikongo, French keeps its case', () => {
    const p = buildPlan([w('Kikoba', 'lèvre'), w('Duté', 'Thé'), w('Bière', 'Bière')], [], dec([]));
    const by = Object.fromEntries(p.creates.map((e) => [e.key, e.headword]));
    assert.deepEqual(by, { kikoba: 'kikoba', dute: 'Duté', biere: 'Bière' });
});

test('noka: the two "pleuvoir" are fused, 2 senses with tone notes', () => {
    const ws = [w('noka (ku)', 'pleuvoir', ['H16', 'H131']), w('nôka', 'transpirer'), w('noka', 'pleuvoir', ['H131']), w('noka(ku)', 'Transpirer')];
    const p = buildPlan(ws, [], dec([['noka', 'deux sens', 'long o transpirer, o bref pleuvoir']]));
    assert.equal(p.creates.length, 1);
    const ss = p.creates[0].senses;
    assert.equal(ss.length, 2);
    assert.ok(ss.every((s) => s.merged.length === 2));
    assert.match(ss.find((s) => /pleuvoir/i.test(s.meaning)).note, /bref/);
    assert.match(ss.find((s) => /transpirer/i.test(s.meaning)).note, /long/);
    assert.equal(p.creates[0].toReview, false);
    assert.equal(checkInvariants(ws, p.creates).ok, true);
});

test('baluka: the two "Tourner" are fused, 2 senses', () => {
    const ws = [w('baluka(ku)', 'Se retourner'), w('Baluka (koko kua lukhento)', 'Tourner (à gauche)'), w('baluka (koko kua lukhento,koko kua lubakala)', 'Tourner (à gauche, droite)')];
    const p = buildPlan(ws, [], dec([['baluka', 'deux sens', '']]));
    assert.equal(p.creates.length, 1);
    assert.equal(p.creates[0].senses.length, 2);
    assert.equal(p.creates[0].senses[1].merged.length, 2);
});

test('longa: 2 entries, the verb (enseigner + éduquer) with 2 senses and the noun (assiette)', () => {
    const ws = [w('lönga(ku)', 'enseigner', ['H16d']), w('lönga(lu)', 'assiette'), w('longa(ku)', 'Éduquer')];
    const p = buildPlan(ws, [], dec([['longa', 'deux entrees', 'nom longa, assiette. et longa verbe']]));
    const es = only(p, 'longa');
    assert.equal(es.length, 2);
    assert.deepEqual(es.map((e) => e.senses.map((s) => s.meaning)), [['enseigner', 'Éduquer'], ['assiette']]);
    assert.deepEqual(es.map((e) => e.homograph), [1, 2]);
    assert.equal(checkInvariants(ws, p.creates).ok, true);
});

test('tunga and mutu keep one sense per distinct word; bedi keeps 4 entries; vukidi stays toReview', () => {
    const t = [w('tunga(phidi)', 'Tisser'), w('Tunga', 'Coudre'), w('tunga(ku)', 'Construire')];
    assert.equal(buildPlan(t, [], dec([['tunga', 'deux sens', '']])).creates[0].senses.length, 3);
    const b = ['wa', 'ka', 'tua', 'lua', 'ba'].map((x, i) => w(`bedi(${x})`, i < 2 ? 'a été' : `forme ${x}`));
    assert.equal(buildPlan(b, [], dec([['bedi', 'deux entrees', '']])).creates.length, 4);
    const v = buildPlan([w('vukidi', 'rasé'), w('vukidi(wa)', 'rasé')], [], dec([['vukidi', 'deux entrees', 'vuka o bref couper']]));
    assert.deepEqual(v.creates.map((e) => [e.homograph, e.toReview, e.note]), [[1, true, 'vuka o bref couper'], [2, true, 'vuka o bref couper']]);
});
