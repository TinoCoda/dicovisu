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

import { isFrenchToken, isDoubtfulToken } from './frenchTokens.js';

// Removes combining diacritics/tone marks (NFD, U+0300-U+036F) and keeps everything else:
// case, parentheses, and letters that are not decomposable (e.g. eng, n-palatal) are left untouched.
export function stripDiacritics(text) {
    if (typeof text !== 'string') return '';
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

// Doubled vowels (aa, ee, ii, oo, uu, any case) of a Kikongo token are written with a single vowel in entries.
export const simplifyVowels = (text) => String(text ?? '').replace(/([aeiou])\1+/gi, '$1');

// Token by token: strips tones and simplifies doubled vowels in Kikongo tokens only. French tokens
// (frenchTokens.js) and doubtful ones are left as they are (case included). Kikongo tokens are lowercased.
// Returns { text, french, doubtful, simplified } (simplified = a doubled vowel was reduced).
export function stripKikongo(text, { simplify = true, lower = true } = {}) {
    const french = [], doubtful = [];
    let simplified = false;
    const out = String(text ?? '').replace(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu, (tok) => {
        if (isFrenchToken(tok)) { french.push(tok); return tok; }
        if (isDoubtfulToken(tok)) { doubtful.push(tok); return tok; }
        const bare = stripDiacritics(tok);
        const one = simplify ? simplifyVowels(bare) : bare;
        if (one !== bare) simplified = true;
        return lower ? one.toLowerCase() : one;
    });
    return { text: out, french, doubtful, simplified };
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
