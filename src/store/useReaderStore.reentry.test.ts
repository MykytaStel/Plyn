import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, renameDocument } from '../services/storage/db';
import { useReaderStore } from './useReaderStore';

/**
 * 0.35: opening a text after a long pause shows what came just before the
 * saved place. The line is transient: never stored, and it never moves the
 * place (invariant 1).
 */

const TEXT = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
const HOUR = 60 * 60 * 1000;
const START = Date.UTC(2026, 10, 29, 20);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const state = () => useReaderStore.getState();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  await db.delete();
  await db.open();
  const store = new Map<string, string>();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k)
  });
  useReaderStore.setState({
    activeDoc: null,
    cards: [],
    currentIndex: 0,
    recentUnlocks: [],
    microGoalTarget: null,
    microGoalCount: 0,
    microGoalCompleted: false,
    reentry: null
  });
});

afterEach(async () => {
  await state().closeReader();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Reads to card `index`, leaves, waits `hours`, opens the text again. */
async function comeBackAfter(hours: number, index = 3) {
  await state().startNewDocument('', TEXT, 'short');
  state().setCurrentIndex(index, false);
  const id = state().activeDoc!.id;
  await state().closeReader();
  vi.setSystemTime(START + hours * HOUR);
  const meta = (await db.documents.get(id))!;
  await state().openDocument(meta, 'short');
  return meta;
}

describe('re-entry after a pause', () => {
  it('holds the sentence before the saved place after 9 hours', async () => {
    const meta = await comeBackAfter(9);
    const { reentry, cards, currentIndex } = state();
    expect(reentry?.offset).toBe(meta.charOffset);
    expect(cards[currentIndex].startOffset).toBe(meta.charOffset);
    const prev = cards[currentIndex - 1].text.trim();
    expect(prev.endsWith(reentry!.sentence)).toBe(true);
  });

  it('a rename in the library does not reset the pause (0.35.1)', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(3, false);
    const id = state().activeDoc!.id;
    await state().closeReader();
    vi.setSystemTime(START + 9 * HOUR);
    await renameDocument(id, 'A new name');
    await state().openDocument((await db.documents.get(id))!, 'short');
    expect(state().reentry).not.toBeNull();
  });

  it('a place between two cards still shows on the card it opens (0.35.1)', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const { cards } = state();
    const gap = cards[3].startOffset - 1; // the space between cards 2 and 3
    expect(cards.some((c) => gap >= c.startOffset && gap < c.endOffset)).toBe(false);
    const id = state().activeDoc!.id;
    await state().closeReader();
    await db.documents.update(id, { charOffset: gap, lastReadAt: START, updatedAt: START });
    vi.setSystemTime(START + 9 * HOUR);
    await state().openDocument((await db.documents.get(id))!, 'short');
    const { reentry, currentIndex } = state();
    const open = state().cards[currentIndex];
    expect(reentry).not.toBeNull();
    expect(reentry!.offset >= open.startOffset && reentry!.offset < open.endOffset).toBe(true);
  });

  it('is off after 2 hours', async () => {
    await comeBackAfter(2);
    expect(state().reentry).toBeNull();
  });

  it('does not move the stored place', async () => {
    const meta = await comeBackAfter(9);
    await wait(400);
    expect((await db.documents.get(meta.id))!.charOffset).toBe(meta.charOffset);
    expect(state().activeDoc!.charOffset).toBe(meta.charOffset);
  });

  it('goes away on a move to another card, not on the same card', async () => {
    await comeBackAfter(9);
    const here = state().currentIndex;
    state().setCurrentIndex(here, false);
    expect(state().reentry).not.toBeNull();
    state().setCurrentIndex(here + 1, false);
    expect(state().reentry).toBeNull();
  });

  it('goes away when cleared (read-aloud starts)', async () => {
    await comeBackAfter(9);
    state().clearReentry();
    expect(state().reentry).toBeNull();
  });

  it('re-split keeps re-entry', async () => {
    await comeBackAfter(9);
    const before = state().reentry;
    await state().recalculateCards('long');
    expect(state().reentry).toEqual(before);
  });

  it('is off for a new text', async () => {
    await comeBackAfter(9);
    await state().startNewDocument('', 'A different text. With two sentences.', 'short');
    expect(state().reentry).toBeNull();
  });

  it('is off for a finished text resting on its last card', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(999, false);
    await state().markDocumentCompleted();
    const id = state().activeDoc!.id;
    await state().closeReader();
    vi.setSystemTime(START + 24 * HOUR);
    await state().openDocument((await db.documents.get(id))!, 'short');
    expect(state().reentry).toBeNull();
  });

  it('is cleared when the reader closes', async () => {
    await comeBackAfter(9);
    await state().closeReader();
    expect(state().reentry).toBeNull();
  });
});
