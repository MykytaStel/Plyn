import { describe, expect, it } from 'vitest';
import { splitCardIntoSentences } from './sentences';

/**
 * 0.30 (EXP-09): cases the first Stryker run showed were missing. Every
 * abbreviation in the list keeps its sentence whole, not only "м.".
 */
const ABBREVIATIONS = [
  'т.д.', 'т.п.', 'т.ін.', 'н.е.', 'р.', 'рр.', 'м.', 'вул.', 'с.', 'ст.',
  'ім.', 'див.', 'напр.', 'тис.', 'млн.', 'млрд.', 'ін.',
  'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'e.g.', 'i.e.', 'etc.', 'vs.'
];

describe('splitCardIntoSentences (EXP-09)', () => {
  it.each(ABBREVIATIONS)('does not end a sentence after "%s"', (abbr) => {
    expect(splitCardIntoSentences(`Перше слово ${abbr} далі текст. Друге речення.`)).toEqual([
      `Перше слово ${abbr} далі текст.`,
      'Друге речення.'
    ]);
  });

  it('matches abbreviations in any case', () => {
    expect(splitCardIntoSentences('We met Dr. Smith today. Then home.')).toEqual([
      'We met Dr. Smith today.',
      'Then home.'
    ]);
  });

  it('keeps a run of end marks with its sentence', () => {
    expect(splitCardIntoSentences('Справді?! Так... Добре.')).toEqual(['Справді?!', 'Так...', 'Добре.']);
  });

  it('keeps closing quotes and brackets with the sentence they end', () => {
    expect(splitCardIntoSentences('Він сказав «Годі.» (Це все.) Кінець')).toEqual([
      'Він сказав «Годі.»',
      '(Це все.)',
      'Кінець'
    ]);
  });
});
