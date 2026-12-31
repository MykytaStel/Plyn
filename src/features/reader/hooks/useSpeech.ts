import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectContentLanguage } from '../../../core/language/detectContentLanguage';
import type { DocumentChapter, ReadingCard } from '../../../core/models/types';
import { chapterStartingIn } from '../../../core/reading/chapterBoundary';
import type { WordRange } from '../../../core/speech/wordRange';
import { currentI18n, format } from '../../../i18n';
import {
  isTtsSupported,
  pauseCardForRestart,
  queueCardText,
  speakCardText,
  stopSpeaking,
  type SpeakOptions
} from '../../../services/speech/tts';
import type { MediaSessionAttachment } from '../../../services/speech/mediaSession';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { ShowToast } from './useReaderToast';

interface Options {
  scrollToCard: (index: number, behavior?: ScrollBehavior) => void;
  chapters?: readonly DocumentChapter[];
  showToast?: ShowToast;
  title?: string;
}

/** The word being spoken, in the text of card `cardIndex`. */
export interface SpokenRange extends WordRange {
  cardIndex: number;
}

interface SpeakingCard {
  card: ReadingCard;
  documentId: string | undefined;
}

// A transient resume must never point into a newly split or different text.
function currentCardMatches(target: SpeakingCard): boolean {
  const { cards, activeDoc } = useReaderStore.getState();
  const now = cards[target.card.index];
  return target.documentId === activeDoc?.id && !!now &&
    now.startOffset === target.card.startOffset && now.endOffset === target.card.endOffset &&
    now.text === target.card.text;
}

export interface Speech {
  ttsAvailable: boolean;
  isSpeaking: boolean;
  toggleSpeech: () => void;
  spokenRange: SpokenRange | null;
}

/**
 * Read-aloud for the current card. With auto-advance on, the next card is
 * queued as soon as one starts, so the voice never waits for the scroll; the
 * feed follows when the queued card starts. Listening stops before a card
 * where a new chapter begins (0.26).
 */
