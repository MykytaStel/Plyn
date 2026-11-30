import { Fragment, useEffect, useState } from 'react';

/** A piece of an announcement in its own language (0.35.1). */
export interface AnnouncePart {
  text: string;
  lang: string;
}

interface Props {
  text: string;
  lang: string;
  /**
   * The same text in pieces, each in its own language: the re-entry label is
   * UI copy, its sentence and the card are content. `text` is their join.
   */
  parts?: AnnouncePart[];
  /** Changes with every announcement, so identical text is read again. */
  nonce?: number;
}

/**
 * A polite live region for screen readers. It is mounted empty and fills the
 * text one frame after an empty one, so the same text twice is still read.
 */
export function CardAnnouncer({ text, lang, parts, nonce = 0 }: Props) {
  const [shown, setShown] = useState('');
  useEffect(() => {
    setShown('');
    if (!text) return;
    const id = requestAnimationFrame(() => setShown(text));
    return () => cancelAnimationFrame(id);
  }, [text, nonce]);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" lang={lang}>
      {shown && parts && shown === text
        ? parts.map((part, i) => (
            <Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span lang={part.lang}>{part.text}</span>
            </Fragment>
          ))
        : shown}
    </div>
  );
}
