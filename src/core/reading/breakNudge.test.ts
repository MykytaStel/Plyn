import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  BREAK_AFTER_MS,
  MAX_GAP_MS,
  addActiveTime,
  shouldSuggestBreak,
  type BreakInput
} from './breakNudge';

const MIN = 60_000;

describe('addActiveTime', () => {
  it('adds a short gap as it is', () => {
    expect(addActiveTime(0, 1_000, 31_000)).toBe(30_000);
  });

  it('caps a long gap at two minutes', () => {
    expect(MAX_GAP_MS).toBe(2 * MIN);
    expect(addActiveTime(5_000, 0, 60 * MIN)).toBe(5_000 + 2 * MIN);
  });

  it('adds nothing without a previous change', () => {
    expect(addActiveTime(7_000, null, 100_000)).toBe(7_000);
  });

  it('adds nothing when the clock went back', () => {
    expect(addActiveTime(7_000, 100_000, 50_000)).toBe(7_000);
  });

  it('never adds more than one capped gap', () => {
    fc.assert(
      fc.property(
        fc.nat(10 * BREAK_AFTER_MS),
        fc.option(fc.nat(1e12), { nil: null }),
        fc.nat(1e12),
        (active, last, now) => {
          const next = addActiveTime(active, last, now);
          return next >= active && next <= active + MAX_GAP_MS;
        }
      ),
      { seed: 36 }
    );
  });
});

describe('shouldSuggestBreak', () => {
  const ready: BreakInput = {
    activeMs: BREAK_AFTER_MS,
    shown: false,
    speaking: false,
    sheetOpen: false,
    onDone: false
  };

  it('waits for 25 minutes of reading', () => {
    expect(BREAK_AFTER_MS).toBe(25 * MIN);
    expect(shouldSuggestBreak({ ...ready, activeMs: 25 * MIN - 1 })).toBe(false);
    expect(shouldSuggestBreak(ready)).toBe(true);
  });

  it('shows once', () => {
    expect(shouldSuggestBreak({ ...ready, shown: true })).toBe(false);
  });

  it.each(['speaking', 'sheetOpen', 'onDone'] as const)('stays quiet while %s', (key) => {
    expect(shouldSuggestBreak({ ...ready, [key]: true })).toBe(false);
  });
});
