import test from 'node:test';
import assert from 'node:assert/strict';
import Entry from '../models/entry.model.js';
import { pickSense } from '../controllers/entry.controller.js';

test('pickSense keeps only sense fields', () => {
    assert.deepEqual(pickSense({ meaning: 'x', language: ['H131'], _id: 'evil', legacyWordId: 'evil', key: 'k' }), { meaning: 'x', language: ['H131'] });
});

test('entry validates with a sense', () => {
    const e = new Entry({ key: 'moyo', headword: 'Moyo', senses: [{ meaning: 'coeur', language: ['H131'] }] });
    assert.equal(e.validateSync(), undefined);
    assert.ok(e.senses[0]._id);
    assert.deepEqual(e.variants.toObject(), []);
});

test('entry requires key and headword; sense requires meaning', () => {
    const e = new Entry({ senses: [{ language: ['H131'] }] });
    const err = e.validateSync();
    assert.ok(err.errors.key && err.errors.headword && err.errors['senses.0.meaning']);
});

test('audio and relatedWords keep the word schema shape', () => {
    const e = new Entry({ key: 'a', headword: 'a', senses: [{ meaning: 'm', language: ['H1'], audio: { url: 'u', size: 3 }, relatedWords: [{ word: 'b', relationshipType: 'synonym' }] }] });
    assert.equal(e.validateSync(), undefined);
    const bad = new Entry({ key: 'a', headword: 'a', senses: [{ meaning: 'm', language: ['H1'], relatedWords: [{ word: 'b', relationshipType: 'nope' }] }] });
    assert.ok(bad.validateSync());
});
