// Pure helpers for the entry -> senses model (no React, no axios: testable with node:test).

// Same normalisation as backend/utils/normalizeKey.js: lowercase, no diacritics, no trailing "(xx)", single spaces.
export function normalizeKey(word) {
  if (typeof word !== 'string') return '';
  return word
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// "meno" or "meno (2)" when the key has several homographs (homograph number > 1, or more than one entry shown).
export function entryLabel(entry) {
  if (!entry) return '';
  return entry.homograph > 1 ? `${entry.headword} (${entry.homograph})` : entry.headword;
}

// Result list: adds "(n)" to every entry whose key is shared by several entries of the list, even the first one.
export function entryLabels(entries) {
  const count = new Map();
  for (const e of entries) count.set(e.key, (count.get(e.key) || 0) + 1);
  return entries.map((e) => (count.get(e.key) > 1 ? `${e.headword} (${e.homograph || 1})` : e.headword));
}

// Doubled vowels are not used in Dicovisu spelling (a long vowel is a tone, written in tonalForm).
export function hasDoubledVowel(text) {
  return /([aeiouyAEIOUY])\1/.test(String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, ''));
}

export function hasDiacritics(text) {
  return /[̀-ͯ]/.test(String(text || '').normalize('NFD'));
}

export function headwordWarnings(headword) {
  const w = [];
  if (hasDoubledVowel(headword)) w.push('Voyelle doublée : la graphie de Dicovisu n’en utilise pas (le ton se note dans le sens).');
  if (hasDiacritics(headword)) w.push('Accents ou tons dans l’entrée : mettre la forme tonale dans le sens (champ « Forme tonale »).');
  return w;
}

export function splitList(raw) {
  return String(raw || '').split(/[,;]/).map((t) => t.trim()).filter(Boolean);
}

// Examples are stored as one string: "sentence(CODE). translation." (several pairs, possibly on several lines).
// Returns [{ original, translation }]; when nothing matches the pattern, each non-empty line is shown as it is.
export function parseExamples(example) {
  const text = String(example || '').trim();
  if (!text) return [];
  const sentences = [];
  const re = /([^.!?]+)([.!?])/g;
  let m;
  while ((m = re.exec(text)) !== null) sentences.push({ text: m[1].trim(), punct: m[2] });
  const code = /\([A-Za-z]{1,2}\d+[A-Za-z]?\)$/;
  const pairs = [];
  for (let i = 0; i < sentences.length; i++) {
    if (code.test(sentences[i].text)) {
      const next = sentences[i + 1];
      pairs.push({
        original: sentences[i].text + sentences[i].punct,
        translation: next && !code.test(next.text) ? next.text + next.punct : '',
      });
    }
  }
  if (pairs.length) return pairs;
  return text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => ({ original: l, translation: '' }));
}

// ---- Import --------------------------------------------------------------------------------

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const str = (x) => (typeof x === 'string' ? x.trim() : '');

function cleanSense(raw, defaultLanguages = []) {
  const language = Array.isArray(raw.language) && raw.language.length
    ? raw.language.map(str).filter(Boolean)
    : (typeof raw.language === 'string' && raw.language.trim() ? [raw.language.trim()] : [...defaultLanguages]);
  const sense = { meaning: str(raw.meaning), language };
  if (str(raw.description)) sense.description = str(raw.description);
  if (Array.isArray(raw.translations)) {
    const t = raw.translations.map(str).filter(Boolean);
    if (t.length) sense.translations = t;
  }
  if (str(raw.example)) sense.example = str(raw.example);
  if (str(raw.tonalForm)) sense.tonalForm = str(raw.tonalForm);
  if (str(raw.note)) sense.note = str(raw.note);
  if (Array.isArray(raw.relatedWords)) {
    // Old files use "type", the model wants "relationshipType"; incomplete links are dropped.
    const rel = raw.relatedWords
      .map((r) => ({ word: str(r?.word), relationshipType: str(r?.relationshipType || r?.type) }))
      .filter((r) => r.word && r.relationshipType);
    if (rel.length) sense.relatedWords = rel;
  }
  return sense;
}

