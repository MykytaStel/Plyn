import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeSpeech, voice, type FakeSpeech } from '../../../test/fakeSpeech';
import type { ReadingCard } from '../../core/models/types';
import { format, plural } from '../../i18n';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { markNextNavSource, resetNavSource, settleRefit } from './hooks/useCardNavigation';
import { ReaderView } from './ReaderView';

function makeCards(texts: string[]): ReadingCard[] {
  let offset = 0;
  return texts.map((text, index) => {
    const card = { index, text, startOffset: offset, endOffset: offset + text.length };
    offset += text.length + 1;
    return card;
  });
}

const UK_TEXTS = ['Перша картка тут.', 'Друга картка тут.', 'Третя картка тут.'];

function open(id: string, texts: string[], index = 0) {
  const cards = makeCards(texts);
  useReaderStore.setState({
    activeDoc: {
      id,
      title: 'T',
      text: texts.join(' '),
      charOffset: 0,
      createdAt: 0,
      updatedAt: 0,
      bookmarkOffsets: []
    } as never,
    cards,
    currentIndex: index
  });
  return cards;
}

/** The announcer is the status region that is not the toast. */
function announcer(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.sr-only[aria-live="polite"]');
  if (!el) throw new Error('no announcer');
  return el;
}

async function frames(n = 3) {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
  }
}

let fake: FakeSpeech;
const observers: Array<{ callback: IntersectionObserverCallback }> = [];

/** The feed reports the slide with this index as on screen. */
function showSlide(index: number) {
  const target = document.querySelector(`.card-slide[data-index="${index}"]`);
  if (!target) throw new Error(`no slide ${index}`);
  const entry = { target, isIntersecting: true, intersectionRatio: 1 } as unknown as IntersectionObserverEntry;
  act(() => {
    for (const o of [...observers]) o.callback([entry], o as never);
  });
}

function doneText(total: number): string {
  return `${uk.reader.doneSlide.title}. ${plural(uk.reader.doneSlide.summary, total, 'uk')}`;
}

beforeEach(() => {
  resetNavSource();
  observers.length = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(public callback: IntersectionObserverCallback) {
        observers.push(this);
      }
      observe() {}
      unobserve() {}
      disconnect() {
        const at = observers.indexOf(this);
        if (at >= 0) observers.splice(at, 1);
      }
      takeRecords() {
        return [];
      }
    }
  );
  Element.prototype.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  fake = installFakeSpeech([voice('lesya', 'uk-UA')]);
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  useReaderStore.setState({
    activeDoc: null,
    recordTtsListened: vi.fn(async () => {}),
    markDocumentCompleted: vi.fn(async () => {})
  });
});
afterEach(() => {
  fake.uninstall();
  vi.unstubAllGlobals();
});

describe('card announcer', () => {
  it('region exists empty on open, then holds the first card', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    expect(announcer().getAttribute('role')).toBe('status');
    expect(announcer().textContent).toBe('');
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[0]);
  });

  it('next card replaces the text once', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    markNextNavSource('keys');
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[1]);
  });

  it('reads identical consecutive cards again', async () => {
    open('a', ['Те саме тут.', 'Те саме тут.']);
    render(<ReaderView />);
    await frames();
    expect(announcer().textContent).toBe('Те саме тут.');
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    // Cleared first, so the region changes and is read again.
    expect(announcer().textContent).toBe('');
    await frames();
    expect(announcer().textContent).toBe('Те саме тут.');
  });

  it('silent while speaking', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    fireEvent.click(screen.getByRole('button', { name: uk.reader.speak }));
    act(() => fake.start());
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[0]);
  });

  it('switching documents announces only the new card', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    act(() => {
      open('b', ['Інший текст тут.', 'Ще один тут.']);
    });
    await frames();
    expect(announcer().textContent).toBe('Інший текст тут.');
  });

  it('a re-split is silent', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    markNextNavSource('refit');
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[0]);
  });

  it('a re-split stays silent however long it takes', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    const start = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(start);
    markNextNavSource('refit');
    // A big book: the split settles long after the mark.
    now.mockReturnValue(start + 10_000);
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    settleRefit(2);
    await frames();
    now.mockRestore();
    expect(announcer().textContent).toBe(UK_TEXTS[0]);
  });

  it('a key right after a re-split is announced', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    markNextNavSource('refit');
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    settleRefit(2);
    await frames();
    fireEvent.keyDown(document, { key: 'ArrowUp', code: 'ArrowUp' });
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[1]);
  });

  it('a re-split that keeps the card leaves the next change announced', async () => {
    open('a', UK_TEXTS);
    render(<ReaderView />);
    await frames();
    markNextNavSource('refit');
    settleRefit(0);
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[1]);
  });

  it('lang follows the card content, card name follows the UI', async () => {
    open('a', ['This is an English card with enough words in it.']);
    render(<ReaderView />);
    await frames();
    expect(announcer().getAttribute('lang')).toBe('en');
    const card = document.querySelector('article.card-slide') as HTMLElement;
    expect(card.getAttribute('aria-roledescription')).toBe(uk.reader.cardRole);
    expect(card.getAttribute('aria-label')).toBe(
      format(uk.reader.cardOf, { current: '1', total: '1' })
    );
  });

  it('announces the done slide when it comes into view', async () => {
    open('a', UK_TEXTS, 2);
    render(<ReaderView />);
    await frames();
    showSlide(UK_TEXTS.length);
    await frames();
    expect(announcer().textContent).toBe(doneText(UK_TEXTS.length));
  });

  it('the done slide is silent while speaking', async () => {
    open('a', UK_TEXTS, 2);
    render(<ReaderView />);
    await frames();
    fireEvent.click(screen.getByRole('button', { name: uk.reader.speak }));
    act(() => fake.start());
    showSlide(UK_TEXTS.length);
    await frames();
    expect(announcer().textContent).toBe(UK_TEXTS[2]);
  });
});
