// Tokens that must KEEP their accents/cedillas in entry headwords and variants: the "no accent" rule
// applies to Kikongo words only. This is a small explicit list fed by the cases found in the data
// (see planning/rapport-dry-run-decisions.md), not a French dictionary. Compared lowercase, NFC.

// Certain: French words or French loans written as French.
export const FRENCH_TOKENS = new Set([
    'maçon',   // Mbele maçon (truelle, "outil du maçon")
    'bière',   // Bière (bière traditionnelle)
    'bientôt', // Bientôt kisa ("notation mélangée avec le français")
    'duté',    // Duté (thé): French "du thé" (Tino, 2026-12-11)
    'télé',    // yena télé(ku), wa yeni télé, yeni(wa) télé (regarder la tv)
]);

// Doubtful: possibly a loan (French/Portuguese/other) written the Kikongo way. Left UNTOUCHED
// (accent kept) and listed in the report until Tino decides.
// Currently empty: Tino ruled on Duté (French) and Chá / kamêla (Kikongo, accent removed).
export const DOUBTFUL_TOKENS = new Set([]);

const norm = (t) => t.normalize('NFC').toLowerCase();
export const isFrenchToken = (t) => FRENCH_TOKENS.has(norm(t));
export const isDoubtfulToken = (t) => DOUBTFUL_TOKENS.has(norm(t));
