import 'fake-indexeddb/auto';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { splitTextIntoCards } from '../../core/splitter/splitter';
import { en } from '../../i18n/locales/en';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { ReaderView } from './ReaderView';

const text = Array.from({ length: 30 }, (_, i) => `Речення номер ${i + 1} тут.`).join(' ');

function openWithReentry(at: number) {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  const cards = splitTextIntoCards(text, { lengthPreset: 'short' });
  const offset = cards[at].startOffset;
  useReaderStore.setState({
    activeDoc: {
      id: 'd',
      title: 'T',
      text,
      charOffset: offset,
      currentIndex: at,
      totalCards: cards.length,
      createdAt: 0,
      updatedAt: 0,
      bookmarkOffsets: []
    } as never,
    cards,
    currentIndex: at,
    reentry: { offset, sentence: 'Речення перед місцем.' }
  });
  return cards;
}

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
  );
  Element.prototype.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  useReaderStore.setState({ activeDoc: null, reentry: null });
});

describe('reader re-entry line (0.35)', () => {
  it('shows what came just before on the saved card only', () => {
    openWithReentry(2);
    const { container } = render(<ReaderView />);
    const lines = container.querySelectorAll('.card-context.is-reentry');
    expect(lines).toHaveLength(1);
    expect(lines[0].closest('.card-slide')?.getAttribute('data-index')).toBe('2');
    expect(screen.getByText('Речення перед місцем.', { exact: false })).toBeTruthy();
  });

  it('is announced before the card text when the text opens', async () => {
    const cards = openWithReentry(2);
    const { container } = render(<ReaderView />);
    const live = container.querySelector('[aria-live="polite"].sr-only');
    await waitFor(() =>
      expect(live?.textContent).toBe(
        `${uk.reader.reentryLabel} Речення перед місцем. ${cards[2].text.trim()}`
      )
    );
  });

  it('speaks each part in its own language (0.35.1)', async () => {
    // English UI, a Ukrainian sentence before the place, an English card.
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, language: 'en' });
    const enText = 'A calm card in English, read one at a time.';
    useReaderStore.setState({
      activeDoc: {
        id: 'mixed',
        title: 'T',
        text: `Їх читають одну за одною. ${enText}`,
        charOffset: 26,
        createdAt: 0,
        updatedAt: 0,
        bookmarkOffsets: []
      } as never,
      cards: [{ index: 0, text: enText, startOffset: 26, endOffset: 26 + enText.length }],
      currentIndex: 0,
      reentry: { offset: 26, sentence: 'Їх читають одну за одною.' }
    });
    const { container } = render(<ReaderView />);
    const live = container.querySelector<HTMLElement>('[aria-live="polite"].sr-only')!;
    await waitFor(() => expect(live.textContent).toContain(enText));
    expect(live.textContent).toBe(`${en.reader.reentryLabel} Їх читають одну за одною. ${enText}`);
    expect(live.getAttribute('lang')).toBe('en');
    const parts = [...live.querySelectorAll('span[lang]')].map((el) => [el.textContent, el.getAttribute('lang')]);
    expect(parts).toEqual([
      [en.reader.reentryLabel, 'en'],
      ['Їх читають одну за одною.', 'uk'],
      [enText, 'en']
    ]);
  });

  it('is gone after a move to the next card', () => {
    openWithReentry(2);
    const { container } = render(<ReaderView />);
    act(() => useReaderStore.getState().setCurrentIndex(3, false));
    expect(container.querySelector('.card-context.is-reentry')).toBeNull();
    expect(screen.queryByText(uk.reader.reentryLabel, { exact: false })).toBeNull();
  });
});
