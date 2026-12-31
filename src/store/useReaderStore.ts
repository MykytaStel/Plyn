import { create } from 'zustand';
import type {
  AchievementDefinition,
  CardLengthPreset,
  DocumentChapter,
  DocumentMeta,
  HighlightRange,
  PlynDocument,
  ReadingCard
} from '../core/models/types';
import { findCardIndexByOffset } from '../core/splitter/splitter';
import { reentrySentence } from '../core/reading/reentry';
import { makeHighlight, sanitizeHighlights } from '../core/reading/highlights';
import { splitCards } from '../services/splitter/splitCards';
import {
  createDocument,
  db,
  findDocumentByText,
  loadDocument,
  recordProgressDelta,
  updateDocument
} from '../services/storage/db';
import {
  clearProgressJournal,
  writeProgressJournal
} from '../services/storage/progressJournal';
import { stopSpeaking } from '../services/speech/tts';
import { currentI18n } from '../i18n';

interface ReaderState {
  activeDoc: PlynDocument | null;
  cards: ReadingCard[];
  currentIndex: number;
  timerMinutes: number;
  timerEndsAt: number;
  microGoalTarget: number | null;
  microGoalCount: number;
  microGoalCompleted: boolean;
  recentUnlocks: AchievementDefinition[];
  /** When this reading session began (ms); thoughts parked since then belong to it. */
  sessionStartedAt: number;
  /** Thoughts from a session left before the end, shown once in the library. */
  lastSessionThoughts: { count: number; since: number } | null;
  /**
   * What came just before the saved place, when the text opened after a long
   * pause (0.35). Transient: never saved, and gone after the first move.
   */
  reentry: { offset: number; sentence: string } | null;

  /** Opens a library entry; a light row gets its text loaded first (0.25). */
  openDocument: (
    doc: PlynDocument | DocumentMeta,
    lengthPreset: CardLengthPreset,
    microGoalTarget?: number | null
  ) => Promise<void>;
  startNewDocument: (
    title: string,
    text: string,
    lengthPreset: CardLengthPreset,
    book?: { author?: string; publishedAt?: string; chapters?: DocumentChapter[] }
  ) => Promise<void>;
  closeReader: (opts?: { early?: boolean }) => Promise<void>;
  consumeLastSessionThoughts: () => void;
  /** Drops the re-entry line (read-aloud started). */
  clearReentry: () => void;
  setCurrentIndex: (index: number, anchorMode: boolean) => void;
  markDocumentCompleted: () => Promise<void>;
  /** Re-splits the open text; resolves to the card that holds the place. */
  recalculateCards: (lengthPreset: CardLengthPreset) => Promise<number>;
  toggleBookmarkAtCurrent: () => Promise<boolean>;
  setBookmarkNote: (offset: number, note: string) => Promise<void>;
  /** Save an absolute text selection; false means no change. */
  addHighlight: (start: number, end: number) => Promise<boolean>;
  removeHighlight: (range: HighlightRange) => Promise<boolean>;
  setFocusTimer: (minutes: number) => void;
  completeFocusTimer: () => Promise<void>;
  recordTtsListened: () => Promise<void>;
  recordZenModeUsed: () => Promise<void>;
  clearFocusTimer: () => void;
  shiftRecentUnlock: () => void;
}

let persistTimeout: number | undefined;
const seenInSession = new Set<number>();

/**
 * The place is journaled synchronously at once (survives a reload or a closed
 * app), and written to IndexedDB after a short pause, so fast swiping through
 * a long book does not rewrite the whole document on every card.
 */
function schedulePersist(doc: PlynDocument): void {
  const at = Date.now();
  writeProgressJournal({
    id: doc.id,
    charOffset: doc.charOffset,
    currentIndex: doc.currentIndex,
    totalCards: doc.totalCards,
    at
  });
  window.clearTimeout(persistTimeout);
  persistTimeout = window.setTimeout(() => {
    // Write the document as it is now, not as it was at the swipe: a bookmark,
    // note or "completed" saved during the pause must not be overwritten.
    const latest = useReaderStore.getState().activeDoc;
    const toWrite = latest?.id === doc.id ? latest : doc;
    void updateDocument(toWrite).then(() => clearProgressJournal(doc.id, at));
  }, 250);
}

