import test from 'node:test';
import assert from 'node:assert/strict';
import Entry from '../models/entry.model.js';
import { addEntry } from '../controllers/entry.controller.js';
import { entryRef } from '../utils/normalizeKey.js';

const res = () => {
    const r = { code: 0, body: null };
    r.status = (c) => { r.code = c; return r; };
    r.json = (b) => { r.body = b; return r; };
    return r;
};
const body = (extra = {}) => ({ headword: 'Meno', meaning: 'moi', language: ['H131'], ...extra });

// Stub the Mongoose statics used by the controller (no database in the test environment).
function stub(existing) {
    const saved = { findOne: Entry.findOne, find: Entry.find, create: Entry.create };
    const created = [];
    Entry.findOne = () => ({ sort: async () => existing.slice().sort((a, b) => b.homograph - a.homograph)[0] || null });
    Entry.find = () => ({ sort: async () => existing });
    Entry.create = async (doc) => { created.push(doc); return doc; };
    return { created, restore: () => Object.assign(Entry, saved) };
}

test('entry: homograph defaults to 1; unique index is (key, homograph), not key alone', () => {
    const e = new Entry({ key: 'meno', headword: 'meno', senses: [{ meaning: 'moi', language: ['H131'] }] });
    assert.equal(e.homograph, 1);
    assert.equal(e.toReview, false);
    const idx = Entry.schema.indexes();
    assert.ok(idx.some(([f, o]) => f.key === 1 && f.homograph === 1 && o.unique), 'compound unique index');
    assert.ok(!idx.some(([f, o]) => Object.keys(f).length === 1 && f.key === 1 && o.unique), 'no unique index on key alone');
    assert.equal(Entry.schema.path('key').options.unique, undefined);
    assert.ok(new Entry({ key: 'a', headword: 'a', homograph: 0, senses: [] }).validateSync().errors.homograph);
});

test('sense.merged and note are accepted by the schema', () => {
    const e = new Entry({ key: 'k', headword: 'k', senses: [{ meaning: 'm', language: ['H131'], note: 'o long', merged: [{ legacyWordId: '65a000000000000000000001', word: 'k', meaning: 'm', language: ['H131'] }] }] });
    assert.equal(e.validateSync(), undefined);
    assert.equal(e.senses[0].merged.length, 1);
});

test('POST existing entry -> 409 unless newHomograph is requested explicitly', async () => {
    const s = stub([{ key: 'meno', homograph: 1 }]);
    try {
        const r = res();
        await addEntry({ body: body() }, r);
        assert.equal(r.code, 409);
        assert.equal(s.created.length, 0);
        const r2 = res();
        await addEntry({ body: body({ newHomograph: 'yes' }) }, r2); // only literal true counts
        assert.equal(r2.code, 409);
    } finally { s.restore(); }
});

test('POST with newHomograph:true creates homograph max+1', async () => {
    const s = stub([{ key: 'meno', homograph: 1 }, { key: 'meno', homograph: 2 }]);
    try {
        const r = res();
        await addEntry({ body: body({ headword: 'mêno', newHomograph: true }) }, r);
        assert.equal(r.code, 201);
        assert.equal(s.created[0].homograph, 3);
        assert.equal(s.created[0].key, 'meno');
    } finally { s.restore(); }
});

test('POST new key -> homograph 1', async () => {
    const s = stub([]);
    try {
        const r = res();
        await addEntry({ body: body({ headword: 'zzz' }) }, r);
        assert.equal(r.code, 201);
        assert.equal(s.created[0].homograph, 1);
    } finally { s.restore(); }
});

test('entryRef', () => {
    assert.equal(entryRef('meno', 1), 'meno');
    assert.equal(entryRef('meno', 2), 'meno#2');
});
