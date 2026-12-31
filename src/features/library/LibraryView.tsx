import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  SlidersHorizontal,
  Trophy
} from 'lucide-react';
import {
  LIBRARY_SORTS,
  groupFinishedDocuments,
  sortDocuments,
  type LibraryFilter,
  type LibrarySort
} from '../../core/library/libraryList';
import { ACHIEVEMENTS } from '../../core/achievements/achievements';
import type { PlynDocument } from '../../core/models/types';
import { db, removeDocument, renameDocument, restoreDocument } from '../../services/storage/db';
import { useReaderStore } from '../../store/useReaderStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  isOnboardingDone,
  markOnboardingDone,
  OnboardingModal
} from '../onboarding/OnboardingModal';
import { useBackLayer } from '../shared/useBackLayer';
import { importWithRetry } from '../../services/pwa/lazyImport';
import { useI18n } from '../../i18n';
import { effectiveWordsPerMinute } from '../../core/reading/pace';
import { LibraryCard } from './LibraryCard';
import { LibraryEditor } from './LibraryEditor';
import { UndoToast } from './UndoToast';
import { UpdateNotice } from './UpdateNotice';
import { useLibraryImport } from './useLibraryImport';

const AchievementsSheet = lazy(() =>
  importWithRetry(() => import('../achievements/AchievementsSheet')).then((m) => ({
    default: m.AchievementsSheet
  }))
);
const SettingsSheet = lazy(() =>
  importWithRetry(() => import('../settings/SettingsSheet')).then((m) => ({
    default: m.SettingsSheet
  }))
);
const ThoughtsSheet = lazy(() =>
  importWithRetry(() => import('../thoughts/ThoughtsSheet')).then((m) => ({
    default: m.ThoughtsSheet
  }))
);

const FILTER_VALUES: LibraryFilter[] = ['all', 'active', 'bookmarked', 'completed'];
const LIBRARY_SORT_KEY = 'plyn_library_sort_v1';

function loadLibrarySort(): LibrarySort {
  try {
    const raw = localStorage.getItem(LIBRARY_SORT_KEY);
    if (raw === 'recent' || raw === 'title' || raw === 'progress') return raw;
  } catch {
    // Ignore restricted storage.
  }
  return 'recent';
}

function saveLibrarySort(sort: LibrarySort): void {
  try {
    localStorage.setItem(LIBRARY_SORT_KEY, sort);
  } catch {
    // Ignore restricted storage.
  }
}