/**
 * Changes the open text (a bookmark, a note, "finished") at once in the store,
 * then saves it. Applied first, so the debounced progress write, which saves
 * the store's latest document, already carries the change; merged into the
 * latest document, so a swipe made while it saves is kept (0.29: both were
 * lost when writes were slow, found by CUJ-11 on iPhone).
 */
async function saveDocChange(patch: Partial<PlynDocument>): Promise<void> {
  const current = useReaderStore.getState().activeDoc;
  if (!current) return;
  const next: PlynDocument = { ...current, ...patch };
  useReaderStore.setState({ activeDoc: next });
  await updateDocument(next);
  // The save carried the place of its start; a newer place is written again.
  const latest = useReaderStore.getState().activeDoc;
  if (latest?.id === next.id && latest.charOffset !== next.charOffset) schedulePersist(latest);
}

export const useReaderStore = create<ReaderState>((set, get) => ({
  activeDoc: null,
  cards: [],
  currentIndex: 0,
  timerMinutes: 0,
  timerEndsAt: 0,
  microGoalTarget: null,
  microGoalCount: 0,
  microGoalCompleted: false,
  recentUnlocks: [],
  sessionStartedAt: 0,
  lastSessionThoughts: null,
  reentry: null,

  openDocument: async (entry, lengthPreset, microGoalTarget = null) => {
    const doc = 'text' in entry ? entry : await loadDocument(entry.id);
    if (!doc) return;
    const cards = await splitCards(doc.text, lengthPreset);
    if (cards.length === 0) return;

    seenInSession.clear();
    const startIdx = findCardIndexByOffset(cards, doc.charOffset);
    seenInSession.add(startIdx);

    // Read the pause from the row as it came in: opening saves progress,
    // which moves it to now. A rename moves updatedAt but not lastReadAt.
    const sentence = reentrySentence({
      text: doc.text,
      charOffset: doc.charOffset,
      lastReadAt: entry.lastReadAt ?? entry.updatedAt ?? 0,
      now: Date.now(),
      completed: !!doc.completedOnce && startIdx === cards.length - 1
    });
    // The line belongs to the card that opens. A place that falls between two
    // cards (the space after one) is anchored to that card's start, still an
    // offset, so a re-split keeps it on the card that holds the place.
    const opened = cards[startIdx];
    const anchor =
      doc.charOffset >= opened.startOffset && doc.charOffset < opened.endOffset
        ? doc.charOffset
        : opened.startOffset;
    const reentry = sentence ? { offset: anchor, sentence } : null;

    const syncedDoc: PlynDocument = {
      ...doc,
      currentIndex: startIdx,
      totalCards: cards.length
    };

    set({
      activeDoc: syncedDoc,
      sessionStartedAt: Date.now(),
      cards,
      currentIndex: startIdx,
      microGoalTarget,
      microGoalCount: microGoalTarget ? 1 : 0,
      microGoalCompleted: false,
      reentry
    });
  },

  startNewDocument: async (title, text, lengthPreset, book) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    // The same text again (the sample, a re-pasted article) opens the copy
    // already in the library, with its progress, instead of a duplicate.
    const existing = await findDocumentByText(trimmed);
    if (existing) {
      await get().openDocument(existing, lengthPreset);
      return;
    }

    const cards = await splitCards(trimmed, lengthPreset);
    if (cards.length === 0) return;

    const created = await createDocument({
      title,
      text: trimmed,
      totalCards: cards.length,
      fallbackTitle: currentI18n().m.common.untitled,
      author: book?.author,
      publishedAt: book?.publishedAt,
      chapters: book?.chapters
    });

    // A book with contents opens at its first chapter, past the title page
    // and imprint (0.25). Nothing is cut: the reader can scroll back.
    const startOffset = created.chapters?.[0]?.offset ?? 0;
    const startIdx = startOffset > 0 ? findCardIndexByOffset(cards, startOffset) : 0;
    const doc: PlynDocument =
      startIdx > 0
        ? await updateDocument({
            ...created,
            charOffset: cards[startIdx].startOffset,
            currentIndex: startIdx
          })
        : created;

    seenInSession.clear();
    seenInSession.add(startIdx);

    set({
      activeDoc: doc,
      sessionStartedAt: Date.now(),
      cards,
      currentIndex: startIdx,
      microGoalTarget: null,
      microGoalCount: 0,
      microGoalCompleted: false,
      reentry: null
    });
  },

  closeReader: async (opts) => {
    stopSpeaking();
    const { activeDoc, sessionStartedAt } = get();
    window.clearTimeout(persistTimeout);
    seenInSession.clear();
    if (activeDoc) {
      await updateDocument(activeDoc);
    }
    let lastSessionThoughts: ReaderState['lastSessionThoughts'] = null;
    if (opts?.early && activeDoc) {
      try {
        const count = await db.thoughts
          .where('createdAt')
          .aboveOrEqual(sessionStartedAt)
          .count();
        if (count > 0) lastSessionThoughts = { count, since: sessionStartedAt };
      } catch {
        // The notice is a nicety: leaving the reader must never fail on it.
      }
    }
    set({
      lastSessionThoughts,
      activeDoc: null,
      cards: [],
      currentIndex: 0,
      timerMinutes: 0,
      timerEndsAt: 0,
      microGoalTarget: null,
      microGoalCount: 0,
      microGoalCompleted: false,
      reentry: null
    });
  },

  consumeLastSessionThoughts: () => set({ lastSessionThoughts: null }),

  clearReentry: () => set({ reentry: null }),

  setCurrentIndex: (index, anchorMode) => {
    const { activeDoc, cards, microGoalTarget, microGoalCount, microGoalCompleted } =
      get();
    if (!activeDoc || cards.length === 0) return;

    const clamped = Math.min(Math.max(0, index), cards.length - 1);
    // The re-entry line is for the first screen only: the first move ends it.
    if (clamped !== get().currentIndex && get().reentry) set({ reentry: null });
    const card = cards[clamped];
    const updatedDoc: PlynDocument = {
      ...activeDoc,
      currentIndex: clamped,
      charOffset: card.startOffset,
      totalCards: cards.length
    };

    const isNewInSession = !seenInSession.has(clamped);
    let nextGoalCount = microGoalCount;
    let nextGoalCompleted = microGoalCompleted;

    if (isNewInSession) {
      seenInSession.add(clamped);
      if (microGoalTarget && !microGoalCompleted) {
        nextGoalCount = microGoalCount + 1;
        if (nextGoalCount >= microGoalTarget) {
          nextGoalCompleted = true;
        }
      }
    }

    set({
      currentIndex: clamped,
      activeDoc: updatedDoc,
      microGoalCount: nextGoalCount,
      microGoalCompleted: nextGoalCompleted
    });
    schedulePersist(updatedDoc);

    if (isNewInSession) {
      void recordProgressDelta({
        cardsRead: 1,
        anchorCardsRead: anchorMode ? 1 : 0
      }).then((unlocked) => {
        if (unlocked.length > 0) {
          set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
        }
      });
    }
  },

  markDocumentCompleted: async () => {
    const { activeDoc } = get();
    if (!activeDoc || activeDoc.completedOnce) return;

    await saveDocChange({ completedOnce: true });

    const unlocked = await recordProgressDelta({ docsCompleted: 1 });
    if (unlocked.length > 0) {
      set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
    }
  },

  recalculateCards: async (lengthPreset) => {
    const { activeDoc } = get();
    if (!activeDoc) return 0;

    const cards = await splitCards(activeDoc.text, lengthPreset);
    // The reader may have closed or switched texts while the worker ran.
    const latest = get().activeDoc;
    if (cards.length === 0 || !latest || latest.id !== activeDoc.id) {
      return get().currentIndex;
    }

    const nextIdx = findCardIndexByOffset(cards, latest.charOffset);
    const updatedDoc: PlynDocument = {
      ...latest,
      currentIndex: nextIdx,
      totalCards: cards.length
    };

    set({ cards, currentIndex: nextIdx, activeDoc: updatedDoc });
    schedulePersist(updatedDoc);
    return nextIdx;
  },

  toggleBookmarkAtCurrent: async () => {
    const { activeDoc, cards, currentIndex } = get();
    if (!activeDoc || !cards[currentIndex]) return false;

    const card = cards[currentIndex];
    const existing = activeDoc.bookmarkOffsets;
    const alreadyInCard = existing.some(
      (offset) => offset >= card.startOffset && offset < card.endOffset
    );

    let nextOffsets: number[];
    const nextNotes = { ...(activeDoc.bookmarkNotes || {}) };
    let added = false;

    if (alreadyInCard) {
      nextOffsets = existing.filter((offset) => {
        const inCard = offset >= card.startOffset && offset < card.endOffset;
        if (inCard) delete nextNotes[String(offset)];
        return !inCard;
      });
    } else {
      nextOffsets = [...existing, card.startOffset].sort((a, b) => a - b);
      added = true;
    }

    await saveDocChange({ bookmarkOffsets: nextOffsets, bookmarkNotes: nextNotes });

    if (added) {
      const unlocked = await recordProgressDelta({ bookmarksCreated: 1 });
      if (unlocked.length > 0) {
        set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
      }
    }

    return added;
  },

  setBookmarkNote: async (offset, note) => {
    const { activeDoc } = get();
    if (!activeDoc) return;

    const nextNotes = { ...(activeDoc.bookmarkNotes || {}) };
    const trimmed = note.trim();
    if (trimmed) {
      nextNotes[String(offset)] = trimmed;
    } else {
      delete nextNotes[String(offset)];
    }

    await saveDocChange({ bookmarkNotes: nextNotes });
  },

  addHighlight: async (start, end) => {
    const { activeDoc } = get();
    if (!activeDoc) return false;
    const range = makeHighlight(activeDoc.text, start, end);
    if (!range) return false;
    const existing = activeDoc.highlights ?? [];
    if (existing.some((mark) => mark.start === range.start && mark.end === range.end)) {
      return false;
    }
    await saveDocChange({
      highlights: sanitizeHighlights(activeDoc.text, [...existing, range])
    });
    return true;
  },

  removeHighlight: async (range) => {
    const { activeDoc } = get();
    if (!activeDoc?.highlights) return false;
    const next = activeDoc.highlights.filter(
      (mark) => mark.start !== range.start || mark.end !== range.end
    );
    if (next.length === activeDoc.highlights.length) return false;
    await saveDocChange({ highlights: next.length ? next : undefined });
    return true;
  },

  setFocusTimer: (minutes) => {
    if (minutes <= 0) {
      set({ timerMinutes: 0, timerEndsAt: 0 });
      return;
    }
    set({
      timerMinutes: minutes,
      timerEndsAt: Date.now() + minutes * 60 * 1000
    });
  },

  completeFocusTimer: async () => {
    set({ timerMinutes: 0, timerEndsAt: 0 });
    const unlocked = await recordProgressDelta({ timerSessionsCompleted: 1 });
    if (unlocked.length > 0) {
      set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
    }
  },

  recordTtsListened: async () => {
    const unlocked = await recordProgressDelta({ ttsCardsListened: 1 });
    if (unlocked.length > 0) {
      set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
    }
  },

  recordZenModeUsed: async () => {
    const unlocked = await recordProgressDelta({ zenModeUsed: 1 });
    if (unlocked.length > 0) {
      set((s) => ({ recentUnlocks: [...s.recentUnlocks, ...unlocked] }));
    }
  },

  clearFocusTimer: () => {
    set({ timerMinutes: 0, timerEndsAt: 0 });
  },

  shiftRecentUnlock: () => {
    set((s) => ({ recentUnlocks: s.recentUnlocks.slice(1) }));
  }
}));
