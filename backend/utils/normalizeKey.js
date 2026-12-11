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

export default normalizeKey;
