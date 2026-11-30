/**
 * Ukrainian spoken syllables for reading support (EXP-03). Not line-end
 * hyphenation. Rules and cases: spec/syllable-cases.json.
 *
 * Pure: no DOM, React or storage. Offsets are indices into the word as given,
 * so a display can mark boundaries without changing the characters.
 */

/** Hints are shown only for words with at least this many syllables. */
export const SYLLABLE_HINT_MIN = 4;

// Letter classes are regexes (content logic, not UI copy).
const VOWEL = /[аеєиіїоуюя]/;
const SONORANT = /[лмнрйв]/;
const SOFT_SIGN = /ь/;
const CYRILLIC = /^[а-яіїєґ'’ʼь]+$/;

function isApostrophe(ch: string): boolean {
  return ch === "'" || ch === '’' || ch === 'ʼ';
}

/** One consonant with the soft sign and apostrophe that stay with it. */
interface Unit {
  letter: string;
  /** Index just after the unit (soft sign and apostrophe included). */
  end: number;
  apostrophe: boolean;
}

/**
 * The offset where the next syllable starts, for the letters between two
 * vowels (`from` is just after the first vowel, `to` is the second vowel).
 */
function breakBetween(lower: string, from: number, to: number): number {
  if (from === to) return to;
  const units: Unit[] = [];
  for (let i = from; i < to; i++) {
    const ch = lower[i];
    const last = units[units.length - 1];
    if (SOFT_SIGN.test(ch) || isApostrophe(ch)) {
      if (last) {
        last.end = i + 1;
        if (!SOFT_SIGN.test(ch)) last.apostrophe = true;
      } else {
        // Nothing before it to hold on to: it stays with the first syllable.
        units.push({ letter: ch, end: i + 1, apostrophe: false });
      }
    } else {
      units.push({ letter: ch, end: i + 1, apostrophe: false });
    }
  }

  const first = units[0];
  if (!SONORANT.test(first.letter)) {
    // A mark with no consonant before it closes the syllable, anything else opens the next.
    return SOFT_SIGN.test(first.letter) || isApostrophe(first.letter) ? first.end : from;
  }
  const next = units[1];
  const closes = next !== undefined || first.apostrophe;
  const doubled = next !== undefined && !first.apostrophe && next.letter === first.letter;
  return closes && !doubled ? first.end : from;
}

/** Indices into `word` where a syllable starts (ascending, never 0 or `word.length`). */
export function syllableBreaks(word: string): number[] {
  const lower = Array.from(word, (ch) => ch.toLowerCase()).join('');
  if (lower.length !== word.length || !CYRILLIC.test(lower)) return [];

  const vowels: number[] = [];
  for (let i = 0; i < lower.length; i++) {
    if (VOWEL.test(lower[i])) vowels.push(i);
  }
  const breaks: number[] = [];
  for (let k = 0; k + 1 < vowels.length; k++) {
    breaks.push(breakBetween(lower, vowels[k] + 1, vowels[k + 1]));
  }
  return breaks;
}

/** The word cut into spoken syllables. The pieces join back to `word`. */
export function splitSyllables(word: string): string[] {
  const breaks = syllableBreaks(word);
  const parts: string[] = [];
  let start = 0;
  for (const at of breaks) {
    parts.push(word.slice(start, at));
    start = at;
  }
  parts.push(word.slice(start));
  return parts;
}
