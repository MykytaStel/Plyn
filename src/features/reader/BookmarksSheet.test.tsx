import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentChapter } from '../../core/models/types';
import { splitTextIntoCards } from '../../core/splitter/splitter';
import { uk } from '../../i18n/locales/uk';
import { BookmarksSheet, currentChapterIndex } from './BookmarksSheet';
import { saveFile } from '../../services/files/saveFile';

vi.mock('../../services/files/saveFile', () => ({ saveFile: vi.fn<typeof saveFile>().mockResolvedValue('downloaded') }));

const TEXT = ['Розділ 1', 'Перший абзац.', 'Розділ 2', 'Другий абзац.', 'Розділ 3', 'Третій абзац.'].join('\n\n');
const CHAPTERS: DocumentChapter[] = ['Розділ 1', 'Розділ 2', 'Розділ 3'].map((title) => ({
  title,
  offset: TEXT.indexOf(title),
  level: 0
}));
const cards = splitTextIntoCards(TEXT, { lengthPreset: 'short' });

function renderSheet(props: Partial<Parameters<typeof BookmarksSheet>[0]> = {}) {
  const onSelectCard = vi.fn();
  render(
    <BookmarksSheet
      docTitle="Книга"
      cards={cards}
      bookmarkOffsets={[]}
      bookmarkNotes={{}}
      onSaveNote={() => {}}
      onSelectCard={onSelectCard}
      onClose={() => {}}
      {...props}
    />
  );
  return { onSelectCard };
}

describe('BookmarksSheet with a table of contents', () => {
  it('opens on the contents, marks where you are, and jumps to a chapter', async () => {
    const { onSelectCard } = renderSheet({
      chapters: CHAPTERS,
      currentOffset: CHAPTERS[1].offset + 3
    });

    expect(screen.getByRole('dialog', { name: uk.bookmarks.titleWithContents })).toBeTruthy();
    const list = screen.getByRole('list', { name: uk.bookmarks.contents });
    const items = within(list).getAllByRole('button');
    expect(items).toHaveLength(3);
    expect(items[1].getAttribute('aria-current')).toBe('location');

    await userEvent.click(within(list).getByRole('button', { name: /Розділ 3/ }));
    const target = cards.findIndex((c) => c.startOffset <= CHAPTERS[2].offset && CHAPTERS[2].offset < c.endOffset);
    expect(onSelectCard).toHaveBeenCalledWith(target);
  });

  it('switches to bookmarks', async () => {
    renderSheet({ chapters: CHAPTERS });
    await userEvent.click(screen.getByRole('button', { name: uk.bookmarks.title }));
    expect(screen.queryByRole('list', { name: uk.bookmarks.contents })).toBeNull();
    expect(screen.getByText(uk.bookmarks.empty)).toBeTruthy();
  });

  it('shows plain bookmarks for a text without contents', () => {
    renderSheet();
    expect(screen.getByRole('dialog', { name: uk.bookmarks.title })).toBeTruthy();
    expect(screen.queryByRole('group', { name: uk.bookmarks.view })).toBeNull();
  });
});

describe('currentChapterIndex', () => {
  it('is the last chapter starting at or before the offset', () => {
    expect(currentChapterIndex(CHAPTERS, 0)).toBe(0);
    expect(currentChapterIndex(CHAPTERS, CHAPTERS[2].offset)).toBe(2);
    expect(currentChapterIndex([{ title: 'Late', offset: 10, level: 0 }], 3)).toBe(-1);
  });
});


describe('saved quotations', () => {
  const start = TEXT.indexOf('Другий абзац.');
  const range = { start, end: start + 'Другий абзац.'.length };
  const onRemove = vi.fn();

  it('shows an exact quote, jumps to its card, and permits removal', async () => {
    const { onSelectCard } = renderSheet({
      quotes: { text: TEXT, ranges: [range, range, { start: -1, end: 10 }], onRemove }
    });
    const dialog = screen.getByRole('dialog', { name: 'Закладки й цитати' });
    const list = within(dialog).getByRole('list', { name: 'Цитати' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(uk.bookmarks.empty)).toBeNull();
    await userEvent.click(within(list).getByRole('button', { name: /Другий абзац/ }));
    const target = cards.findIndex((c) => c.startOffset <= start && start < c.endOffset);
    expect(onSelectCard).toHaveBeenCalledWith(target);
    await userEvent.click(within(list).getByRole('button', { name: 'Видалити цитату 1' }));
    expect(onRemove).toHaveBeenCalledWith(range);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Закрити закладки й цитати' }));
  });

  it('exports quotes without requiring a bookmark and keeps the exact text', async () => {
    vi.mocked(saveFile).mockClear();
    renderSheet({ quotes: { text: TEXT, ranges: [range], onRemove } });
    await userEvent.click(screen.getByRole('button', { name: '.md' }));
    const file = vi.mocked(saveFile).mock.calls[0][0];
    expect(file.name).toMatch(/-bookmarks\.md$/);
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
    expect(text).toContain('## Цитати\n\n> Другий абзац.');
  });

  it('keeps contents first and counts quotes in the saved-items tab', async () => {
    renderSheet({ chapters: CHAPTERS, quotes: { text: TEXT, ranges: [range], onRemove } });
    expect(screen.getByRole('dialog', { name: 'Зміст, закладки й цитати' })).toBeTruthy();
    expect(screen.getByRole('list', { name: uk.bookmarks.contents })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Закладки й цитати · 1' }));
    expect(screen.getByRole('list', { name: 'Цитати' })).toBeTruthy();
  });
});
