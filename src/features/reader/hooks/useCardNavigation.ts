import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { ReadingCard } from '../../../core/models/types';
import { splitCardIntoSentences } from '../../../core/splitter/sentences';
import { prefersReducedMotion } from '../../../services/screen/motion';
import { useReaderStore } from '../../../store/useReaderStore';
import { feedWindow, isOutsideFeedWindow } from '../../../core/reading/feedWindow';

/** What moved the feed last: the keys and buttons, a swipe or scroll, or a re-split. */
export type NavSource = 'keys' | 'scroll' | 'refit';

/** A keys mark counts for this long: a smooth scroll lands inside it. */
const NAV_MARK_MS = 1000;
let keysMarkAt: number | null = null;
/** Re-splits started and not yet settled. */
let refitsInFlight = 0;
/** A settled re-split whose card change the announcer has not read yet. */
let refitUnread = false;
/** The card the announcer read last. */
let lastReadIndex: number | null = null;
/** True while a re-split jumps to its card, so the jump is not taken for keys. */
let refitScroll = false;
/** Order of the marks: a key ends the hold of the re-splits started before it. */
let markSeq = 0;
let lastRefitMark = 0;
let lastKeysMark = 0;

/** A key came after the latest re-split started: the reader moved on. */
function keysAfterRefit(): boolean {
  return lastKeysMark > lastRefitMark;
}

/**
 * Marks the next card change as coming from `source` (set before it happens).
 * A `'refit'` mark has no clock: it holds until `settleRefit` and the card
 * change it causes has been read, so a slow re-split of a big book stays
 * silent. A `'keys'` mark ends the hold for the read (the reader moved on)
 * without forgetting the re-splits in flight: one started after the key holds
 * again, and each still settles once.
 */
export function markNextNavSource(source: Exclude<NavSource, 'scroll'>): void {
  if (source === 'refit') {
    refitsInFlight += 1;
    lastRefitMark = ++markSeq;
    return;
  }
  keysMarkAt = Date.now();
  lastKeysMark = ++markSeq;
  refitUnread = false;
}

/**
 * A re-split has settled on card `index` (after its scroll). If the announcer
 * already read that card, the hold ends now; otherwise its next read ends it.
 */
export function settleRefit(index: number): void {
  if (refitsInFlight === 0) return;
  refitsInFlight -= 1;
  if (refitsInFlight === 0) refitUnread = lastReadIndex !== index && !keysAfterRefit();
}

/** Forgets every mark (tests). */
export function resetNavSource(): void {
  keysMarkAt = null;
  refitsInFlight = 0;
  refitUnread = false;
  lastReadIndex = null;
  refitScroll = false;
  markSeq = 0;
  lastRefitMark = 0;
  lastKeysMark = 0;
}

/**
 * Where the latest card change came from; a swipe leaves no mark. The
 * announcer passes the card it is about to read (`index`), which uses up a
 * settled re-split's hold; other callers only peek.
 */
export function lastNavSource(index?: number): NavSource {
  if (index !== undefined) lastReadIndex = index;
  if (refitsInFlight > 0 && !keysAfterRefit()) return 'refit';
  if (refitUnread) {
    if (index !== undefined) refitUnread = false;
    return 'refit';
  }
  return keysMarkAt !== null && Date.now() - keysMarkAt < NAV_MARK_MS ? 'keys' : 'scroll';
}

/**
 * Re-splits the open text without a word from the announcer, however long it
 * takes, then jumps (`instant`) to the card that holds the place. Resolves to
 * that card once the jump is done; rejects if the jump throws. Either way the
 * re-split's hold is settled.
 */
export function quietResplit(
  resplit: () => Promise<number>,
  scrollToCard: (index: number, behavior?: ScrollBehavior) => void
): Promise<number> {
  markNextNavSource('refit');
  return resplit().then(
    (index) =>
      new Promise<number>((resolve, reject) => {
        requestAnimationFrame(() => {
          refitScroll = true;
          try {
            scrollToCard(index, 'instant');
            resolve(index);
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
          } finally {
            // Settles even when the jump throws: the hold must always end.
            refitScroll = false;
            settleRefit(index);
          }
        });
      }),
    (error: unknown) => {
      settleRefit(useReaderStore.getState().currentIndex);
      throw error;
    }
  );
}

