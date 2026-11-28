import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySystemTextSize, startSystemTextSize } from './systemTextSize';

function stubApple(supported: boolean, bodyPx: string, touchPoints = 5) {
  vi.stubGlobal('navigator', { maxTouchPoints: touchPoints });
  vi.stubGlobal('CSS', { supports: vi.fn(() => supported) });
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: bodyPx } as CSSStyleDeclaration);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.style.fontSize = '';
  document.body.innerHTML = '';
});

describe('applySystemTextSize', () => {
  it('does nothing on desktop Safari (13px body, no touch)', () => {
    stubApple(true, '13px', 0);
    applySystemTextSize();
    expect(document.documentElement.style.fontSize).toBe('');
  });

  it('scales the root with the iOS body size', () => {
    stubApple(true, '23.8px');
    applySystemTextSize();
    expect(Number.parseFloat(document.documentElement.style.fontSize)).toBeCloseTo(22.4, 3);
    expect(document.body.children).toHaveLength(0);
  });

  it('keeps 16px at the default iOS size', () => {
    stubApple(true, '17px');
    applySystemTextSize();
    expect(document.documentElement.style.fontSize).toBe('16px');
  });

  it('does nothing where -apple-system-body is unsupported', () => {
    stubApple(false, '99px');
    applySystemTextSize();
    expect(document.documentElement.style.fontSize).toBe('');
  });

  it('re-applies on resize and stops when asked', () => {
    stubApple(true, '17px');
    const stop = startSystemTextSize();
    document.documentElement.style.fontSize = '';
    window.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.fontSize).toBe('16px');
    stop();
    document.documentElement.style.fontSize = '';
    window.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.fontSize).toBe('');
  });
});
