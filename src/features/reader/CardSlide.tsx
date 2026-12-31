import { memo, useMemo } from 'react';
import { tokenizeWithAnchors } from '../../core/anchor/anchor';
import { detectContentLanguage } from '../../core/language/detectContentLanguage';
import type { HighlightRange, ReadingCard } from '../../core/models/types';
import { projectHighlights } from '../../core/reading/highlights';
import { renderQuoteMark } from './quoteMark';
import { splitCardIntoSentences } from '../../core/splitter/sentences';
import { useI18n } from '../../i18n';
import type { WordRange } from '../../core/speech/wordRange';
import { speakSingleWord } from '../../services/speech/tts';
import { useSettingsStore } from '../../store/useSettingsStore';
import { SYLLABLE_HINT_MIN, syllableBreaks } from '../../core/syllables/syllables';
import { SyllableWord } from './SyllableWord';

interface CardSlideProps {
  card: ReadingCard;
  previousSnippet?: string;
  /** The last sentence before the saved place, after a long pause (0.35). */
  reentrySentence?: string;
  total: number;
  anchorMode: boolean;
  sentenceFocus: boolean;
  isActiveCard: boolean;
  activeSentenceIndex: number;
  /** The word being read aloud, on the active card only (0.26). */
  spokenRange?: WordRange | null;
  /** Saved absolute document ranges, projected only for this card. */
  highlights?: readonly HighlightRange[];
  /** Too long for the screen even at the shortest length: scrolls inside. */
  isOverflowing?: boolean;
}

function speakWord(word: string) {
  const voices = useSettingsStore.getState().ttsVoices;
  speakSingleWord(word, voices[detectContentLanguage(word)]);
}

function overlaps(from: number, to: number, spoken: WordRange | null): boolean {
  return spoken !== null && spoken.start < to && spoken.end > from;
}

/**
 * Words of one piece of card text. `baseOffset` is where the piece starts in
 * the card, so the spoken range (card offsets) can be found in it.
 */
function renderInteractiveWords(
  text: string,
  anchorMode: boolean,
  baseOffset = 0,
  spoken: WordRange | null = null,
  syllables = false,
  marks: readonly HighlightRange[] = []
) {
  const tokens = tokenizeWithAnchors(text);
  let pos = baseOffset;
  return tokens.map((token, i) => {
    const from = pos;
    if (token.type === 'word') {
      const fullWord = `${token.lead}${token.rest}`;
      pos += fullWord.length;
      const isSpoken = overlaps(from, pos, spoken);
      const breaks = syllables ? syllableBreaks(fullWord) : [];
      const hinted = breaks.length + 1 >= SYLLABLE_HINT_MIN;
      return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- double-click to hear a word is a pointer extra; the keyboard reads the whole card (S).
        <span
          key={i}
          className={isSpoken ? 'readable-word is-spoken' : 'readable-word'}
          onDoubleClick={(e) => {
            e.stopPropagation();
            speakWord(fullWord);
          }}
        >
          {hinted ? (
            <SyllableWord text={fullWord} breaks={breaks} renderPart={(part, offset) => renderQuoteMark(part, from + offset, marks)} />
          ) : anchorMode ? (
            <>
              <span className="anchor-lead">{renderQuoteMark(token.lead, from, marks)}</span>
              {renderQuoteMark(token.rest, from + token.lead.length, marks)}
            </>
          ) : (
            renderQuoteMark(fullWord, from, marks)
          )}
        </span>
      );
    }
    pos += token.value.length;
    if (!spoken || !overlaps(from, pos, spoken)) return <span key={i}>{renderQuoteMark(token.value, from, marks)}</span>;
    // Short words are plain text tokens: mark only the spoken part.
    const a = Math.max(0, spoken.start - from);
    const b = Math.min(token.value.length, spoken.end - from);
    return (
      <span key={i}>
        {renderQuoteMark(token.value.slice(0, a), from, marks)}
        <span className="is-spoken">{renderQuoteMark(token.value.slice(a, b), from + a, marks)}</span>
        {renderQuoteMark(token.value.slice(b), from + b, marks)}
      </span>
    );
  });
}