export function useSpeech({ scrollToCard, chapters, showToast, title }: Options): Speech {
  const cards = useReaderStore((s) => s.cards);
  const documentId = useReaderStore((s) => s.activeDoc?.id);
  const currentIndex = useReaderStore((s) => s.currentIndex);
  const recordTtsListened = useReaderStore((s) => s.recordTtsListened);
  const rate = useSettingsStore((s) => s.ttsRate);
  const autoAdvance = useSettingsStore((s) => s.ttsAutoAdvance);
  const highlight = useSettingsStore((s) => s.ttsWordHighlight);
  const voices = useSettingsStore((s) => s.ttsVoices);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mediaPaused, setMediaPaused] = useState(false);
  const speakingCardRef = useRef<SpeakingCard | null>(null);
  const pausedCardRef = useRef<(SpeakingCard & { claim: () => boolean; sleepDeadline: number | null }) | null>(null);
  // A deadline belongs to this explicit session, never to the saved document.
  const sleepDeadlineRef = useRef<number | null>(null);
  const resumePendingRef = useRef<SpeakingCard | null>(null);
  const mediaAttachmentRef = useRef<MediaSessionAttachment | null>(null);

  const [spokenRange, setSpokenRange] = useState<SpokenRange | null>(null);

  // Callbacks live as long as an utterance does, so they read the latest
  // values from here: a settings change applies from the next card.
  const latest = useRef({ cards, chapters, rate, autoAdvance, highlight, voices, scrollToCard, showToast, recordTtsListened });
  useEffect(() => {
    latest.current = { cards, chapters, rate, autoAdvance, highlight, voices, scrollToCard, showToast, recordTtsListened };
  });

  /**
   * The furthest card the queue has moved the feed to. The feed reports cards
   * late (after a smooth scroll), so any index between the last one seen and
   * this target is the queue's own doing; anything else is a manual turn.
   */
  const autoTargetRef = useRef<number | null>(null);
  const lastIndexRef = useRef(currentIndex);
  /** The card already waiting in the speech queue, and what it was built with. */
  const queuedRef = useRef<{ index: number; build: string } | null>(null);

  /** What a card would be spoken with now: a change means rebuild it. */
  const buildKey = (index: number): string => {
    const l = latest.current;
    const text = l.cards[index]?.text ?? '';
    return `${l.rate}|${l.voices[detectContentLanguage(text)] ?? ''}|${l.highlight}`;
  };

  /** The chapter that begins after card `index` ends, up to the next card's end. */
  const chapterAfter = (index: number) => {
    const l = latest.current;
    const card = l.cards[index];
    const next = l.cards[index + 1];
    if (!card || !next) return null;
    return chapterStartingIn(l.chapters, { startOffset: card.endOffset, endOffset: next.endOffset });
  };

  const stopAll = useCallback(() => {
    autoTargetRef.current = null;
    queuedRef.current = null;
    sleepDeadlineRef.current = null;
    speakingCardRef.current = null;
    pausedCardRef.current = null;
    resumePendingRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setMediaPaused(false);
    setSpokenRange(null);
  }, []);

  const stopForSleep = useCallback(() => {
    stopAll();
    latest.current.showToast?.(currentI18n().m.reader.toasts.sleepTimerDone);
  }, [stopAll]);

  // The same paused reader owns the resume token only until another speech
  // session starts, or the reader explicitly stops/leaves/turns a card.
  useEffect(() => () => {
    if (speakingCardRef.current !== null || pausedCardRef.current || resumePendingRef.current) stopAll();
  }, [stopAll]);

  useEffect(() => {
    const target = pausedCardRef.current ?? resumePendingRef.current;
    if (target && !currentCardMatches(target)) stopAll();
  }, [cards, documentId, stopAll]);

  const follow = (index: number) => {
    autoTargetRef.current = Math.max(autoTargetRef.current ?? index, index);
    latest.current.scrollToCard(index);
  };

  const speakAt = useCallback((index: number, how: 'now' | 'queue' | 'follow', sleepDeadline: number | null = null) => {
    const l = latest.current;
    const card = l.cards[index];
    if (!card) return false;
    const target: SpeakingCard = { card, documentId: useReaderStore.getState().activeDoc?.id };

    const options: SpeakOptions = {
      rate: l.rate,
      voiceURI: l.voices[detectContentLanguage(card.text)],
      onStart: () => {
        // The engine may take time to start a voice. Never continue onto
        // another card whose first audio would begin after the deadline.
        if (sleepDeadline !== null && Date.now() >= sleepDeadline) {
          stopForSleep();
          return;
        }
        const s = latest.current;
        sleepDeadlineRef.current = sleepDeadline;
        speakingCardRef.current = target;
        pausedCardRef.current = null;
        resumePendingRef.current = null;
        setMediaPaused(false);
        setIsSpeaking(true);
        mediaAttachmentRef.current?.setPlaybackState('playing');
        setSpokenRange(null);
        void s.recordTtsListened();
        if (how !== 'now') follow(index);
        const next = s.cards[index + 1];
        // Timed sessions decide at onComplete, not in advance: a prequeued
        // browser utterance could begin before the timer can stop it.
        if (sleepDeadline === null && s.autoAdvance && next && !chapterAfter(index)) {
          queuedRef.current = { index: index + 1, build: buildKey(index + 1) };
          if (!speakAt(index + 1, 'queue')) queuedRef.current = null;
        }
      },
      onWord: l.highlight ? (range) => setSpokenRange({ ...range, cardIndex: index }) : undefined,
      onNoWords: () => setSpokenRange(null),
      onComplete: () => {
        setSpokenRange(null);
        if (sleepDeadline !== null && Date.now() >= sleepDeadline) {
          stopForSleep();
          return;
        }
        const s = latest.current;
        const queued = queuedRef.current;
        if (queued?.index === index + 1) {
          if (!s.autoAdvance) {
            stopAll();
          } else if (queued.build !== buildKey(index + 1)) {
            // Speed, voice or highlight changed: the next card starts with the new ones.
            queuedRef.current = null;
            speakAt(index + 1, 'follow');
          }
          return;
        }
        const next = s.cards[index + 1];
        if (!s.autoAdvance || !next) {
          stopAll();
          return;
        }
        const chapter = chapterAfter(index);
        if (chapter) {
          stopAll();
          follow(index + 1);
          s.showToast?.(format(currentI18n().m.reader.toasts.chapterStop, { title: chapter.title }));
          return;
        }
        // Timed sessions only hand the next card to the same engine session
        // now, after the boundary/deadline check. Untimed behaviour is unchanged.
        if (sleepDeadline !== null) {
          if (!speakAt(index + 1, 'queue', sleepDeadline)) stopAll();
        } else {
          // Auto-advance was turned on mid-card: nothing was queued yet.
          speakAt(index + 1, 'follow');
        }
      },
      onStop: () => stopAll()
    };

    if (how === 'queue') return queueCardText(card.text, options);
    speakCardText(card.text, options);
    return true;
  }, [stopAll, stopForSleep]);

  // The queue moving the feed keeps speaking; any other card change stops it.
  useEffect(() => {
    const last = lastIndexRef.current;
    lastIndexRef.current = currentIndex;
    const target = autoTargetRef.current;
    if (target !== null && currentIndex > last && currentIndex <= target) {
      if (currentIndex === target) autoTargetRef.current = null;
      return;
    }
    stopAll();
  }, [currentIndex, stopAll]);

  const pauseForMedia = useCallback(() => {
    const target = speakingCardRef.current;
    if (!target) return;
    if (!currentCardMatches(target)) {
      stopAll();
      return;
    }
    // If the queued voice already started the next card, do not reinterpret
    // its still-in-flight feed scroll as a manual card change.
    const pendingTarget = autoTargetRef.current;
    const sleepDeadline = sleepDeadlineRef.current;
    const claim = pauseCardForRestart(stopAll);
    autoTargetRef.current = pendingTarget;
    pausedCardRef.current = { ...target, claim, sleepDeadline };
    speakingCardRef.current = null;
    setMediaPaused(true);
    setIsSpeaking(false);
    setSpokenRange(null);
    mediaAttachmentRef.current?.setPlaybackState('paused');
  }, [stopAll]);

  const resumeForMedia = useCallback(() => {
    const paused = pausedCardRef.current;
    if (!paused || !ttsAvailable) return;
    // Consume before asking the engine; repeated Play before onStart is a no-op.
    pausedCardRef.current = null;
    if (paused.sleepDeadline !== null && Date.now() >= paused.sleepDeadline) {
      stopForSleep();
      return;
    }
    if (!currentCardMatches(paused) || !paused.claim()) {
      stopAll();
      return;
    }
    resumePendingRef.current = paused;
    queuedRef.current = null;
    const index = paused.card.index;
    if (!speakAt(index, index === currentIndex ? 'now' : 'follow', paused.sleepDeadline)) stopAll();
  }, [currentIndex, speakAt, stopAll, stopForSleep, ttsAvailable]);

  const toggleSpeech = useCallback(() => {
    if (!ttsAvailable) return;
    if (isSpeaking) {
      stopAll();
      return;
    }
    if (mediaPaused) {
      resumeForMedia();
      return;
    }
    queuedRef.current = null;
    const minutes = useSettingsStore.getState().ttsSleepMinutes;
    const sleepDeadline = minutes > 0 ? Date.now() + minutes * 60_000 : null;
    speakAt(currentIndex, 'now', sleepDeadline);
  }, [ttsAvailable, isSpeaking, mediaPaused, currentIndex, speakAt, stopAll, resumeForMedia]);

  // Keep the OS attachment across the playing→paused transition. A dynamic
  // import resolving after a stop or unmount must not resurrect it.
  const mediaActive = isSpeaking || mediaPaused;
  useEffect(() => {
    if (!mediaActive) return;
    let active = true;
    let attachment: MediaSessionAttachment | undefined;
    void import('../../../services/speech/mediaSession').then(({ attachMediaSession }) => {
      if (!active) return;
      attachment = attachMediaSession(title ?? 'Plyn', {
        onPlay: () => { if (active) resumeForMedia(); },
        onPause: () => { if (active) pauseForMedia(); },
        onStop: () => { if (active) stopAll(); },
        onPrev:
          currentIndex > 0
            ? () => {
                if (!active) return;
                queuedRef.current = null;
                scrollToCard(currentIndex - 1);
              }
            : undefined,
        onNext:
          currentIndex + 1 < cards.length
            ? () => {
                if (!active) return;
                queuedRef.current = null;
                scrollToCard(currentIndex + 1);
              }
            : undefined
      }, pausedCardRef.current || resumePendingRef.current ? 'paused' : 'playing');
      mediaAttachmentRef.current = attachment;
    });
    return () => {
      active = false;
      attachment?.detach();
      if (mediaAttachmentRef.current === attachment) mediaAttachmentRef.current = null;
    };
  }, [mediaActive, title, currentIndex, cards.length, scrollToCard, pauseForMedia, resumeForMedia, stopAll]);

  return { ttsAvailable, isSpeaking, toggleSpeech, spokenRange };
}
