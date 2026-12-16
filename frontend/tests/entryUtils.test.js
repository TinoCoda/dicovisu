import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeKey, entryLabel, entryLabels, hasDoubledVowel, hasDiacritics, parseExamples, normalizeImport,
  buildImportPlan, summarizePlan, addRelation, RELATIONSHIP_TYPES, formToSense, senseToForm, emptySenseForm, senseFormErrors, splitList,
} from '../src/utils/entryUtils.js';

test('normalizeKey matches the backend rule', () => {
  assert.equal(normalizeKey('Mênô'), 'meno');
  assert.equal(normalizeKey('buka(ku)'), 'buka');
  assert.equal(normalizeKey('  sa   musualu '), 'sa musualu');
});

test('homograph labels: "meno (2)" and both shown when the key repeats', () => {
  assert.equal(entryLabel({ headword: 'meno', homograph: 2 }), 'meno (2)');
  assert.equal(entryLabel({ headword: 'meno', homograph: 1 }), 'meno');
  const list = [{ key: 'meno', headword: 'meno', homograph: 1 }, { key: 'meno', headword: 'meno', homograph: 2 }, { key: 'kutu', headword: 'kutu', homograph: 1 }];
  assert.deepEqual(entryLabels(list), ['meno (1)', 'meno (2)', 'kutu']);
});

test('spelling warnings: doubled vowels and diacritics', () => {
  assert.ok(hasDoubledVowel('mbaa'));
  assert.ok(hasDoubledVowel('Kuu'));
  assert.ok(!hasDoubledVowel('meno'));
  assert.ok(hasDiacritics('mênô'));
  assert.ok(!hasDiacritics('meno'));
});

test('parseExamples pairs sentence(CODE) with its translation', () => {
  const p = parseExamples('Meno mama(H131). Mes dents. Kutu kiaku(H16c)! Ton oreille!');
  assert.deepEqual(p, [
    { original: 'Meno mama(H131).', translation: 'Mes dents.' },
    { original: 'Kutu kiaku(H16c)!', translation: 'Ton oreille!' },
  ]);
  assert.deepEqual(parseExamples('juste une ligne\nautre'), [{ original: 'juste une ligne', translation: '' }, { original: 'autre', translation: '' }]);
  assert.deepEqual(parseExamples(''), []);
});

test('import: old flat format becomes entry + 1 sense, new format kept, errors reported', () => {
  const flat = [{ word: 'meno', meaning: 'dents', language: ['H131'], translations: ['teeth'], relatedWords: [{ word: 'dinu', type: 'singular' }] }, { word: '', meaning: 'x' }, { word: 'kutu', meaning: 'oreille' }];
  const r = normalizeImport(flat, ['H16c']);
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].headword, 'meno');
  assert.equal(r.items[0].senses.length, 1);
  assert.deepEqual(r.items[0].senses[0].relatedWords, [{ word: 'dinu', relationshipType: 'singular' }]);
  assert.deepEqual(r.items[1].senses[0].language, ['H16c'], 'default language applied');
  assert.equal(r.errors.length, 1);
  const n = normalizeImport([{ headword: 'meno', senses: [{ meaning: 'dents', language: ['H131'] }, { meaning: 'age', language: ['H131'], tonalForm: 'mênô' }] }]);
  assert.equal(n.items[0].senses.length, 2);
  assert.equal(n.items[0].source, 'entry');
  assert.equal(normalizeImport({ foo: 1 }).items.length, 0);
  assert.equal(normalizeImport([{ word: 'a', meaning: 'b' }]).errors.length, 1, 'no language at all');
});

