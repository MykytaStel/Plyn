import { describe, expect, it } from 'vitest';
import { SYLLABLE_HINT_MIN, splitSyllables, syllableBreaks } from './syllables';

describe('splitSyllables', () => {
  it.each([
    ['самостійність', ['са', 'мо', 'стій', 'ність']],
    ['система', ['си', 'сте', 'ма']],
    ['сестра', ['се', 'стра']],
    ['зошит', ['зо', 'шит']]
  ])('one vowel per syllable, consonants open the next: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it.each([
    ['сонце', ['сон', 'це']],
    ['військо', ['вій', 'сько']],
    ['морква', ['мор', 'ква']],
    ['мандрівник', ['ман', 'дрів', 'ник']],
    ['майстер', ['май', 'стер']]
  ])('a sonorant closes the syllable: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it.each([
    ['джерело', ['дже', 'ре', 'ло']],
    ['дзвоник', ['дзво', 'ник']],
    ['підживлення', ['пі', 'джив', 'ле', 'ння']]
  ])('дж and дз stay together: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it.each([
    ['сільський', ['сіль', 'ський']],
    ['батько', ['ба', 'тько']],
    ['кольоровий', ['ко', 'льо', 'ро', 'вий']]
  ])('ь never starts a syllable: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it.each([
    ["сім'я", ["сім'", 'я']],
    ['сім’я', ['сім’', 'я']],
    ['здоров’я', ['здо', 'ров’', 'я']],
    ["п'ятниця", ["п'я", 'тни', 'ця']],
    ["під'їзд", ['пі', "д'їзд"]],
    ['обʼєкт', ['о', 'бʼєкт']]
  ])('the apostrophe acts as й and never starts a syllable: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it.each([
    ['знання', ['зна', 'ння']],
    ['життя', ['жи', 'ття']],
    ['Ганна', ['Га', 'нна']]
  ])('doubled consonants are not split: %s', (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it('keeps the input case', () => {
    expect(splitSyllables('Україна')).toEqual(['У', 'кра', 'ї', 'на']);
    expect(splitSyllables('УКРАЇНА')).toEqual(['У', 'КРА', 'Ї', 'НА']);
  });

  it('returns words with at most one vowel whole', () => {
    expect(splitSyllables('Львів')).toEqual(['Львів']);
    expect(splitSyllables('')).toEqual(['']);
    expect(splitSyllables('шст')).toEqual(['шст']);
  });

  it('leaves non-Ukrainian words alone', () => {
    expect(splitSyllables('reading')).toEqual(['reading']);
    expect(syllableBreaks('reading')).toEqual([]);
  });

  it('reports breaks as indices into the word', () => {
    expect(syllableBreaks('самостійність')).toEqual([2, 4, 8]);
  });

  it('shows hints from four syllables', () => {
    expect(SYLLABLE_HINT_MIN).toBe(4);
  });
});
