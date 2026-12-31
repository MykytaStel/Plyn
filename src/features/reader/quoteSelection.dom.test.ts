import { afterEach, describe, expect, it } from 'vitest';
import { quoteFromSelection, quoteForCard } from './quoteSelection';
import type { ReadingCard } from '../../core/models/types';

const card: ReadingCard = { index: 2, text: 'Repeat.  Repeat! 😀 End.', startOffset: 100, endOffset: 124 };

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

describe('quote selection', () => {
  it('uses the exact second repeated sentence in focus mode', () => {
    expect(quoteForCard(card, 1)).toEqual({ start: 109, end: 116 });
    expect(quoteForCard(card, null)).toEqual({ start: 100, end: 124 });
    expect(quoteForCard(card, 99)).toBeNull();
  });

  function fixture() {
    const p = document.createElement('p');
    p.innerHTML = '<span>Repeat.</span>  <span><b>Rep</b>eat!</span> 😀 End.';
    document.body.append(p);
    return p;
  }

  it('maps nested anchor spans without confusing repeated words', () => {
    const p = fixture();
    const range = document.createRange();
    range.setStart(p.querySelector('b')!.firstChild!, 1);
    range.setEnd(p.children[1].lastChild!, 3);
    window.getSelection()!.addRange(range);
    expect(quoteFromSelection(p, card, window.getSelection())).toEqual({ start: 110, end: 115 });
  });

  it('rejects an invalid card range and a selection splitting a surrogate pair', () => {
    expect(quoteForCard({ ...card, endOffset: 102 }, null)).toBeNull();
    const p = fixture();
    const tail = p.lastChild!;
    const range = document.createRange();
    range.setStart(tail, 1);
    range.setEnd(tail, 2);
    const sel = window.getSelection()!;
    sel.addRange(range);
    expect(quoteFromSelection(p, card, sel)).toBeNull();
  });

  it('rejects outside, cross-card and mismatching DOM rather than guessing', () => {
    const p = fixture();
    const other = document.createElement('p');
    other.textContent = 'Other';
    document.body.append(other);
    const sel = window.getSelection()!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 0);
    range.setEnd(other.firstChild!, 2);
    sel.addRange(range);
    expect(quoteFromSelection(p, card, sel)).toBeNull();
    sel.removeAllRanges();
    range.selectNodeContents(other);
    sel.addRange(range);
    expect(quoteFromSelection(p, card, sel)).toBeNull();
    sel.removeAllRanges();
    range.selectNodeContents(p);
    sel.addRange(range);
    expect(quoteFromSelection(p, { ...card, text: 'Wrong' }, sel)).toBeNull();
    sel.removeAllRanges();
    expect(quoteFromSelection(p, card, sel)).toBeNull();
  });
});