// Accepts the old flat format [{ word, meaning, language, ... }] and the new one
// [{ headword, variants?, senses: [{ meaning, language, ... }] }] (or { entries: [...] }).
// Returns { items: [{ headword, variants, senses, source: 'flat'|'entry', index }], errors: [{ index, message }] }.
export function normalizeImport(json, defaultLanguages = []) {
  const list = Array.isArray(json) ? json : (isObj(json) && Array.isArray(json.entries) ? json.entries : null);
  if (!list) return { items: [], errors: [{ index: 0, message: 'Le fichier doit contenir un tableau (ancien format à plat ou { headword, senses }).' }] };
  const items = [];
  const errors = [];
  list.forEach((raw, index) => {
    if (!isObj(raw)) { errors.push({ index, message: 'Élément qui n’est pas un objet' }); return; }
    const isNew = Array.isArray(raw.senses);
    const headword = str(isNew ? raw.headword : (raw.word ?? raw.headword));
    if (!headword) { errors.push({ index, message: 'Mot (word / headword) manquant' }); return; }
    const rawSenses = isNew ? raw.senses : [raw];
    const senses = [];
    rawSenses.forEach((rs, k) => {
      if (!isObj(rs)) { errors.push({ index, message: `${headword} : sens ${k + 1} invalide` }); return; }
      const s = cleanSense(rs, defaultLanguages);
      if (!s.meaning) errors.push({ index, message: `${headword} : sens ${k + 1} sans « meaning »` });
      else if (!s.language.length) errors.push({ index, message: `${headword} : sens ${k + 1} sans langue (code Guthrie)` });
      else senses.push(s);
    });
    if (!senses.length) return;
    const variants = Array.isArray(raw.variants) ? raw.variants.map(str).filter(Boolean) : [];
    items.push({ headword, variants, senses, source: isNew ? 'entry' : 'flat', index });
  });
  return { items, errors };
}

// A sense already present: same meaning (case-insensitive) and same set of language codes.
export function senseExists(entry, sense) {
  const m = sense.meaning.trim().toLowerCase();
  const langs = [...sense.language].sort().join('|');
  return (entry?.senses || []).some((s) => (s.meaning || '').trim().toLowerCase() === m && [...(s.language || [])].sort().join('|') === langs);
}

// Groups items by normalised key (several lines of the same word in the file become one entry with several senses),
// then decides for each group against `existingByKey` (Map key -> [entries sorted by homograph]):
//  - create        : no entry has this key
//  - add-senses    : the entry exists -> its new senses are appended (senses already there are skipped)
//  - nothing       : everything is already in the entry
export function buildImportPlan(items, existingByKey = new Map()) {
  const groups = new Map();
  for (const it of items) {
    const key = normalizeKey(it.headword);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, { key, headword: it.headword, variants: [...it.variants], senses: [] });
    const g = groups.get(key);
    for (const v of it.variants) if (!g.variants.includes(v)) g.variants.push(v);
    for (const s of it.senses) {
      if (!senseExists({ senses: g.senses }, s)) g.senses.push(s);
    }
  }
  const plan = [];
  for (const g of groups.values()) {
    const existing = existingByKey.get(g.key) || [];
    if (!existing.length) {
      plan.push({ ...g, action: 'create' });
    } else {
      const target = existing[0];
      const fresh = g.senses.filter((s) => !senseExists(target, s));
      plan.push({
        ...g,
        action: fresh.length ? 'add-senses' : 'nothing',
        targetId: target._id,
        targetLabel: entryLabel(target),
        homographs: existing.length,
        senses: fresh.length ? fresh : g.senses,
        skipped: g.senses.length - fresh.length,
      });
    }
  }
  return plan;
}

