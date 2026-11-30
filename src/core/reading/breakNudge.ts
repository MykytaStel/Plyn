/** Reading time after which one gentle break suggestion may appear (0.36). */
export const BREAK_AFTER_MS = 25 * 60_000;

/** The most one gap between card changes counts: a phone left on one card is not reading. */
export const MAX_GAP_MS = 2 * 60_000;

/** Active reading time after a card change at `now`, the previous one at `lastChangeAt`. */
export function addActiveTime(activeMs: number, lastChangeAt: number | null, now: number): number {
  if (lastChangeAt === null || now <= lastChangeAt) return activeMs;
  return activeMs + Math.min(now - lastChangeAt, MAX_GAP_MS);
}

export interface BreakInput {
  activeMs: number;
  /** Already suggested in this session. */
  shown: boolean;
  speaking: boolean;
  sheetOpen: boolean;
  onDone: boolean;
}

/** Once per session, after enough reading, and never over read-aloud, a sheet or the done slide. */
export function shouldSuggestBreak(input: BreakInput): boolean {
  if (input.shown || input.speaking || input.sheetOpen || input.onDone) return false;
  return input.activeMs >= BREAK_AFTER_MS;
}
