import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { CardLengthPreset, ReadingCard } from '../../../core/models/types';
import { effectiveCardLength, shorterPreset } from '../../../core/reading/cardFit';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { quietResplit } from './useCardNavigation';

interface Options {
  feedRef: RefObject<HTMLDivElement | null>;
  /** Card length from Settings: the fit never goes above it, and never writes it. */
  setting: CardLengthPreset;
  cards: ReadingCard[];
  currentIndex: number;
  scrollToCard: (index: number, behavior?: ScrollBehavior) => void;
  /**
   * Hold every measure and re-split: read-aloud is speaking (moving the cards
   * would stop the voice) or a sheet is open (a keyboard resizing the viewport
   * must not re-split the book under a note). What was asked for meanwhile
   * runs once the pause ends.
   */
  paused?: boolean;
}

export interface CardFit {
  /** The length the cards are split at now. */
  effective: CardLengthPreset;
  /** The active card overflows even at the shortest length: it scrolls inside. */
  overflowingLast: boolean;
  /** A new length was chosen in Settings: forget the fit and split at `preset`. */
  resetTo: (preset: CardLengthPreset) => void;
}

/**
 * The conditions a fit holds for: viewport, the root size (system text size on
 * iPhone and iPad), and type, including anchor (bold word starts) and sentence
 * focus (padded sentences), which both change how lines wrap. The same key
 * never re-splits twice.
 */
function conditionsKey(): string {
  const s = useSettingsStore.getState();
  const root = document.documentElement.style.fontSize;
  return `${window.innerWidth}x${window.innerHeight}@${root}/${s.fontSize}/${s.fontFamily}/${s.letterSpacing}/${s.lineHeight}/${s.columnWidth}/${s.anchorMode}/${s.sentenceFocus}`;
}

/** A window drag or a keyboard sliding in fires many resizes: wait for the last. */
const CONDITIONS_DEBOUNCE_MS = 150;

/** After layout and any font that layout asked for. */
function whenLaidOut(run: () => void): void {
  requestAnimationFrame(() => {
    const fonts = (document as { fonts?: FontFaceSet }).fonts;
    const ready = fonts ? fonts.ready : Promise.resolve();
    void ready.then(() => requestAnimationFrame(run));
  });
}

/**
 * Cards that fit the screen (0.28). When zoom, a large font or wide spacing
 * makes the active card's text taller than its slide, the cards are re-split
 * one length shorter, down to `short`; a sentence that still does not fit
 * scrolls inside its card. The place is a char offset, so re-splitting keeps
 * it. On resize or a type change the Settings length is tried again first.
 * New conditions settle for 150 ms first, so a drag re-splits once.
 * While `paused` (read-aloud speaking, or a sheet open) nothing is measured or re-split; what
 * was asked for runs once, when the pause ends.
 */
