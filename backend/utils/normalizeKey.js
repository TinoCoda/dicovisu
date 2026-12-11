// Normalised key of a dictionary entry: lowercase, no diacritics/tone marks,
// no trailing parenthetical suffix such as "(ku)", spaces collapsed.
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

// Removes combining diacritics/tone marks (NFD, U+0300-U+036F) and keeps everything else:
// case, parentheses, and letters that are not decomposable (e.g. eng, n-palatal) are left untouched.
export function stripDiacritics(text) {
    if (typeof text !== 'string') return '';
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

// Characters still outside ASCII after stripping (to be reported, never silently transformed).
export function nonAsciiLeft(text) {
    return [...new Set(stripDiacritics(text).match(/[^\x00-\x7F]/g) || [])];
}

// Stable human-readable reference of an entry: "meno" for homograph 1, "meno#2" for the next one.
export function entryRef(key, homograph = 1) {
    return homograph > 1 ? `${key}#${homograph}` : key;
}

export default normalizeKey;
