/**
 * Read-aloud speed presets → the `rate` an engine is given (0.33).
 *
 * Most engines treat `rate` as a speed multiplier. iOS WebKit does not: EXP-02
 * timed one Ukrainian card at 26 s (rate 0.75), 24 s (1) and 10 s (1.5), so
 * 0.75 barely slows and 1.5 is 2.4× fast. On that curve the preset (the speed
 * the reader picked) is turned into the rate that gives it, by inverting a
 * piecewise-linear fit of the measured points. Pure: no `speechSynthesis`.
 */

export type RateCurve = 'linear' | 'ios';

/** Web Speech `rate` bounds the engine accepts here (WebKit caps at 2). */
export const MIN_ENGINE_RATE = 0.1;
export const MAX_ENGINE_RATE = 2;

/**
 * iOS 27.2 (EXP-02): engine rate → speed relative to rate 1 (24 s per card).
 * Below 0.75 and above 1.5 the end segments are extrapolated; check by ear and
 * correct this table, not the code.
 */
export const IOS_RATE_SAMPLES: ReadonlyArray<readonly [rate: number, speed: number]> = [
  [0.75, 24 / 26],
  [1, 1],
  [1.5, 24 / 10]
];

const clamp = (x: number) => Math.min(MAX_ENGINE_RATE, Math.max(MIN_ENGINE_RATE, x));
const round = (x: number) => Math.round(x * 100) / 100;

/** The segment of the samples that holds `x` on axis `i` (end segments extend outward). */
function segment(x: number, i: 0 | 1) {
  const s = IOS_RATE_SAMPLES;
  let k = 0;
  while (k < s.length - 2 && x > s[k + 1][i]) k++;
  return [s[k], s[k + 1]] as const;
}

function lerp(x: number, from: 0 | 1, to: 0 | 1): number {
  const [a, b] = segment(x, from);
  return a[to] + ((x - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
}

/** Speed relative to rate 1 that an engine rate gives on this curve. */
export function relativeSpeed(rate: number, curve: RateCurve): number {
  return curve === 'linear' ? rate : lerp(rate, 0, 1);
}

/** The engine rate that reads at `preset` × normal speed on this curve. */
export function engineRateFor(preset: number, curve: RateCurve): number {
  if (curve === 'linear') return preset;
  return round(clamp(lerp(preset, 1, 0)));
}
