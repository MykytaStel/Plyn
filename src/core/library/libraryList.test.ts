import { describe, expect, it } from 'vitest';
import type { DocumentMeta } from '../models/types';
import {
  documentProgress,
  groupFinishedDocuments,
  sortDocuments
} from './libraryList';

function meta(
  id: string,
  overrides: Partial<DocumentMeta> = {}
): DocumentMeta {
  return {
    id,
    schemaVersion: 1,
    title: `Text ${id}`,
    charOffset: 0,
    textLength: 100,
    wordCount: 20,
    textHash: `h_${id}`,
    currentIndex: 0,
    totalCards: 4,
    bookmarkOffsets: [],
    createdAt: 0,
    updatedAt: Number(id) || 0,
    ...overrides
  };
}

describe('documentProgress', () => {
  it('computes ratio from charOffset and textLength clamped to [0, 1]', () => {
    expect(documentProgress(meta('1', { charOffset: 50, textLength: 200 }))).toBe(0.25);
    expect(documentProgress(meta('2', { charOffset: 300, textLength: 200 }))).toBe(1);
    expect(documentProgress(meta('3', { charOffset: -10, textLength: 200 }))).toBe(0);
    expect(documentProgress(meta('4', { charOffset: 10, textLength: 0 }))).toBe(0);
  });

  it('returns 1 when completedOnce and on the last card', () => {
    expect(
      documentProgress(
        meta('1', {
          charOffset: 80,
          textLength: 100,
          currentIndex: 3,
          totalCards: 4,
          completedOnce: true
        })
      )
    ).toBe(1);
  });
});

describe('sortDocuments', () => {
  const a = meta('1', { title: 'Бета', updatedAt: 100, charOffset: 20, textLength: 100 });
  const b = meta('2', { title: 'Альфа', updatedAt: 300, charOffset: 80, textLength: 100 });
  const c = meta('3', { title: 'Гамма', updatedAt: 200, charOffset: 50, textLength: 100 });

  it('sorts by recent (updatedAt descending)', () => {
    expect(sortDocuments([a, b, c], 'recent', 'uk').map((d) => d.id)).toEqual(['2', '3', '1']);
  });

  it('sorts by title using locale collator', () => {
    expect(sortDocuments([a, b, c], 'title', 'uk').map((d) => d.id)).toEqual(['2', '1', '3']);
  });

  it('sorts by progress descending with updatedAt tie-breaker', () => {
    const tie = meta('4', { title: 'Дельта', updatedAt: 250, charOffset: 50, textLength: 100 });
    expect(sortDocuments([a, b, c, tie], 'progress', 'uk').map((d) => d.id)).toEqual([
      '2',
      '4',
      '3',
      '1'
    ]);
  });

  it('does not mutate the input array', () => {
    const input = [a, b, c];
    sortDocuments(input, 'title', 'uk');
    expect(input.map((d) => d.id)).toEqual(['1', '2', '3']);
  });
});

describe('groupFinishedDocuments', () => {
  const active1 = meta('1', { completedOnce: false });
  const done1 = meta('2', { completedOnce: true });
  const active2 = meta('3', { completedOnce: false });

  it('splits finished texts into finished group in all filter without query', () => {
    const grouped = groupFinishedDocuments([active1, done1, active2], {
      filter: 'all',
      hasQuery: false
    });
    expect(grouped.active.map((d) => d.id)).toEqual(['1', '3']);
    expect(grouped.finished.map((d) => d.id)).toEqual(['2']);
  });

  it('keeps a flat list when searching', () => {
    const grouped = groupFinishedDocuments([active1, done1], {
      filter: 'all',
      hasQuery: true
    });
    expect(grouped.active.map((d) => d.id)).toEqual(['1', '2']);
    expect(grouped.finished).toEqual([]);
  });

  it('keeps a flat list on non-all filters', () => {
    const grouped = groupFinishedDocuments([done1], {
      filter: 'completed',
      hasQuery: false
    });
    expect(grouped.active.map((d) => d.id)).toEqual(['2']);
    expect(grouped.finished).toEqual([]);
  });

  it('keeps a flat list when every text in all is finished', () => {
    const grouped = groupFinishedDocuments([done1], {
      filter: 'all',
      hasQuery: false
    });
    expect(grouped.active.map((d) => d.id)).toEqual(['2']);
    expect(grouped.finished).toEqual([]);
  });
});