interface Options {
  feedRef: RefObject<HTMLDivElement | null>;
  sentenceFocus: boolean;
  anchorMode: boolean;
  /** The "done" slide came into view. */
  onReachDone: () => void;
}

export interface CardNavigation {
  isDoneVisible: boolean;
  activeSentenceIndex: number;
  scrollToCard: (index: number, behavior?: ScrollBehavior) => void;
  /** Next sentence in sentence focus, otherwise the next card. */
  advanceStep: () => void;
  retreatStep: () => void;
}

/**
 * The card feed: which card is on screen (IntersectionObserver → store), the
 * sentence in focus, and moving forwards and backwards.
 */
export function useCardNavigation({
  feedRef,
  sentenceFocus,
  anchorMode,
  onReachDone
}: Options): CardNavigation {
  const activeDocId = useReaderStore((s) => s.activeDoc?.id ?? null);
  const cards: ReadingCard[] = useReaderStore((s) => s.cards);
  const currentIndex = useReaderStore((s) => s.currentIndex);
  const setCurrentIndex = useReaderStore((s) => s.setCurrentIndex);
  const markDocumentCompleted = useReaderStore((s) => s.markDocumentCompleted);

  const { start: windowStart, end: windowEnd } = feedWindow(currentIndex, cards.length);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [isDoneVisible, setIsDoneVisible] = useState(false);
  const pendingWindowJump = useRef<{ index: number; docId: string | null } | null>(null);

  const currentSentenceCount = useMemo(() => {
    const text = cards[currentIndex]?.text;
    if (!sentenceFocus || !text) return 1;
    return Math.max(1, splitCardIntoSentences(text).length);
  }, [cards, currentIndex, sentenceFocus]);

  const scrollToCard = useCallback(
    (index: number, behavior: ScrollBehavior = prefersReducedMotion() ? 'instant' : 'smooth') => {
      const feed = feedRef.current;
      if (!feed) return;
      if (!refitScroll) markNextNavSource('keys');
      const state = useReaderStore.getState();
      const total = state.cards.length;
      // `total` is the done slide after the last card.
      const target = Math.min(Math.max(0, index), total);
      const scroll = (how: ScrollBehavior) => {
        const height = feed.clientHeight || window.innerHeight;
        feed.scrollTo({ top: target * height, behavior: how });
      };
      // A card outside the rendered window is only a spacer yet: move the
      // window there first, then jump once its slide exists, so scroll snap
      // has the slide to land on.
      if (target < total && (pendingWindowJump.current || isOutsideFeedWindow(target, state.currentIndex))) {
        pendingWindowJump.current = { index: target, docId: state.activeDoc?.id ?? null };
        state.setCurrentIndex(target, anchorMode);
        return;
      }
      pendingWindowJump.current = null;
      scroll(behavior);
    },
    [feedRef, anchorMode]
  );

  // A far jump updates the store to render a different window. Scroll in
  // the layout commit, not in a queued frame that a later key can overtake.
  // React has now mounted the requested slide, before the next paint.
  useLayoutEffect(() => {
    const jump = pendingWindowJump.current;
    if (!jump) return;
    if (jump.docId !== activeDocId) {
      pendingWindowJump.current = null;
      return;
    }
    if (jump.index !== currentIndex) return;
    const feed = feedRef.current;
    if (!feed) return;
    const height = feed.clientHeight || window.innerHeight;
    feed.scrollTo({ top: jump.index * height, behavior: 'instant' });
    pendingWindowJump.current = null;
  }, [activeDocId, currentIndex, feedRef]);

  const getVisibleSlideIndex = useCallback(() => {
    const feed = feedRef.current;
    if (!feed) return currentIndex;
    const height = feed.clientHeight || window.innerHeight;
    return Math.round(feed.scrollTop / height);
  }, [feedRef, currentIndex]);

  /**
   * A card too tall for the screen even at the shortest length (useCardFit)
   * scrolls inside first, so the keys reach all of its text before turning it.
   */
  const scrollInsideCard = useCallback(
    (direction: 1 | -1): boolean => {
      const body = feedRef.current?.querySelector<HTMLElement>(
        `.card-slide.is-overflowing[data-index="${useReaderStore.getState().currentIndex}"] .card-body`
      );
      if (!body) return false;
      const room =
        direction > 0 ? body.scrollHeight - body.clientHeight - body.scrollTop : body.scrollTop;
      if (room <= 1) return false;
      body.scrollBy({
        top: direction * body.clientHeight * 0.8,
        behavior: prefersReducedMotion() ? 'instant' : 'smooth'
      });
      return true;
    },
    [feedRef]
  );

  const advanceStep = useCallback(() => {
    if (scrollInsideCard(1)) return;
    if (sentenceFocus && !isDoneVisible && activeSentenceIndex < currentSentenceCount - 1) {
      setActiveSentenceIndex((prev) => prev + 1);
      return;
    }
    scrollToCard(getVisibleSlideIndex() + 1);
  }, [
    scrollInsideCard,
    sentenceFocus,
    isDoneVisible,
    activeSentenceIndex,
    currentSentenceCount,
    scrollToCard,
    getVisibleSlideIndex
  ]);

  const retreatStep = useCallback(() => {
    if (scrollInsideCard(-1)) return;
    if (sentenceFocus && !isDoneVisible && activeSentenceIndex > 0) {
      setActiveSentenceIndex((prev) => prev - 1);
      return;
    }
    scrollToCard(getVisibleSlideIndex() - 1);
  }, [scrollInsideCard, sentenceFocus, isDoneVisible, activeSentenceIndex, scrollToCard, getVisibleSlideIndex]);

  // A newly opened text starts at its saved card, with the keyboard on the feed.
  // Only a new text does this: `scrollToCard` changes with `anchorMode`, and
  // toggling the anchor must not pull focus off the button that was used.
  const scrollToCardRef = useRef(scrollToCard);
  useLayoutEffect(() => {
    scrollToCardRef.current = scrollToCard;
  });
  useLayoutEffect(() => {
    if (!activeDocId) return;
    // Restore before paint. A scheduled frame could otherwise overwrite the
    // reader's first Space press with the old saved position.
    scrollToCardRef.current(useReaderStore.getState().currentIndex, 'instant');
    feedRef.current?.focus({ preventScroll: true });
  }, [activeDocId, feedRef]);

  // Every new card starts at its first sentence.
  useEffect(() => {
    setActiveSentenceIndex(0);
  }, [currentIndex, cards]);

  useLayoutEffect(() => {
    const feed = feedRef.current;
    if (!feed || cards.length === 0) return;
    let observing = true;

    const observer = new IntersectionObserver(
      (entries) => {
        // A disconnected window can still have a queued observation. It
        // must not undo a newer explicit jump or record the done slide.
        if (!observing || pendingWindowJump.current) return;
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.55) continue;
          const idx = Number((entry.target as HTMLElement).dataset.index);
          if (Number.isNaN(idx)) continue;
          if (idx >= cards.length) {
            setIsDoneVisible(true);
            onReachDone();
            void markDocumentCompleted();
          } else {
            setIsDoneVisible(false);
            if (idx !== useReaderStore.getState().currentIndex) {
              setCurrentIndex(idx, anchorMode);
            }
          }
        }
      },
      { root: feed, threshold: 0.6 }
    );

    feed.querySelectorAll('.card-slide').forEach((el) => observer.observe(el));
    return () => {
      observing = false;
      observer.disconnect();
    };
    // The slides in the DOM change with the window, so observe them again.
  }, [feedRef, cards, windowStart, windowEnd, anchorMode, setCurrentIndex, markDocumentCompleted, onReachDone]);

  return { isDoneVisible, activeSentenceIndex, scrollToCard, advanceStep, retreatStep };
}