/** Where each sentence starts in the card text (repeats map in order). */
function sentenceOffsets(text: string, sentences: string[]): number[] {
  let cursor = 0;
  return sentences.map((sentence) => {
    const at = text.indexOf(sentence, cursor);
    const start = at === -1 ? cursor : at;
    cursor = start + sentence.length;
    return start;
  });
}

/**
 * One card of the feed. Only the cards near the current one are rendered
 * (see `feedWindow` in core/reading); memo keeps the neighbours from re-rendering when the
 * reader moves on.
 */
export const CardSlide = memo(function CardSlide({
  card,
  previousSnippet,
  reentrySentence,
  total,
  anchorMode,
  sentenceFocus,
  isActiveCard,
  activeSentenceIndex,
  spokenRange = null,
  highlights,
  isOverflowing = false
}: CardSlideProps) {
  const i18n = useI18n();
  const sentences = useMemo(
    () => (sentenceFocus ? splitCardIntoSentences(card.text) : null),
    [sentenceFocus, card.text]
  );

  const offsets = useMemo(
    () => (sentences ? sentenceOffsets(card.text, sentences) : []),
    [sentences, card.text]
  );

  const marks = useMemo(() => projectHighlights(highlights ?? [], card), [highlights, card]);

  const lang = useMemo(() => detectContentLanguage(card.text), [card.text]);
  // The sentence comes from an earlier card and may be in another language.
  const reentryLang = useMemo(
    () => (reentrySentence ? detectContentLanguage(reentrySentence) : undefined),
    [reentrySentence]
  );
  const syllableHints = useSettingsStore((s) => s.syllableHints);
  // Ukrainian cards only; Anchor wins so a word never carries two kinds of emphasis (0.33).
  const syllables = syllableHints && !anchorMode && lang === 'uk';

  const useSentenceHighlight = Boolean(
    sentences && sentences.length > 1 && isActiveCard
  );

  return (
    <article
      className={isOverflowing ? 'card-slide is-overflowing' : 'card-slide'}
      data-index={card.index}
      lang={lang}
      aria-roledescription={i18n.m.reader.cardRole}
      aria-label={i18n.format(i18n.m.reader.cardOf, {
        current: i18n.number(card.index + 1),
        total: i18n.number(total)
      })}
    >
      <div className="card-body">
        {reentrySentence ? (
          <p className="card-context is-reentry" lang={i18n.locale}>
            <span className="card-context-label">{i18n.m.reader.reentryLabel}</span>{' '}
            <span lang={reentryLang}>{reentrySentence}</span>
          </p>
        ) : previousSnippet ? (
          <p className="card-context" aria-hidden="true">
            …{previousSnippet}
          </p>
        ) : null}
        <p className="card-text">
          {useSentenceHighlight && sentences
            ? sentences.map((sentence, idx) => (
                <span
                  key={idx}
                  className={`sentence-segment ${
                    idx === activeSentenceIndex ? 'is-focused' : 'is-dimmed'
                  }`}
                >
                  {idx === 0 ? renderQuoteMark(card.text.slice(0, offsets[0]), 0, marks) : ''}
                  {renderInteractiveWords(sentence, anchorMode, offsets[idx], spokenRange, syllables, marks)}
                  {renderQuoteMark(card.text.slice(offsets[idx] + sentence.length, offsets[idx + 1] ?? card.text.length), offsets[idx] + sentence.length, marks)}
                </span>
              ))
            : renderInteractiveWords(card.text, anchorMode, 0, spokenRange, syllables, marks)}
        </p>
        {card.index === 0 && total > 1 && (
          <div className="card-hint" lang={i18n.locale}>
            {sentenceFocus
              ? i18n.m.reader.hintSentenceFocus
              : i18n.m.reader.hintSwipe}
          </div>
        )}
      </div>
    </article>
  );
});
