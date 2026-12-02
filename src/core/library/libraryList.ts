import type { DocumentMeta } from '../models/types';

export type LibraryFilter = 'all' | 'active' | 'completed' | 'bookmarked';
export type LibrarySort = 'recent' | 'title' | 'progress';

export const LIBRARY_SORTS: readonly LibrarySort[] = ['recent', 'title', 'progress'];

/** Normalized reading progress in [0, 1] using only light DocumentMeta fields. */
export function documentProgress(doc: DocumentMeta): number {
  const total = Math.max(1, doc.totalCards || 1);
  if (doc.completedOnce && doc.currentIndex >= total - 1) return 1;
  if (doc.textLength <= 0) return 0;
  return Math.min(1, Math.max(0, doc.charOffset / doc.textLength));
}

export function sortDocuments(
  docs: readonly DocumentMeta[],
  sort: LibrarySort,
  locale: string
): DocumentMeta[] {
  const copy = [...docs];
  if (sort === 'title') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base' });
    return copy.sort((a, b) => collator.compare(a.title, b.title) || b.updatedAt - a.updatedAt);
  }
  if (sort === 'progress') {
    return copy.sort(
      (a, b) => documentProgress(b) - documentProgress(a) || b.updatedAt - a.updatedAt
    );
  }
  return copy.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * In the "All" tab without an active search query, moves finished texts into
 * a secondary group — unless every text is finished, so the list never opens empty.
 */
export function groupFinishedDocuments(
  docs: readonly DocumentMeta[],
  options: { filter: LibraryFilter; hasQuery: boolean }
): { active: DocumentMeta[]; finished: DocumentMeta[] } {
  if (options.filter !== 'all' || options.hasQuery) {
    return { active: [...docs], finished: [] };
  }
  const active: DocumentMeta[] = [];
  const finished: DocumentMeta[] = [];
  for (const doc of docs) {
    if (doc.completedOnce) {
      finished.push(doc);
    } else {
      active.push(doc);
    }
  }
  if (active.length === 0) {
    return { active: [...docs], finished: [] };
  }
  return { active, finished };
}
