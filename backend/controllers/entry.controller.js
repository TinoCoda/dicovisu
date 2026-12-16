import mongoose from "mongoose";
import Entry from "../models/entry.model.js";
import { normalizeKey } from "../utils/normalizeKey.js";

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SENSE_FIELDS = ['meaning', 'description', 'language', 'translations', 'example', 'tonalForm', 'note', 'audio', 'relatedWords'];

// Whitelist of sense fields from a request body.
export const pickSense = (body = {}) => {
    const sense = {};
    for (const f of SENSE_FIELDS) if (body[f] !== undefined) sense[f] = body[f];
    return sense;
};

const senseError = (s) => {
    if (!s.meaning || typeof s.meaning !== 'string') return 'meaning is required';
    if (!Array.isArray(s.language) || !s.language.length) return 'language (array of Guthrie codes) is required';
    return null;
};

// Ids of entries listing q among their variants (e.g. "vioka" -> hioka). Collation strength 1 ignores case,
// accents and tone marks, so the match is exact on the letters only.
export const variantIds = async (q) => {
    const docs = await Entry.find({ variants: q }).collation({ locale: 'en', strength: 1 }).select('_id').lean();
    return docs.map((d) => d._id);
};

// Mongo filter of a search: key prefix, meaning/translation substring, or exact variant (ids from variantIds).
export const buildSearchFilter = (q, ids = []) => {
    if (!q) return {};
    const key = normalizeKey(q);
    const anyRx = { $regex: escapeRegex(q), $options: 'i' };
    return { $or: [
        ...(key ? [{ key: { $regex: '^' + escapeRegex(key) } }] : []),
        ...(ids.length ? [{ _id: { $in: ids } }] : []),
        { 'senses.meaning': anyRx },
        { 'senses.translations': anyRx },
    ] };
};

// GET /api/entries?q=&page=&limit=
export const getEntries = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
        const q = (req.query.q || '').trim();
        const filter = buildSearchFilter(q, q ? await variantIds(q) : []);
        const [total, data] = await Promise.all([
            Entry.countDocuments(filter),
            Entry.find(filter).sort({ key: 1, homograph: 1 }).skip((page - 1) * limit).limit(limit),
        ]);
        res.status(200).json({ success: true, total, page, pages: Math.ceil(total / limit), data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

export const getEntry = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid entry id' });
        const entry = await Entry.findById(id);
        if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });
        res.status(200).json({ success: true, data: entry });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// POST /api/entries  { headword, senses:[...] }  or  { headword, meaning, language, ... } (one sense)
// An entry with the same normalised key already exists -> 409, unless the caller explicitly asks for a
// new homograph with { newHomograph: true } (same spelling, different word; the new entry gets homograph = max + 1).
export const addEntry = async (req, res) => {
    const conflict = async (key) => {
        const existing = await Entry.find({ key }).sort({ homograph: 1 });
        return res.status(409).json({ success: false, message: 'Entry already exists (send newHomograph: true to create a homograph)', data: existing });
    };
    try {
        const { headword } = req.body || {};
        const key = normalizeKey(headword);
        if (!key) return res.status(400).json({ success: false, message: 'headword is required' });
        const rawSenses = Array.isArray(req.body.senses) ? req.body.senses : [req.body];
        const senses = rawSenses.map(pickSense);
        for (const s of senses) {
            const err = senseError(s);
            if (err) return res.status(400).json({ success: false, message: err });
        }
        const last = await Entry.findOne({ key }).sort({ homograph: -1 });
        if (last && req.body.newHomograph !== true) return await conflict(key);
        const homograph = last ? (last.homograph || 1) + 1 : 1;
        const variants = Array.isArray(req.body.variants) ? req.body.variants.filter((v) => v !== headword) : [];
        const entry = await Entry.create({ key, homograph, headword, variants, senses });
        res.status(201).json({ success: true, data: entry });
    } catch (error) {
        if (error.code === 11000) return await conflict(normalizeKey(req.body.headword));
        res.status(500).json({ success: false, message: error.message });
    }
};