test('import plan: create / add-senses / nothing, same word twice in the file, idempotent', () => {
  const { items } = normalizeImport([
    { word: 'meno', meaning: 'dents', language: ['H131'] },
    { word: 'Meno', meaning: 'age', language: ['H131'] },
    { word: 'kutu', meaning: 'oreille', language: ['H131'] },
    { word: 'dinu', meaning: 'dent', language: ['H131'] },
  ]);
  const existing = new Map([
    ['kutu', [{ _id: 'k1', key: 'kutu', headword: 'kutu', homograph: 1, senses: [{ meaning: 'Oreille', language: ['H131'] }] }]],
    ['dinu', [{ _id: 'd1', key: 'dinu', headword: 'dinu', homograph: 1, senses: [{ meaning: 'doigt', language: ['H131'] }] }, { _id: 'd2', key: 'dinu', headword: 'dinu', homograph: 2, senses: [] }]],
  ]);
  const plan = buildImportPlan(items, existing);
  const by = Object.fromEntries(plan.map((p) => [p.key, p]));
  assert.equal(by.meno.action, 'create');
  assert.equal(by.meno.senses.length, 2, 'two lines of the same word = two senses');
  assert.equal(by.kutu.action, 'nothing');
  assert.equal(by.dinu.action, 'add-senses');
  assert.equal(by.dinu.targetId, 'd1');
  assert.equal(by.dinu.homographs, 2);
  assert.deepEqual(summarizePlan(plan), { create: 1, 'add-senses': 1, nothing: 1, senses: 3 });
});

test('sense form <-> payload', () => {
  const f = { ...emptySenseForm(), meaning: ' dents ', language: ['H131'], translationsRaw: 'teeth; zähne', note: '' };
  assert.deepEqual(formToSense(f), { meaning: 'dents', language: ['H131'], translations: ['teeth', 'zähne'] });
  const full = formToSense({ ...f, tonalForm: '' }, { full: true });
  assert.equal(full.tonalForm, '', 'edits send emptied fields so they are cleared');
  assert.deepEqual(senseToForm({ meaning: 'a', language: ['H1'], translations: ['x', 'y'] }).translationsRaw, 'x, y');
  assert.equal(senseFormErrors(emptySenseForm()).length, 2);
  assert.deepEqual(splitList('a, b;c,,'), ['a', 'b', 'c']);
});

test('relatedWords survive the sense form round trip, extra fields included', () => {
  const stored = { meaning: 'a', language: ['H131'], relatedWords: [{ _id: 'r1', wordId: 'w1', word: 'meno', relationshipType: 'plural' }] };
  const form = senseToForm(stored);
  assert.deepEqual(form.relatedWords, stored.relatedWords);
  assert.notEqual(form.relatedWords[0], stored.relatedWords[0], 'copied, not shared');
  assert.deepEqual(formToSense(form, { full: true }).relatedWords, stored.relatedWords, 'wordId and _id kept');
  const removed = formToSense({ ...form, relatedWords: [] }, { full: true });
  assert.deepEqual(removed.relatedWords, [], 'removing every link clears them on edit');
  assert.equal('relatedWords' in formToSense({ ...emptySenseForm(), meaning: 'x', language: ['H131'] }), false, 'creation omits empty links');
  const created = formToSense({ ...emptySenseForm(), meaning: 'x', language: ['H131'], relatedWords: [{ word: 'dinu', relationshipType: 'synonym' }, { word: ' ', relationshipType: 'synonym' }] });
  assert.deepEqual(created.relatedWords, [{ word: 'dinu', relationshipType: 'synonym' }]);
});

test('addRelation: free text word, known type, no duplicate', () => {
  const l1 = addRelation([], ' dinu ', 'synonym');
  assert.deepEqual(l1, [{ word: 'dinu', relationshipType: 'synonym' }]);
  assert.equal(addRelation(l1, 'DINU', 'synonym'), l1);
  assert.equal(addRelation(l1, '', 'synonym'), l1);
  assert.equal(addRelation(l1, 'x', 'bogus'), l1);
  assert.equal(addRelation(l1, 'dinu', 'antonym').length, 2);
  assert.equal(RELATIONSHIP_TYPES.length, 12);
});

import { matchedVariant } from '../src/utils/entryUtils.js';

test('matchedVariant: vioka finds hioka through its variant, ignoring tones and case', () => {
  const hioka = { key: 'hioka', headword: 'hioka(ku)', variants: ['víoka', 'vioka(ku)'] };
  assert.equal(matchedVariant(hioka, 'vioka'), 'víoka');
  assert.equal(matchedVariant(hioka, 'VÍOKA'), 'víoka');
  assert.equal(matchedVariant(hioka, 'hioka'), null);
  assert.equal(matchedVariant(hioka, 'moyo'), null);
  assert.equal(matchedVariant(hioka, ''), null);
});
