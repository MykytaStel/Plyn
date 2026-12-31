import 'fake-indexeddb/auto';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlynError } from '../../core/errors';
import type { UserProgressStats } from '../../core/models/types';
import fixture027 from '../../../spec/backups/v2-0.27.json';
import fixture026 from '../../../spec/backups/v2-0.26.json';
import { importLibraryBackup, validateBackupPayload } from './backup';
import { db, getProgressStats } from './db';

describe('backup validation', () => {
  it('accepts valid schemaVersion 1 backup payload', () => {
    const payload = validateBackupPayload({
      schemaVersion: 1,
      exportedAt: 12345,
      documents: [
        {
          id: 'doc-1',
          schemaVersion: 1,
          title: 'Тест',
          text: 'Привіт світ',
          charOffset: 0,
          currentIndex: 0,
          totalCards: 1,
          bookmarkOffsets: [],
          createdAt: 100,
          updatedAt: 200
        }
      ],
      stats: null
    });

    expect(payload.documents).toHaveLength(1);
    expect(payload.documents[0].title).toBe('Тест');
  });

  it('keeps a table of contents that fits the text and drops one that does not (0.23)', () => {
    const doc = (id: string, chapters: unknown) => ({
      id,
      schemaVersion: 1,
      title: id,
      text: 'One\n\nTwo',
      charOffset: 0,
      currentIndex: 0,
      totalCards: 1,
      bookmarkOffsets: [],
      chapters,
      createdAt: 1,
      updatedAt: 1
    });
    const payload = validateBackupPayload({
      schemaVersion: 2,
      documents: [
        doc('fits', [
          { title: 'One', offset: 0, level: 0 },
          { title: 'Two', offset: 5, level: 0 }
        ]),
        doc('broken', [{ title: 'Two', offset: 99, level: 0 }, 'x'])
      ],
      stats: null
    });
    expect(payload.documents[0].chapters).toHaveLength(2);
    expect('chapters' in payload.documents[1]).toBe(false);
  });

  it('rejects invalid backup objects', () => {
    expect(() => validateBackupPayload({ foo: 'bar' })).toThrow(PlynError);
    try {
      validateBackupPayload({ foo: 'bar' });
    } catch (err) {
      expect((err as PlynError).code).toBe('backup_unsupported');
    }
    try {
      validateBackupPayload(null);
    } catch (err) {
      expect((err as PlynError).code).toBe('backup_invalid');
    }
  });
});

describe('backup validation (property)', () => {
  it('backup validation returns a valid payload or throws PlynError, nothing else', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.anything(),
          fc.record({ schemaVersion: fc.constant(1), documents: fc.array(fc.anything()) }),
          fc.record({
            schemaVersion: fc.constantFrom(2, 3),
            documents: fc.array(fc.anything()),
            thoughts: fc.oneof(fc.anything(), fc.array(fc.anything())),
            settings: fc.anything()
          })
        ),
        (raw) => {
        try {
          const payload = validateBackupPayload(raw);
          expect(payload.schemaVersion).toBe(3);
          for (const doc of payload.documents) {
            expect(typeof doc.id).toBe('string');
            expect(typeof doc.text).toBe('string');
          }
          for (const note of payload.thoughts) {
            expect(typeof note.id).toBe('string');
            expect(typeof note.text).toBe('string');
          }
          if (payload.settings) expect(['dark', 'paper', 'gray', 'mint']).toContain(payload.settings.theme);
        } catch (err) {
          expect(err).toBeInstanceOf(PlynError);
        }
        }
      ),
      { seed: 1900, numRuns: 300 }
    );
  });
});