// POST /api/entries/:id/senses
export const addSense = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid entry id' });
        const sense = pickSense(req.body);
        const err = senseError(sense);
        if (err) return res.status(400).json({ success: false, message: err });
        const entry = await Entry.findById(id);
        if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });
        entry.senses.push(sense);
        await entry.save();
        res.status(201).json({ success: true, data: entry });
    } catch (error) {
        res.status(error.name === 'ValidationError' ? 400 : 500).json({ success: false, message: error.message });
    }
};

// PUT /api/entries/:id/senses/:senseId  (partial update of a sense)
export const updateSense = async (req, res) => {
    try {
        const { id, senseId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(senseId)) {
            return res.status(400).json({ success: false, message: 'Invalid id' });
        }
        const entry = await Entry.findById(id);
        if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });
        const sense = entry.senses.id(senseId);
        if (!sense) return res.status(404).json({ success: false, message: 'Sense not found' });
        const changes = pickSense(req.body);
        sense.set(changes);
        const merged = { meaning: sense.meaning, language: sense.language };
        const err = senseError(merged);
        if (err) return res.status(400).json({ success: false, message: err });
        await entry.save();
        res.status(200).json({ success: true, data: entry });
    } catch (error) {
        res.status(error.name === 'ValidationError' ? 400 : 500).json({ success: false, message: error.message });
    }
};

// PUT /api/entries/:id  (headword, variants, note, toReview). The key and homograph number never change here.
// A headword whose normalised key differs from the entry's key is refused (it would be another entry).
export const updateEntry = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid entry id' });
        const entry = await Entry.findById(id);
        if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });
        const { headword, variants, note, toReview } = req.body || {};
        if (headword !== undefined) {
            if (normalizeKey(headword) !== entry.key) return res.status(400).json({ success: false, message: 'headword must keep the same normalised key' });
            entry.headword = headword;
        }
        if (variants !== undefined) {
            if (!Array.isArray(variants)) return res.status(400).json({ success: false, message: 'variants must be an array' });
            entry.variants = variants.filter((v) => typeof v === 'string' && v.trim() && v !== entry.headword);
        }
        if (note !== undefined) entry.note = String(note);
        if (toReview !== undefined) entry.toReview = toReview === true;
        await entry.save();
        res.status(200).json({ success: true, data: entry });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// DELETE /api/entries/:id/senses/:senseId  (an entry is never emptied: the last sense cannot be removed)
export const deleteSense = async (req, res) => {
    try {
        const { id, senseId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(senseId)) {
            return res.status(400).json({ success: false, message: 'Invalid id' });
        }
        const entry = await Entry.findById(id);
        if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });
        const sense = entry.senses.id(senseId);
        if (!sense) return res.status(404).json({ success: false, message: 'Sense not found' });
        if (entry.senses.length <= 1) return res.status(400).json({ success: false, message: 'Cannot remove the last sense of an entry' });
        sense.deleteOne();
        await entry.save();
        res.status(200).json({ success: true, data: entry });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /api/entries/statistics
export const getEntryStatistics = async (req, res) => {
    try {
        const [totals] = await Entry.aggregate([
            { $project: { n: { $size: '$senses' }, withEx: { $size: { $filter: { input: '$senses', cond: { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ['$$this.example', ''] } } } }, 0] } } } } } },
            { $group: { _id: null, entries: { $sum: 1 }, senses: { $sum: '$n' }, sensesWithExample: { $sum: '$withEx' } } },
        ]);
        const byLanguage = await Entry.aggregate([
            { $unwind: '$senses' },
            { $unwind: '$senses.language' },
            { $group: { _id: '$senses.language', senses: { $sum: 1 } } },
            { $sort: { senses: -1 } },
            { $project: { _id: 0, languageCode: '$_id', senses: 1 } },
        ]);
        res.status(200).json({ success: true, data: {
            entries: totals?.entries || 0,
            senses: totals?.senses || 0,
            sensesWithExample: totals?.sensesWithExample || 0,
            byLanguage,
        } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
