import { useEffect, useRef, useState } from 'react';
import { detectContentLanguage } from '../../../core/language/detectContentLanguage';
import type { DocumentChapter, ReadingCard } from '../../../core/models/types';
import {
  ANNOUNCE_SCROLL_CHANGES,
  announcementText,
  shouldAnnounceCard,
  shouldAnnounceDone,
  type AnnounceSource
} from '../../../core/reading/announce';
import { chapterStartingIn } from '../../../core/reading/chapterBoundary';
import { currentI18n } from '../../../i18n';
import { useReaderStore } from '../../../store/useReaderStore';
import type { AnnouncePart } from '../CardAnnouncer';
import { lastNavSource } from './useCardNavigation';

function holdsOffset(card: ReadingCard, offset: number): boolean {
  return offset >= card.startOffset && offset < card.endOffset;
}

interface UseCardAnnouncementOptions {
  docId: string | null;
  currentIndex: number;
  isDoneVisible: boolean;
  isSpeaking: boolean;
  sheetOpen: boolean;
  toastShowing: boolean;
  docChapters?: DocumentChapter[];
}

/**
 * Computes polite screen-reader announcements when the active card or done
 * slide appears, staying silent during read-aloud, open sheets, and toasts.
 */
export function useCardAnnouncement({
  docId,
  currentIndex,
  isDoneVisible,
  isSpeaking,
  sheetOpen,
  toastShowing,
  docChapters
}: UseCardAnnouncementOptions) {
  const [announcement, setAnnouncement] = useState<{
    text: string;
    lang: string;
    seq: number;
    parts?: AnnouncePart[];
  }>({ text: '', lang: 'uk', seq: 0 });

  const announceRef = useRef<{ docId: string | null; index: number | null }>({
    docId: null,
    index: null
  });
  const announceState = useRef({ isSpeaking, sheetOpen, toastShowing, docChapters });
  announceState.current = { isSpeaking, sheetOpen, toastShowing, docChapters };

  useEffect(() => {
    const card = useReaderStore.getState().cards[currentIndex];
    if (!docId || !card) return;
    const previous = announceRef.current;
    announceRef.current = { docId, index: currentIndex };
    // Read the mark on every change: it uses up a settled re-split's hold.
    const nav = lastNavSource(currentIndex);
    const source: AnnounceSource = previous.docId !== docId ? 'open' : nav;
    const now = announceState.current;
    const announce = shouldAnnounceCard({
      index: currentIndex,
      previousIndex: previous.index,
      docId,
      previousDocId: previous.docId,
      speaking: now.isSpeaking,
      sheetOpen: now.sheetOpen,
      toastShowing: now.toastShowing,
      focusInCard: document.activeElement?.closest('.card-slide') != null,
      announceScroll: ANNOUNCE_SCROLL_CHANGES,
      source
    });
    if (!announce) return;
    const cardText = announcementText(
      card.text,
      chapterStartingIn(now.docChapters, card)?.title ?? null
    );
    const lang = detectContentLanguage(card.text);
    // After a long pause, what came just before is heard first (0.35), each
    // piece in its own language: the label is UI copy, the rest is content.
    const back = useReaderStore.getState().reentry;
    const parts: AnnouncePart[] | undefined =
      source === 'open' && back && holdsOffset(card, back.offset)
        ? [
            { text: currentI18n().m.reader.reentryLabel, lang: currentI18n().locale },
            { text: back.sentence, lang: detectContentLanguage(back.sentence) },
            { text: cardText, lang }
          ]
        : undefined;
    setAnnouncement((prev) => ({
      seq: prev.seq + 1,
      text: parts ? parts.map((p) => p.text).join(' ') : cardText,
      lang,
      parts
    }));
  }, [docId, currentIndex]);

  useEffect(() => {
    if (!isDoneVisible) return;
    const now = announceState.current;
    const announce = shouldAnnounceDone({
      speaking: now.isSpeaking,
      sheetOpen: now.sheetOpen,
      toastShowing: now.toastShowing,
      focusInCard: document.activeElement?.closest('.card-slide') != null
    });
    if (!announce) return;
    const i18n = currentI18n();
    const done = i18n.m.reader.doneSlide;
    const total = useReaderStore.getState().cards.length;
    setAnnouncement((prev) => ({
      seq: prev.seq + 1,
      text: announcementText(i18n.plural(done.summary, total), done.title),
      lang: i18n.locale,
      parts: undefined
    }));
  }, [isDoneVisible]);

  return announcement;
}