export function summarizePlan(plan) {
  return plan.reduce((acc, p) => {
    acc[p.action] = (acc[p.action] || 0) + 1;
    if (p.action !== 'nothing') acc.senses += p.senses.length;
    return acc;
  }, { create: 0, 'add-senses': 0, nothing: 0, senses: 0 });
}

export function audioSrc(audio, apiBase = '') {
  if (!audio) return null;
  return audio.url || (audio.filename ? `${apiBase}/uploads/audio/${audio.filename}` : null);
}

// ---- Sense form <-> API payload ---------------------------------------------------------------

// Link types accepted by the backend (entry.model.js) with their French labels.
export const RELATIONSHIP_LABELS = {
  singular: 'Singulier', plural: 'Pluriel', synonym: 'Synonyme', antonym: 'Antonyme',
  variant: 'Variante', derived: 'Dérivé de', see_also: 'Voir aussi', infinitive: 'Infinitif', compound_past: 'Passé composé',
  preterite: 'Prétérit (passé narratif)', perfect: 'Parfait (présent / passé récent)', imperfect: 'Imparfait (habitude, situation répétée)',
};
export const RELATIONSHIP_TYPES = Object.keys(RELATIONSHIP_LABELS);

// Adds a link to a list of links; refuses empty words, unknown types and duplicates (same word + type, case-insensitive).
export function addRelation(list, word, relationshipType) {
  const w = String(word || '').trim();
  if (!w || !RELATIONSHIP_TYPES.includes(relationshipType)) return list;
  const dup = list.some((r) => r.relationshipType === relationshipType && String(r.word).trim().toLowerCase() === w.toLowerCase());
  return dup ? list : [...list, { word: w, relationshipType }];
}

export const emptySenseForm = () => ({
  meaning: '', translationsRaw: '', language: [], description: '', example: '', tonalForm: '', note: '', relatedWords: [],
});

export function senseToForm(sense) {
  return {
    meaning: sense.meaning || '',
    translationsRaw: (sense.translations || []).join(', '),
    language: [...(sense.language || [])],
    description: sense.description || '',
    example: sense.example || '',
    tonalForm: sense.tonalForm || '',
    note: sense.note || '',
    // Whole link objects are kept (wordId, _id...) so that saving never loses anything.
    relatedWords: (sense.relatedWords || []).map((r) => ({ ...r })),
  };
}

// Edits send every field (an emptied field must clear the stored value); creation only sends non-empty ones.
export function formToSense(form, { full = false } = {}) {
  const s = {
    meaning: form.meaning.trim(),
    language: form.language,
    translations: splitList(form.translationsRaw),
    description: form.description.trim(),
    example: form.example.trim(),
    tonalForm: form.tonalForm.trim(),
    note: form.note.trim(),
    relatedWords: (form.relatedWords || []).filter((r) => String(r.word || '').trim() && r.relationshipType),
  };
  if (full) return s;
  for (const k of ['description', 'example', 'tonalForm', 'note']) if (!s[k]) delete s[k];
  if (!s.translations.length) delete s.translations;
  if (!s.relatedWords.length) delete s.relatedWords;
  return s;
}

export function senseFormErrors(form) {
  const e = [];
  if (!form.meaning.trim()) e.push('Le sens (glose) est obligatoire.');
  if (!form.language.length) e.push('Choisir au moins un code de langue (Guthrie).');
  return e;
}

// When an entry was found through one of its variants (e.g. "vioka" -> hioka) and not through its own key,
// returns that variant as written in the entry; otherwise null. Case, tones and accents are ignored.
export function matchedVariant(entry, query) {
  const q = normalizeKey(query);
  if (!q || !entry || normalizeKey(entry.key || entry.headword) === q) return null;
  return (entry.variants || []).find((v) => normalizeKey(v) === q) || null;
}
