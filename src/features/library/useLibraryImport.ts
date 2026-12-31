import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PlynError } from '../../core/errors';
import { wholeWebLink } from '../../core/models/webLink';
import type { ParsedBook } from '../../core/parsers/bookText';
import { currentI18n, useI18n } from '../../i18n';
import { errorMessage } from '../../i18n/errorMessage';
import type { ExtractedArticle } from '../../services/extract/urlExtractor';
import { importWithRetry } from '../../services/pwa/lazyImport';

async function extractUrl(url:string,digest:string|undefined,stillCurrent:()=>boolean){
  const {extractArticleFromUrl}=await importWithRetry(()=>import('../../services/extract/urlExtractor'));
  if(!stillCurrent())return undefined;
  return digest?extractArticleFromUrl(url,digest):extractArticleFromUrl(url);
}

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
  const [continuation,setContinuation]=useState<{url:string;digest:string}>();
  /**
   * Author and contents of the book just imported (0.23). Used only if the
   * text is still exactly what the parser returned: an edit moves offsets.
   */
  const [importedBook, setImportedBook] = useState<ParsedBook | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  const importGeneration = useRef(0);

  const showFeedback = useCallback((msg: string, persist = false) => {
    setFeedback(msg);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = persist ? undefined : window.setTimeout(() => setFeedback(''), 3600);
  }, []);

  const dismissFeedback = () => {
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = undefined;
    setFeedback('');
  };

  // One generation covers every source of new data, not just file reads.
  // A stale completion has no authority to update the draft or feedback.
  const cancelPendingImport = () => {
    importGeneration.current++;
    setIsExtracting(false);
    setContinuation(undefined);
    dismissFeedback();
  };
  const beginImport = () => {
    cancelPendingImport();
    return importGeneration.current;
  };
  const editTitle = (value: string) => { cancelPendingImport(); setTitle(value); };
  const editText = (value: string) => { cancelPendingImport(); setText(value); };
  const editUrl = (value: string) => { cancelPendingImport(); setUrlInput(value); };
  const changeEditorVisibility = (visible: boolean) => {
    if (!visible){cancelPendingImport();setUrlInput('');setShowUrlBar(false)}
    setShowEditor(visible);
  };

  const offerPastedLink=(value:string):boolean=>{
    const url=wholeWebLink(value);
    if(!url)return false;
    cancelPendingImport();setUrlInput(url);setShowUrlBar(true);
    showFeedback(t.feedback.pastedLink,true);
    return true;
  };
  const applyArticle=useCallback((article:ExtractedArticle,locale:ReturnType<typeof currentI18n>,overrideTitle?:string,followed=false)=>{
    setTitle(overrideTitle??article.title);setText(article.text);
    setImportedBook(article.author||article.publishedAt?{title:article.title,text:article.text,author:article.author,publishedAt:article.publishedAt}:null);
    setUrlInput('');setShowUrlBar(false);
    const url=article.continuation==='available'&&!followed?wholeWebLink(article.sourceUrl??''):undefined;
    const digest=article.firstPageDigest;
    const next=url&&digest&&/^[a-f0-9]{64}$/.test(digest)?{url,digest}:undefined;
    setContinuation(next);
    const f=locale.m.library.feedback;
    const partial=article.continuation==='partial'||(article.continuation==='available'&&!next);
    const partialMessage=article.partialReason==='limit'?f.articleLimit:article.partialReason==='unavailable'?f.articleUnavailable:f.articlePartial;
    showFeedback(locale.format(next?f.articleContinuation:partial?partialMessage:article.truncated?f.articleTruncated:f.articleLoaded,{title:article.title,pages:locale.number(article.pages??1)}),Boolean(next)||partial);
  },[showFeedback]);

  const shareParams = useRef<URLSearchParams | null>(null);
  useEffect(() => () => {
    importGeneration.current++;
    window.clearTimeout(feedbackTimerRef.current);
  }, []);

  useEffect(() => {
    const params = shareParams.current ??= new URLSearchParams(window.location.search);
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
      const seq = ++importGeneration.current;
      setShowUrlBar(true);
      setUrlInput(urlCandidate);
      setIsExtracting(true);
      showFeedback(mountT.feedback.sharedArticleLoading);
      // StrictMode replays mount effects. The first setup may be cancelled
      // before its queued request starts; retained params let the replay run.
      void Promise.resolve().then(async () => {
        if (seq !== importGeneration.current) return;
        shareParams.current=null;
        const article = await extractUrl(urlCandidate,undefined,()=>seq===importGeneration.current);
        if (!article || seq !== importGeneration.current) return;
          applyArticle(article,mountI18n,sharedTitle||undefined);
        })
        .catch(() => {
          if (seq !== importGeneration.current) return;
          if (sharedText) {
            setTitle(sharedTitle);
            setText(sharedText);
            setImportedBook(null);
          }
          showFeedback(mountT.feedback.sharedArticleFailed);
        })
        .finally(() => { if (seq === importGeneration.current) setIsExtracting(false); });
    } else if (sharedText) {
      setTitle(sharedTitle);
      setText(sharedText);
      setImportedBook(null);
      showFeedback(mountT.feedback.sharedText);
    }
  }, [applyArticle,showFeedback]);

  const handlePaste = async () => {
    const seq = beginImport();
    if (!navigator.clipboard?.readText) {
      showFeedback(t.feedback.pasteManually);
      textAreaRef.current?.focus();
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (seq !== importGeneration.current) return;
      if (!clipText.trim()) {
        showFeedback(t.feedback.clipboardEmpty);
        return;
      }
      if(offerPastedLink(clipText))return;
      setText(clipText);
      setImportedBook(null);
      showFeedback(t.feedback.clipboardPasted);
    } catch {
      if (seq !== importGeneration.current) return;
      showFeedback(t.feedback.clipboardDenied);
      textAreaRef.current?.focus();
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = '';
    const seq = beginImport();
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
        if (seq !== importGeneration.current) return;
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
        if (seq !== importGeneration.current) return;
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
        if (seq !== importGeneration.current) return;
        setTitle(parsed.title);
        setText(parsed.text);
        setImportedBook(parsed);
        showFeedback(i18n.format(parsed.confident === false ? t.feedback.encodingUnsure : t.feedback.fileImported, { name: file.name }));
      } else {
        if (/\.(?:docm|doc|rtfd)$/.test(lower)) throw new PlynError('format_unsupported');
        // Old .txt files are often Windows-1251, KOI8-U or UTF-16 (0.23).
        const {parsePlainTextFile}=await importWithRetry(()=>import('../../core/parsers/plainTextFile'));
        const parsed=await parsePlainTextFile(file);
        if (seq !== importGeneration.current) return;
        if (!parsed.text) {
          showFeedback(t.feedback.fileEmpty);
          return;
        }
        setTitle(parsed.title);
        setText(parsed.text);
        setImportedBook(null);
        showFeedback(
          i18n.format(
            parsed.confident ? t.feedback.fileImported : t.feedback.encodingUnsure,
            { name: file.name }
          )
        );
      }
    } catch (err) {
      if (seq !== importGeneration.current) return;
      const msg = errorMessage(err, i18n.m, i18n.m.errors.file_read);
      // A specific PDF explanation remains available while the reader decides
      // what to do. Other feedback keeps its existing short lifetime.
      const pdfExplanation = lower.endsWith('.pdf') && err instanceof PlynError &&
        (err.code === 'pdf_no_text' || err.code === 'pdf_invalid' || err.code === 'pdf_password_required');
      const formatExplanation = err instanceof PlynError && err.code.startsWith('format_');
      showFeedback(msg, pdfExplanation || formatExplanation);
    }
  };

  const importUrl=async (url:string,expectedDigest?:string)=>{
    if(!url.trim()||isExtracting)return;
    const followed=expectedDigest!==undefined;
    const seq=beginImport();
    setIsExtracting(true);showFeedback(t.feedback.articleLoading);
    try {
      const article=await extractUrl(url,expectedDigest,()=>seq===importGeneration.current);
      if(!article||seq!==importGeneration.current)return;
      if(followed){
        if(article.firstPageDigest!==expectedDigest){
          showFeedback(t.feedback.articleChanged,true);return;
        }
        if((article.pages??0)<2||!article.text.startsWith(text+'\n\n')){
          const message=article.partialReason==='limit'?t.feedback.articleLimit:article.partialReason==='unavailable'?t.feedback.articleUnavailable:t.feedback.articleContinueFailed;
          showFeedback(i18n.format(message,{pages:i18n.number(1)}),true);return;
        }
      }
      applyArticle(article,i18n,followed?title:undefined,followed);
    }catch(err){
      if(seq!==importGeneration.current)return;
      if(expectedDigest){setContinuation({url,digest:expectedDigest});showFeedback(t.feedback.articleContinueFailed,true)}
      else showFeedback(errorMessage(err,i18n.m,i18n.m.errors.article_read));
    }finally{if(seq===importGeneration.current)setIsExtracting(false)}
  };
  const handleUrlExtract=()=>importUrl(urlInput);
  const handleContinueArticle=async()=>{if(continuation)await importUrl(continuation.url,continuation.digest)};

  const loadSample = () => {
    cancelPendingImport();setUrlInput('');setShowUrlBar(false);
    setTitle(i18n.m.sample.title);
    setText(i18n.m.sample.text);
    setImportedBook(null);
    showFeedback(t.feedback.sampleLoaded);
  };

  const resetEditor = () => {
    cancelPendingImport();setUrlInput('');setShowUrlBar(false);
    setTitle('');
    setText('');
    setImportedBook(null);
    setShowEditor(false);
    dismissFeedback();
  };

  return {
    title,
    setTitle: editTitle,
    text,
    setText: editText,
    feedback,
    showEditor,
    setShowEditor: changeEditorVisibility,
    showUrlBar,
    setShowUrlBar,
    urlInput,
    setUrlInput: editUrl,
    isExtracting,
    importedBook,
    fileInputRef,
    textAreaRef,
    handlePaste,
    offerPastedLink,
    canContinueArticle:Boolean(continuation),
    handleContinueArticle,
    handleFileImport,
    handleUrlExtract,
    loadSample,
    dismissFeedback,
    cancelPendingImport,
    resetEditor
  };
}
