import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import { FONT_CREDITS, LIBRARY_CREDITS } from './credits';

const credits = [...FONT_CREDITS, ...LIBRARY_CREDITS];

function installedLicense(packageName: string): string {
  const json = JSON.parse(
    readFileSync(new URL(`../../../node_modules/${packageName}/package.json`, import.meta.url), 'utf8')
  ) as { license?: string };
  return json.license ?? '';
}

describe('About → licenses', () => {
  it('credits every runtime dependency', () => {
    const credited = new Set(credits.map((c) => c.packageName));
    for (const dep of Object.keys(pkg.dependencies)) {
      expect(credited.has(dep), `${dep} is listed in core/about/credits.ts`).toBe(true);
    }
  });

  it("names each package's own license", () => {
    for (const credit of credits) {
      if (!credit.packageName) continue;
      const license = installedLicense(credit.packageName);
      if (license.startsWith('SEE LICENSE')) continue; // OpenDyslexic: checked below
      expect(credit.license, credit.packageName).toBe(license);
    }
  });

  it('OpenDyslexic: the license its README states', () => {
    const readme = readFileSync(
      new URL('../../../node_modules/open-dyslexic/README.md', import.meta.url),
      'utf8'
    );
    expect(readme).toMatch(/Bitstream Vera/);
  });

  it('Fixel Text ships with its OFL text', () => {
    const ofl = readFileSync(new URL('../../assets/fonts/fixel/OFL.txt', import.meta.url), 'utf8');
    expect(ofl).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/i);
  });
});
