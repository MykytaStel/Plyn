import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import type { ReadingCard } from '../../../core/models/types';
import { splitCardIntoSentences } from '../../../core/splitter/sentences';
import { prefersReducedMotion } from '../../../services/screen/motion';
import { useReaderStore } from '../../../store/useReaderStore';
import { feedWindow, isOutsideFeedWindow } from '../../../core/reading/feedWindow';

/** What moved the feed last: the keys and buttons, a swipe or scroll, or a re-split. */
export type NavSource = 'keys' | 'scroll' | 'refit';

/** A mark counts for this long: a smooth scroll lands inside it. */
const NAV_MARK_MS = 1000;
let navMark: { source: Exclude<NavSource, 'scroll'>; at: number } | null = null;

/** Marks the next card change as coming from `source` (set before it happens). */
export function markNextNavSource(source: Exclude<NavSource, 'scroll'>): void {
  navMark = { source, at: Date.now() };
}

/** Forgets the mark (tests). */
export function resetNavSource(): void {
  navMark = null;
}

/** Where the latest card change came from; a swipe leaves no mark. */
export function lastNavSource(): NavSource {
  return navMark && Date.now() - navMark.at < NAV_MARK_MS ? navMark.source : 'scroll';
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
  const activeDocId = useReaderStore((s) => s.activeDoc?.id);
  const cards: ReadingCard[] = useReaderStore((s) => s.cards);
  const currentIndex = useReaderStore((s) => s.currentIndex);
  const setCurrentIndex = useReaderStore((s) => s.setCurrentIndex);
  const markDocumentCompleted = useReaderStore((s) => s.markDocumentCompleted);

  const { start: windowStart, end: windowEnd } = feedWindow(currentIndex, cards.length);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [isDoneVisible, setIsDoneVisible] = useState(false);

  const currentSentenceCount = useMemo(() => {
    const text = cards[currentIndex]?.text;
    if (!sentenceFocus || !text) return 1;
    return Math.max(1, splitCardIntoSentences(text).length);
  }, [cards, currentIndex, sentenceFocus]);

  const scrollToCard = useCallback(
    (index: number, behavior: ScrollBehavior = prefersReducedMotion() ? 'instant' : 'smooth') => {
      const feed = feedRef.current;
      if (!feed) return;
      if (lastNavSource() !== 'refit') markNextNavSource('keys');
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
      if (target < total && isOutsideFeedWindow(target, state.currentIndex)) {
        state.setCurrentIndex(target, anchorMode);
        requestAnimationFrame(() => scroll('instant'));
        return;
      }
      scroll(behavior);
    },
    [feedRef, anchorMode]
  );

  const getVisibleSlideIndex = useCallback(() => {
    const feed = feedRef.current;
    if (!feed) return currentIndex;
    const height = feed.clientHeight || window.innerHeight;
    return Math.round(feed.scrollTop / height);
  }, [feedRef, currentIndex]);

  const advanceStep = useCallback(() => {
    if (sentenceFocus && !isDoneVisible && activeSentenceIndex < currentSentenceCount - 1) {
      setActiveSentenceIndex((prev) => prev + 1);
      return;
    }
    scrollToCard(getVisibleSlideIndex() + 1);
  }, [sentenceFocus, isDoneVisible, activeSentenceIndex, currentSentenceCount, scrollToCard, getVisibleSlideIndex]);

  const retreatStep = useCallback(() => {
    if (sentenceFocus && !isDoneVisible && activeSentenceIndex > 0) {
      setActiveSentenceIndex((prev) => prev - 1);
      return;
    }
    scrollToCard(getVisibleSlideIndex() - 1);
  }, [sentenceFocus, isDoneVisible, activeSentenceIndex, scrollToCard, getVisibleSlideIndex]);

  // A newly opened text starts at its saved card, with the keyboard on the feed.
  useEffect(() => {
    if (!activeDocId) return;
    requestAnimationFrame(() => {
      scrollToCard(useReaderStore.getState().currentIndex, 'instant');
      feedRef.current?.focus({ preventScroll: true });
    });
  }, [activeDocId, scrollToCard, feedRef]);

  // Every new card starts at its first sentence.
  useEffect(() => {
    setActiveSentenceIndex(0);
  }, [currentIndex, cards]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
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
    return () => observer.disconnect();
    // The slides in the DOM change with the window, so observe them again.
  }, [feedRef, cards, windowStart, windowEnd, anchorMode, setCurrentIndex, markDocumentCompleted, onReachDone]);

  return { isDoneVisible, activeSentenceIndex, scrollToCard, advanceStep, retreatStep };
}
