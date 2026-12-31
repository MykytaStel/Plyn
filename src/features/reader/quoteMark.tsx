import { Fragment } from 'react';
import { highlightPieces, type HighlightRange } from '../../core/reading/highlights';

/** Render a quote inside the existing word/anchor/syllable span, keeping
 * selection, copy, pronunciation and the underlying reading text intact. */
export function renderQuoteMark(text: string, offset: number, ranges: readonly HighlightRange[]) {
  if (!ranges.length || !text) return text;
  const pieces = highlightPieces(text, offset, ranges);
  if (!pieces.some((piece) => piece.marked)) return text;
  return pieces.map((piece, index) => piece.marked
    ? <mark key={index} className="saved-quote">{piece.text}</mark>
    : <Fragment key={index}>{piece.text}</Fragment>);
}
