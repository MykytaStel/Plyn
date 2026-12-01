import { describe, expect, it } from 'vitest';
import {
  ANNOUNCE_SCROLL_CHANGES,
  announcementText,
  shouldAnnounceCard,
  shouldAnnounceDone,
  type AnnounceInput
} from './announce';

const base: AnnounceInput = {
  index: 5,
  previousIndex: 4,
  docId: 'a',
  previousDocId: 'a',
  speaking: false,
  sheetOpen: false,
  toastShowing: false,
  focusInCard: false,
  announceScroll: true,
  source: 'keys'
};
const SOURCES: AnnounceInput['source'][] = ['keys', 'scroll', 'open', 'refit'];

describe('shouldAnnounceCard', () => {
  it('announces a card reached by keys', () => {
    expect(shouldAnnounceCard(base)).toBe(true);
  });

  it('stays silent while read-aloud speaks', () => {
    for (const source of SOURCES) {
      expect(shouldAnnounceCard({ ...base, source, speaking: true })).toBe(false);
    }
  });

  it('stays silent with a sheet open', () => {
    expect(shouldAnnounceCard({ ...base, sheetOpen: true })).toBe(false);
  });

  it('a toast showing wins', () => {
    expect(shouldAnnounceCard({ ...base, toastShowing: true })).toBe(false);
    expect(shouldAnnounceCard({ ...base, toastShowing: false })).toBe(true);
  });

  it('stays silent when focus is inside the card', () => {
    expect(shouldAnnounceCard({ ...base, focusInCard: true })).toBe(false);
  });

  it('scroll changes follow the switch', () => {
    expect(shouldAnnounceCard({ ...base, source: 'scroll', announceScroll: true })).toBe(true);
    expect(shouldAnnounceCard({ ...base, source: 'scroll', announceScroll: false })).toBe(false);
  });

  it('same card again is not announced', () => {
    expect(shouldAnnounceCard({ ...base, index: 4, previousIndex: 4 })).toBe(false);
  });

  it('a new document announces its first card', () => {
    expect(
      shouldAnnounceCard({
        ...base,
        source: 'open',
        index: 0,
        previousIndex: null,
        docId: 'b',
        previousDocId: 'a'
      })
    ).toBe(true);
    expect(
      shouldAnnounceCard({ ...base, source: 'open', index: 0, previousIndex: 0, docId: 'b', previousDocId: 'a' })
    ).toBe(true);
  });

  it('a re-split is silent', () => {
    expect(shouldAnnounceCard({ ...base, source: 'refit' })).toBe(false);
  });
});

describe('announcementText', () => {
  it('puts the chapter title before the card', () => {
    expect(announcementText(' Текст картки ', ' Розділ 2 ')).toBe('Розділ 2. Текст картки');
  });

  it('is the card alone without a chapter', () => {
    expect(announcementText('Текст картки', null)).toBe('Текст картки');
    expect(announcementText('Текст картки', '  ')).toBe('Текст картки');
  });
});

describe('shouldAnnounceDone', () => {
  const quiet = { speaking: false, sheetOpen: false, toastShowing: false, focusInCard: false };

  it('announces the done slide', () => {
    expect(shouldAnnounceDone(quiet)).toBe(true);
  });

  it('keeps the same silences as a card', () => {
    expect(shouldAnnounceDone({ ...quiet, speaking: true })).toBe(false);
    expect(shouldAnnounceDone({ ...quiet, sheetOpen: true })).toBe(false);
    expect(shouldAnnounceDone({ ...quiet, toastShowing: true })).toBe(false);
    expect(shouldAnnounceDone({ ...quiet, focusInCard: true })).toBe(false);
  });
});

describe('focus aids (0.36)', () => {
  const opened = {
    index: 0,
    previousIndex: null,
    docId: 'd',
    previousDocId: null,
    speaking: false,
    sheetOpen: false,
    toastShowing: false,
    focusInCard: false,
    announceScroll: ANNOUNCE_SCROLL_CHANGES,
    source: 'open' as const
  };

  it('a text opened in quiet mode still announces its first card (no toast)', () => {
    expect(shouldAnnounceCard(opened)).toBe(true);
  });

  it('a noise or break toast silences the card under it', () => {
    expect(shouldAnnounceCard({ ...opened, toastShowing: true })).toBe(false);
    expect(
      shouldAnnounceCard({ ...opened, previousIndex: 0, index: 1, previousDocId: 'd', source: 'keys', toastShowing: true })
    ).toBe(false);
  });
});
