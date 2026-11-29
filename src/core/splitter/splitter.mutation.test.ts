import { describe, expect, it } from 'vitest';
import type { ReadingCard } from '../models/types';
import { CARD_LENGTH_LIMITS, findCardIndexByOffset, normalizeText, splitTextIntoCards } from './splitter';

/**
 * 0.30 (EXP-09): edges the first Stryker run showed no test pinned down:
 * exact card limits, where a long sentence breaks, and finding a card by
 * a saved offset that falls between cards.
 */

const SHORT = CARD_LENGTH_LIMITS.short; // 130
const texts = (raw: string) => splitTextIntoCards(raw, { lengthPreset: 'short' }).map((c) => c.text);
/** Words of four letters and a space, cut to `n` characters, ending on a letter. */
const words = (n: number, word = 'слово') => (`${word} `.repeat(Math.ceil(n / (word.length + 1)))).slice(0, n).trimEnd().padEnd(n, 'о');

describe('card limits (EXP-09)', () => {
  it('a sentence exactly at the limit is one card; one more character splits it', () => {
    const exact = `${words(SHORT - 1)}.`;
    expect(exact).toHaveLength(SHORT);
    expect(texts(exact)).toEqual([exact]);

    const over = `${words(SHORT)}.`;
    expect(texts(over).length).toBeGreaterThan(1);
  });

  it('two sentences merge when together they fit exactly, not one character more', () => {
    const a = `${words(60)}.`;
    const b = `${words(SHORT - a.length - 2)}.`;
    expect(`${a} ${b}`).toHaveLength(SHORT);
    expect(texts(`${a} ${b}`)).toEqual([`${a} ${b}`]);

    const b2 = `${words(SHORT - a.length - 1)}.`;
    expect(texts(`${a} ${b2}`)).toEqual([a, b2]);
  });

  it('defaults to the medium length', () => {
    const text = `${words(CARD_LENGTH_LIMITS.medium - 1)}.`;
    expect(splitTextIntoCards(text).map((c) => c.text)).toEqual([text]);
    expect(splitTextIntoCards(`${words(CARD_LENGTH_LIMITS.medium)}.`).length).toBe(2);
  });

  it('empty or missing text has no cards', () => {
    expect(splitTextIntoCards('')).toEqual([]);
    expect(splitTextIntoCards(undefined as unknown as string)).toEqual([]);
    expect(normalizeText(null as unknown as string)).toBe('');
  });

  it('skips lines with only spaces between paragraphs', () => {
    expect(texts('Перший.\n   \n\t\nДругий.')).toEqual(['Перший.', 'Другий.']);
  });
});

describe('breaking a long sentence (EXP-09)', () => {
  it.each([' — ', ' – '])('breaks after a dash ("%s") past the middle', (dash) => {
    const head = words(80);
    const tail = words(90);
    expect(texts(`${head}${dash}${tail}.`)).toEqual([`${head}${dash.trimEnd()}`, `${tail}.`]);
  });

  it.each([', ', '; ', ': '])('breaks after "%s" past the middle', (mark) => {
    const head = words(80);
    const tail = words(90);
    expect(texts(`${head}${mark}${tail}.`)).toEqual([`${head}${mark.trimEnd()}`, `${tail}.`]);
  });

  it('ignores a comma before 45 % of the card and breaks at the last space instead', () => {
    const head = words(30);
    const sentence = `${head}, ${words(150)}.`;
    const [first] = texts(sentence);
    expect(first.length).toBeGreaterThan(Math.floor(SHORT * 0.45));
    expect(first.length).toBeLessThanOrEqual(SHORT);
    expect(first.endsWith(',')).toBe(false);
  });

  it('a comma just at 45 % is used', () => {
    const at = Math.floor(SHORT * 0.45);
    const head = words(at);
    const sentence = `${head}, ${words(150)}.`;
    expect(texts(sentence)[0]).toBe(`${head},`);
  });

  it('a word longer than a card stays whole and the text after it goes on', () => {
    const long = 'а'.repeat(SHORT + 20);
    const cards = texts(`${long} ${words(40)}.`);
    expect(cards[0]).toBe(long);
    expect(cards.join(' ')).toBe(`${long} ${words(40)}.`);
  });

  it('a card that starts after a break has no leading spaces', () => {
    const cards = texts(`${words(80)},    ${words(90)}.`);
    expect(cards[1].startsWith(' ')).toBe(false);
  });
});

describe('findCardIndexByOffset (EXP-09)', () => {
  const card = (index: number, startOffset: number, endOffset: number): ReadingCard => ({
    index,
    text: '',
    startOffset,
    endOffset
  });
  // Cards 0..10 and 12..20; the character at 10 and 11 is between them.
  const cards = [card(0, 0, 10), card(1, 12, 20)];

  it('no cards, or an offset at or before the start, is the first card', () => {
    expect(findCardIndexByOffset([], 5)).toBe(0);
    expect(findCardIndexByOffset(cards, 0)).toBe(0);
    expect(findCardIndexByOffset(cards, -3)).toBe(0);
  });

  it('an offset inside a card is that card; its end offset belongs to the next one', () => {
    expect(findCardIndexByOffset(cards, 9)).toBe(0);
    expect(findCardIndexByOffset(cards, 12)).toBe(1);
    expect(findCardIndexByOffset(cards, 19)).toBe(1);
  });

  it('an offset between two cards is the next card', () => {
    expect(findCardIndexByOffset(cards, 10)).toBe(1);
    expect(findCardIndexByOffset(cards, 11)).toBe(1);
  });

  it('an offset past the text is the last card', () => {
    expect(findCardIndexByOffset(cards, 20)).toBe(1);
    expect(findCardIndexByOffset(cards, 500)).toBe(1);
    expect(findCardIndexByOffset([card(0, 3, 8)], 1)).toBe(0);
  });
});
