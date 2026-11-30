import fc from 'fast-check';
import { describe, it } from 'vitest';
import { splitSyllables, syllableBreaks } from './syllables';

const RUNS = { seed: 2703, numRuns: 400 };
const LETTERS = Array.from('абвгґдежзиіїйклмнопрстуфхцчшщюяєьАБВГЕИІОУЯ\'’');
const VOWELS = new Set('аеєиіїоуюяАЕЄИІЇОУЮЯ');

const word = fc
  .array(fc.constantFrom(...LETTERS), { minLength: 0, maxLength: 24 })
  .map((chars) => chars.join(''));

describe('syllables (properties)', () => {
  it('the syllables join back to the word', () => {
    fc.assert(
      fc.property(word, (w) => splitSyllables(w).join('') === w),
      RUNS
    );
  });

  it('every syllable has exactly one vowel when the word has a vowel', () => {
    fc.assert(
      fc.property(word, (w) => {
        const vowelCount = Array.from(w).filter((ch) => VOWELS.has(ch)).length;
        if (vowelCount === 0) return true;
        return splitSyllables(w).every(
          (s) => Array.from(s).filter((ch) => VOWELS.has(ch)).length === 1
        );
      }),
      RUNS
    );
  });

  it('breaks are ascending, inside the word, and agree with the syllables', () => {
    fc.assert(
      fc.property(word, (w) => {
        const breaks = syllableBreaks(w);
        const sorted = breaks.every((b, i) => b > 0 && b < w.length && (i === 0 || b > breaks[i - 1]));
        const lengths = splitSyllables(w).length === breaks.length + 1;
        return sorted && lengths;
      }),
      RUNS
    );
  });

  it('no syllable starts with ь or an apostrophe', () => {
    fc.assert(
      fc.property(word, (w) =>
        splitSyllables(w)
          .slice(1)
          .every((s) => !/^[ь'’]/.test(s))
      ),
      RUNS
    );
  });
});
