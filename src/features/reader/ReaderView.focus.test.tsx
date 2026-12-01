import 'fake-indexeddb/auto';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { splitTextIntoCards } from '../../core/splitter/splitter';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { ReaderView } from './ReaderView';

const text = Array.from({ length: 300 }, () => 'слово').join(' ') + '.';

function openDoc(id: string) {
  useReaderStore.setState({
    activeDoc: {
      id,
      title: 'T',
      text,
      charOffset: 0,
      createdAt: 0,
      updatedAt: 0,
      bookmarkOffsets: []
    } as never,
    cards: splitTextIntoCards(text, { lengthPreset: 'medium' }),
    currentIndex: 0
  });
}

const reader = () => document.querySelector('.view-reader')!;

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
  useReaderStore.setState({ activeDoc: null });
});

describe('start in quiet mode', () => {
  it('opens a text in zen, quietly, without counting it as a choice', () => {
    const recordZenModeUsed = vi.fn(async () => {});
    useReaderStore.setState({ recordZenModeUsed });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, startInZen: true });
    openDoc('a');
    render(<ReaderView />);
    expect(reader().classList.contains('is-zen')).toBe(true);
    expect(screen.queryByText(uk.reader.toasts.zenOn)).toBeNull();
    expect(recordZenModeUsed).not.toHaveBeenCalled();
  });

  it('applies again to the next text', () => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, startInZen: true });
    openDoc('a');
    render(<ReaderView />);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
    });
    expect(reader().classList.contains('is-zen')).toBe(false);
    act(() => openDoc('b'));
    expect(reader().classList.contains('is-zen')).toBe(true);
  });

  it('stays off by default', () => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    openDoc('a');
    render(<ReaderView />);
    expect(reader().classList.contains('is-zen')).toBe(false);
  });
});
