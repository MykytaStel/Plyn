import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Found by CUJ-11 on the iPhone project (0.29): a bookmark set just before the
 * progress debounce fired was overwritten in IndexedDB by the debounced write,
 * and a swipe made while a bookmark was saving was undone. Slow writes (a
 * slower phone) widen both windows; here every write takes 100 ms.
 */

const slow = vi.hoisted(() => ({ ms: 0 }));
vi.mock('../services/storage/db', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/storage/db')>();
  return {
    ...real,
    updateDocument: async (doc: Parameters<typeof real.updateDocument>[0]) => {
      if (slow.ms) await new Promise((r) => setTimeout(r, slow.ms));
      return real.updateDocument(doc);
    }
  };
});

const { db } = await import('../services/storage/db');
const { useReaderStore } = await import('./useReaderStore');

const TEXT = Array.from({ length: 12 }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const state = () => useReaderStore.getState();

beforeEach(async () => {
  slow.ms = 0;
  await db.delete();
  await db.open();
  const store = new Map<string, string>();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k)
  });
  useReaderStore.setState({ activeDoc: null, cards: [], currentIndex: 0 });
  await state().startNewDocument('', TEXT, 'short');
  slow.ms = 100;
});

afterEach(async () => {
  slow.ms = 0;
  await state().closeReader();
  vi.unstubAllGlobals();
});

describe('slow writes', () => {
  it('a bookmark set just before the progress write fires stays in IndexedDB', async () => {
    state().setCurrentIndex(2, false);
    await wait(240); // the debounced write (250 ms) fires while the bookmark saves
    await state().toggleBookmarkAtCurrent();
    await wait(400);

    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.bookmarkOffsets).toEqual([state().cards[2].startOffset]);
  });

  it('a note saved just before the progress write fires stays in IndexedDB', async () => {
    await state().toggleBookmarkAtCurrent();
    state().setCurrentIndex(1, false);
    await wait(240);
    await state().setBookmarkNote(0, 'keep me');
    await wait(400);

    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.bookmarkNotes).toEqual({ '0': 'keep me' });
  });

  it('a swipe made while a bookmark saves is not undone', async () => {
    const saving = state().toggleBookmarkAtCurrent();
    state().setCurrentIndex(3, false);
    await saving;

    const card = state().cards[3];
    expect(state().currentIndex).toBe(3);
    expect(state().activeDoc?.charOffset).toBe(card.startOffset);
    await wait(500);
    expect((await db.documents.get(state().activeDoc!.id))?.charOffset).toBe(card.startOffset);
  });

  it('finishing a text while swiping keeps the place', async () => {
    const finishing = state().markDocumentCompleted();
    state().setCurrentIndex(4, false);
    await finishing;
    expect(state().activeDoc?.charOffset).toBe(state().cards[4].startOffset);
    expect(state().activeDoc?.completedOnce).toBe(true);
  });

  it('keeps a highlight added just before a debounced progress write', async () => {
    state().setCurrentIndex(2, false);
    await wait(240);
    expect(await state().addHighlight(0, 8)).toBe(true);
    await wait(400);

    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.highlights).toEqual([{ start: 0, end: 8 }]);
    expect(stored?.charOffset).toBe(state().cards[2].startOffset);
  });

  it('keeps a removal and a swipe during slow saves', async () => {
    await state().addHighlight(0, 8);
    await state().addHighlight(0, 15);
    const removing = state().removeHighlight({ start: 0, end: 8 });
    state().setCurrentIndex(3, false);
    expect(await removing).toBe(true);
    await wait(500);
    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.highlights).toEqual([{ start: 0, end: 15 }]);
    expect(stored?.charOffset).toBe(state().cards[3].startOffset);
  });

  it('keeps concurrent additions while re-splitting and preserves notes', async () => {
    await state().toggleBookmarkAtCurrent();
    await state().setBookmarkNote(0, 'keep me');
    const first = state().addHighlight(0, 8);
    const next = state().addHighlight(0, 15);
    await state().recalculateCards('long');
    expect(await Promise.all([first, next])).toEqual([true, true]);
    await wait(500);
    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.highlights).toEqual([{ start: 0, end: 8 }, { start: 0, end: 15 }]);
    expect(stored?.bookmarkNotes).toEqual({ '0': 'keep me' });
  });

});
