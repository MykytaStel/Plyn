import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, getProgressStats } from '../services/storage/db';
import { useReaderStore } from './useReaderStore';

/**
 * 0.30: the reading session as the reader lives it: moving through cards,
 * the micro-goal, re-splitting, bookmarks, the focus timer and the stats that
 * unlock achievements. Progress is a character offset (invariant 1).
 */

const TEXT = Array.from({ length: 12 }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lets the fire-and-forget stats writes of setCurrentIndex finish. */
const settle = () => wait(30);

const state = () => useReaderStore.getState();

beforeEach(async () => {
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
    timerMinutes: 0,
    timerEndsAt: 0,
    microGoalTarget: null,
    microGoalCount: 0,
    microGoalCompleted: false
  });
});

afterEach(async () => {
  await state().closeReader();
  vi.unstubAllGlobals();
});

describe('moving through cards', () => {
  it('clamps to the first and last card and keeps the offset in step', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const { cards } = state();

    state().setCurrentIndex(999, false);
    expect(state().currentIndex).toBe(cards.length - 1);
    expect(state().activeDoc?.charOffset).toBe(cards.at(-1)!.startOffset);

    state().setCurrentIndex(-5, false);
    expect(state().currentIndex).toBe(0);
    expect(state().activeDoc?.charOffset).toBe(0);
  });

  it('counts a card once per session, and anchor cards apart', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(1, true);
    state().setCurrentIndex(2, false);
    state().setCurrentIndex(1, true); // back: already seen
    await settle();

    const stats = await getProgressStats();
    expect(stats.totalCardsRead).toBe(2);
    expect(stats.anchorCardsRead).toBe(1);
  });

  it('does nothing without an open text', () => {
    state().setCurrentIndex(3, false);
    expect(state().activeDoc).toBeNull();
    expect(state().currentIndex).toBe(0);
  });

  it('writes the place to IndexedDB after the pause', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(3, false);
    await wait(400);
    const stored = await db.documents.get(state().activeDoc!.id);
    expect(stored?.charOffset).toBe(state().cards[3].startOffset);
  });

  it('closing writes the place at once', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const id = state().activeDoc!.id;
    state().setCurrentIndex(4, false);
    const offset = state().cards[4].startOffset;
    await state().closeReader();
    expect((await db.documents.get(id))?.charOffset).toBe(offset);
    expect(state().activeDoc).toBeNull();
    expect(state().cards).toEqual([]);
  });
});

describe('micro-goal', () => {
  it('counts new cards toward the goal and completes it once', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const id = state().activeDoc!.id;
    await state().closeReader();
    const row = (await db.documents.get(id))!;

    await state().openDocument(row, 'short', 3);
    expect(state().microGoalCount).toBe(1);

    state().setCurrentIndex(1, false);
    expect(state().microGoalCompleted).toBe(false);
    state().setCurrentIndex(1, false); // same card: no progress
    expect(state().microGoalCount).toBe(2);
    state().setCurrentIndex(2, false);
    expect(state().microGoalCount).toBe(3);
    expect(state().microGoalCompleted).toBe(true);

    state().setCurrentIndex(3, false);
    expect(state().microGoalCount).toBe(3);
  });

  it('is off without a target', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(1, false);
    expect(state().microGoalCount).toBe(0);
    expect(state().microGoalCompleted).toBe(false);
  });
});

describe('openDocument', () => {
  it('ignores a library row whose text is gone', async () => {
    await state().openDocument(
      { id: 'missing', title: 'x', charOffset: 0, bookmarkOffsets: [] } as never,
      'short'
    );
    expect(state().activeDoc).toBeNull();
  });

  it('opens at the card that holds the saved offset', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const id = state().activeDoc!.id;
    const target = state().cards[5];
    await state().closeReader();
    // Mid-card, as after a re-split with another card length.
    await db.documents.update(id, { charOffset: target.startOffset + 2 });

    await state().openDocument((await db.documents.get(id))!, 'short');
    expect(state().cards[state().currentIndex]).toEqual(target);
  });
});

