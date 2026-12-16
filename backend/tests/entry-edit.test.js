import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Entry from '../models/entry.model.js';
import { updateEntry, updateSense, deleteSense } from '../controllers/entry.controller.js';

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

test('updateSense with relatedWords keeps extra fields and other sense fields; links can be removed', async () => {
    const wid = new mongoose.Types.ObjectId();
    const e = fake([{ meaning: 'dent', language: ['H131'], tonalForm: 'mênô', note: 'n', relatedWords: [{ word: 'mino', relationshipType: 'plural', wordId: wid }] }]);
    const sense = e.senses[0];
    const linkId = String(sense.relatedWords[0]._id);
    await withFind(e, async () => {
        const r = res();
        await updateSense({ params: { id: String(e._id), senseId: String(sense._id) }, body: {
            meaning: 'dent', relatedWords: [
                { _id: linkId, word: 'mino', relationshipType: 'plural', wordId: String(wid) },
                { word: 'kutu', relationshipType: 'see_also' },
            ] } }, r);
        assert.equal(r.code, 200);
        assert.equal(e.senses[0].relatedWords.length, 2);
        assert.equal(String(e.senses[0].relatedWords[0]._id), linkId);
        assert.equal(String(e.senses[0].relatedWords[0].wordId), String(wid));
        assert.equal(e.senses[0].relatedWords[1].word, 'kutu');
        assert.equal(e.senses[0].tonalForm, 'mênô');
        assert.equal(e.senses[0].note, 'n');
        // a body without relatedWords leaves the links alone
        const r2 = res();
        await updateSense({ params: { id: String(e._id), senseId: String(sense._id) }, body: { note: 'm' } }, r2);
        assert.equal(e.senses[0].relatedWords.length, 2);
        // an empty array removes them
        const r3 = res();
        await updateSense({ params: { id: String(e._id), senseId: String(sense._id) }, body: { relatedWords: [] } }, r3);
        assert.equal(e.senses[0].relatedWords.length, 0);
    });
});

test('invalid relationshipType is a 400 (real validation), not a 500', async () => {
    const e = fake([{ meaning: 'dent', language: ['H131'] }]);
    e.save = function () { return this.validate().then(() => this); };
    await withFind(e, async () => {
        const r = res();
        await updateSense({ params: { id: String(e._id), senseId: String(e.senses[0]._id) }, body: { relatedWords: [{ word: 'x', relationshipType: 'cousin' }] } }, r);
        assert.equal(r.code, 400);
    });
});
