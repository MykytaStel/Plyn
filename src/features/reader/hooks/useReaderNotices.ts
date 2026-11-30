import { useEffect, useRef } from 'react';
import { addActiveTime, shouldSuggestBreak } from '../../../core/reading/breakNudge';
import { currentI18n } from '../../../i18n';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { ShowToast } from './useReaderToast';

const EYE_BREAK_INTERVAL = 25;

/** What holds the break suggestion back for now (0.36). */
export interface BreakBlockers {
  speaking: boolean;
  sheetOpen: boolean;
  onDone: boolean;
}

/**
 * Gentle messages that come from reading itself: a new award, a reached
 * micro-goal, the optional 20-20-20 eye-break reminder every 25 cards and the
 * optional break suggestion after a long session (once, 0.36).
 */
export function useReaderNotices(showToast: ShowToast, blockers: BreakBlockers): void {
  const activeDocId = useReaderStore((s) => s.activeDoc?.id);
  const currentIndex = useReaderStore((s) => s.currentIndex);
  const recentUnlocks = useReaderStore((s) => s.recentUnlocks);
  const shiftRecentUnlock = useReaderStore((s) => s.shiftRecentUnlock);
  const microGoalTarget = useReaderStore((s) => s.microGoalTarget);
  const microGoalCompleted = useReaderStore((s) => s.microGoalCompleted);
  const eyeBreakReminder = useSettingsStore((s) => s.eyeBreakReminder);
  const breakSuggestion = useSettingsStore((s) => s.breakSuggestion);
  const blockersRef = useRef(blockers);
  blockersRef.current = blockers;
  const breakRef = useRef({ activeMs: 0, lastChangeAt: null as number | null, shown: false });

  const microGoalNotifiedRef = useRef(false);
  const sessionCardsSeenRef = useRef(new Set<number>());

  useEffect(() => {
    if (recentUnlocks.length === 0) return;
    const i18n = currentI18n();
    const next = recentUnlocks[0];
    showToast(
      i18n.format(i18n.m.reader.toasts.newReward, { title: i18n.m.achievements[next.id].title }),
      true
    );
    shiftRecentUnlock();
  }, [recentUnlocks, shiftRecentUnlock, showToast]);

  useEffect(() => {
    if (microGoalTarget && microGoalCompleted && !microGoalNotifiedRef.current) {
      microGoalNotifiedRef.current = true;
      const i18n = currentI18n();
      showToast(i18n.plural(i18n.m.reader.toasts.goalReached, microGoalTarget), true);
    }
    if (!microGoalTarget) microGoalNotifiedRef.current = false;
  }, [microGoalTarget, microGoalCompleted, showToast]);

  useEffect(() => {
    sessionCardsSeenRef.current.clear();
    breakRef.current = { activeMs: 0, lastChangeAt: null, shown: false };
  }, [activeDocId]);

  // Time in the background is not reading: the clock restarts when the page is back.
  useEffect(() => {
    const onVisibility = () => {
      breakRef.current.lastChangeAt =
        document.visibilityState === 'visible' ? Date.now() : null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!breakSuggestion) return;
    const b = breakRef.current;
    const now = Date.now();
    b.activeMs = addActiveTime(b.activeMs, b.lastChangeAt, now);
    b.lastChangeAt = now;
    if (shouldSuggestBreak({ ...blockersRef.current, activeMs: b.activeMs, shown: b.shown })) {
      b.shown = true;
      showToast(currentI18n().m.reader.toasts.breakSuggestion, true);
    }
  }, [currentIndex, breakSuggestion, showToast]);

  useEffect(() => {
    if (!eyeBreakReminder) return;
    sessionCardsSeenRef.current.add(currentIndex);
    const count = sessionCardsSeenRef.current.size;
    if (count > 1 && count % EYE_BREAK_INTERVAL === 0) {
      showToast(currentI18n().m.reader.toasts.eyeBreak, true);
    }
  }, [currentIndex, eyeBreakReminder, showToast]);
}
