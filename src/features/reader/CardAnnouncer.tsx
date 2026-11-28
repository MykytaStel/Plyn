import { useEffect, useState } from 'react';

interface Props {
  text: string;
  lang: string;
  /** Changes with every announcement, so identical text is read again. */
  nonce?: number;
}

/**
 * A polite live region for screen readers. It is mounted empty and fills the
 * text one frame after an empty one, so the same text twice is still read.
 */
export function CardAnnouncer({ text, lang, nonce = 0 }: Props) {
  const [shown, setShown] = useState('');
  useEffect(() => {
    setShown('');
    if (!text) return;
    const id = requestAnimationFrame(() => setShown(text));
    return () => cancelAnimationFrame(id);
  }, [text, nonce]);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" lang={lang}>
      {shown}
    </div>
  );
}
