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
        enum: ['singular', 'plural', 'synonym', 'antonym', 'variant', 'derived', 'see_also', 'infinitive'],
        required: true,
    },
});

const senseSchema = new mongoose.Schema({
    meaning: { type: String, required: true },
    description: { type: String, default: "" },
    language: { type: [String], required: true },
    translations: { type: [String], default: [] },
    example: { type: String },
    tonalForm: { type: String, default: "" },
    audio: { type: audioSchema },
    relatedWords: { type: [relatedWordSchema], default: [] },
    legacyWordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Word', index: true },
    createdAt: { type: Date, default: Date.now },
});

const entrySchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    headword: { type: String, required: true },
    variants: { type: [String], default: [] },
    senses: { type: [senseSchema], default: [] },
}, { timestamps: true });

const Entry = mongoose.model("Entry", entrySchema);
export default Entry;
