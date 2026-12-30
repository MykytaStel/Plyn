import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadingCard } from '../../../core/models/types';
import { useReaderStore } from '../../../store/useReaderStore';
import {
  lastNavSource,
  markNextNavSource,
  quietResplit,
  resetNavSource,
  settleRefit,
  useCardNavigation
} from './useCardNavigation';

const cards: ReadingCard[] = [0, 1].map((index) => ({
  index,
  text: `Card ${index}.`,
  startOffset: index * 10,
  endOffset: index * 10 + 7
}));

let feed: HTMLDivElement;
let body: HTMLDivElement;
let scrollTop = 0;

beforeEach(() => {
  resetNavSource();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  feed = document.createElement('div');
  feed.scrollTo = vi.fn();
  const slide = document.createElement('article');
  slide.className = 'card-slide is-overflowing';
  slide.dataset.index = '0';
  body = document.createElement('div');
  body.className = 'card-body';
  Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 900 });
  Object.defineProperty(body, 'clientHeight', { configurable: true, value: 300 });
  Object.defineProperty(body, 'scrollTop', { configurable: true, get: () => scrollTop });
  body.scrollBy = vi.fn();
  slide.append(body);
  feed.append(slide);
  document.body.append(feed);
  scrollTop = 0;
  useReaderStore.setState({
    activeDoc: null,
    cards,
    currentIndex: 0
  });
});

afterEach(() => {
  feed.remove();
  vi.unstubAllGlobals();
});

function nav() {
  return renderHook(() =>
    useCardNavigation({
      feedRef: { current: feed },
      sentenceFocus: false,
      anchorMode: false,
      onReachDone: () => {}
    })
  ).result.current;
}

describe('a card that scrolls inside', () => {
  it('the next key scrolls the card before turning it', () => {
    nav().advanceStep();
    expect(body.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 240 }));
    expect(feed.scrollTo).not.toHaveBeenCalled();
  });

  it('at its end the next key turns the card', () => {
    scrollTop = 600;
    nav().advanceStep();
    expect(body.scrollBy).not.toHaveBeenCalled();
    expect(feed.scrollTo).toHaveBeenCalled();
  });

  it('the previous key scrolls back up first', () => {
    scrollTop = 600;
    nav().retreatStep();
    expect(body.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: -240 }));
    expect(feed.scrollTo).not.toHaveBeenCalled();
  });
});


describe('opening a reader', () => {
  it('restores the saved position and keyboard focus before the first key can turn a card', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    feed.tabIndex = 0;
    Object.defineProperty(feed, 'clientHeight', { configurable: true, value: 600 });
    useReaderStore.setState({
      activeDoc: {
        id: 'resume', schemaVersion: 1, title: 'Resume', text: 'Card 0.  Card 1.',
        charOffset: 10, currentIndex: 1, totalCards: 2, bookmarkOffsets: [],
        createdAt: 0, updatedAt: 0
      },
      currentIndex: 1
    });
    const ref = { current: feed };
    const hook = renderHook(() => useCardNavigation({
      feedRef: ref, sentenceFocus: false, anchorMode: false, onReachDone: () => {}
    }));
    try {
      expect(feed.scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: 'instant' });
      expect(document.activeElement).toBe(feed);
      act(() => hook.result.current.scrollToCard(0, 'instant'));
      act(() => frames.splice(0).forEach((frame) => frame(0)));
      expect(feed.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
    } finally {
      hook.unmount();
      useReaderStore.setState({ activeDoc: null, currentIndex: 0 });
    }
  });
});

describe('far jumps with a virtualized feed', () => {
  it('commits the latest window jump before a following key and ignores a stale observer', () => {
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { callbacks.push(callback); }
      observe() {}
      disconnect() {}
    });
    const oldAction = useReaderStore.getState().setCurrentIndex;
    const longCards = Array.from({ length: 30 }, (_, index) => ({
      index, text: `Card ${index}.`, startOffset: index * 10, endOffset: index * 10 + 7
    }));
    const setIndex = vi.fn((index: number) => useReaderStore.setState({ currentIndex: index }));
    const ref = { current: feed };
    const onReachDone = vi.fn();
    useReaderStore.setState({ cards: longCards, currentIndex: 29, setCurrentIndex: setIndex });
    Object.defineProperty(feed, 'clientHeight', { configurable: true, value: 600 });
    const hook = renderHook(() => useCardNavigation({
      feedRef: ref, sentenceFocus: false, anchorMode: false, onReachDone
    }));
    try {
      const stale = callbacks[callbacks.length - 1];
      act(() => {
        hook.result.current.scrollToCard(0, 'instant');
        hook.result.current.scrollToCard(1, 'instant');
      });
      expect(feed.scrollTo).toHaveBeenCalledTimes(1);
      expect(feed.scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: 'instant' });
      expect(useReaderStore.getState().currentIndex).toBe(1);
      const detached = document.createElement('article');
      detached.dataset.index = '29';
      act(() => stale([
        { target: detached, isIntersecting: true, intersectionRatio: 1,
          boundingClientRect: detached.getBoundingClientRect(), intersectionRect: detached.getBoundingClientRect(),
          rootBounds: feed.getBoundingClientRect(), time: 0 }
      ], {} as IntersectionObserver));
      expect(useReaderStore.getState().currentIndex).toBe(1);
      expect(onReachDone).not.toHaveBeenCalled();
    } finally {
      hook.unmount();
      useReaderStore.setState({ cards, currentIndex: 0, setCurrentIndex: oldAction });
    }
  });
});

describe('quietResplit', () => {
  it('settles when the jump to the card throws', async () => {
    const done = quietResplit(
      async () => 1,
      () => {
        throw new Error('no feed');
      }
    );
    await expect(done).rejects.toThrow('no feed');
    // The hold settled: the next read uses it up, and the one after is heard.
    lastNavSource(1);
    expect(lastNavSource(2)).not.toBe('refit');
  }, 1000);
});

describe('nav source', () => {
  it('a key ends the hold for the read, but not for a re-split started after it', () => {
    markNextNavSource('refit');
    markNextNavSource('keys');
    // The reader moved on: their card is heard.
    expect(lastNavSource(0)).toBe('keys');
    // A second re-split starts, then the first one settles.
    markNextNavSource('refit');
    settleRefit(0);
    expect(lastNavSource()).toBe('refit');
    settleRefit(0);
    expect(lastNavSource(0)).toBe('keys');
  });
});
