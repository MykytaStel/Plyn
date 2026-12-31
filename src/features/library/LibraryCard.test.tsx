import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DocumentMeta } from '../../core/models/types';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useSettingsStore } from '../../store/useSettingsStore';
import { LibraryCard } from './LibraryCard';

function meta(over: Partial<DocumentMeta> = {}): DocumentMeta {
  return {
    id: 'd',
    schemaVersion: 1,
    title: 'Книга',
    charOffset: 0,
    createdAt: 0,
    updatedAt: 0,
    bookmarkOffsets: [],
    textHash: 'h',
    textLength: 1000,
    wordCount: 40000,
    totalCards: 10,
    currentIndex: 0,
    ...over
  };
}

function show(doc: DocumentMeta, wpm = 200) {
  return render(
    <LibraryCard
      doc={doc}
      wordsPerMinute={wpm}
      onOpen={() => {}}
      onRename={() => {}}
      onDelete={() => {}}
    />
  );
}

beforeEach(() => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
});

describe('LibraryCard time left', () => {
  it('shows hours for a long unread text at the given pace', () => {
    show(meta());
    expect(screen.getByText(/~3 год/)).toBeTruthy();
  });

  it('counts only the words that remain', () => {
    // Half read: 20,000 words at 200 wpm = 100 minutes, about 2 hours.
    show(meta({ charOffset: 500 }));
    expect(screen.getByText(/~2 год/)).toBeTruthy();
  });

  it('uses all words when the text length is unknown', () => {
    show(meta({ textLength: 0, charOffset: 500 }));
    expect(screen.getByText(/~3 год/)).toBeTruthy();
  });

  it('says finished, with no time, for a finished text', () => {
    show(meta({ completedOnce: true, currentIndex: 9 }));
    expect(screen.getByText(new RegExp(uk.libraryCard.finished))).toBeTruthy();
    expect(screen.queryByText(/~/)).toBeNull();
  });

  it('shows time again for a finished text that is being re-read', () => {
    show(meta({ completedOnce: true, totalCards: 9, currentIndex: 2, charOffset: 300 }));
    expect(screen.queryByText(new RegExp(uk.libraryCard.finished))).toBeNull();
    expect(screen.getByText(/~\d+ (год|хв)/)).toBeTruthy();
  });

  it('shows no time when the reader turned it off', () => {
    useSettingsStore.setState({ showTimeLeft: false });
    show(meta());
    expect(screen.queryByText(/~/)).toBeNull();
  });
});

it('renders valid source publication date and ignores invalid date without crashing',()=>{
  const {container,rerender}=show(meta({author:'Ada Example',publishedAt:'2026-12-01T23:30:00-05:00'}));
  expect(container.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-01T23:30:00-05:00');
  expect(container.querySelector('time')?.textContent).toContain('2026');
  rerender(<LibraryCard doc={meta({publishedAt:'2026-02-31'})} wordsPerMinute={200} onOpen={()=>{}} onRename={()=>{}} onDelete={()=>{}}/>);
  expect(container.querySelector('time')).toBeNull();
});
