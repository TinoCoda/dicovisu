import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildPlan, toTsv } from '../scripts/migrateWordsToEntries.js';

const id = () => new mongoose.Types.ObjectId();
const w = (word, meaning, language = ['H131'], extra = {}) => ({ _id: id(), word, meaning, language, createdAt: new Date(2024, 0, 1 + (w.n = (w.n || 0) + 1)), ...extra });

test('one word = one sense, one entry per key', () => {
    const p = buildPlan([w('bika', 'laisser'), w('Moyo', 'coeur')]);
    assert.equal(p.creates.length, 2);
    assert.equal(p.creates.reduce((n, e) => n + e.senses.length, 0), 2);
    assert.equal(p.groupReport.length, 0);
});

test('same key groups words, oldest is headword, no sense merging', () => {
    const a = w('Moyo', 'coeur'), b = w('mòyó', 'vie', ['H16c']), c = w('moyo', 'coeur');
    const p = buildPlan([b, c, a]);
    assert.equal(p.creates.length, 1);
    const e = p.creates[0];
    assert.equal(e.headword, 'moyo'); // oldest graphie, lowercased at entry level
    assert.deepEqual(e.variants, []); // Moyo and moyo collapse once lowercased
    assert.equal(e.senses.length, 3);
    assert.equal(e.senses.find((s) => s.legacyWordId === b._id).tonalForm, 'mòyó');
    assert.equal(p.groupReport[0].same_meaning, 'non');
});

test('same gloss gives proposition fusion', () => {
    const p = buildPlan([w('Bika', 'Laisser'), w('bika (ku)', 'laisser')]);
    assert.equal(p.groupReport[0].proposition, 'fusion');
});

test('idempotent: already migrated words are skipped', () => {
    const words = [w('a', 'x'), w('A', 'y')];
    const first = buildPlan(words).creates;
    const second = buildPlan(words, first);
    assert.equal(second.creates.length, 0);
    assert.equal(second.appends.length, 0);
    assert.equal(second.skipped, 2);
});

test('new word with existing key is appended', () => {
    const a = w('a', 'x');
    const existing = buildPlan([a]).creates;
    const p = buildPlan([a, w('A', 'y')], existing);
    assert.equal(p.appends.length, 1);
    assert.equal(p.appends[0].senses.length, 1);
});

test('TSV starts with BOM and has header', () => {
    const t = toTsv([]);
    assert.ok(t.startsWith('﻿key\tids'));
});
