import { describe, expect, it } from 'vitest';
import { rootFontSizePx } from './rootFontSize';

describe('rootFontSizePx', () => {
  it('is the browser default at the default iOS body size', () => {
    expect(rootFontSizePx(17)).toBe(16);
  });
  it('scales with the iOS body size', () => {
    expect(rootFontSizePx(23.8)).toBeCloseTo(22.4, 5);
  });
  it('leaves the root alone when the size is unknown', () => {
    expect(rootFontSizePx(null)).toBeNull();
  });
  it('ignores nonsense sizes', () => {
    expect(rootFontSizePx(0)).toBeNull();
    expect(rootFontSizePx(Number.NaN)).toBeNull();
  });
});
