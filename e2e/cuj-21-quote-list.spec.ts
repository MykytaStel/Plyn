import type { Page } from '@playwright/test';
import { expect, openReaderSettings, openSettingsSection, savedFile, startReading, storedDocs, test, uk, visibleCardText } from './support/app';
import { numberedText } from './support/fixtures';
import { expectNoA11yIssues } from './support/axe';
import { installStubSpeech } from './support/speech';
import { expectNothingClipped, expectNothingOverlapping } from './support/wcag';

const TITLE = 'Цитати з тихої книжки';
const TEXT = numberedText(24);
const QUOTES = ['Речення 7 розповідає', 'Речення 19 розповідає'];
const RANGES = QUOTES.map((quote) => ({ start: TEXT.indexOf(quote), end: TEXT.indexOf(quote) + quote.length }));

// Seed a synthetic existing annotation independently of the selection action.
// This exercises the real UI and persistence on reopening a document.
async function seedQuotes(page: Page): Promise<void> {
  const [doc] = await storedDocs(page);
  await page.evaluate(({ id, ranges }) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('plyn_library_v2');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('documents', 'readwrite');
      const store = tx.objectStore('documents');
      const get = store.get(id);
      get.onsuccess = () => store.put({ ...get.result, highlights: ranges });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), { id: doc.id, ranges: RANGES });
}

async function openQuotes(page: Page) {
  const more = page.getByRole('button', { name: uk.reader.tools.more });
  // Opening a document loads asynchronously. Wait for an actual visible
  // reader control before choosing between the responsive layouts.
  const direct = page.getByRole('button', { name: new RegExp(uk.bookmarks.titleWithQuotes) });
  await expect(more.or(direct).filter({ visible: true })).toBeVisible();
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole('dialog', { name: uk.reader.tools.title })
      .getByRole('button', { name: new RegExp(uk.bookmarks.titleWithQuotes) }).click();
  } else {
    await direct.click();
  }
  const sheet = page.getByRole('dialog', { name: uk.bookmarks.titleWithQuotes });
  await expect(sheet).toBeVisible();
  return sheet;
}

test('CUJ-21: existing quotes can be exported, revisited and removed', async ({ page, browserName }) => {
  await page.goto('/');
  await startReading(page, TITLE, TEXT);
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
  await seedQuotes(page);
  await page.getByRole('main', { name: uk.library.mainLabel })
    .getByRole('button', { name: new RegExp(TITLE) }).first().click();

  let sheet = await openQuotes(page);
  const quotes = sheet.getByRole('list', { name: uk.bookmarks.quotes });
  await expect(quotes.getByRole('listitem')).toHaveCount(2);
  if (browserName === 'chromium') await expectNoA11yIssues(page, 'saved quotes');
  const file = await savedFile(page, () => sheet.getByRole('button', { name: '.md' }).click());
  expect(file.text).toContain(`## ${uk.bookmarks.quotes}\n\n> ${QUOTES[0]}\n\n> ${QUOTES[1]}`);

  await quotes.getByRole('button', { name: new RegExp(QUOTES[1]) }).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => visibleCardText(page)).toContain(QUOTES[1]);

  sheet = await openQuotes(page);
  await sheet.getByRole('button', { name: uk.bookmarks.removeQuote.replace('{n}', '1') }).click();
  await expect(sheet.getByRole('listitem')).toHaveCount(1);
  await expect(sheet.getByRole('button', { name: uk.bookmarks.closeWithQuotes })).toBeFocused();
  await expect.poll(async () => (await storedDocs(page))[0]).toMatchObject({ highlights: [RANGES[1]] });
  await sheet.getByRole('button', { name: uk.bookmarks.removeQuote.replace('{n}', '1') }).click();
  await expect(page.getByRole('dialog', { name: uk.bookmarks.title, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: uk.bookmarks.close, exact: true })).toBeFocused();
  await expect.poll(async () => ((await storedDocs(page))[0] as { highlights?: unknown }).highlights).toBeUndefined();
  const more = page.getByRole('button', { name: uk.reader.tools.more });
  const returnTarget = (await more.isVisible()) ? more : page.locator('.cards-feed');
  await page.getByRole('button', { name: uk.bookmarks.close, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(returnTarget).toBeFocused();
});


test.describe('saved quote header reflow', () => {
  test.use({ settings: { showTimeLeft: true }, bypassCSP: true });
  test('all visible controls fit with an active timer and saved quote', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await installStubSpeech(page, { wordMs: 20 });
    await page.goto('/');
    await startReading(page, TITLE, TEXT);
    await page.getByRole('button', { name: uk.reader.tools.quote, exact: true }).click();
    await expect(page.locator('mark.saved-quote').first()).toBeVisible();
    await openReaderSettings(page);
    await openSettingsSection(page, 'reading');
    await page.getByRole('radiogroup', { name: uk.settings.timer }).getByRole('radio').last().click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.locator('.timer-pill')).toBeVisible();
    await expect(page.locator('.counter-eta')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1280, 768, 640, 601, 600, 320]) {
      await test.step(`${width}px`, async () => {
        await page.setViewportSize({ width, height: 800 });
        await expectNothingClipped(page, '.reader-header');
        await expectNothingOverlapping(page, '.reader-header');
        await expect(page.locator('.timer-pill')).toBeInViewport();
        await expect(page.locator('.counter-eta')).toBeInViewport();
      });
    }
  });
});
