import { renderHook } from '@testing-library/react';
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