export function LibraryView() {
  const i18n = useI18n();
  const t = i18n.m.library;
  const {
    title,
    setTitle,
    text,
    setText,
    feedback,
    showEditor,
    setShowEditor,
    showUrlBar,
    setShowUrlBar,
    urlInput,
    setUrlInput,
    isExtracting,
    importedBook,
    fileInputRef,
    textAreaRef,
    handlePaste,
    offerPastedLink,
    canContinueArticle,
    handleContinueArticle,
    handleFileImport,
    handleUrlExtract,
    loadSample,
    dismissFeedback,
    cancelPendingImport,
    resetEditor
  } = useLibraryImport();
  const [showAchievements, setShowAchievements] = useState(false);
  const [showThoughts, setShowThoughts] = useState(false);
  const [sessionSince, setSessionSince] = useState<number | undefined>(undefined);
  /** Thoughts from the last reading, offered once as a quiet toast (0.27). */
  const [sessionToast, setSessionToast] = useState<{ count: number; since: number } | null>(
    () => useReaderStore.getState().lastSessionThoughts
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(() => !isOnboardingDone());
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sort, setSort] = useState<LibrarySort>(() => loadLibrarySort());
  const [showFinished, setShowFinished] = useState(false);
  /** The last deleted text, kept in memory while Undo is offered. */
  const [deletedDoc, setDeletedDoc] = useState<PlynDocument | null>(null);

  const cardLength = useSettingsStore((s) => s.cardLength);
  const language = useSettingsStore((s) => s.language);
  const startNewDocument = useReaderStore((s) => s.startNewDocument);
  const openDocument = useReaderStore((s) => s.openDocument);

  const documents = useLiveQuery(
    () => db.documents.orderBy('updatedAt').reverse().toArray(),
    []
  );
  // Full-text search reads the texts table only while there is a query; the
  // list itself never loads a text (0.25, IMP-06).
  const textQuery = searchQuery.trim().toLowerCase();
  const textMatches = useLiveQuery(
    async () =>
      textQuery
        ? new Set(
            await db.texts
              .filter((t) => t.text.toLowerCase().includes(textQuery))
              .primaryKeys()
          )
        : null,
    [textQuery]
  );
  // One live query for the stats row: the rewards count and the learned pace (0.27).
  const stats = useLiveQuery(() => db.stats.get('main'), []);
  const wpm = effectiveWordsPerMinute(stats?.readingPace);
  const thoughtsCount = useLiveQuery(() => db.thoughts.count(), []) ?? 0;

  const hasLibrary = Boolean(documents && documents.length > 0);
  // Unknown is not an empty library: avoid mounting and immediately removing
  // the import editor while the stored metadata is still loading.
  const libraryLoaded = documents !== undefined;
  const isEditorVisible = showEditor || (libraryLoaded && !hasLibrary);

  const nextUnfinishedDoc = useMemo(
    () => documents?.find((d) => !d.completedOnce) ?? null,
    [documents]
  );

  const filteredDocuments = useMemo(() => {
    if (!documents) return [];
    const q = searchQuery.trim().toLowerCase();

    return documents.filter((doc) => {
      if (filter === 'active' && doc.completedOnce) return false;
      if (filter === 'completed' && !doc.completedOnce) return false;
      if (filter === 'bookmarked' && (doc.bookmarkOffsets?.length ?? 0) === 0) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.author?.toLowerCase().includes(q) ?? false) ||
        (textMatches?.has(doc.id) ?? false)
      );
    });
  }, [documents, searchQuery, filter, textMatches]);

  const sortedDocuments = useMemo(
    () => sortDocuments(filteredDocuments, sort, language),
    [filteredDocuments, sort, language]
  );

  const groupedDocuments = useMemo(
    () =>
      groupFinishedDocuments(sortedDocuments, {
        filter,
        hasQuery: Boolean(textQuery)
      }),
    [sortedDocuments, filter, textQuery]
  );

  const renderCard = (doc: (typeof sortedDocuments)[number]) => (
    <LibraryCard
      key={doc.id}
      doc={doc}
      wordsPerMinute={wpm}
      onOpen={(d) => void openDocument(d, cardLength)}
      onRename={(id, newTitle) => void renameDocument(id, newTitle)}
      onDelete={(id) => void handleDelete(id)}
    />
  );

  const closeLibrarySheets = () => {
    setShowAchievements(false);
    setShowThoughts(false);
    setShowSettings(false);
  };
  // Back closes an open sheet or the onboarding instead of leaving Plyn (0.22).
  useBackLayer(showAchievements || showThoughts || showSettings, closeLibrarySheets);
  useBackLayer(showOnboarding, () => {
    markOnboardingDone();
    setShowOnboarding(false);
  });

  // Escape closes whichever library sheet is open (the reader handles its own).
  useEffect(() => {
    if (!showAchievements && !showThoughts && !showSettings) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowAchievements(false);
      setShowThoughts(false);
      setShowSettings(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showAchievements, showThoughts, showSettings]);

  useEffect(() => {
    if (useReaderStore.getState().lastSessionThoughts) {
      useReaderStore.getState().consumeLastSessionThoughts();
    }
  }, []);

  const handleDelete = async (id: string) => {
    const doc = await removeDocument(id);
    if (!doc) return;
    setDeletedDoc(doc);
  };

  const handleUndoDelete = async () => {
    const doc = deletedDoc;
    if (!doc) return;
    setDeletedDoc(null);
    await restoreDocument(doc);
    // Give focus back to the restored card once it is rendered again. The
    // list can render a frame or two after the restore resolves (WebKit), so
    // look for the card for a few frames instead of once.
    let framesLeft = 10;
    const focusCard = () => {
      const card = document.querySelector<HTMLButtonElement>(
        `[data-doc-id="${CSS.escape(doc.id)}"] .library-card-open`
      );
      if (card) card.focus();
      else if ((framesLeft -= 1) > 0) window.requestAnimationFrame(focusCard);
    };
    window.requestAnimationFrame(focusCard);
  };

  const handleStart = async () => {
    if (!text.trim()) return;
    const book =
      importedBook && importedBook.text === text.trim()
        ? { author: importedBook.author, publishedAt: importedBook.publishedAt, chapters: importedBook.chapters }
        : undefined;
    cancelPendingImport();
    await startNewDocument(title, text, cardLength, book);
    resetEditor();
  };

  const unlockedCount = stats?.unlockedIds?.length ?? 0;

  return (
    <main className="view view-input" aria-label={t.mainLabel}>
      <header className="input-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1 className="brand-name">Plyn</h1>
        </div>
        <div className="header-actions">
          {thoughtsCount > 0 && (
            <button
              className="awards-pill"
              type="button"
              aria-label={`${t.thoughtsLabel}, ${thoughtsCount}`}
              title={t.thoughtsHint}
              onClick={() => {
                setSessionSince(undefined);
                setShowThoughts(true);
              }}
            >
              <Lightbulb size={15} />
              <span>{thoughtsCount}</span>
            </button>
          )}
          <button
            className="awards-pill"
            type="button"
            aria-label={`${i18n.m.achievementsSheet.title}, ${unlockedCount} / ${ACHIEVEMENTS.length}`}
            onClick={() => setShowAchievements(true)}
          >
            <Trophy size={15} />
            <span>
              {unlockedCount} / {ACHIEVEMENTS.length}
            </span>
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label={t.helpLabel}
            title={t.helpHint}
            onClick={() => setShowOnboarding(true)}
          >
            <HelpCircle size={19} />
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label={i18n.m.reader.settings}
            title={i18n.m.reader.settings}
            onClick={() => setShowSettings(true)}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
      </header>

      <UpdateNotice />

      <section className="input-container">
        {libraryLoaded && !hasLibrary && (
          <div className="hero-copy">
            <h2>{t.heroTitle}</h2>
            <p>{t.heroText}</p>
          </div>
        )}

        {/* Легкий старт на 5 карток */}
        {nextUnfinishedDoc && (
          <div className="micro-start-banner">
            <div className="micro-start-text">
              <span className="micro-start-label">
                <Sparkles size={13} /> {t.microStartLabel}
              </span>
              <p className="micro-start-title">{nextUnfinishedDoc.title}</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void openDocument(nextUnfinishedDoc, cardLength, 5)}
            >
              {t.microStartAction}
            </button>
          </div>
        )}

        {/* Компактна кнопка відкриття редактора, коли бібліотека вже не порожня */}
        {hasLibrary && (
          <button
            type="button"
            className={`btn ${isEditorVisible ? 'btn-secondary' : 'btn-primary'} btn-lg`}
            onClick={() => {
              if (isEditorVisible) dismissFeedback();
              setShowEditor(!isEditorVisible);
            }}
          >
            {isEditorVisible ? (
              <>
                <ChevronUp size={18} />
                <span>{t.collapseEditor}</span>
              </>
            ) : (
              <>
                <Plus size={18} />
                <span>{t.expandEditor}</span>
              </>
            )}
          </button>
        )}

        {isEditorVisible && (
          <LibraryEditor
            title={title}
            onTitleChange={setTitle}
            text={text}
            onTextChange={setText}
            showUrlBar={showUrlBar}
            onToggleUrlBar={() => setShowUrlBar((v) => !v)}
            urlInput={urlInput}
            onUrlInputChange={setUrlInput}
            isExtracting={isExtracting}
            onUrlExtract={() => void handleUrlExtract()}
            onPaste={() => void handlePaste()}
            onOfferPastedLink={offerPastedLink}
            canContinueArticle={canContinueArticle}
            onContinueArticle={() => void handleContinueArticle()}
            onFileImport={(e) => void handleFileImport(e)}
            onLoadSample={loadSample}
            onStart={() => void handleStart()}
            fileInputRef={fileInputRef}
            textAreaRef={textAreaRef}
          />
        )}

        {isEditorVisible && feedback && (
          <p className="input-feedback" role="status" aria-live="polite">
            {feedback}
          </p>
        )}

        <section className="library-section" aria-label={t.libraryTitle}>
          <div className="library-header">
            <div className="library-header-left">
              <h2>{t.libraryTitle}</h2>
              {documents && documents.length > 0 && (
                <span className="library-count">{documents.length}</span>
              )}
            </div>
            {documents && documents.length >= 2 && (
              <select
                className="library-sort-select"
                aria-label={t.sortLabel}
                value={sort}
                onChange={(e) => {
                  const next = e.target.value as LibrarySort;
                  setSort(next);
                  saveLibrarySort(next);
                }}
              >
                {LIBRARY_SORTS.map((value) => (
                  <option key={value} value={value}>
                    {t.sorts[value]}
                  </option>
                ))}
              </select>
            )}
          </div>

          {documents && documents.length >= 2 && (
            <>
              <div
                className="library-filters"
                role="tablist"
                aria-label={t.filterLabel}
              >
                {FILTER_VALUES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={filter === value}
                    className={`filter-chip ${filter === value ? 'is-active' : ''}`}
                    onClick={() => setFilter(value)}
                  >
                    {t.filters[value]}
                  </button>
                ))}
              </div>
              <div className="library-search">
                <Search size={15} className="library-search-icon" />
                <input
                  type="search"
                  className="library-search-input"
                  placeholder={t.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </>
          )}

          {sortedDocuments.length > 0 ? (
            <>
              <div className="library-list">
                {groupedDocuments.active.map(renderCard)}
              </div>
              {groupedDocuments.finished.length > 0 && (
                <div className="library-finished-group">
                  <button
                    type="button"
                    className="library-finished-toggle"
                    aria-expanded={showFinished}
                    onClick={() => setShowFinished((v) => !v)}
                  >
                    <span>
                      {t.finishedGroup} ({groupedDocuments.finished.length})
                    </span>
                    {showFinished ? (
                      <ChevronUp size={16} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} aria-hidden="true" />
                    )}
                  </button>
                  {showFinished && (
                    <div className="library-list">
                      {groupedDocuments.finished.map(renderCard)}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            documents &&
            documents.length > 0 && (
              <p className="bookmarks-empty">
                {t.filterEmpty}
              </p>
            )
          )}
        </section>
      </section>

      {deletedDoc && (
        <UndoToast
          message={i18n.format(t.feedback.deleted, { title: deletedDoc.title })}
          undoLabel={t.feedback.undo}
          onUndo={() => void handleUndoDelete()}
          onExpire={() => setDeletedDoc(null)}
        />
      )}

      {sessionToast && !deletedDoc && (
        <UndoToast
          message={i18n.plural(t.sessionThoughts, sessionToast.count)}
          undoLabel={t.sessionThoughtsView}
          onUndo={() => {
            setSessionSince(sessionToast.since);
            setSessionToast(null);
            setShowThoughts(true);
          }}
          focusAction={false}
          onExpire={() => setSessionToast(null)}
        />
      )}

      {showAchievements && (
        <>
          <div
            className="sheet-backdrop"
            onClick={() => setShowAchievements(false)}
            aria-hidden="true"
          />
          <Suspense fallback={null}>
            <AchievementsSheet
              stats={stats}
              onClose={() => setShowAchievements(false)}
            />
          </Suspense>
        </>
      )}

      {showThoughts && (
        <>
          <div
            className="sheet-backdrop"
            onClick={() => setShowThoughts(false)}
            aria-hidden="true"
          />
          <Suspense fallback={null}>
            <ThoughtsSheet
              sessionSince={sessionSince}
              onClose={() => {
                setShowThoughts(false);
                setSessionSince(undefined);
              }}
            />
          </Suspense>
        </>
      )}

      {showSettings && (
        <>
          <div
            className="sheet-backdrop"
            onClick={() => setShowSettings(false)}
            aria-hidden="true"
          />
          <Suspense fallback={null}>
            <SettingsSheet onClose={() => setShowSettings(false)} />
          </Suspense>
        </>
      )}

      {showOnboarding && (
        <OnboardingModal
          onClose={() => setShowOnboarding(false)}
          onTrySample={() => {
            void startNewDocument(i18n.m.sample.title, i18n.m.sample.text, cardLength);
          }}
        />
      )}
    </main>
  );
}
