import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  EyeOff,
  Lightbulb,
  ListTree,
  MoreHorizontal,
  Quote,
  SlidersHorizontal,
  Square,
  Volume2
} from 'lucide-react';
import type { CardLengthPreset, HighlightRange, ReadingCard } from '../../core/models/types';
import {
  chapterEndFromStarts,
  chapterStartIndices,
  cumulativeWords,
  minutesForWordsAt,
  toTimeLeft
} from '../../core/reading/timeLeft';
import { isBrownNoisePlaying } from '../../services/audio/brownNoise';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../services/storage/db';
import { importWithRetry } from '../../services/pwa/lazyImport';
import { ReaderToolsSheet } from './ReaderToolsSheet';
import { currentI18n, useI18n } from '../../i18n';
import type { ReaderToggle } from './shortcuts';
import { CardSlide } from './CardSlide';
import { quoteForCard, quoteFromSelection } from './quoteSelection';
import { DoneSlide } from './DoneSlide';
import { useCardNavigation } from './hooks/useCardNavigation';
import { useCardFit } from './hooks/useCardFit';
import { CardAnnouncer } from './CardAnnouncer';
import { feedWindow as getFeedWindow } from '../../core/reading/feedWindow';
import { useBrownNoise } from './hooks/useBrownNoise';
import { useCardAnnouncement } from './hooks/useCardAnnouncement';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useReaderKeyboard } from './hooks/useReaderKeyboard';
import { useReaderNotices } from './hooks/useReaderNotices';
import { useReaderToast } from './hooks/useReaderToast';
import { useSpeech } from './hooks/useSpeech';
import { useReadingPace } from './hooks/useReadingPace';
import { useKeepScreenOn } from './hooks/useKeepScreenOn';
import { useBackLayer } from '../shared/useBackLayer';

const BookmarksSheet = lazy(() =>
  importWithRetry(() => import('./BookmarksSheet')).then((m) => ({
    default: m.BookmarksSheet
  }))
);

type QuoteTarget = { docId: string; card: ReadingCard; range: HighlightRange };

type ActiveSheet = 'none' | 'settings' | 'bookmarks' | 'thoughts' | 'tools';

function getPreviousTailSnippet(prevText?: string): string | undefined {
  if (!prevText) return undefined;
  const trimmed = prevText.trim();
  if (trimmed.length <= 72) return trimmed;
  const slice = trimmed.slice(-72);
  const firstSpace = slice.indexOf(' ');
  return (firstSpace > 0 ? slice.slice(firstSpace + 1) : slice).trim();
}

/** Whether the card holds this character offset (re-entry follows the place, not an index). */
function holdsOffset(card: ReadingCard, offset: number): boolean {
  return offset >= card.startOffset && offset < card.endOffset;
}

/** Composition of the reader: state lives in the hooks under ./hooks (IMP-08). */
const ThoughtsSheet = lazy(() =>
  importWithRetry(() => import('../thoughts/ThoughtsSheet')).then((m) => ({
    default: m.ThoughtsSheet
  }))
);
const SettingsSheet = lazy(() =>
  importWithRetry(() => import('../settings/SettingsSheet')).then((m) => ({
    default: m.SettingsSheet
  }))
);

