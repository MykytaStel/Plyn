import type { CardLengthPreset } from '../models/types';

/** Card lengths from the shortest up. */
const ORDER: readonly CardLengthPreset[] = ['short', 'medium', 'long'];

/** One step shorter, or `null` at the floor (`short`). */
export function shorterPreset(preset: CardLengthPreset): CardLengthPreset | null {
  const i = ORDER.indexOf(preset);
  return i > 0 ? ORDER[i - 1] : null;
}

/**
 * The length cards are split at: the Settings value, or the length fitted to
 * the screen when that is shorter. Never longer than Settings.
 */
export function effectiveCardLength(
  setting: CardLengthPreset,
  fitted: CardLengthPreset | null
): CardLengthPreset {
  if (fitted === null) return setting;
  return ORDER.indexOf(fitted) < ORDER.indexOf(setting) ? fitted : setting;
}
