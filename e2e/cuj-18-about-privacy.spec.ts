import { readFileSync } from 'node:fs';
import { expect, openLibrarySettingsSheet, openSettingsSection, test, uk } from './support/app';

/**
 * CUJ-18 (0.29): a reader finds out what Plyn does with their data. Settings →
 * About shows this build's version and the privacy summary; the full privacy
 * page opens, reads in both languages and is part of the offline app.
 */
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

test('CUJ-18: About shows this version; the privacy page opens and answers', async ({ page, context }) => {
  await page.goto('/');
  await openLibrarySettingsSheet(page);
  await openSettingsSection(page, 'about');
  const about = page.getByRole('dialog', { name: uk.settings.sections.about });

  await expect(about.getByText(uk.settings.about.version.replace('{version}', pkg.version))).toBeVisible();
  await expect(about.getByText(uk.settings.about.privacyLines[1])).toBeVisible();
  for (const item of uk.settings.about.whatsNewItems) await expect(about.getByText(item)).toBeVisible();

  const [privacy] = await Promise.all([
    context.waitForEvent('page'),
    about.getByRole('link', { name: uk.settings.about.privacyMore }).click()
  ]);
  await privacy.waitForLoadState();
  expect(new URL(privacy.url()).pathname).toBe('/privacy.html');
  await expect(privacy.getByRole('heading', { level: 1, name: 'Приватність' })).toBeVisible();
  await expect(privacy.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(privacy.locator('#en')).toHaveAttribute('lang', 'en');
  // Back to the app from the page.
  await expect(privacy.getByRole('link', { name: '← Plyn' })).toHaveAttribute('href', './');
});

test('CUJ-18: the privacy page is precached, so it opens offline', async ({ request }) => {
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).toContain('"privacy.html"');
  expect(sw).toContain('"privacy.css"');
});
