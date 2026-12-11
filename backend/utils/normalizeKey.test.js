import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKey } from './normalizeKey.js';

test('lowercases and trims', () => assert.equal(normalizeKey('  Moyo '), 'moyo'));
test('strips tone marks and accents', () => {
    assert.equal(normalizeKey('mòyó'), 'moyo');
    assert.equal(normalizeKey('Mǒyô'), 'moyo');
    assert.equal(normalizeKey('móyò'), 'moyo');
});
test('removes trailing parenthetical suffix', () => {
    assert.equal(normalizeKey('bika (ku)'), 'bika');
    assert.equal(normalizeKey('Bika(ku)'), 'bika');
});
test('keeps inner parentheses text that is not a suffix', () => {
    assert.equal(normalizeKey('a (b) c'), 'a (b) c');
});
test('collapses whitespace', () => assert.equal(normalizeKey('muana   dimeme\t x'), 'muana dimeme x'));
test('non-string gives empty', () => {
    assert.equal(normalizeKey(undefined), '');
    assert.equal(normalizeKey(null), '');
});
test('does not double or merge vowels', () => assert.equal(normalizeKey('Maama'), 'maama'));

import { stripDiacritics, nonAsciiLeft } from './normalizeKey.js';

test('stripDiacritics removes tone marks, keeps case and parentheses', () => {
    assert.equal(stripDiacritics('mêno'), 'meno');
    assert.equal(stripDiacritics('Mùtú'), 'Mutu');
    assert.equal(stripDiacritics('Mbongo(ô)'), 'Mbongo(o)');
    assert.equal(stripDiacritics('lönga(ku)'), 'longa(ku)');
    assert.equal(stripDiacritics('kìyèdoyedo (wa)'), 'kiyedoyedo (wa)');
    assert.equal(stripDiacritics(undefined), '');
});

test('non-decomposable letters are kept and reported, not transformed', () => {
    assert.equal(stripDiacritics('ŋanga'), 'ŋanga');
    assert.equal(stripDiacritics('ɲama'), 'ɲama');
    assert.deepEqual(nonAsciiLeft('ŋâŋa'), ['ŋ']);
    assert.deepEqual(nonAsciiLeft('mêno'), []);
});

import { stripKikongo } from './normalizeKey.js';

test('stripKikongo strips Kikongo tokens, keeps French ones token by token', () => {
    assert.equal(stripKikongo('mêno').text, 'meno');
    assert.equal(stripKikongo('Mbele maçon').text, 'mbele maçon');
    assert.equal(stripKikongo('Bière').text, 'Bière');
    assert.equal(stripKikongo('Bientôt kisa').text, 'Bientôt kisa');
    assert.equal(stripKikongo('yena télé(ku)').text, 'yena télé(ku)');
    assert.equal(stripKikongo('lönga(ku) télé').text, 'longa(ku) télé');
    assert.deepEqual(stripKikongo('Mbele maçon').french, ['maçon']);
    assert.equal(stripKikongo('Mbó').text, 'mbo');
});

test('Duté is French (kept); Chá and kamêla are Kikongo (accent removed)', () => {
    assert.equal(stripKikongo('Duté').text, 'Duté');
    assert.deepEqual(stripKikongo('Duté').french, ['Duté']);
    assert.equal(stripKikongo('Chá').text, 'cha');
    assert.equal(stripKikongo('kamêla kuango').text, 'kamela kuango');
});

test('doubled vowels are simplified in Kikongo tokens only, after tone removal', () => {
    assert.equal(stripKikongo('bòòma').text, 'boma');
    assert.equal(stripKikongo('mèèno').text, 'meno');
    assert.equal(stripKikongo('nkotulu libuumbë').text, 'nkotulu libumbe');
    assert.equal(stripKikongo('Baa').text, 'ba');
    assert.equal(stripKikongo('kiindi(wa)').text, 'kindi(wa)');
    assert.equal(stripKikongo('bòòma').simplified, true);
    assert.equal(stripKikongo('boma').simplified, false);
    assert.equal(stripKikongo('boma', { simplify: false }).text, 'boma');
    assert.equal(stripKikongo('Mbongo(ô)').text, 'mbongo(o)', 'Kikongo tokens are lowercased');
    assert.equal(stripKikongo('Duté kisa').text, 'Duté kisa', 'French token keeps case');
});
