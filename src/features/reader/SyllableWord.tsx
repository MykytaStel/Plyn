import type { ReactNode } from 'react';

interface SyllableWordProps {
  text: string;
  /** Syllable start offsets (`syllableBreaks`), worked out once by the caller. */
  breaks: number[];
  renderPart?: (text: string, offset: number) => ReactNode;
}

/**
 * A long Ukrainian word with every other syllable in a softer tone (EXP-03,
 * 0.33). The pieces are the word's own characters with nothing added, so copy,
 * search, read-aloud and screen readers see the plain word.
 */
export function SyllableWord({ text, breaks, renderPart }: SyllableWordProps) {
  const cuts = [0, ...breaks, text.length];
  const parts = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    parts.push(
      <span key={i} className={i % 2 === 0 ? 'syl syl-odd' : 'syl syl-even'}>
        {renderPart ? renderPart(text.slice(cuts[i], cuts[i + 1]), cuts[i]) : text.slice(cuts[i], cuts[i + 1])}
      </span>
    );
  }
  return <>{parts}</>;
}
