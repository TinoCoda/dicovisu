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

// Stable human-readable reference of an entry: "meno" for homograph 1, "meno#2" for the next one.
export function entryRef(key, homograph = 1) {
    return homograph > 1 ? `${key}#${homograph}` : key;
}

export default normalizeKey;
