import { describe, expect, it } from 'vitest';
import { splitTextIntoCards } from '../splitter/splitter';
import { formatBookmarksAsMarkdown } from './bookmarksMarkdown';

describe('formatBookmarksAsMarkdown', () => {
  it('exports bookmarked cards with optional notes in clean Markdown', () => {
    const text = 'Перша важлива думка.\n\nДругий абзац для нотатки.';
    const cards = splitTextIntoCards(text, { lengthPreset: 'medium' });

    const md = formatBookmarksAsMarkdown({
      title: 'Конспект',
      cards,
      bookmarkOffsets: [cards[0].startOffset, cards[1].startOffset],
      bookmarkNotes: { [String(cards[1].startOffset)]: 'Повернутися перед зустріччю' },
      labels: { bookmarks: 'Закладки', card: 'Картка {n}', note: 'Нотатка' }
    });

    expect(md).toContain('# Конспект — Закладки');
    expect(md).toContain('> Перша важлива думка.');
    expect(md).toContain('**Нотатка:** Повернутися перед зустріччю');
  });

  it('uses the given labels for headings', () => {
    const cards = splitTextIntoCards('First idea.\n\nSecond idea.', { lengthPreset: 'medium' });
    const md = formatBookmarksAsMarkdown({
      title: 'Notes',
      cards,
      bookmarkOffsets: [cards[1].startOffset],
      bookmarkNotes: { [String(cards[1].startOffset)]: 'Check later' },
      labels: { bookmarks: 'Bookmarks', card: 'Card {n}', note: 'Note' }
    });
    expect(md).toContain('# Notes — Bookmarks');
    expect(md).toContain('### Card 2');
    expect(md).toContain('**Note:** Check later');
  });

  it('keeps the existing format byte-for-byte without valid highlights', () => {
    const text = 'First idea.\n\nSecond idea.';
    const cards = splitTextIntoCards(text, { lengthPreset: 'medium' });
    const input = {
      title: 'Notes', cards, bookmarkOffsets: [cards[0].startOffset],
      labels: { bookmarks: 'Bookmarks', card: 'Card {n}', note: 'Note' }
    };
    const baseline = '# Notes — Bookmarks\n\n### Card 1\n> First idea.\n';
    expect(formatBookmarksAsMarkdown(input)).toBe(baseline);
    expect(formatBookmarksAsMarkdown({
      ...input, quotes: { text, ranges: [{ start: -1, end: 2 }], heading: 'Quotes' }
    })).toBe(baseline);
  });

  it('exports exact multiline quotes in text order, independently of card length', () => {
    const text = 'One sentence.\n\n🌱 Two sentences. Final idea.';
    const quotes = {
      text, heading: 'Quotes',
      ranges: [{ start: 17, end: text.length }, { start: 4, end: 19 }, { start: 4, end: 19 }],
    };
    const input = {
      title: 'Notes', bookmarkOffsets: [],
      labels: { bookmarks: 'Bookmarks', card: 'Card {n}', note: 'Note' },
      quotes
    };
    const short = formatBookmarksAsMarkdown({
      ...input, cards: splitTextIntoCards(text, { lengthPreset: 'short' })
    });
    const long = formatBookmarksAsMarkdown({
      ...input, cards: splitTextIntoCards(text, { lengthPreset: 'long' })
    });
    expect(short).toBe(long);
    expect(short).toBe('# Notes — Bookmarks\n\n## Quotes\n\n> sentence.\n>\n> 🌱 T\n\n> Two sentences. Final idea.\n');
  });

});
