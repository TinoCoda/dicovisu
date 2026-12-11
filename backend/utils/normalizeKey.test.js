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
    assert.equal(stripKikongo('Mbele maçon').text, 'Mbele maçon');
    assert.equal(stripKikongo('Bière').text, 'Bière');
    assert.equal(stripKikongo('Bientôt kisa').text, 'Bientôt kisa');
    assert.equal(stripKikongo('yena télé(ku)').text, 'yena télé(ku)');
    assert.equal(stripKikongo('lönga(ku) télé').text, 'longa(ku) télé');
    assert.deepEqual(stripKikongo('Mbele maçon').french, ['maçon']);
    assert.equal(stripKikongo('Mbó').text, 'Mbo');
});

test('doubtful tokens are left untouched and reported', () => {
    const r = stripKikongo('Duté');
    assert.equal(r.text, 'Duté');
    assert.deepEqual(r.doubtful, ['Duté']);
    assert.equal(stripKikongo('Chá').text, 'Chá');
});