describe('backup reading pace (0.27)', () => {
  let store: Map<string, string>;
  beforeEach(async () => {
    await db.delete();
    await db.open();
    store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k)
      }
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function seedPace(pace: { wordsPerMinute: number; samples: number }) {
    const current = await getProgressStats();
    await db.stats.put({ ...current, readingPace: pace });
  }

  function withPace(pace: { wordsPerMinute: number; samples: number }) {
    return {
      ...structuredClone(fixture027),
      stats: { ...(fixture027.stats as unknown as UserProgressStats), readingPace: pace }
    };
  }

  it('keeps a valid lastReadAt and drops a broken one (0.35.1)', () => {
    const base = {
      id: 'd',
      schemaVersion: 1,
      title: 'T',
      text: 'abc',
      charOffset: 0,
      currentIndex: 0,
      totalCards: 1,
      bookmarkOffsets: [],
      createdAt: 1,
      updatedAt: 9
    };
    const payload = validateBackupPayload({
      schemaVersion: 2,
      exportedAt: 1,
      stats: null,
      documents: [
        { ...base, id: 'ok', lastReadAt: 5 },
        { ...base, id: 'text', lastReadAt: 'yesterday' },
        { ...base, id: 'nan', lastReadAt: Number.NaN }
      ]
    });
    const byId = Object.fromEntries(payload.documents.map((d) => [d.id, d]));
    expect(byId.ok.lastReadAt).toBe(5);
    expect('lastReadAt' in byId.text).toBe(false);
    expect('lastReadAt' in byId.nan).toBe(false);
  });

  it('imports v2-0.27 fixture', async () => {
    const result = await importLibraryBackup(structuredClone(fixture027));
    expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 210, samples: 40 });
    expect(result.appliedSettings?.syllableHints).toBe(true);
    expect(result.appliedSettings?.showTimeLeft).toBe(false);
  });

  it('keeps the pace with more samples', async () => {
    await seedPace({ wordsPerMinute: 150, samples: 60 });
    await importLibraryBackup(withPace({ wordsPerMinute: 210, samples: 40 }));
    expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 150, samples: 60 });

    await seedPace({ wordsPerMinute: 210, samples: 40 });
    await importLibraryBackup(withPace({ wordsPerMinute: 150, samples: 60 }));
    expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 150, samples: 60 });
  });

  it('the 0.26 fixture (no stats) leaves local pace untouched', async () => {
    await seedPace({ wordsPerMinute: 180, samples: 12 });
    expect(fixture026.stats).toBeNull();
    await importLibraryBackup(structuredClone(fixture026));
    expect((await getProgressStats()).readingPace).toEqual({ wordsPerMinute: 180, samples: 12 });
  });

  it('0.26-shaped stats (no readingPace key) leave local pace untouched', async () => {
    await seedPace({ wordsPerMinute: 180, samples: 12 });
    // Stats as 0.26 wrote them: every field but the pace, which arrived in 0.27.
    const stats026: UserProgressStats = structuredClone(fixture027.stats as unknown as UserProgressStats);
    delete stats026.readingPace;
    expect('readingPace' in stats026).toBe(false);
    await importLibraryBackup({ ...structuredClone(fixture026), stats: stats026 });
    const local = await getProgressStats();
    expect(local.readingPace).toEqual({ wordsPerMinute: 180, samples: 12 });
    expect(local.totalCardsRead).toBeGreaterThanOrEqual(stats026.totalCardsRead);
  });
});

it('validates v3 highlights, rejects split surrogate pairs, and retains thoughts and settings', () => {
  const doc = { id: 'example', text: 'a 😀 b', highlights: [
    { start: 1, end: 5 }, { start: 2, end: 4 }, { start: 3, end: 4 },
    { start: 2, end: 999 }, null, { start: '2', end: 4 }
  ] };
  const payload = validateBackupPayload({
    schemaVersion: 3, documents: [doc], stats: null,
    thoughts: [{ id: 't', text: 'Note', createdAt: 1 }], settings: { fontSize: 22 }
  });
  expect(payload.schemaVersion).toBe(3);
  expect(payload.documents[0].highlights).toEqual([{ start: 2, end: 4 }]);
  expect(payload.thoughts).toHaveLength(1);
  expect(payload.settings?.fontSize).toBe(22);
  for (const version of [1, 2]) {
    expect(validateBackupPayload({ schemaVersion: version, documents: [doc] }).documents[0]).not.toHaveProperty('highlights');
  }
});

describe('0.42 optional source date metadata',()=>{
  it('preserves explicit valid dates in existing backup shape and drops invalid dates',()=>{
    const doc=(id:string,publishedAt:unknown)=>({id,title:id,text:'Content',schemaVersion:1,charOffset:0,currentIndex:0,totalCards:1,bookmarkOffsets:[],createdAt:1,updatedAt:1,publishedAt});
    const result=validateBackupPayload({schemaVersion:3,documents:[doc('valid','2026-12-01'),doc('invalid','2026-02-31'),doc('object',{x:1})],stats:null});
    expect(result.documents[0]).toHaveProperty('publishedAt','2026-12-01');
    expect(result.documents[1]).not.toHaveProperty('publishedAt');expect(result.documents[2]).not.toHaveProperty('publishedAt');
  });
});

it('restores original v3 article fixture and retains publication metadata without storing a URL',async()=>{
  const fixture=(await import('../../../spec/backups/v3-0.42-article.json')).default;
  const {exportLibraryBackup}=await import('./backup');
  await importLibraryBackup(fixture);
  const restored=(await exportLibraryBackup()).documents.find(d=>d.id==='plyn-article-fixture');
  expect(restored).toMatchObject({author:'Ada Example',publishedAt:'2026-12-01T10:00:00Z'});
  expect(restored).not.toHaveProperty('sourceUrl');
});