export function ReaderView() {
  const i18n = useI18n();
  const t = i18n.m.reader;
  /** Handlers read copy at call time, so a language switch applies immediately. */
  const toasts = () => currentI18n().m.reader.toasts;
  const activeDoc = useReaderStore((s) => s.activeDoc);
  const cards = useReaderStore((s) => s.cards);
  const currentIndex = useReaderStore((s) => s.currentIndex);
  const reentry = useReaderStore((s) => s.reentry);
  const clearReentry = useReaderStore((s) => s.clearReentry);
  const microGoalTarget = useReaderStore((s) => s.microGoalTarget);
  const microGoalCount = useReaderStore((s) => s.microGoalCount);
  const microGoalCompleted = useReaderStore((s) => s.microGoalCompleted);
  const closeReader = useReaderStore((s) => s.closeReader);
  const sessionStartedAt = useReaderStore((s) => s.sessionStartedAt);
  const toggleBookmarkAtCurrent = useReaderStore((s) => s.toggleBookmarkAtCurrent);
  const setBookmarkNote = useReaderStore((s) => s.setBookmarkNote);
  const addHighlight = useReaderStore((s) => s.addHighlight);
  const removeHighlight = useReaderStore((s) => s.removeHighlight);
  const setFocusTimer = useReaderStore((s) => s.setFocusTimer);
  const recordZenModeUsed = useReaderStore((s) => s.recordZenModeUsed);

  const anchorMode = useSettingsStore((s) => s.anchorMode);
  const sentenceFocus = useSettingsStore((s) => s.sentenceFocus);
  const showTimeLeft = useSettingsStore((s) => s.showTimeLeft);
  const cardLength = useSettingsStore((s) => s.cardLength);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const sessionThoughts =
    useLiveQuery(
      () => db.thoughts.where('createdAt').aboveOrEqual(sessionStartedAt).count(),
      [sessionStartedAt]
    ) ?? 0;
  /** True only when the thoughts sheet was opened from the Done slide. */
  const [thoughtsFromDone, setThoughtsFromDone] = useState(false);
  const [sheet, setSheet] = useState<ActiveSheet>('none');
  const [showScrubber, setShowScrubber] = useState(false);
  // Quiet mode from Settings: every text opens in zen (0.36), without a toast.
  const [zenMode, setZenMode] = useState(() => useSettingsStore.getState().startInZen);
  const feedRef = useRef<HTMLDivElement>(null);
  const quotePress = useRef<QuoteTarget | null | undefined>(undefined);
  const toolsQuote = useRef<QuoteTarget | null>(null);

  const { toast, showToast } = useReaderToast();
  const {
    brownNoiseOn,
    toggleBrownNoise: handleToggleBrownNoise,
    stopBrownNoise
  } = useBrownNoise(showToast);
  const timerLabel = useFocusTimer(showToast);
  const leaveZen = useCallback(() => setZenMode(false), []);
  const { isDoneVisible, activeSentenceIndex, scrollToCard, advanceStep, retreatStep } =
    useCardNavigation({ feedRef, sentenceFocus, anchorMode, onReachDone: leaveZen });
  const {
    ttsAvailable,
    isSpeaking,
    toggleSpeech: handleToggleSpeech,
    spokenRange
  } = useSpeech({ scrollToCard, chapters: activeDoc?.chapters, showToast, title: activeDoc?.title });
  // Cards shorten themselves when the text doesn't fit the screen (0.28).
  const { overflowingLast, resetTo: resetCardFit } = useCardFit({
    feedRef,
    setting: cardLength,
    cards,
    currentIndex,
    scrollToCard,
    // Moving the cards would stop the voice, and a sheet hides them: the fit waits.
    paused: isSpeaking || sheet !== 'none'
  });
  useReaderNotices(showToast, {
    speaking: isSpeaking,
    sheetOpen: sheet !== 'none',
    onDone: isDoneVisible
  });
  useKeepScreenOn(isSpeaking);
  // Reading aloud is moving on too: the re-entry line has done its work.
  useEffect(() => {
    if (isSpeaking) clearReentry();
  }, [isSpeaking, clearReentry]);
  const docChapters = activeDoc?.chapters;
  // Per-document work, so a card change does not redo O(n) (0.27).
  const wordPrefix = useMemo(() => cumulativeWords(cards), [cards]);
  const wpm = useReadingPace({
    wordPrefix,
    currentIndex,
    isSpeaking,
    paused: sheet !== 'none' || isDoneVisible
  });
  const chapterStarts = useMemo(
    () => chapterStartIndices(cards, docChapters ?? []),
    [cards, docChapters]
  );

  const announcement = useCardAnnouncement({
    docId: activeDoc?.id ?? null,
    currentIndex,
    isDoneVisible,
    isSpeaking,
    sheetOpen: sheet !== 'none',
    toastShowing: toast !== null,
    docChapters
  });

  const leaveReader = useCallback(() => {
    stopBrownNoise();
    void closeReader({ early: !isDoneVisible });
  }, [closeReader, isDoneVisible, stopBrownNoise]);

  // Back closes an open sheet first, then returns to the library (0.22).
  useBackLayer(true, leaveReader);
  useBackLayer(sheet !== 'none', () => setSheet('none'));

  // Each newly opened text starts quiet again when the setting is on.
  const openedDocRef = useRef(activeDoc?.id ?? null);
  useEffect(() => {
    const id = activeDoc?.id ?? null;
    if (id === openedDocRef.current) return;
    openedDocRef.current = id;
    if (id && useSettingsStore.getState().startInZen) setZenMode(true);
  }, [activeDoc?.id]);

  const handleToggleZen = useCallback(() => {
    setShowScrubber(false);
    setZenMode((prev) => {
      const next = !prev;
      if (next) {
        void recordZenModeUsed();
        showToast(toasts().zenOn);
      }
      return next;
    });
  }, [recordZenModeUsed, showToast]);

  const handleToggleBookmark = useCallback(async () => {
    const added = await toggleBookmarkAtCurrent();
    showToast(added ? toasts().bookmarkAdded : toasts().bookmarkRemoved);
  }, [toggleBookmarkAtCurrent, showToast]);

  const toggleSentenceFocus = () => {
    updateSettings({ sentenceFocus: !sentenceFocus });
    showToast(!sentenceFocus ? toasts().focusOn : toasts().focusOff);
  };

  const openSheet = (next: Exclude<ActiveSheet, 'none'>) => {
    setShowScrubber(false);
    setThoughtsFromDone(false);
    setSheet(next);
  };

  // Pointer-down captures the selection before the header or sheet takes focus.
  // A keyboard activation reads the current selection instead. Never turn an
  // invalid/cross-card selection into an unrelated quote.
  const captureQuote = (): QuoteTarget | null => {
    const card = cards[currentIndex];
    if (!activeDoc || !card || isDoneVisible) return null;
    const selection = window.getSelection();
    const element = feedRef.current?.querySelector<HTMLElement>(`article[data-index="${card.index}"] .card-text`);
    const range = selection && !selection.isCollapsed
      ? (element ? quoteFromSelection(element, card, selection) : null)
      : quoteForCard(card, sentenceFocus ? activeSentenceIndex : null);
    return range ? { docId: activeDoc.id, card, range } : null;
  };

  const consumeQuotePress = (keyboard: boolean): QuoteTarget | null => {
    const target = keyboard || quotePress.current === undefined ? captureQuote() : quotePress.current;
    quotePress.current = undefined;
    return target;
  };

  const saveQuote = async (target: QuoteTarget | null) => {
    const state = useReaderStore.getState();
    const card = state.cards[state.currentIndex];
    if (!target || isDoneVisible || state.activeDoc?.id !== target.docId ||
        !card || card.startOffset !== target.card.startOffset ||
        card.endOffset !== target.card.endOffset || card.text !== target.card.text ||
        state.activeDoc.text.slice(card.startOffset, card.endOffset) !== card.text) {
      showToast(toasts().quoteInvalid);
      return;
    }
    try {
      const added = await addHighlight(target.range.start, target.range.end);
      // An async save must not clear another document's selection or report
      // completion in a new reading session.
      if (useReaderStore.getState().activeDoc?.id !== target.docId) return;
      showToast(added ? toasts().quoteAdded : toasts().quoteExists);
      if (added) window.getSelection()?.removeAllRanges();
    } catch {
      if (useReaderStore.getState().activeDoc?.id === target.docId) showToast(toasts().quoteSaveFailed);
    }
  };

  useReaderKeyboard({
    sheetOpen: sheet !== 'none',
    onEscape: () => {
      if (sheet !== 'none') setSheet('none');
      else if (zenMode) setZenMode(false);
      else if (showScrubber) setShowScrubber(false);
      else leaveReader();
    },
    onNext: advanceStep,
    onPrev: retreatStep,
    onToggle: (toggle: ReaderToggle) => {
      if (toggle === 'anchor') updateSettings({ anchorMode: !anchorMode });
      else if (toggle === 'sentenceFocus') toggleSentenceFocus();
      else if (toggle === 'bookmark') void handleToggleBookmark();
      else if (toggle === 'quote' && !zenMode && !isDoneVisible) void saveQuote(captureQuote());
      else if (toggle === 'speech') handleToggleSpeech();
      else if (toggle === 'zen') handleToggleZen();
      else if (toggle === 'thoughts') openSheet('thoughts');
      else if (toggle === 'brownNoise') handleToggleBrownNoise(!isBrownNoisePlaying());
    }
  });

  if (!activeDoc) return null;

  const total = cards.length;
  // Only the cards near the current one are in the DOM (0.25).
  const feedWindow = getFeedWindow(currentIndex, total);
  const currentCard = cards[currentIndex];
  const endIndex = chapterEndFromStarts(chapterStarts, total, currentIndex);
  const timeLeft =
    showTimeLeft && !isDoneVisible && currentIndex < total
      ? toTimeLeft(
          minutesForWordsAt(wordPrefix[endIndex] - wordPrefix[currentIndex], wpm)
        )
      : null;
  const timeLeftText = timeLeft
    ? i18n.format(t.timeLeft[timeLeft.unit], { n: timeLeft.value })
    : '';
  const plainTime = timeLeft
    ? i18n.format(t.timeLeft[timeLeft.unit === 'min' ? 'minPlain' : 'hourPlain'], {
        n: timeLeft.value
      })
    : '';
  // The button's name is its visible text (WCAG 2.5.3); the plain-words
  // sentence is its description.
  const timeLeftSentence = timeLeft
    ? i18n.format(endIndex < total ? t.timeLeft.toChapterEnd : t.timeLeft.toTextEnd, {
        time: plainTime
      })
    : undefined;

  const progressPercent = isDoneVisible
    ? 100
    : Math.round(((currentIndex + 1) / Math.max(1, total)) * 100);

  const bookmarkOffsets = activeDoc.bookmarkOffsets ?? [];
  const highlights = activeDoc.highlights ?? [];
  const savedItemsCount = bookmarkOffsets.length + highlights.length;
  const chapters = activeDoc.chapters ?? [];
  const hasContents = chapters.length > 0;
  const savedItemsLabel = highlights.length > 0
    ? (hasContents ? i18n.m.bookmarks.titleWithContentsAndQuotes : i18n.m.bookmarks.titleWithQuotes)
    : (hasContents ? t.contentsList : t.bookmarksList);
  const isCurrentBookmarked = Boolean(
    currentCard &&
      bookmarkOffsets.some(
        (offset) =>
          offset >= currentCard.startOffset && offset < currentCard.endOffset
      )
  );

  const handleCardLengthChange = (preset: CardLengthPreset) => {
    updateSettings({ cardLength: preset });
    // A new length forgets the fit; the cards are measured again after it.
    resetCardFit(preset);
  };

  const handleTimerSelect = (minutes: number) => {
    setFocusTimer(minutes);
    if (minutes > 0) {
      showToast(currentI18n().format(toasts().timerOn, { minutes }));
    }
  };

  // Tap or Enter on the feed: leave zen, or take the next sentence.
  const activateFeed = () => {
    if (zenMode) {
      setZenMode(false);
      return;
    }
    if (sentenceFocus && !isDoneVisible) {
      advanceStep();
    }
  };

  return (
    <section
      className={`view view-reader ${zenMode ? 'is-zen' : ''}`}
      aria-label={t.mainLabel}
    >
      <div
        className="progress-track"
        role="progressbar"
        aria-label={t.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
      >
        <div
          className="progress-fill"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
      <header className="reader-header">
        {/* The pointer and keyboard target for the track: 24 px tall, the 4 px track stays the visual. */}
        <button
          type="button"
          className="progress-track-button"
          aria-label={t.progressHint}
          title={t.progressHint}
          aria-expanded={showScrubber}
          onClick={() => {
            setZenMode(false);
            setShowScrubber((v) => !v);
          }}
        />
        <button
          className="icon-btn icon-btn-text"
          type="button"
          aria-label={t.library}
          title={t.back}
          onClick={leaveReader}
        >
          <ChevronLeft size={20} />
          <span className="reader-back-label">{t.library}</span>
        </button>

        <div className="reader-center">
          <button
            type="button"
            className="counter-btn"
            aria-expanded={showScrubber}
            aria-describedby={timeLeftSentence ? 'counter-time-left' : undefined}
            title={t.counterHint}
            onClick={() => setShowScrubber((v) => !v)}
          >
            <span>
              {isDoneVisible ? t.done : `${currentIndex + 1} / ${total}`}
            </span>
            {timeLeft && <span className="counter-eta">· {timeLeftText}</span>}
          </button>
          {timeLeftSentence && (
            // `hidden`: read only as the counter's description, never as stray text.
            <span id="counter-time-left" hidden>
              {timeLeftSentence}
            </span>
          )}
          {microGoalTarget && !microGoalCompleted && (
            <span className="timer-pill" title={t.goalHint}>
              {i18n.format(t.goal, { count: microGoalCount, target: microGoalTarget })}
            </span>
          )}
          {timerLabel && (
            <span className="timer-pill" title={t.timerHint}>
              {timerLabel}
            </span>
          )}
        </div>

        <div className="reader-header-right">
          <button
            className="icon-btn"
            type="button"
            aria-label={t.parkThought}
            title={t.parkThoughtHint}
            onClick={() => openSheet('thoughts')}
          >
            <Lightbulb size={17} />
          </button>

          {ttsAvailable && (
            <button
              className="icon-btn reader-secondary"
              type="button"
              aria-pressed={isSpeaking}
              aria-label={isSpeaking ? t.stopSpeech : t.speak}
              title={t.speakHint}
              onClick={handleToggleSpeech}
            >
              {isSpeaking ? <Square size={15} /> : <Volume2 size={17} />}
            </button>
          )}

          <button
            className="icon-btn"
            type="button"
            aria-pressed={isCurrentBookmarked}
            aria-label={
              isCurrentBookmarked ? t.bookmarkRemove : t.bookmarkAdd
            }
            title={t.bookmarkHint}
            onClick={() => void handleToggleBookmark()}
          >
            <Bookmark
              size={17}
              fill={isCurrentBookmarked ? 'currentColor' : 'none'}
            />
          </button>

          {!isDoneVisible && (
            <button
              className="icon-btn reader-secondary"
              type="button"
              aria-label={t.tools.quote}
              title={t.quoteHint}
              onPointerDown={() => { quotePress.current = captureQuote(); }}
              onPointerCancel={() => { quotePress.current = undefined; }}
              onClick={(e) => void saveQuote(consumeQuotePress(e.detail === 0))}
            >
              <Quote size={17} />
            </button>
          )}

          {(savedItemsCount > 0 || hasContents) && (
            <button
              className="icon-btn icon-btn-badge reader-secondary"
              type="button"
              aria-label={
                savedItemsCount > 0 ? `${savedItemsLabel}, ${savedItemsCount}` : savedItemsLabel
              }
              title={highlights.length ? savedItemsLabel : (hasContents ? t.contentsList : t.bookmarksListHint)}
              onClick={() => {
                setShowScrubber(false);
                setSheet('bookmarks');
              }}
            >
              {savedItemsCount > 0 ? savedItemsCount : <ListTree size={17} />}
            </button>
          )}

          <button
            className="icon-btn reader-secondary"
            type="button"
            aria-pressed={anchorMode}
            aria-label={`${t.anchorButton.bold}${t.anchorButton.rest} · ${t.anchor}`}
            title={t.anchorHint}
            onClick={() => updateSettings({ anchorMode: !anchorMode })}
          >
            <span className="anchor-icon-glyph">
              <strong>{t.anchorButton.bold}</strong>
              {t.anchorButton.rest}
            </span>
          </button>

          <button
            className="icon-btn reader-secondary"
            type="button"
            aria-pressed={zenMode}
            aria-label={t.zen}
            title={t.zenHint}
            onClick={handleToggleZen}
          >
            <EyeOff size={16} />
          </button>

          <button
            className="icon-btn reader-secondary"
            type="button"
            aria-label={t.settings}
            title={t.settingsHint}
            onClick={() => openSheet('settings')}
          >
            <SlidersHorizontal size={17} />
          </button>

          <button
            className="icon-btn reader-more"
            type="button"
            aria-label={t.tools.more}
            aria-haspopup="dialog"
            onPointerDown={() => { quotePress.current = captureQuote(); }}
            onPointerCancel={() => { quotePress.current = undefined; }}
            onClick={(e) => {
              toolsQuote.current = consumeQuotePress(e.detail === 0);
              openSheet('tools');
            }}
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </header>

      {showScrubber && !zenMode && total > 1 && (
        <div className="scrubber-bar" aria-label={t.scrubberLabel}>
          <div className="scrubber-meta">
            <span>{t.scrubberTitle}</span>
            <span>
              {i18n.format(t.cardOf, {
                current: i18n.number(currentIndex + 1),
                total: i18n.number(total)
              })}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={total - 1}
            step={1}
            value={currentIndex}
            onChange={(e) => scrollToCard(Number(e.target.value), 'instant')}
          />
        </div>
      )}

      {/* A focusable scroll region: keys scroll and turn cards, Enter acts like a tap. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- keyboard-scrollable region (WCAG 2.1.1) */}
      <div
        ref={feedRef}
        className={`cards-feed ${anchorMode ? 'anchor-active' : ''}`}
        role="region"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-scrollable region (WCAG 2.1.1)
        tabIndex={0}
        aria-label={t.cardsLabel}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button') || window.getSelection()?.isCollapsed === false) return;
          activateFeed();
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.target !== e.currentTarget) return;
          e.preventDefault();
          activateFeed();
        }}
      >
        {feedWindow.start > 0 && (
          <div
            className="feed-spacer"
            aria-hidden="true"
            style={{ '--slides': feedWindow.start } as CSSProperties}
          />
        )}
        {cards.slice(feedWindow.start, feedWindow.end + 1).map((card) => {
          const idx = card.index;
          const isActiveCard = idx === currentIndex;
          return (
            <CardSlide
              key={idx}
              card={card}
              highlights={activeDoc.highlights}
              previousSnippet={
                idx > 0 ? getPreviousTailSnippet(cards[idx - 1]?.text) : undefined
              }
              reentrySentence={
                reentry && holdsOffset(card, reentry.offset) ? reentry.sentence : undefined
              }
              total={total}
              anchorMode={anchorMode}
              sentenceFocus={sentenceFocus}
              isActiveCard={isActiveCard}
              isOverflowing={isActiveCard && overflowingLast}
              activeSentenceIndex={isActiveCard ? activeSentenceIndex : 0}
              spokenRange={
                isActiveCard && spokenRange?.cardIndex === idx ? spokenRange : null
              }
            />
          );
        })}
        {feedWindow.end < total - 1 && (
          <div
            className="feed-spacer"
            aria-hidden="true"
            style={{ '--slides': total - 1 - feedWindow.end } as CSSProperties}
          />
        )}
        <DoneSlide
          total={total}
          active={isDoneVisible}
          onRestart={() => scrollToCard(0)}
          sessionThoughts={sessionThoughts}
          onViewThoughts={() => {
            openSheet('thoughts');
            setThoughtsFromDone(true);
          }}
          onBackToLibrary={leaveReader}
        />
      </div>

      {toast && (
        <div
          className={`reader-toast ${toast.isAchievement ? 'is-achievement' : ''} ${isDoneVisible ? 'is-top' : ''}`}
          role="status"
          aria-live="polite"
        >
          {toast.text}
        </div>
      )}

      <CardAnnouncer
        text={announcement.text}
        lang={announcement.lang}
        parts={announcement.parts}
        nonce={announcement.seq}
      />

      <div className="desktop-nav" aria-label={t.navLabel}>
        <button
          className="nav-pill"
          type="button"
          aria-label={t.prev}
          title={t.prevHint}
          onClick={retreatStep}
        >
          <ChevronUp size={18} />
        </button>
        <button
          className="nav-pill"
          type="button"
          aria-label={t.next}
          title={t.nextHint}
          onClick={advanceStep}
        >
          <ChevronDown size={18} />
        </button>
      </div>

      {sheet !== 'none' && (
        <div
          className="sheet-backdrop"
          onClick={() => setSheet('none')}
          aria-hidden="true"
        />
      )}

      {sheet === 'settings' && (
        <Suspense fallback={null}>
          <SettingsSheet
            brownNoiseOn={brownNoiseOn}
            onToggleBrownNoise={handleToggleBrownNoise}
            onCardLengthChange={handleCardLengthChange}
            onTimerSelect={handleTimerSelect}
            onPresetApplied={(label) =>
              showToast(currentI18n().format(toasts().presetOn, { label }))
            }
            onClose={() => setSheet('none')}
          />
        </Suspense>
      )}

      {sheet === 'bookmarks' && (
        <Suspense fallback={null}>
          <BookmarksSheet
            fallbackFocus={feedRef}
            docTitle={activeDoc.title}
            cards={cards}
            bookmarkOffsets={bookmarkOffsets}
            bookmarkNotes={activeDoc.bookmarkNotes || {}}
            quotes={{ text: activeDoc.text, ranges: highlights, onRemove: (range) => void removeHighlight(range) }}
            onSaveNote={(offset, note) => void setBookmarkNote(offset, note)}
            chapters={chapters}
            currentOffset={currentCard?.startOffset ?? 0}
            onSelectCard={(idx) => {
              setSheet('none');
              scrollToCard(idx);
              // Keyboard reading goes on from the card, not from the header button.
              requestAnimationFrame(() => feedRef.current?.focus({ preventScroll: true }));
            }}
            onClose={() => setSheet('none')}
          />
        </Suspense>
      )}

      {sheet === 'tools' && (
        <ReaderToolsSheet
          ttsAvailable={ttsAvailable}
          isSpeaking={isSpeaking}
          anchorMode={anchorMode}
          sentenceFocus={sentenceFocus}
          bookmarksCount={savedItemsCount}
          hasQuotes={highlights.length > 0}
          onQuote={!isDoneVisible ? () => {
            setSheet('none');
            void saveQuote(toolsQuote.current);
            toolsQuote.current = null;
          } : undefined}
          hasContents={hasContents}
          onSpeak={() => {
            setSheet('none');
            handleToggleSpeech();
          }}
          onAnchor={() => {
            setSheet('none');
            updateSettings({ anchorMode: !anchorMode });
          }}
          onSentenceFocus={() => {
            setSheet('none');
            toggleSentenceFocus();
          }}
          onZen={() => {
            setSheet('none');
            handleToggleZen();
          }}
          onBookmarks={() => setSheet('bookmarks')}
          onSettings={() => setSheet('settings')}
          onClose={() => setSheet('none')}
        />
      )}

      {sheet === 'thoughts' && (
        <Suspense fallback={null}>
          <ThoughtsSheet
            currentDocTitle={activeDoc.title}
            sessionSince={
              thoughtsFromDone && sessionThoughts > 0 ? sessionStartedAt : undefined
            }
            onClose={() => setSheet('none')}
          />
        </Suspense>
      )}
    </section>
  );
}
