/** Where a card change came from; `refit` is a re-split of the cards. */
export type AnnounceSource = 'keys' | 'scroll' | 'open' | 'refit';

export interface AnnounceInput {
  index: number;
  previousIndex: number | null;
  docId: string;
  previousDocId: string | null;
  speaking: boolean;
  sheetOpen: boolean;
  toastShowing: boolean;
  focusInCard: boolean;
  announceScroll: boolean;
  source: AnnounceSource;
}

/** The one switch: whether a card reached by swiping or scrolling is announced. */
export const ANNOUNCE_SCROLL_CHANGES = true;

/**
 * Whether a screen reader hears the new card. Silent while read-aloud speaks,
 * behind a sheet, over a toast, when focus is inside the card (the reader
 * already follows it), and on a re-split of the same text.
 */
export function shouldAnnounceCard(input: AnnounceInput): boolean {
  if (input.speaking || input.sheetOpen || input.toastShowing || input.focusInCard) return false;
  if (input.source === 'refit') return false;
  if (input.index === input.previousIndex && input.docId === input.previousDocId) return false;
  if (input.source === 'scroll') return input.announceScroll;
  return true;
}

/** The chapter title, then the card text; or the card text alone. */
export function announcementText(cardText: string, chapterTitle: string | null): string {
  const text = cardText.trim();
  const title = chapterTitle?.trim();
  return title ? `${title}. ${text}` : text;
}
