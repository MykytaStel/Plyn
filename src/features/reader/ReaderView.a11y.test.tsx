import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { splitTextIntoCards } from '../../core/splitter/splitter';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { ReaderView } from './ReaderView';

const text = Array.from({ length: 900 }, () => 'слово').join(' ') + '.';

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
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  const cards = splitTextIntoCards(text, { lengthPreset: 'medium' });
  useReaderStore.setState({
    activeDoc: {
      id: 'd',
      title: 'T',
      text,
      charOffset: 0,
      createdAt: 0,
      updatedAt: 0,
      bookmarkOffsets: []
    } as never,
    cards,
    currentIndex: 0
  });
});

describe('reader progress', () => {
  it('opens the scrubber from a keyboard-reachable button', async () => {
    render(<ReaderView />);
    const button = screen.getByRole('button', { name: uk.reader.progressHint });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('slider')).toBeNull();
    await userEvent.setup().click(button);
    expect(screen.getByRole('slider')).toBeTruthy();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps the progressbar a plain read-out', () => {
    render(<ReaderView />);
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('tabindex')).toBeNull();
    expect(bar.onclick).toBeNull();
  });
});
