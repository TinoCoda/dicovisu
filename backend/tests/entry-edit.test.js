import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Entry from '../models/entry.model.js';
import { updateEntry, deleteSense } from '../controllers/entry.controller.js';

const res = () => { const r = { code: 0, body: null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
const fake = (senses) => {
    const e = new Entry({ key: 'meno', headword: 'meno', senses });
    e.save = async () => e; // no database in tests
    return e;
};
const withFind = async (entry, fn) => {
    const orig = Entry.findById;
    Entry.findById = async () => entry;
    try { await fn(); } finally { Entry.findById = orig; }
};

test('updateEntry changes headword spelling, variants, note, toReview but not the key', async () => {
    const e = fake([{ meaning: 'dent', language: ['H131'] }]);
    await withFind(e, async () => {
        const r = res();
        await updateEntry({ params: { id: String(e._id) }, body: { headword: 'Meno', variants: ['meno', 'mino', ''], note: 'n', toReview: true } }, r);
        assert.equal(r.code, 200);
        assert.equal(e.headword, 'Meno');
        assert.deepEqual([...e.variants], ['meno', 'mino'].filter((v) => v !== 'Meno'));
        assert.equal(e.toReview, true);
        const r2 = res();
        await updateEntry({ params: { id: String(e._id) }, body: { headword: 'autre' } }, r2);
        assert.equal(r2.code, 400);
    });
});

test('deleteSense removes one sense but never the last one', async () => {
    const e = fake([{ meaning: 'dent', language: ['H131'] }, { meaning: 'age', language: ['H131'] }]);
    await withFind(e, async () => {
        const r = res();
        await deleteSense({ params: { id: String(e._id), senseId: String(e.senses[0]._id) } }, r);
        assert.equal(r.code, 200);
        assert.equal(e.senses.length, 1);
        const r2 = res();
        await deleteSense({ params: { id: String(e._id), senseId: String(e.senses[0]._id) } }, r2);
        assert.equal(r2.code, 400);
        assert.equal(e.senses.length, 1);
    });
    assert.ok(mongoose);
});
