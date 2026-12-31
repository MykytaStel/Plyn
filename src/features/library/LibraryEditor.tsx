import type { ChangeEvent, RefObject } from 'react';
import { Link2 } from 'lucide-react';
import { useI18n } from '../../i18n';

interface LibraryEditorProps {
  title: string;
  onTitleChange: (value: string) => void;
  text: string;
  onTextChange: (value: string) => void;
  showUrlBar: boolean;
  onToggleUrlBar: () => void;
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  isExtracting: boolean;
  onUrlExtract: () => void;
  onPaste: () => void;
  onOfferPastedLink: (value:string)=>boolean;
  canContinueArticle: boolean;
  onContinueArticle: ()=>void;
  onFileImport: (e: ChangeEvent<HTMLInputElement>) => void;
  onLoadSample: () => void;
  onStart: () => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  textAreaRef: RefObject<HTMLTextAreaElement | null>;
}

/** Text input, file/URL/clipboard import toolbar, and start button. */
export function LibraryEditor({
  title,
  onTitleChange,
  text,
  onTextChange,
  showUrlBar,
  onToggleUrlBar,
  urlInput,
  onUrlInputChange,
  isExtracting,
  onUrlExtract,
  onPaste,
  onOfferPastedLink,
  canContinueArticle,
  onContinueArticle,
  onFileImport,
  onLoadSample,
  onStart,
  fileInputRef,
  textAreaRef
}: LibraryEditorProps) {
  const i18n = useI18n();
  const t = i18n.m.library;
  const charCount = text.trim().length;

  return (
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
            onChange={(e) => onUrlInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onUrlExtract();
            }}
            disabled={isExtracting}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!urlInput.trim() || isExtracting}
            onClick={onUrlExtract}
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
          onChange={(e) => onTitleChange(e.target.value)}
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
          onPaste={(e)=>{if(onOfferPastedLink(e.clipboardData.getData("text/plain")))e.preventDefault()}}
          onChange={(e) => onTextChange(e.target.value)}
        />
        <div className="editor-toolbar">
          <div className="toolbar-left">
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={onPaste}
            >
              {t.fromClipboard}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              aria-label={t.filePickerLabel}
              title={t.filePickerLabel}
              onClick={() => fileInputRef.current?.click()}
            >
              {t.fromFile}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              aria-expanded={showUrlBar}
              onClick={onToggleUrlBar}
            >
              <Link2 size={14} />
              <span>{t.fromUrl}</span>
            </button>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={onLoadSample}
            >
              {t.sample}
            </button>
            {canContinueArticle&&<button className="btn btn-secondary btn-sm" type="button" onClick={onContinueArticle}>{t.continueArticle}</button>}
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.html,.htm,.docx,.rtf,.epub,.fb2,.zip,.pdf,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/rtf,text/rtf,application/epub+zip,application/x-fictionbook+xml,application/pdf"
              hidden
              onChange={onFileImport}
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
        onClick={onStart}
      >
        {t.start}
      </button>
    </>
  );
}
