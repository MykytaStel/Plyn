import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROGRESS_STATS } from '../../core/achievements/achievements';
import { PlynError } from '../../core/errors';
import type { PlynDocument, UserProgressStats } from '../../core/models/types';
import { importLibraryBackup, validateBackupPayload } from './backup';
import { db, getProgressStats, putDocument } from './db';

/**
 * 0.30 (EXP-09): cases the first Stryker run showed were missing from the
 * backup tests: what validation rejects, and how every stat merges.
 */

beforeEach(async () => {
  await db.delete();
  await db.open();
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k)
    }
  });
});
afterEach(() => vi.unstubAllGlobals());

const stats = (patch: Partial<UserProgressStats>): UserProgressStats => ({
  ...DEFAULT_PROGRESS_STATS,
  ...patch
});

describe('validateBackupPayload (EXP-09)', () => {
  it.each([null, undefined, 'text', 5])('%s is not a backup', (raw) => {
    expect(() => validateBackupPayload(raw)).toThrow(new PlynError('backup_invalid'));
  });

  it.each([
    { schemaVersion: 4, documents: [] },
    { schemaVersion: 0, documents: [] },
    { schemaVersion: '2', documents: [] },
    { schemaVersion: 1 },
    { schemaVersion: 2, documents: {} }
  ])('an unknown version or no document list is unsupported: %o', (raw) => {
    expect(() => validateBackupPayload(raw)).toThrow(new PlynError('backup_unsupported'));
  });

  it('keeps only whole thoughts, and only from versions 2 and 3', () => {
    const thoughts = [
      { id: 'ok', text: 'Подзвонити', createdAt: 1 },
      { id: 2, text: 'id is a number', createdAt: 1 },
      { id: 'no-text', createdAt: 1 },
      { id: 'blank', text: '   ', createdAt: 1 },
      { id: 'no-date', text: 'x', createdAt: '1' },
      null
    ];
    expect(validateBackupPayload({ schemaVersion: 2, documents: [], thoughts }).thoughts.map((t) => t.id)).toEqual(['ok']);
    expect(validateBackupPayload({ schemaVersion: 3, documents: [], thoughts }).thoughts.map((t) => t.id)).toEqual(['ok']);
    expect(validateBackupPayload({ schemaVersion: 1, documents: [], thoughts }).thoughts).toEqual([]);
  });

  it('keeps the export time, or uses now when it is missing or not a number', () => {
    vi.useFakeTimers({ now: 5000 });
    try {
      expect(validateBackupPayload({ schemaVersion: 2, documents: [], exportedAt: 42 }).exportedAt).toBe(42);
      expect(validateBackupPayload({ schemaVersion: 2, documents: [] }).exportedAt).toBe(5000);
      expect(validateBackupPayload({ schemaVersion: 2, documents: [], exportedAt: '42' }).exportedAt).toBe(5000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads settings only from versions 2 and 3', () => {
    const settings = { fontSize: 22 };
    expect(validateBackupPayload({ schemaVersion: 1, documents: [], settings }).settings).toBeNull();
    expect(validateBackupPayload({ schemaVersion: 2, documents: [], settings }).settings).toMatchObject(settings);
    expect(validateBackupPayload({ schemaVersion: 3, documents: [], settings }).settings).toMatchObject(settings);
  });
});

describe('importLibraryBackup merge (EXP-09)', () => {
  it('a backup copy with the same updatedAt replaces the local one', async () => {
    const doc: PlynDocument = { schemaVersion: 1, id: 'd', title: 'D', text: 'One. Two.', createdAt: 1, updatedAt: 10, charOffset: 0, currentIndex: 0, totalCards: 1, bookmarkOffsets: [] };
    await putDocument(doc);
    const result = await importLibraryBackup({ schemaVersion: 1, documents: [{ ...doc, charOffset: 5 }], stats: null });
    expect(result.importedDocs).toBe(1);
    expect((await db.documents.get('d'))?.charOffset).toBe(5);
  });

  const COUNTERS = [
    'totalCardsRead',
    'totalDocsCompleted',
    'anchorCardsRead',
    'totalBookmarksCreated',
    'timerSessionsCompleted',
    'ttsCardsListened',
    'zenModeUsed'
  ] as const;

  it.each(COUNTERS)('%s takes the larger of the two, whichever side has it', async (key) => {
    await db.stats.put(stats({ [key]: 9 }));
    await importLibraryBackup({ schemaVersion: 1, documents: [], stats: stats({ [key]: 4 }) });
    expect((await getProgressStats())[key]).toBe(9);

    await importLibraryBackup({ schemaVersion: 1, documents: [], stats: stats({ [key]: 12 }) });
    expect((await getProgressStats())[key]).toBe(12);
  });

  it.each(COUNTERS)('%s missing from the backup keeps the local count', async (key) => {
    await db.stats.put(stats({ [key]: 3 }));
    const incoming: Partial<UserProgressStats> = stats({});
    delete incoming[key];
    await importLibraryBackup({ schemaVersion: 1, documents: [], stats: incoming });
    expect((await getProgressStats())[key]).toBe(3);
  });

  it.each(['ttsCardsListened', 'zenModeUsed'] as const)(
    '%s missing on this device (stats from before it existed) takes the backup count',
    async (key) => {
      const local: Partial<UserProgressStats> = stats({});
      delete local[key];
      await db.stats.put(local as UserProgressStats);
      await importLibraryBackup({ schemaVersion: 1, documents: [], stats: stats({ [key]: 7 }) });
      expect((await getProgressStats())[key]).toBe(7);
    }
  );

  it('achievements: the union of both, and the local unlock time wins', async () => {
    await db.stats.put(stats({ unlockedIds: ['first_step'], unlockedAt: { first_step: 100 } }));
    await importLibraryBackup({
      schemaVersion: 1,
      documents: [],
      stats: stats({ unlockedIds: ['first_step', 'zen_reader'], unlockedAt: { first_step: 50, zen_reader: 60 } })
    });
    const merged = await getProgressStats();
    expect(merged.unlockedIds).toEqual(['first_step', 'zen_reader']);
    expect(merged.unlockedAt).toEqual({ first_step: 100, zen_reader: 60 });
  });

  describe('reading pace', () => {
    const importPace = (readingPace: unknown) =>
      importLibraryBackup({ schemaVersion: 1, documents: [], stats: { ...stats({}), readingPace } });

    it('a device without a pace takes the backup pace', async () => {
      await importPace({ wordsPerMinute: 180, samples: 3 });
      expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 180, samples: 3 });
    });

    it.each([
      { wordsPerMinute: 0, samples: 3 },
      { wordsPerMinute: 180, samples: 0 },
      { wordsPerMinute: Number.NaN, samples: 3 },
      { wordsPerMinute: 180, samples: Number.POSITIVE_INFINITY }
    ])('ignores a pace that is not real: %o', async (pace) => {
      await importPace(pace);
      expect((await getProgressStats()).readingPace).toBeUndefined();
    });

    it('the pace with more samples wins; a tie keeps the local one', async () => {
      await db.stats.put(stats({ readingPace: { wordsPerMinute: 200, samples: 5 } }));
      await importPace({ wordsPerMinute: 300, samples: 5 });
      expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 200, samples: 5 });

      await importPace({ wordsPerMinute: 300, samples: 6 });
      expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 300, samples: 6 });
    });
  });
});
