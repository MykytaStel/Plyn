import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCardNavigation } from '../../features/reader/hooks/useCardNavigation';
import { useReaderStore } from '../../store/useReaderStore';
import { prefersReducedMotion } from './motion';

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: matches && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn()
    }))
  );
}

function scrollBehaviorFor(reduce: boolean): unknown {
  stubMatchMedia(reduce);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  const cards = Array.from({ length: 6 }, (_, index) => ({
    index,
    text: `card ${index}`,
    startOffset: index * 10,
    endOffset: index * 10 + 6
  }));
  useReaderStore.setState({ cards, currentIndex: 3 });
  const feed = document.createElement('div');
  const scrollTo = vi.fn();
  feed.scrollTo = scrollTo as unknown as typeof feed.scrollTo;
  const { result } = renderHook(() =>
    useCardNavigation({ feedRef: { current: feed }, sentenceFocus: false, anchorMode: false, onReachDone: vi.fn() })
  );
  scrollTo.mockClear();
  result.current.scrollToCard(3);
  return scrollTo.mock.calls[0]?.[0]?.behavior;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prefersReducedMotion', () => {
  it('reads the media query', () => {
    stubMatchMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    stubMatchMedia(false);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('scrollToCard', () => {
  it('jumps instantly when reduced motion is on', () => {
    expect(scrollBehaviorFor(true)).toBe('instant');
  });
  it('scrolls smoothly otherwise', () => {
    expect(scrollBehaviorFor(false)).toBe('smooth');
  });
});
