import { fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadingCard } from '../../core/models/types';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useSettingsStore } from '../../store/useSettingsStore';
import { en } from '../../i18n/locales/en';
import { uk } from '../../i18n/locales/uk';
import { CardSlide } from './CardSlide';

vi.mock('../../services/speech/tts', () => ({ speakSingleWord: vi.fn() }));
const { speakSingleWord } = await import('../../services/speech/tts');

const card = (text: string): ReadingCard => ({ index: 0, text, startOffset: 0, endOffset: text.length });

function renderCard(text: string, props: Partial<Parameters<typeof CardSlide>[0]> = {}) {
  return render(
    <CardSlide
      card={card(text)}
      total={1}
      anchorMode={false}
      sentenceFocus={false}
      isActiveCard
      activeSentenceIndex={0}
      {...props}
    />
  );
}

beforeEach(() => useSettingsStore.setState({ ...DEFAULT_SETTINGS }));

describe('CardSlide spoken word', () => {
  it('marks the spoken word', () => {
    const { container } = renderCard('Ранок був тихий.', { spokenRange: { start: 6, end: 9 } });
    const marked = container.querySelectorAll('.is-spoken');
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toBe('був');
    expect(container.querySelector('.card-text')?.textContent).toBe('Ранок був тихий.');
  });

  it('marks a long word, also with anchors on', () => {
    const { container } = renderCard('Ранок був тихий.', {
      spokenRange: { start: 0, end: 5 },
      anchorMode: true
    });
    const marked = container.querySelectorAll('.is-spoken');
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toBe('Ранок');
  });

  it('marks the right word inside sentence focus, also when a sentence repeats', () => {
    const { container } = renderCard('Так. Так. Ні.', {
      sentenceFocus: true,
      spokenRange: { start: 5, end: 8 }
    });
    const segments = container.querySelectorAll('.sentence-segment');
    expect(segments[0].querySelector('.is-spoken')).toBeNull();
    expect(segments[1].querySelector('.is-spoken')?.textContent).toBe('Так');
  });

  it('preserves the original whitespace between focused sentences for quote selection', () => {
    const text = 'Так.  Так!\n\nСамостійність важлива.';
    const { container } = renderCard(text, { sentenceFocus: true, anchorMode: true });
    expect(container.querySelector('.card-text')?.textContent).toBe(text);
  });

  it('marks nothing without a range', () => {
    const { container } = renderCard('Ранок був тихий.');
    expect(container.querySelector('.is-spoken')).toBeNull();
  });

  it('uses the saved voice for a double tap', () => {
    useSettingsStore.setState({ ttsVoices: { uk: 'lesya' } });
    const { getByText } = renderCard('Ранок був тихий.');
    fireEvent.doubleClick(getByText('Ранок'));
    expect(speakSingleWord).toHaveBeenCalledWith('Ранок', 'lesya');
  });
});

describe('CardSlide syllable hints (0.33)', () => {
  const UK = 'Самостійність важлива.';
  const text = (c: HTMLElement) => c.querySelector('.card-text')?.textContent;

  it('draws nothing while the setting is off (the default)', () => {
    const { container } = renderCard(UK);
    expect(container.querySelector('.syl')).toBeNull();
    expect(text(container)).toBe(UK);
  });

  it('tones every other syllable of a long Ukrainian word, keeping the text', () => {
    useSettingsStore.setState({ syllableHints: true });
    const { container } = renderCard(UK);
    const pieces = [...container.querySelectorAll('.syl')].map((s) => s.textContent);
    expect(pieces).toEqual(['Са', 'мо', 'стій', 'ність']);
    expect([...container.querySelectorAll('.syl-even')].map((s) => s.textContent)).toEqual(['мо', 'ність']);
    // «важлива» has three syllables: below the threshold, left plain.
    expect(text(container)).toBe(UK);
  });

  it('keeps the spoken-word mark on a hinted word', () => {
    useSettingsStore.setState({ syllableHints: true });
    const { container } = renderCard(UK, { spokenRange: { start: 0, end: 13 } });
    expect(container.querySelector('.is-spoken')?.textContent).toBe('Самостійність');
  });

  it('works inside sentence focus', () => {
    useSettingsStore.setState({ syllableHints: true });
    const { container } = renderCard('Так. Самостійність важлива.', { sentenceFocus: true });
    expect(container.querySelectorAll('.sentence-segment')[1].querySelectorAll('.syl')).toHaveLength(4);
  });

  it('gives way to Anchor', () => {
    useSettingsStore.setState({ syllableHints: true });
    const { container } = renderCard(UK, { anchorMode: true });
    expect(container.querySelector('.syl')).toBeNull();
    expect(container.querySelector('.anchor-lead')).not.toBeNull();
  });

  it('leaves English cards alone', () => {
    useSettingsStore.setState({ syllableHints: true });
    const { container } = renderCard('Understanding responsibility matters.');
    expect(container.querySelector('.syl')).toBeNull();
  });
});

describe('CardSlide re-entry line (0.35)', () => {
  it('shows the labelled sentence and lets a screen reader hear it', () => {
    const { container } = renderCard('Ранок був тихий.', {
      previousSnippet: 'хвіст попередньої',
      reentrySentence: 'Дощ ішов.'
    });
    const lines = container.querySelectorAll('.card-context');
    expect(lines).toHaveLength(1);
    const line = lines[0];
    expect(line.classList.contains('is-reentry')).toBe(true);
    expect(line.textContent).toBe(`${uk.reader.reentryLabel} Дощ ішов.`);
    expect(line.getAttribute('aria-hidden')).toBeNull();
  });

  it('keeps the quiet tail line otherwise', () => {
    const { container } = renderCard('Ранок був тихий.', { previousSnippet: 'хвіст' });
    const line = container.querySelector('.card-context')!;
    expect(line.classList.contains('is-reentry')).toBe(false);
    expect(line.textContent).toBe('…хвіст');
    expect(line.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('CardSlide re-entry line language', () => {
  it('takes its lang from the sentence, not from the card', () => {
    const { container } = renderCard('A calm reader for long texts, one card at a time.', {
      reentrySentence: 'Їх читають одну за одною, спокійно і без поспіху.'
    });
    expect(container.querySelector('.card-slide')?.getAttribute('lang')).toBe('en');
    // The label is UI copy; the sentence is content.
    expect(container.querySelector('.card-context.is-reentry')?.getAttribute('lang')).toBe('uk');
    expect(container.querySelector('.card-context.is-reentry > span[lang]:not(.card-context-label)')?.getAttribute('lang')).toBe('uk');
  });
});

describe('CardSlide re-entry line in an English UI', () => {
  it('keeps the label in the UI language and the sentence in its own', () => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, language: 'en' });
    const { container } = renderCard('Ранок був тихий.', {
      reentrySentence: 'Їх читають одну за одною, спокійно і без поспіху.'
    });
    const line = container.querySelector('.card-context.is-reentry')!;
    expect(line.getAttribute('lang')).toBe('en');
    expect(line.textContent?.startsWith(en.reader.reentryLabel)).toBe(true);
    expect(line.querySelector('span:not(.card-context-label)')?.getAttribute('lang')).toBe('uk');
  });
});