describe('recalculateCards', () => {
  it('keeps the place when the card length changes', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(7, false);
    const offset = state().activeDoc!.charOffset;

    const idx = await state().recalculateCards('long');
    const card = state().cards[idx];
    expect(card.startOffset).toBeLessThanOrEqual(offset);
    expect(card.endOffset).toBeGreaterThan(offset);
    expect(state().activeDoc?.totalCards).toBe(state().cards.length);
  });

  it('returns 0 without an open text', async () => {
    expect(await state().recalculateCards('long')).toBe(0);
  });

  it('leaves a text that was closed while it split', async () => {
    await state().startNewDocument('', TEXT, 'short');
    const pending = state().recalculateCards('long');
    useReaderStore.setState({ activeDoc: null });
    expect(await pending).toBe(state().currentIndex);
    expect(state().activeDoc).toBeNull();
  });
});

describe('bookmarks', () => {
  it('a second tap on the same card removes the bookmark and its note', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(2, false);
    const offset = state().cards[2].startOffset;

    expect(await state().toggleBookmarkAtCurrent()).toBe(true);
    await state().setBookmarkNote(offset, '  remember this  ');
    expect(state().activeDoc?.bookmarkNotes).toEqual({ [String(offset)]: 'remember this' });

    expect(await state().toggleBookmarkAtCurrent()).toBe(false);
    expect(state().activeDoc?.bookmarkOffsets).toEqual([]);
    expect(state().activeDoc?.bookmarkNotes).toEqual({});
    expect((await getProgressStats()).totalBookmarksCreated).toBe(1);
  });

  it('keeps bookmarks sorted by place', async () => {
    await state().startNewDocument('', TEXT, 'short');
    state().setCurrentIndex(5, false);
    await state().toggleBookmarkAtCurrent();
    state().setCurrentIndex(1, false);
    await state().toggleBookmarkAtCurrent();
    const { cards } = state();
    expect(state().activeDoc?.bookmarkOffsets).toEqual([cards[1].startOffset, cards[5].startOffset]);
  });

  it('an empty note removes the note', async () => {
    await state().startNewDocument('', TEXT, 'short');
    await state().toggleBookmarkAtCurrent();
    await state().setBookmarkNote(0, 'note');
    await state().setBookmarkNote(0, '   ');
    expect(state().activeDoc?.bookmarkNotes).toEqual({});
  });

  it('does nothing without an open text', async () => {
    expect(await state().toggleBookmarkAtCurrent()).toBe(false);
    await state().setBookmarkNote(0, 'note');
    expect(state().activeDoc).toBeNull();
  });
});

describe('finishing, timer and achievements', () => {
  it('a text counts as finished once, however often the end is reached', async () => {
    await state().startNewDocument('', TEXT, 'short');
    await state().markDocumentCompleted();
    await state().markDocumentCompleted();
    expect(state().activeDoc?.completedOnce).toBe(true);
    expect((await getProgressStats()).totalDocsCompleted).toBe(1);
    // The first finished text unlocks an achievement.
    expect(state().recentUnlocks.length).toBeGreaterThan(0);
  });

  it('the focus timer starts, clears and completes', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    state().setFocusTimer(15);
    expect(state().timerMinutes).toBe(15);
    expect(state().timerEndsAt).toBe(1_000_000 + 15 * 60_000);
    vi.restoreAllMocks();

    state().setFocusTimer(0);
    expect(state().timerEndsAt).toBe(0);

    state().setFocusTimer(5);
    state().clearFocusTimer();
    expect(state().timerMinutes).toBe(0);

    state().setFocusTimer(5);
    await state().completeFocusTimer();
    expect(state().timerMinutes).toBe(0);
    expect((await getProgressStats()).timerSessionsCompleted).toBe(1);
  });

  it('listening and zen mode are counted', async () => {
    await state().recordTtsListened();
    await state().recordZenModeUsed();
    const stats = await getProgressStats();
    expect(stats.ttsCardsListened).toBe(1);
    expect(stats.zenModeUsed).toBe(1);
  });

  it('unlock toasts are shown one at a time', () => {
    useReaderStore.setState({
      recentUnlocks: [{ id: 'a' }, { id: 'b' }] as never
    });
    state().shiftRecentUnlock();
    expect(state().recentUnlocks).toEqual([{ id: 'b' }]);
  });
});
