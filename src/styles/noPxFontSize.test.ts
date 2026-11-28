import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const PX_FONT_SIZE = /(^|[;{\s])font-size\s*:[^;}]*\d(\.\d+)?px/;

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return path.endsWith('.css') ? [path] : [];
  });
}

function offenders(css: string): string[] {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return noComments.split('\n').filter((line) => PX_FONT_SIZE.test(line));
}

describe('font sizes are rem, so they follow the system text size', () => {
  it('the guard catches px font sizes only', () => {
    expect(offenders('a { font-size: 16px; }')).toHaveLength(1);
    expect(offenders('a { font-size: clamp(14px, 2vw, 20px); }')).toHaveLength(1);
    expect(offenders('a { --x: 16px; }')).toHaveLength(0);
    expect(offenders('/* font-size: 16px; */')).toHaveLength(0);
    expect(offenders('a { font-size: 1rem; }')).toHaveLength(0);
  });

  it('no stylesheet under src/ uses px for font-size', () => {
    const found = cssFiles(SRC).flatMap((file) => offenders(readFileSync(file, 'utf8')).map((l) => `${file}: ${l.trim()}`));
    expect(found).toEqual([]);
  });
});
