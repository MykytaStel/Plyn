import { describe, expect, it } from 'vitest';
import {
  REENTRY_MAX_CHARS,
  REENTRY_PAUSE_MS,
  reentrySentence,
  type ReentryInput
} from './reentry';

const NOW = Date.UTC(2026, 10, 30, 9);
const HOUR = 60 * 60 * 1000;
const TEXT =
  'Перше речення. Дощ ішов третій день, і вона відчинила вікно. Наступне речення тут.';
const BEFORE = 'Дощ ішов третій день, і вона відчинила вікно.';

function input(patch: Partial<ReentryInput> = {}): ReentryInput {
  return {
    text: TEXT,
    charOffset: TEXT.indexOf('Наступне'),
    lastReadAt: NOW - 9 * HOUR,
    now: NOW,
    completed: false,
    ...patch
  };
}

describe('reentrySentence: the long pause', () => {
  it('is 8 hours', () => {
    expect(REENTRY_PAUSE_MS).toBe(8 * HOUR);
  });

  it('shows nothing after 7 h 59 m', () => {
    expect(reentrySentence(input({ lastReadAt: NOW - 8 * HOUR + 60_000 }))).toBeNull();
  });

  it('shows the sentence at exactly 8 hours', () => {
    expect(reentrySentence(input({ lastReadAt: NOW - 8 * HOUR }))).toBe(BEFORE);
  });

  it('shows the sentence after a week', () => {
    expect(reentrySentence(input({ lastReadAt: NOW - 7 * 24 * HOUR }))).toBe(BEFORE);
  });

  it('shows nothing when the last read time is unknown', () => {
    expect(reentrySentence(input({ lastReadAt: 0 }))).toBeNull();
  });

  it('shows nothing when the clock was set back', () => {
    expect(reentrySentence(input({ lastReadAt: NOW + HOUR }))).toBeNull();
  });
});

describe('reentrySentence: where the place is', () => {
  it('shows nothing at the start of the text', () => {
    expect(reentrySentence(input({ charOffset: 0 }))).toBeNull();
  });

  it('shows nothing for a finished text', () => {
    expect(reentrySentence(input({ completed: true }))).toBeNull();
  });

  it('keeps an abbreviation inside the sentence', () => {
    const text = 'Ми жили на вул. Садовій. Далі.';
    expect(reentrySentence(input({ text, charOffset: text.indexOf('Далі') }))).toBe(
      'Ми жили на вул. Садовій.'
    );
  });

  it('skips the unfinished sentence when the place is mid-sentence', () => {
    expect(reentrySentence(input({ charOffset: TEXT.indexOf('речення тут') }))).toBe(BEFORE);
  });

  it('uses the previous paragraph at a paragraph start', () => {
    const text = 'Абзац один. Кінець абзацу.\n\nДругий абзац.';
    expect(reentrySentence(input({ text, charOffset: text.indexOf('Другий') }))).toBe(
      'Кінець абзацу.'
    );
  });

  it('falls back to the paragraph tail without sentence punctuation', () => {
    const text = 'рядок без крапки\nще рядок без крапки\nтретій';
    expect(reentrySentence(input({ text, charOffset: text.indexOf('третій') }))).toBe(
      'ще рядок без крапки'
    );
  });

  it('keeps the end of a long sentence, cut at a word', () => {
    const words = Array.from({ length: 60 }, (_, i) => `слово${i}`);
    const long = `${words.join(' ')}.`;
    const text = `${long} Далі.`;
    const result = reentrySentence(input({ text, charOffset: text.indexOf('Далі') }));
    expect(result).not.toBeNull();
    expect(result!.startsWith('…')).toBe(true);
    expect(result!.length).toBeLessThanOrEqual(REENTRY_MAX_CHARS + 1);
    expect(result!.endsWith('слово59.')).toBe(true);
    expect(words).toContain(result!.slice(1).split(' ')[0]);
  });
});
