import type { UserSettings } from '../../core/models/types';
import type { I18n } from '../../i18n';
import { LOCALE_NAMES } from '../../i18n/locales';
import { APP_VERSION } from '../../appVersion';

/** The sections of Settings, in first-screen order (0.27, option B; About since 0.29). */
export type SettingsSection =
  | 'appearance'
  | 'reading'
  | 'aids'
  | 'sound'
  | 'languageLibrary'
  | 'about';

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  'appearance',
  'reading',
  'aids',
  'sound',
  'languageLibrary',
  'about'
];

export interface SummaryContext {
  i18n: I18n;
  timerMinutes: number;
  /** "72 kB", or '' while unknown or unsupported. */
  storageLabel: string;
  isReader: boolean;
  /** Syllable hints are offered (EXP-03); a hidden option is never named. */
  showSyllables: boolean;
  /** This device's name for a voiceURI, if the voice is here. */
  voiceName?: (uri: string) => string | undefined;
}

/** Sentence case for a summary line: only its first letter is raised. */
export function sentenceCase(line: string, locale: string): string {
  return line.charAt(0).toLocaleUpperCase(locale) + line.slice(1);
}

/**
 * One line of what is set inside a section, comma-joined. It is shown under
 * the row and is part of the row's accessible name.
 */
export function settingsSummary(
  section: SettingsSection,
  s: UserSettings,
  { i18n, timerMinutes, storageLabel, isReader, showSyllables, voiceName }: SummaryContext
): string {
  const t = i18n.m.settings;
  const parts: string[] = [];
  switch (section) {
    case 'appearance':
      parts.push(t.themes[s.theme], t.summary.fonts[s.fontFamily], `${s.fontSize} px`);
      break;
    case 'reading':
      parts.push(t.summary.lengths[s.cardLength]);
      if (isReader && timerMinutes > 0) {
        parts.push(i18n.format(t.minutesShort, { minutes: timerMinutes }));
      }
      break;
    case 'aids':
      if (s.anchorMode) parts.push(t.summary.aids.anchor);
      if (s.sentenceFocus) parts.push(t.summary.aids.sentenceFocus);
      if (showSyllables && s.syllableHints) parts.push(t.summary.aids.syllables);
      if (parts.length === 0) parts.push(t.aidsOff);
      break;
    case 'sound': {
      // Voices are chosen per content language: the UI language's choice first, else the other.
      const other = i18n.locale === 'uk' ? 'en' : 'uk';
      const uri = s.ttsVoices[i18n.locale] || s.ttsVoices[other];
      parts.push(
        `${s.ttsRate}×`,
        uri ? (voiceName?.(uri) ?? t.summary.voiceChosen) : t.summary.voiceDefault
      );
      break;
    }
    case 'languageLibrary':
      parts.push(LOCALE_NAMES[s.language]);
      if (storageLabel) parts.push(storageLabel);
      break;
    case 'about':
      parts.push(i18n.format(t.about.summary, { version: APP_VERSION }));
      break;
  }
  return sentenceCase(parts.join(', '), i18n.locale);
}