export function useCardFit({
  feedRef,
  setting,
  cards,
  currentIndex,
  scrollToCard,
  paused = false
}: Options): CardFit {
  const docId = useReaderStore((s) => s.activeDoc?.id ?? null);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const fontFamily = useSettingsStore((s) => s.fontFamily);
  const letterSpacing = useSettingsStore((s) => s.letterSpacing);
  const lineHeight = useSettingsStore((s) => s.lineHeight);
  const columnWidth = useSettingsStore((s) => s.columnWidth);
  const anchorMode = useSettingsStore((s) => s.anchorMode);
  const sentenceFocus = useSettingsStore((s) => s.sentenceFocus);

  const [fitted, setFitted] = useState<CardLengthPreset | null>(null);
  const [measured, setMeasured] = useState<{
    index: number;
    overflowing: boolean;
    /** Only the re-entry line (0.35) makes it overflow; the text alone fits. */
    byLine?: boolean;
  } | null>(
    null
  );

  const live = useRef({ feedRef, setting, scrollToCard, paused });
  live.current = { feedRef, setting, scrollToCard, paused };
  const fit = useRef<CardLengthPreset | null>(null);
  /** Re-splits started here and not settled yet. */
  const busy = useRef(0);
  /** Conditions changed while a re-split ran: try again once it settles. */
  const refitPending = useRef(false);
  /** A measure was asked for while paused: run it once the pause ends. */
  const measurePending = useRef(false);
  const lastKey = useRef<string | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const setFit = useCallback((preset: CardLengthPreset | null) => {
    fit.current = preset;
    setFitted(preset);
  }, []);

  // Measuring and re-splitting read refs only, so the engine is made once.
  const engine = useMemo(() => {
    const split = (nextFit: CardLengthPreset | null, preset: CardLengthPreset) => {
      setFit(nextFit);
      busy.current += 1;
      void quietResplit(
        () => useReaderStore.getState().recalculateCards(preset),
        (index, behavior) => live.current.scrollToCard(index, behavior)
      )
        .catch(() => undefined)
        .then(() => {
          busy.current -= 1;
          if (!alive.current || busy.current > 0) return;
          if (refitPending.current) {
            refitPending.current = false;
            refit();
          } else {
            whenLaidOut(measure);
          }
        });
    };

    /** Steps down while the active card overflows; never grows. */
    const measure = () => {
      if (!alive.current || busy.current > 0) return;
      if (live.current.paused) {
        measurePending.current = true;
        return;
      }
      const index = useReaderStore.getState().currentIndex;
      const body = live.current.feedRef.current?.querySelector<HTMLElement>(
        `.card-slide[data-index="${index}"] .card-body`
      );
      if (!body) return;
      const overflowing = body.scrollHeight > body.clientHeight + 1;
      // The re-entry line (0.35) is there until the first move: it must not
      // shorten the cards for the whole session, so the text is measured alone.
      const textOverflowing = body.scrollHeight - reentryLineHeight(body) > body.clientHeight + 1;
      const shorter = textOverflowing
        ? shorterPreset(effectiveCardLength(live.current.setting, fit.current))
        : null;
      if (shorter) {
        split(shorter, shorter);
        return;
      }
      const byLine = overflowing && !textOverflowing;
      setMeasured((prev) =>
        prev && prev.index === index && prev.overflowing === overflowing && !!prev.byLine === byLine
          ? prev
          : { index, overflowing, byLine }
      );
    };

    /** New conditions: the Settings length first (grow back), then step down. */
    const refit = () => {
      if (!alive.current) return;
      if (busy.current > 0 || live.current.paused) {
        refitPending.current = true;
        return;
      }
      const current = live.current.setting;
      if (effectiveCardLength(current, fit.current) !== current) {
        split(null, current);
      } else {
        if (fit.current !== null) setFit(null);
        measure();
      }
    };

    const onConditions = () => {
      if (settleTimer.current !== null) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        settleTimer.current = null;
        const key = conditionsKey();
        if (key === lastKey.current) return;
        lastKey.current = key;
        whenLaidOut(refit);
      }, CONDITIONS_DEBOUNCE_MS);
    };

    /** The pause ended: run what waited, once (a refit measures too). */
    const resume = () => {
      if (!alive.current || live.current.paused || busy.current > 0) return;
      if (refitPending.current) {
        refitPending.current = false;
        measurePending.current = false;
        refit();
      } else if (measurePending.current) {
        measurePending.current = false;
        measure();
      }
    };

    return { split, measure, onConditions, resume };
  }, [setFit]);

  useEffect(() => {
    alive.current = true;
    lastKey.current ??= conditionsKey();
    const viewport = window.visualViewport;
    window.addEventListener('resize', engine.onConditions);
    viewport?.addEventListener('resize', engine.onConditions);
    // The iOS text size is applied again when the page comes back.
    document.addEventListener('visibilitychange', engine.onConditions);
    return () => {
      alive.current = false;
      if (settleTimer.current !== null) clearTimeout(settleTimer.current);
      settleTimer.current = null;
      window.removeEventListener('resize', engine.onConditions);
      viewport?.removeEventListener('resize', engine.onConditions);
      document.removeEventListener('visibilitychange', engine.onConditions);
    };
  }, [engine]);

  // Type settings change the fit like a resize does.
  useEffect(() => {
    engine.onConditions();
  }, [engine, fontSize, fontFamily, letterSpacing, lineHeight, columnWidth, anchorMode, sentenceFocus]);

  // The pause ended: what waited runs now, after layout.
  useEffect(() => {
    if (!paused) whenLaidOut(engine.resume);
  }, [engine, paused]);

  // A newly opened text is split at the Settings length.
  useEffect(() => {
    setFit(null);
  }, [docId, setFit]);

  // New cards, or a card that comes into view, are measured once laid out.
  // This only steps down; growing back waits for new conditions.
  useEffect(() => {
    if (cards.length === 0) return;
    whenLaidOut(engine.measure);
  }, [engine, cards, currentIndex]);

  // A new length from Settings: forget the fit and split at it, through the
  // same queue, so a fit in flight and the reader's choice never cross.
  const resetTo = useCallback(
    (preset: CardLengthPreset) => engine.split(null, preset),
    [engine]
  );

  const effective = effectiveCardLength(setting, fitted);
  const overflowingLast =
    measured !== null &&
    measured.index === currentIndex &&
    measured.overflowing &&
    (shorterPreset(effective) === null || measured.byLine === true);

  return { effective, overflowingLast, resetTo };
}

/** Height of the re-entry line in a card body, with its bottom margin; 0 without one. */
function reentryLineHeight(body: HTMLElement): number {
  const line = body.querySelector<HTMLElement>('.card-context.is-reentry');
  if (!line) return 0;
  const margin = parseFloat(getComputedStyle(line).marginBottom) || 0;
  return line.getBoundingClientRect().height + margin;
}
