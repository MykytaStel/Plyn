import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardLengthPreset, ReadingCard } from '../../../core/models/types';
import { DEFAULT_SETTINGS } from '../../../services/storage/settingsStorage';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { installFakeSpeech, type FakeSpeech } from '../../../../test/fakeSpeech';
import { lastNavSource, resetNavSource } from './useCardNavigation';
import { useCardFit } from './useCardFit';
import { useSpeech } from './useSpeech';

const cards: ReadingCard[] = [0, 1, 2].map((index) => ({
  index,
  text: `Card ${index}.`,
  startOffset: index * 10,
  endOffset: index * 10 + 7
}));

/** Whether the active card's text is taller than its slide, by split length. */
let overflowsAt: (preset: CardLengthPreset) => boolean;
let splitAt: CardLengthPreset;
let recalc: ReturnType<typeof vi.fn>;
let feed: HTMLDivElement;
const scrollToCard = vi.fn();

function buildFeed() {
  feed = document.createElement('div');
  for (const card of cards) {
    const slide = document.createElement('article');
    slide.className = 'card-slide';
    slide.dataset.index = String(card.index);
    const body = document.createElement('div');
    body.className = 'card-body';
    slide.append(body);
    feed.append(slide);
  }
  document.body.append(feed);
}

async function frames(n = 8) {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
  }
}

function wait(ms: number) {
  return act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

function renderFit(setting: CardLengthPreset, paused = false) {
  splitAt = setting;
  return renderHook(
    ({ setting: s, paused: p }: { setting: CardLengthPreset; paused: boolean }) =>
      useCardFit({
        feedRef: { current: feed },
        setting: s,
        cards: useReaderStore.getState().cards,
        currentIndex: 0,
        scrollToCard,
        paused: p
      }),
    { initialProps: { setting, paused } }
  );
}

function resize(width: number, height: number) {
  setViewport(width, height);
  act(() => void window.dispatchEvent(new Event('resize')));
}

/** Past the resize debounce, then layout. */
async function afterResize() {
  await wait(200);
  await frames();
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

function calls(): CardLengthPreset[] {
  return recalc.mock.calls.map((c) => c[0] as CardLengthPreset);
}

beforeEach(() => {
  resetNavSource();
  setViewport(400, 800);
  buildFeed();
  overflowsAt = () => true;
  scrollToCard.mockClear();
  recalc = vi.fn(async (preset: CardLengthPreset) => {
    splitAt = preset;
    return 0;
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('card-body') && overflowsAt(splitAt) ? 900 : 300;
    }
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('card-body') ? 300 : 0;
    }
  });
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  useReaderStore.setState({
    activeDoc: { id: 'a', text: 'x', charOffset: 0, bookmarkOffsets: [] } as never,
    cards,
    currentIndex: 0,
    recalculateCards: recalc as never
  });
});

afterEach(() => {
  feed.remove();
  delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
});

