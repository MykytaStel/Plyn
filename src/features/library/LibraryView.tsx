import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { titleFromFileName } from '../../core/parsers/fileName';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
  Link2,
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
import type { ParsedBook } from '../../core/parsers/bookText';
import { cleanMarkdown } from '../../core/parsers/markdown';
import { decodeTextBytes } from '../../core/parsers/textEncoding';
import { extractArticleFromUrl } from '../../services/extract/urlExtractor';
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
import { currentI18n, useI18n } from '../../i18n';
import { errorMessage } from '../../i18n/errorMessage';
import { effectiveWordsPerMinute } from '../../core/reading/pace';
import { LibraryCard } from './LibraryCard';
import { UndoToast } from './UndoToast';
import { UpdateNotice } from './UpdateNotice';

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
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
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
  /**
   * Author and contents of the book just imported (0.23). Used only if the
   * text is still exactly what the parser returned: an edit moves offsets.
   */
  const [importedBook, setImportedBook] = useState<ParsedBook | null>(null);
  /** The last deleted text, kept in memory while Undo is offered. */
  const [deletedDoc, setDeletedDoc] = useState<PlynDocument | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const feedbackTimerRef = useRef<number | undefined>(undefined);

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
  const isEditorVisible = !hasLibrary || showEditor;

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

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(''), 3600);
  };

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
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get('url')?.trim() || '';
    const sharedText = params.get('text')?.trim() || '';
    const sharedTitle = params.get('title')?.trim() || '';

    if (!sharedUrl && !sharedText) return;

    // Read once at mount: a language switch must not re-run the share import.
    const i18n = currentI18n();
    const t = i18n.m.library;

    window.history.replaceState({}, '', window.location.pathname);
    setShowEditor(true);

    const urlCandidate =
      sharedUrl || (sharedText.match(/https?:\/\/\S+/i)?.[0] ?? '');

    if (urlCandidate) {
      setShowUrlBar(true);
      setUrlInput(urlCandidate);
      setIsExtracting(true);
      showFeedback(t.feedback.sharedArticleLoading);
      void extractArticleFromUrl(urlCandidate)
        .then((article) => {
          setTitle(sharedTitle || article.title);
          setText(article.text);
          setShowUrlBar(false);
          setUrlInput('');
          showFeedback(i18n.format(t.feedback.articleLoaded, { title: article.title }));
        })
        .catch(() => {
          if (sharedText) {
            setTitle(sharedTitle);
            setText(sharedText);
          }
          showFeedback(t.feedback.sharedArticleFailed);
        })
        .finally(() => setIsExtracting(false));
    } else if (sharedText) {
      setTitle(sharedTitle);
      setText(sharedText);
      showFeedback(t.feedback.sharedText);
    }
  }, []);

  const handlePaste = async () => {
    if (!navigator.clipboard?.readText) {
      showFeedback(t.feedback.pasteManually);
      textAreaRef.current?.focus();
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        showFeedback(t.feedback.clipboardEmpty);
        return;
      }
      setText(clipText);
      showFeedback(t.feedback.clipboardPasted);
    } catch {
      showFeedback(t.feedback.clipboardDenied);
      textAreaRef.current?.focus();
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    setImportedBook(null);
    try {
      const isFb2 = lower.endsWith('.fb2') || lower.endsWith('.zip');
      if (lower.endsWith('.epub') || isFb2) {
        showFeedback(isFb2 ? t.feedback.fb2Loading : t.feedback.epubLoading);
        // Book parsers and the unzip library load only when a book is opened (0.25).
        const parsed = isFb2
          ? await (await importWithRetry(() => import('../../core/parsers/fb2'))).parseFb2File(file)
          : await (await importWithRetry(() => import('../../core/parsers/epub'))).parseEpubFile(file);
        setTitle(parsed.title);
        setText(parsed.text);
        setImportedBook(parsed);
        showFeedback(
          i18n.format(t.feedback.epubLoaded, { title: parsed.title })
        );
      } else if (lower.endsWith('.pdf')) {
        showFeedback(t.feedback.pdfLoading);
        const { parsePdfFile } = await importWithRetry(() => import('../../core/parsers/pdf'));
        const parsed = await parsePdfFile(file);
        setTitle(parsed.title);
        setText(parsed.text);
        // A PDF with its own contents behaves like a book (0.25).
        if (parsed.chapters) setImportedBook(parsed);
        showFeedback(
          i18n.format(t.feedback.pdfLoaded, { title: parsed.title })
        );
      } else {
        // Old .txt files are often Windows-1251, KOI8-U or UTF-16 (0.23).
        const decoded = decodeTextBytes(new Uint8Array(await file.arrayBuffer()));
        const raw = decoded.text;
        const prepared = lower.endsWith('.md') ? cleanMarkdown(raw) : raw.trim();
        if (!prepared) {
          showFeedback(t.feedback.fileEmpty);
          return;
        }
        setTitle(titleFromFileName(file.name));
        setText(prepared);
        showFeedback(
          i18n.format(
            decoded.confident ? t.feedback.fileImported : t.feedback.encodingUnsure,
            { name: file.name }
          )
        );
      }
    } catch (err) {
      const msg =
        errorMessage(err, i18n.m, i18n.m.errors.file_read);
      showFeedback(msg);
    } finally {
      e.target.value = '';
    }
  };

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

  const handleUrlExtract = async () => {
    if (!urlInput.trim() || isExtracting) return;
    setIsExtracting(true);
    showFeedback(t.feedback.articleLoading);
    try {
      const article = await extractArticleFromUrl(urlInput);
      setTitle(article.title);
      setText(article.text);
      setUrlInput('');
      setShowUrlBar(false);
      showFeedback(
        i18n.format(
          article.truncated ? t.feedback.articleTruncated : t.feedback.articleLoaded,
          { title: article.title }
        )
      );
    } catch (err) {
      const msg =
        errorMessage(err, i18n.m, i18n.m.errors.article_read);
      showFeedback(msg);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleStart = async () => {
    if (!text.trim()) return;
    const book =
      importedBook && importedBook.text === text.trim()
        ? { author: importedBook.author, chapters: importedBook.chapters }
        : undefined;
    await startNewDocument(title, text, cardLength, book);
    setTitle('');
    setText('');
    setImportedBook(null);
    setShowEditor(false);
  };

  const charCount = text.trim().length;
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
        {!hasLibrary && (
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
            onClick={() => setShowEditor((v) => !v)}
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
          <>
            {showUrlBar && (
              <div className="url-import-row">
                <input
                  type="url"
                  className="url-input"
                  aria-label={t.urlLabel}
                  // The field opens above its button: take focus there, or a
                  // keyboard reader would have to go back to find it (0.32).
                  autoFocus
                  placeholder="https://example.com/article"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleUrlExtract();
                  }}
                  disabled={isExtracting}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!urlInput.trim() || isExtracting}
                  onClick={() => void handleUrlExtract()}
                >
                  {isExtracting ? '...' : t.urlLoad}
                </button>
              </div>
            )}

            <div className="editor-box">
              <label htmlFor="title-input" className="sr-only">
                {t.titleLabel}
              </label>
              <input
                id="title-input"
                className="title-input"
                type="text"
                placeholder={t.titlePlaceholder}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <label htmlFor="text-input" className="sr-only">
                {t.textLabel}
              </label>
              <textarea
                ref={textAreaRef}
                id="text-input"
                className="text-input"
                placeholder={t.textPlaceholder}
                rows={7}
                spellCheck={false}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="editor-toolbar">
                <div className="toolbar-left">
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    onClick={handlePaste}
                  >
                    {t.fromClipboard}
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    .txt / .md / .epub / .fb2 / .pdf
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    aria-expanded={showUrlBar}
                    onClick={() => setShowUrlBar((v) => !v)}
                  >
                    <Link2 size={14} />
                    <span>{t.fromUrl}</span>
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => {
                      setTitle(i18n.m.sample.title);
                      setText(i18n.m.sample.text);
                      showFeedback(t.feedback.sampleLoaded);
                    }}
                  >
                    {t.sample}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.epub,.fb2,.zip,.pdf,text/plain,text/markdown,application/epub+zip,application/x-fictionbook+xml,application/pdf"
                    hidden
                    onChange={handleFileImport}
                  />
                </div>
                <span className="char-count">
                  {i18n.plural(t.characters, charCount)}
                </span>
              </div>
            </div>

            <button
              className="btn btn-primary btn-lg"
              type="button"
              disabled={charCount === 0}
              onClick={handleStart}
            >
              {t.start}
            </button>
          </>
        )}

        {feedback && (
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
