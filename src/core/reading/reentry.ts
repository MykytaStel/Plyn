import { splitCardIntoSentences } from '../splitter/sentences';

/** How long a text must have rested before opening it shows what came just before (0.35). */
export const REENTRY_PAUSE_MS = 8 * 60 * 60 * 1000;

/** The longest re-entry line; a longer sentence keeps its end. */
export const REENTRY_MAX_CHARS = 120;

/** Enough text before the place to hold one long sentence. */
const WINDOW_CHARS = 600;

const SENTENCE_END = /[.!?…][»”)"']*$/;

export interface ReentryInput {
  /** The normalized document text. */
  text: string;
  /** The saved place, a character offset into `text`. */
  charOffset: number;
  /** When the text was last read (ms): its `updatedAt` before this open. */
  lastReadAt: number;
  /** The current time (ms), passed in so tests can fix the clock. */
  now: number;
  /** The place is at the end of a finished text. */
  completed: boolean;
}

function shortenKeepingEnd(sentence: string): string {
  if (sentence.length <= REENTRY_MAX_CHARS) return sentence;
  const tail = sentence.slice(-REENTRY_MAX_CHARS);
  const space = tail.indexOf(' ');
  return `…${space >= 0 ? tail.slice(space + 1) : tail}`;
}

/**
 * The last full sentence before the saved place (or, when the place is inside
 * a long sentence split across cards, how that sentence began), shown on the saved card
 * when a text is opened after a long pause; null when no line applies.
 * It is read from the text before `charOffset`, never from a card index.
 */
export function reentrySentence(input: ReentryInput): string | null {
  const { text, charOffset, lastReadAt, now, completed } = input;
  if (completed || charOffset <= 0 || lastReadAt <= 0 || lastReadAt > now) return null;
  if (now - lastReadAt < REENTRY_PAUSE_MS) return null;

  const raw = text.slice(Math.max(0, charOffset - WINDOW_CHARS), charOffset);
  const before = raw.trimEnd();
  const paragraph = before.slice(before.lastIndexOf('\n') + 1).trim();
  const parts = splitCardIntoSentences(paragraph);
  const last = parts[parts.length - 1];
  if (!last) return null;

  // A long sentence split across cards: the place is inside it, so show how
  // it began rather than the sentence before (0.35 review). A line that ends
  // a paragraph (a heading, a verse) is complete without punctuation.
  const insideSentence = !SENTENCE_END.test(last) && !/\n\s*$/.test(raw);
  const sentence = insideSentence ? `${last.replace(/[\s,;:—–-]+$/, '')}…` : last;
  return shortenKeepingEnd(sentence);
}