describe('useCardFit', () => {
  it('steps down once when the active card overflows', async () => {
    overflowsAt = (p) => p === 'long';
    const { result } = renderFit('long');
    await frames();
    expect(calls()).toEqual(['medium']);
    expect(result.current.effective).toBe('medium');
    expect(result.current.overflowingLast).toBe(false);
    // The jump to the card is instant, and the re-split stayed quiet.
    expect(scrollToCard).toHaveBeenCalledWith(0, 'instant');
    expect(lastNavSource()).toBe('refit');
    // The Settings value is never written.
    expect(useSettingsStore.getState().cardLength).toBe(DEFAULT_SETTINGS.cardLength);
  });

  it('stops at short and marks the card overflowing', async () => {
    const { result } = renderFit('medium');
    await frames();
    expect(calls()).toEqual(['short']);
    expect(result.current.effective).toBe('short');
    expect(result.current.overflowingLast).toBe(true);
  });

  it('leaves a card that fits alone', async () => {
    overflowsAt = () => false;
    const { result } = renderFit('long');
    await frames();
    expect(calls()).toEqual([]);
    expect(result.current.effective).toBe('long');
    expect(result.current.overflowingLast).toBe(false);
  });

  it('grows back after resize', async () => {
    overflowsAt = (p) => p === 'long';
    const { result } = renderFit('long');
    await frames();
    expect(calls()).toEqual(['medium']);
    overflowsAt = () => false;
    setViewport(800, 900);
    act(() => void window.dispatchEvent(new Event('resize')));
    await afterResize();
    expect(calls()).toEqual(['medium', 'long']);
    expect(result.current.effective).toBe('long');
  });

  it('a window drag re-splits once, after it stops', async () => {
    // Long cards overflow only on a narrow window.
    overflowsAt = (p) => p === 'long' && window.innerWidth < 600;
    setViewport(500, 800);
    renderFit('long');
    await frames();
    expect(calls()).toEqual(['medium']);
    for (const width of [700, 500, 700, 500, 700]) {
      resize(width, 800);
      await wait(40);
    }
    await afterResize();
    expect(calls()).toEqual(['medium', 'long']);
  });

  it('waits behind an open sheet and fits once it closes', async () => {
    overflowsAt = () => false;
    const { rerender } = renderFit('long', true);
    await frames();
    // A keyboard that resizes the viewport while a note is typed.
    overflowsAt = (p) => p === 'long';
    resize(400, 500);
    await afterResize();
    resize(400, 800);
    await afterResize();
    expect(calls()).toEqual([]);
    rerender({ setting: 'long', paused: false });
    await frames();
    expect(calls()).toEqual(['medium']);
  });

  it('grows back after a font size change', async () => {
    overflowsAt = (p) => p === 'long';
    const { result } = renderFit('long');
    await frames();
    overflowsAt = () => false;
    act(() => useSettingsStore.setState({ fontSize: DEFAULT_SETTINGS.fontSize - 4 }));
    await afterResize();
    expect(calls()).toEqual(['medium', 'long']);
    expect(result.current.effective).toBe('long');
  });

  it('grows back after anchor or sentence focus changes', async () => {
    overflowsAt = (p) => p === 'long';
    const { result } = renderFit('long');
    await frames();
    overflowsAt = () => false;
    act(() => useSettingsStore.setState({ anchorMode: !DEFAULT_SETTINGS.anchorMode }));
    await afterResize();
    expect(calls()).toEqual(['medium', 'long']);
    expect(result.current.effective).toBe('long');
    overflowsAt = (p) => p === 'long';
    act(() => useSettingsStore.setState({ sentenceFocus: !DEFAULT_SETTINGS.sentenceFocus }));
    await afterResize();
    expect(calls()).toEqual(['medium', 'long', 'medium']);
  });

  it('a new system text size counts as new conditions', async () => {
    overflowsAt = (p) => p === 'long';
    renderFit('long');
    await frames();
    overflowsAt = () => false;
    document.documentElement.style.fontSize = '14px';
    try {
      act(() => void window.dispatchEvent(new Event('resize')));
      await afterResize();
      expect(calls()).toEqual(['medium', 'long']);
      // Back from iOS Settings with a new text size: the page only becomes visible.
      overflowsAt = (p) => p === 'long';
      document.documentElement.style.fontSize = '22px';
      act(() => void document.dispatchEvent(new Event('visibilitychange')));
      await afterResize();
      expect(calls()).toEqual(['medium', 'long', 'medium']);
    } finally {
      document.documentElement.style.fontSize = '';
    }
  });

  it('never re-splits twice for the same size', async () => {
    renderFit('long');
    await frames();
    expect(calls()).toEqual(['medium', 'short']);
    act(() => {
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('resize'));
    });
    await afterResize();
    expect(calls()).toEqual(['medium', 'short']);
  });

  it('a new length in Settings forgets the fit', async () => {
    const { result, rerender } = renderFit('long');
    await frames();
    expect(calls()).toEqual(['medium', 'short']);
    overflowsAt = () => false;
    act(() => {
      result.current.resetTo('medium');
      rerender({ setting: 'medium', paused: false });
    });
    await frames();
    expect(calls()).toEqual(['medium', 'short', 'medium']);
    expect(result.current.effective).toBe('medium');
  });

  describe('while read-aloud speaks', () => {
    let fake: FakeSpeech;
    beforeEach(() => {
      fake = installFakeSpeech();
      useSettingsStore.setState({ ttsAutoAdvance: true });
      useReaderStore.setState({ recordTtsListened: vi.fn(async () => {}) as never });
    });
    afterEach(() => fake.uninstall());

    /** Read-aloud and the fit together, wired as the reader wires them. */
    function renderListening(setting: CardLengthPreset) {
      splitAt = setting;
      return renderHook(() => {
        const speech = useSpeech({ scrollToCard });
        const fit = useCardFit({
          feedRef: { current: feed },
          setting,
          cards: useReaderStore((s) => s.cards),
          currentIndex: useReaderStore((s) => s.currentIndex),
          scrollToCard,
          paused: speech.isSpeaking
        });
        return { speech, fit };
      });
    }

    it('keeps reading: an overflowing card waits, and is fitted once it stops', async () => {
      overflowsAt = () => false;
      const { result } = renderListening('long');
      await frames();
      act(() => result.current.speech.toggleSpeech());
      act(() => fake.start());
      expect(result.current.speech.isSpeaking).toBe(true);
      // The next card is too tall for its slide while the voice reads on.
      overflowsAt = (p) => p === 'long';
      act(() => fake.end());
      act(() => fake.start());
      act(() => useReaderStore.setState({ currentIndex: 1 }));
      setViewport(380, 700);
      act(() => void window.dispatchEvent(new Event('resize')));
      await wait(200);
      await frames();
      expect(calls()).toEqual([]);
      expect(result.current.speech.isSpeaking).toBe(true);
      // Stop: the waiting fit runs, once.
      act(() => result.current.speech.toggleSpeech());
      await frames();
      expect(calls()).toEqual(['medium']);
    });
  });
});

describe('useCardFit with the re-entry line (0.35.1)', () => {
  /** Puts a re-entry line of `height` px on card 0 and makes the body that much taller. */
  function withReentryLine(height: number, textHeight: number) {
    const body = feed.querySelector<HTMLElement>('.card-slide[data-index="0"] .card-body')!;
    const line = document.createElement('p');
    line.className = 'card-context is-reentry';
    line.getBoundingClientRect = () => ({ height }) as DOMRect;
    body.prepend(line);
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: textHeight + height });
  }

  it('does not shorten the cards when only the line makes the card overflow', async () => {
    withReentryLine(100, 280);
    const { result } = renderFit('long');
    await frames();
    expect(calls()).toEqual([]);
    expect(result.current.effective).toBe('long');
    // That one card scrolls inside while the line is there.
    expect(result.current.overflowingLast).toBe(true);
  });

  it('still steps down when the text itself overflows', async () => {
    withReentryLine(100, 600);
    renderFit('long');
    await frames();
    expect(calls()[0]).toBe('medium');
  });
});
