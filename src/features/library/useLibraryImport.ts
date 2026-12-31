import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PlynError } from '../../core/errors';
import type { ParsedBook } from '../../core/parsers/bookText';
import { titleFromFileName } from '../../core/parsers/fileName';
import { decodeTextBytes } from '../../core/parsers/textEncoding';
import { currentI18n, useI18n } from '../../i18n';
import { errorMessage } from '../../i18n/errorMessage';
import { extractArticleFromUrl } from '../../services/extract/urlExtractor';
import { importWithRetry } from '../../services/pwa/lazyImport';

/**
 * Manages the library editor inputs and all import paths (clipboard, file,
 * URL extraction, and Web Share Target query params on mount).
 */
export function useLibraryImport() {
  const i18n = useI18n();
  const t = i18n.m.library;

  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  /**
   * Author and contents of the book just imported (0.23). Used only if the
   * text is still exactly what the parser returned: an edit moves offsets.
   */
  const [importedBook, setImportedBook] = useState<ParsedBook | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  const fileImportSeq = useRef(0);

  const showFeedback = (msg: string, persist = false) => {
    setFeedback(msg);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = persist ? undefined : window.setTimeout(() => setFeedback(''), 3600);
  };

  const dismissFeedback = () => {
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = undefined;
    setFeedback('');
  };

  useEffect(() => () => window.clearTimeout(feedbackTimerRef.current), []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get('url')?.trim() || '';
    const sharedText = params.get('text')?.trim() || '';
    const sharedTitle = params.get('title')?.trim() || '';

    if (!sharedUrl && !sharedText) return;

    // Read once at mount: a language switch must not re-run the share import.
    const mountI18n = currentI18n();
    const mountT = mountI18n.m.library;

    window.history.replaceState({}, '', window.location.pathname);
    setShowEditor(true);

    const urlCandidate =
      sharedUrl || (sharedText.match(/https?:\/\/\S+/i)?.[0] ?? '');

    if (urlCandidate) {
      setShowUrlBar(true);
      setUrlInput(urlCandidate);
      setIsExtracting(true);
      showFeedback(mountT.feedback.sharedArticleLoading);
      void extractArticleFromUrl(urlCandidate)
        .then((article) => {
          setTitle(sharedTitle || article.title);
          setText(article.text);
          setShowUrlBar(false);
          setUrlInput('');
          showFeedback(
            mountI18n.format(mountT.feedback.articleLoaded, { title: article.title })
          );
        })
        .catch(() => {
          if (sharedText) {
            setTitle(sharedTitle);
            setText(sharedText);
          }
          showFeedback(mountT.feedback.sharedArticleFailed);
        })
        .finally(() => setIsExtracting(false));
    } else if (sharedText) {
      setTitle(sharedTitle);
      setText(sharedText);
      showFeedback(mountT.feedback.sharedText);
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

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';
    const seq = ++fileImportSeq.current;
    const lower = file.name.toLowerCase();
    // Do not replace any part of the previous draft until a new parser succeeds.
    try {
      const isFb2 = lower.endsWith('.fb2') || lower.endsWith('.zip');
      if (lower.endsWith('.epub') || isFb2) {
        showFeedback(isFb2 ? t.feedback.fb2Loading : t.feedback.epubLoading);
        // Book parsers and the unzip library load only when a book is opened (0.25).
        const parsed = isFb2
          ? await (await importWithRetry(() => import('../../core/parsers/fb2'))).parseFb2File(file)
          : await (await importWithRetry(() => import('../../core/parsers/epub'))).parseEpubFile(file);
        if (seq !== fileImportSeq.current) return;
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
        if (seq !== fileImportSeq.current) return;
        setTitle(parsed.title);
        setText(parsed.text);
        // A PDF with its own contents behaves like a book (0.25).
        setImportedBook(parsed.chapters ? parsed : null);
        showFeedback(
          i18n.format(t.feedback.pdfLoaded, { title: parsed.title })
        );
      } else if (/\.(?:md|html?|docx|rtf)$/.test(lower)) {
        showFeedback(t.feedback.formatLoading);
        let parsed: ParsedBook & { confident?: boolean };
        if (lower.endsWith('.md')) {
          parsed = await (await importWithRetry(() => import('../../core/parsers/markdownFile'))).parseMarkdownFile(file);
        } else if (/\.html?$/.test(lower)) {
          parsed = await (await importWithRetry(() => import('../../core/parsers/htmlFile'))).parseHtmlFile(file);
        } else if (lower.endsWith('.docx')) {
          parsed = await (await importWithRetry(() => import('../../core/parsers/docxFile'))).parseDocxFile(file);
        } else {
          parsed = await (await importWithRetry(() => import('../../core/parsers/rtfFile'))).parseRtfFile(file);
        }
        if (seq !== fileImportSeq.current) return;
        setTitle(parsed.title);
        setText(parsed.text);
        setImportedBook(parsed);
        showFeedback(i18n.format(parsed.confident === false ? t.feedback.encodingUnsure : t.feedback.fileImported, { name: file.name }));
      } else {
        if (/\.(?:docm|doc|rtfd)$/.test(lower)) throw new PlynError('format_unsupported');
        // Old .txt files are often Windows-1251, KOI8-U or UTF-16 (0.23).
        const decoded = decodeTextBytes(new Uint8Array(await file.arrayBuffer()));
        const raw = decoded.text;
        const prepared = raw.trim();
        if (seq !== fileImportSeq.current) return;
        if (!prepared) {
          showFeedback(t.feedback.fileEmpty);
          return;
        }
        setTitle(titleFromFileName(file.name));
        setText(prepared);
        setImportedBook(null);
        showFeedback(
          i18n.format(
            decoded.confident ? t.feedback.fileImported : t.feedback.encodingUnsure,
            { name: file.name }
          )
        );
      }
    } catch (err) {
      if (seq !== fileImportSeq.current) return;
      const msg = errorMessage(err, i18n.m, i18n.m.errors.file_read);
      // A specific PDF explanation remains available while the reader decides
      // what to do. Other feedback keeps its existing short lifetime.
      const pdfExplanation = lower.endsWith('.pdf') && err instanceof PlynError &&
        (err.code === 'pdf_no_text' || err.code === 'pdf_invalid' || err.code === 'pdf_password_required');
      const formatExplanation = err instanceof PlynError && err.code.startsWith('format_');
      showFeedback(msg, pdfExplanation || formatExplanation);
    }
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
      const msg = errorMessage(err, i18n.m, i18n.m.errors.article_read);
      showFeedback(msg);
    } finally {
      setIsExtracting(false);
    }
  };

  const loadSample = () => {
    fileImportSeq.current++;
    setTitle(i18n.m.sample.title);
    setText(i18n.m.sample.text);
    setImportedBook(null);
    showFeedback(t.feedback.sampleLoaded);
  };

  const resetEditor = () => {
    fileImportSeq.current++;
    setTitle('');
    setText('');
    setImportedBook(null);
    setShowEditor(false);
    dismissFeedback();
  };

  return {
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
    handleFileImport,
    handleUrlExtract,
    loadSample,
    dismissFeedback,
    resetEditor
  };
}
