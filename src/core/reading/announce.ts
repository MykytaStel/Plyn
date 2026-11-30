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

/** What silences the announcer, for a card and for the done slide alike. */
export type AnnounceSilences = Pick<
  AnnounceInput,
  'speaking' | 'sheetOpen' | 'toastShowing' | 'focusInCard'
>;

function isSilenced(input: AnnounceSilences): boolean {
  return input.speaking || input.sheetOpen || input.toastShowing || input.focusInCard;
}

/** The one switch: whether a card reached by swiping or scrolling is announced. */
export const ANNOUNCE_SCROLL_CHANGES = true;

/**
 * Whether a screen reader hears the new card. Silent while read-aloud speaks,
 * behind a sheet, over a toast, when focus is inside the card (the reader
 * already follows it), and on a re-split of the same text.
 */
export function shouldAnnounceCard(input: AnnounceInput): boolean {
  if (isSilenced(input)) return false;
  if (input.source === 'refit') return false;
  if (input.index === input.previousIndex && input.docId === input.previousDocId) return false;
  if (input.source === 'scroll') return input.announceScroll;
  return true;
}

/** Whether a screen reader hears that the text is finished (the done slide came into view). */
export function shouldAnnounceDone(input: AnnounceSilences): boolean {
  return !isSilenced(input);
}

/**
 * The chapter title, then the card text; or the card text alone. A re-entry
 * line ("Just before: …", 0.35) goes first when the text opens after a pause.
 */
export function announcementText(
  cardText: string,
  chapterTitle: string | null,
  context: string | null = null
): string {
  const text = cardText.trim();
  const title = chapterTitle?.trim();
  const body = title ? `${title}. ${text}` : text;
  const lead = context?.trim();
  return lead ? `${lead} ${body}` : body;
}
