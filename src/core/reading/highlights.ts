import type { HighlightRange, ReadingCard } from '../models/types';

export type { HighlightRange } from '../models/types';

function splitsSurrogatePair(text: string, offset: number): boolean {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}

/** Build a valid non-empty range from a selection of the normalized text. */
export function makeHighlight(text: string, start: number, end: number): HighlightRange | null {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > text.length || start >= end) return null;
  if (splitsSurrogatePair(text, start) || splitsSurrogatePair(text, end)) return null;
  while (start < end && /\s/u.test(text[start])) start += 1;
  while (end > start && /\s/u.test(text[end - 1])) end -= 1;
  return start < end ? { start, end } : null;
}

/** Resolve a stored range against the original normalized document. */
export function highlightText(text: string, range: HighlightRange): string | null {
  const valid = makeHighlight(text, range.start, range.end);
  return valid ? text.slice(valid.start, valid.end) : null;
}

/** Project an absolute range onto a card for display; never change the stored range. */
export function clipHighlightToCard(range: HighlightRange, card: Pick<ReadingCard, 'startOffset' | 'endOffset'>): HighlightRange | null {
  if (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 0 || range.end <= range.start) return null;
  const start = Math.max(range.start, card.startOffset);
  const end = Math.min(range.end, card.endOffset);
  return start < end ? { start: start - card.startOffset, end: end - card.startOffset } : null;
}

/** Canonicalize untrusted stored ranges, preserving distinct overlapping passages. */
export function sanitizeHighlights(text: string, input: unknown): HighlightRange[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const unique = new Map<string, HighlightRange>();
  for (const candidate of input) {
    if (!candidate || typeof candidate !== 'object') continue;
    const { start, end } = candidate as Partial<HighlightRange>;
    if (typeof start !== 'number' || typeof end !== 'number') continue;
    const range = makeHighlight(text, start, end);
    if (range) unique.set(`${range.start}:${range.end}`, range);
  }
  const ranges = [...unique.values()].sort((a, b) => a.start - b.start || a.end - b.end);
  return ranges.length ? ranges : undefined;
}
