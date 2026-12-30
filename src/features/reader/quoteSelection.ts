import type { HighlightRange, ReadingCard } from '../../core/models/types';
import { makeHighlight } from '../../core/reading/highlights';
import { splitCardIntoSentences } from '../../core/splitter/sentences';

function absoluteRange(card: ReadingCard, start: number, end: number): HighlightRange | null {
  if (card.endOffset - card.startOffset !== card.text.length) return null;
  const range = makeHighlight(card.text, start, end);
  return range && { start: card.startOffset + range.start, end: card.startOffset + range.end };
}

/** Save the focused sentence, or the whole card if there is no sentence focus. */
export function quoteForCard(card: ReadingCard, sentenceIndex: number | null): HighlightRange | null {
  if (sentenceIndex === null) return absoluteRange(card, 0, card.text.length);
  const sentences = splitCardIntoSentences(card.text);
  if (!Number.isInteger(sentenceIndex) || sentenceIndex < 0 || sentenceIndex >= sentences.length) return null;
  let cursor = 0;
  for (let i = 0; i <= sentenceIndex; i++) {
    const at = card.text.indexOf(sentences[i], cursor);
    if (at < 0) return null;
    cursor = at + sentences[i].length;
    if (i === sentenceIndex) return absoluteRange(card, at, cursor);
  }
  return null;
}

/** Accept only a non-empty selection wholly inside the exact active card text. */
export function quoteFromSelection(element: HTMLElement, card: ReadingCard, selection: Selection | null): HighlightRange | null {
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1 || element.textContent !== card.text) return null;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) return null;
  const prefix = element.ownerDocument.createRange();
  prefix.selectNodeContents(element);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.toString().length;
  const selected = range.toString();
  const end = start + selected.length;
  if (card.text.slice(start, end) !== selected) return null;
  return absoluteRange(card, start, end);
}
