import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uk } from '../../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../../services/storage/settingsStorage';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useReaderNotices, type BreakBlockers } from './useReaderNotices';

const MIN = 60_000;
const breakText = uk.reader.toasts.breakSuggestion;

function setup(breakSuggestion: boolean, blockers: Partial<BreakBlockers> = {}) {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, breakSuggestion });
  useReaderStore.setState({
    activeDoc: { id: 'd1' } as never,
    currentIndex: 0,
    recentUnlocks: [],
    microGoalTarget: null
  });
  const showToast = vi.fn();
  const props = { speaking: false, sheetOpen: false, onDone: false, ...blockers };
  const hook = renderHook((p: BreakBlockers) => useReaderNotices(showToast, p), {
    initialProps: props
  });
  return { showToast, hook, props };
}

/** Moves one card forward after `gapMs`. */
function nextCard(gapMs: number) {
  act(() => {
    vi.advanceTimersByTime(gapMs);
    useReaderStore.setState({ currentIndex: useReaderStore.getState().currentIndex + 1 });
  });
}

const breakToasts = (showToast: ReturnType<typeof vi.fn>) =>
  showToast.mock.calls.filter(([text]) => text === breakText).length;

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
  setVisibility('visible');
});

describe('gentle break suggestion', () => {
  it('suggests a pause once after 25 minutes of reading', () => {
    const { showToast } = setup(true);
    for (let i = 0; i < 12; i += 1) nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(0);
    nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(1);
    for (let i = 0; i < 20; i += 1) nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(1);
  });

  it('a phone left on one card does not count', () => {
    const { showToast } = setup(true);
    for (let i = 0; i < 5; i += 1) nextCard(60 * MIN);
    expect(breakToasts(showToast)).toBe(0);
  });

  it('time in the background does not count', () => {
    const { showToast } = setup(true);
    for (let i = 0; i < 11; i += 1) nextCard(2 * MIN);
    setVisibility('hidden');
    act(() => {
      vi.advanceTimersByTime(60 * MIN);
    });
    setVisibility('visible');
    nextCard(1_000);
    expect(breakToasts(showToast)).toBe(0);
  });

  it('waits while read-aloud speaks, then comes with the next card', () => {
    const { showToast, hook, props } = setup(true, { speaking: true });
    for (let i = 0; i < 14; i += 1) nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(0);
    hook.rerender({ ...props, speaking: false });
    expect(breakToasts(showToast)).toBe(0);
    nextCard(1_000);
    expect(breakToasts(showToast)).toBe(1);
  });

  it('a new text starts a new session', () => {
    const { showToast } = setup(true);
    for (let i = 0; i < 12; i += 1) nextCard(2 * MIN);
    act(() => useReaderStore.setState({ activeDoc: { id: 'd2' } as never, currentIndex: 0 }));
    nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(0);
  });

  it('is silent when the setting is off', () => {
    const { showToast } = setup(false);
    for (let i = 0; i < 30; i += 1) nextCard(2 * MIN);
    expect(breakToasts(showToast)).toBe(0);
  });
});
