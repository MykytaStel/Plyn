import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IOS_RATE_SAMPLES, MAX_ENGINE_RATE, MIN_ENGINE_RATE, engineRateFor, relativeSpeed } from './rateCurve';

describe('engineRateFor', () => {
  it('passes the preset through on a linear engine', () => {
    for (const preset of [0.75, 1, 1.25, 1.5]) expect(engineRateFor(preset, 'linear')).toBe(preset);
  });

  it('maps the presets to the iOS engine rates worked out from EXP-02', () => {
    expect([0.75, 1, 1.25, 1.5].map((p) => engineRateFor(p, 'ios'))).toEqual([0.19, 1, 1.09, 1.18]);
  });

  it('lands on each measured speed exactly', () => {
    for (const [rate, speed] of IOS_RATE_SAMPLES) {
      expect(engineRateFor(speed, 'ios')).toBeCloseTo(rate, 2);
    }
  });

  it('stays inside the Web Speech range', () => {
    expect(engineRateFor(0.1, 'ios')).toBe(MIN_ENGINE_RATE);
    expect(engineRateFor(10, 'ios')).toBe(MAX_ENGINE_RATE);
  });

  it('is monotonic and inverts relativeSpeed (fixed seed)', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.6, max: 2.4, noNaN: true }), fc.double({ min: 0.6, max: 2.4, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(engineRateFor(lo, 'ios')).toBeLessThanOrEqual(engineRateFor(hi, 'ios'));
        const r = engineRateFor(lo, 'ios');
        if (r > MIN_ENGINE_RATE && r < MAX_ENGINE_RATE) expect(relativeSpeed(r, 'ios')).toBeCloseTo(lo, 1);
      }),
      { seed: 33, numRuns: 300 }
    );
  });
});
