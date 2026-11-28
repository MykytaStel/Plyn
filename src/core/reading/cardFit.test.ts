import { describe, expect, it } from 'vitest';
import { effectiveCardLength, shorterPreset } from './cardFit';

describe('shorterPreset', () => {
  it('steps down one length at a time', () => {
    expect(shorterPreset('long')).toBe('medium');
    expect(shorterPreset('medium')).toBe('short');
  });

  it('stops at short', () => {
    expect(shorterPreset('short')).toBeNull();
  });
});

describe('effectiveCardLength', () => {
  it('takes the fitted length when it is shorter', () => {
    expect(effectiveCardLength('long', 'medium')).toBe('medium');
    expect(effectiveCardLength('long', 'short')).toBe('short');
  });

  it('is never longer than Settings', () => {
    expect(effectiveCardLength('short', 'medium')).toBe('short');
    expect(effectiveCardLength('medium', 'long')).toBe('medium');
  });

  it('is the setting when nothing was fitted', () => {
    expect(effectiveCardLength('long', null)).toBe('long');
    expect(effectiveCardLength('short', null)).toBe('short');
  });
});
