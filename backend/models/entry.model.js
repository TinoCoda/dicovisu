import mongoose from "mongoose";

// Same sub-schemas as word.model.js (kept in sync by hand; words stays untouched).
const audioSchema = new mongoose.Schema({
    key: String,
    url: String,
    filename: String,
    mimetype: String,
    size: Number,
    uploadedAt: Date,
}, { _id: false });

const relatedWordSchema = new mongoose.Schema({
    wordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Word' },
    word: { type: String, required: true },
    relationshipType: {
        type: String,
        enum: ['singular', 'plural', 'synonym', 'antonym', 'variant', 'derived', 'see_also', 'infinitive', 'compound_past', 'preterite', 'perfect', 'imperfect'],
        required: true,
    },
});

// Original word records folded into a fused sense (decision "fusionner"): nothing is lost.
const mergedWordSchema = new mongoose.Schema({
    legacyWordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Word' },
    word: String,
    meaning: String,
    description: String,
    example: String,
    language: { type: [String], default: [] },
    translations: { type: [String], default: [] },
    relatedWords: { type: [relatedWordSchema], default: [] },
    audio: { type: audioSchema },
}, { _id: false });

const senseSchema = new mongoose.Schema({
    meaning: { type: String, required: true },
    description: { type: String, default: "" },
    language: { type: [String], required: true },
    translations: { type: [String], default: [] },
    example: { type: String },
    tonalForm: { type: String, default: "" },
    note: { type: String, default: "" },
    merged: { type: [mergedWordSchema], default: undefined },
    audio: { type: audioSchema },
    relatedWords: { type: [relatedWordSchema], default: [] },
    legacyWordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Word', index: true },
    createdAt: { type: Date, default: Date.now },
});

const entrySchema = new mongoose.Schema({
    key: { type: String, required: true },
    // Entries whose normalised key is identical (true homographs, decision "deux entrees") are told apart by this number.
    homograph: { type: Number, default: 1, min: 1, validate: Number.isInteger },
    headword: { type: String, required: true },
    variants: { type: [String], default: [] },
    senses: { type: [senseSchema], default: [] },
    note: { type: String, default: "" },
    toReview: { type: Boolean, default: false },
}, { timestamps: true });

// (key, homograph) is the identity of an entry; key alone is no longer unique.
entrySchema.index({ key: 1, homograph: 1 }, { unique: true });

// ENTRIES_COLLECTION lets a test server run against a copy (e.g. entries_test); default collection is "entries".
const Entry = mongoose.model("Entry", entrySchema, process.env.ENTRIES_COLLECTION || undefined);
export default Entry;
