import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 0.35 review: the re-entry line keeps the END of a long sentence (the words
 * right before the place). A line clamp would cut exactly those, so the line
 * must never be clamped; its length is bounded by REENTRY_MAX_CHARS instead.
 */
const css = readFileSync(join(__dirname, 'card-extras.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

describe('re-entry line style', () => {
  it('wraps and is never clamped, so the end of the sentence stays visible', () => {
    const block = rule('.card-context.is-reentry');
    expect(block).toMatch(/white-space:\s*normal/);
    expect(block).not.toMatch(/line-clamp/);
    expect(block).not.toMatch(/text-overflow/);
  });
});
