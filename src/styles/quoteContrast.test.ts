import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'tokens.css'), 'utf8');

function luminance(hex: string): number {
  const values = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
}

function contrast(a: string, b: string): number {
  const light = luminance(a);
  const dark = luminance(b);
  return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
}

describe('saved quote colors', () => {
  for (const theme of ['dark', 'paper', 'gray', 'mint']) {
    it(`keeps text and syllable/anchor tints readable in ${theme}`, () => {
      const block = css.split(`[data-theme="${theme}"] {`)[1].split('}')[0];
      const colors = Object.fromEntries([...block.matchAll(/--([\w-]+): #([a-fA-F0-9]{6});/g)].map((m) => [m[1], m[2]]));
      for (const text of ['text', 'text-soft', 'text-muted']) {
        expect(contrast(colors[text], colors['quote-bg']), text).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(colors['text-muted'], colors.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors['text-soft'], colors.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.text, colors['spoken-bg'])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors['quote-line'], colors['quote-bg'])).toBeGreaterThanOrEqual(3);
      expect(contrast(colors['quote-line'], colors['spoken-bg'])).toBeGreaterThanOrEqual(3);
    });
  }
});
