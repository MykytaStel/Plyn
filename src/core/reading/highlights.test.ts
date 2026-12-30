import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeHighlight, highlightText, clipHighlightToCard, sanitizeHighlights, projectHighlights, highlightPieces } from './highlights';
import { normalizeText, splitTextIntoCards } from '../splitter/splitter';

describe('document highlight ranges', () => {
  it('keeps an exact half-open range and trims only outer whitespace', () => {
    const text = normalizeText('  First.   Друге речення!  Third. ');
    expect(makeHighlight(text, 6, 22)).toEqual({ start: 7, end: 21 });
    expect(highlightText(text, { start: 7, end: 21 })).toBe('Друге речення!');
  });

  it('rejects invalid, empty, whitespace-only, and split-surrogate ranges', () => {
    const text = 'a 😀 b';
    for (const range of [
      [-1, 2], [1, 1], [2, 1], [0, 7], [NaN, 2], [0.5, 2],
      [1, 2], [2, 3], [3, 4]
    ] as const) {
      expect(makeHighlight(text, range[0], range[1])).toBeNull();
    }
    expect(makeHighlight(text, 2, 4)).toEqual({ start: 2, end: 4 });
  });

  it('clips a stored document range to a card without changing its identity', () => {
    const range = { start: 4, end: 13 };
    expect(clipHighlightToCard(range, { startOffset: 8, endOffset: 15 })).toEqual({ start: 0, end: 5 });
    expect(clipHighlightToCard(range, { startOffset: 13, endOffset: 18 })).toBeNull();
  });

  it('preserves the selected text and exact intersected slices across card lengths', () => {
    fc.assert(fc.property(
      fc.array(fc.constantFrom('Друге речення. ', 'Another sentence! ', 'слово ', 'word ', '\n', '🙂 '), { minLength: 2, maxLength: 70 }),
      fc.nat(), fc.nat(),
      (parts, a, b) => {
        const text = normalizeText(parts.join(''));
        const start = Math.min(a % (text.length + 1), b % (text.length + 1));
        const end = Math.max(a % (text.length + 1), b % (text.length + 1));
        const range = makeHighlight(text, start, end);
        if (!range) return;
        const expected = text.slice(range.start, range.end);
        for (const lengthPreset of ['short', 'medium', 'long'] as const) {
          const cards = splitTextIntoCards(text, { lengthPreset });
          expect(highlightText(text, range)).toBe(expected);
          for (const card of cards) {
            const clip = clipHighlightToCard(range, card);
            if (!clip) continue;
            expect(card.text.slice(clip.start, clip.end)).toBe(
              text.slice(Math.max(range.start, card.startOffset), Math.min(range.end, card.endOffset))
            );
          }
        }
      }
    ), { seed: 3800, numRuns: 300 });
  });
});

it('canonicalizes malformed and duplicate storage inputs without merging distinct overlapping quotes', () => {
  expect(sanitizeHighlights('one two three', [
    null, 42, {}, { start: '0', end: 3 }, { start: 4, end: 7 },
    { start: 0, end: 7 }, { start: 0, end: 4 }, { start: 0, end: 3 },
    { start: 0, end: 500 }
  ])).toEqual([{ start: 0, end: 3 }, { start: 0, end: 7 }, { start: 4, end: 7 }]);
  expect(sanitizeHighlights('abc', { start: 0, end: 3 })).toBeUndefined();
  expect(sanitizeHighlights('abc', [null, { start: 1, end: 1 }])).toBeUndefined();
});

describe('drawing saved highlights', () => {
  it('clips and unions overlaps and adjacent ranges without modifying storage', () => {
    const ranges = [{ start: 8, end: 12 }, { start: 3, end: 6 }, { start: 5, end: 9 }, { start: 13, end: 14 }];
    const copy = structuredClone(ranges);
    const card = { index: 1, text: 'abcdefghij', startOffset: 4, endOffset: 14 };
    expect(projectHighlights(ranges, card)).toEqual([{ start: 0, end: 8 }, { start: 9, end: 10 }]);
    expect(ranges).toEqual(copy);
  });

  it('splits exactly at intersecting boundaries and preserves whitespace and Unicode', () => {
    expect(highlightPieces('x😀 yz', 4, [{ start: 5, end: 7 }, { start: 8, end: 11 }])).toEqual([
      { text: 'x', marked: false }, { text: '😀', marked: true },
      { text: ' ', marked: false }, { text: 'yz', marked: true }
    ]);
  });

  it('never invents or loses characters, including overlaps after re-splitting', () => {
    fc.assert(fc.property(
      fc.array(fc.constantFrom('Так. ', 'One more sentence. ', '😀 ', 'слово ', '\n'), { minLength: 6, maxLength: 70 }),
      fc.array(fc.tuple(fc.nat(), fc.nat()), { minLength: 1, maxLength: 12 }),
      (parts, raw) => {
        const text = normalizeText(parts.join(''));
        const ranges = raw.flatMap(([a, b]) => {
          const x = a % (text.length + 1), y = b % (text.length + 1);
          const r = makeHighlight(text, Math.min(x, y), Math.max(x, y));
          return r ? [r] : [];
        });
        for (const preset of ['short', 'medium', 'long'] as const) {
          for (const card of splitTextIntoCards(text, { lengthPreset: preset })) {
            const pieces = highlightPieces(card.text, 0, projectHighlights(ranges, card));
            expect(pieces.map((p) => p.text).join('')).toBe(card.text);
            const marked = pieces.flatMap((p) => Array(p.text.length).fill(p.marked));
            expect(marked).toEqual(Array.from({ length: card.text.length }, (_, i) =>
              ranges.some((r) => r.start <= card.startOffset + i && card.startOffset + i < r.end)));
          }
        }
      }
    ), { seed: 3801, numRuns: 200 });
  });
});
