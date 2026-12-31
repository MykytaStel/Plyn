import type { Page } from '@playwright/test';
import { counter, expect, expectCard, startReading, storedDocs, test, uk } from './support/app';
import { numberedText } from './support/fixtures';
import { expectNoA11yIssues } from './support/axe';

test.use({ settings: { anchorMode: true, sentenceFocus: true } });
const TITLE = 'Зберігаємо цитати';
const TEXT = numberedText(24);
const PASSAGE = 'Речення 1 розповідає';

async function choosePassage(page: Page, passage: string) {
  const { index } = await counter(page);
  return page.locator(`article[data-index="${index}"] .card-text`).evaluate((el, quote) => {
    const at = el.textContent!.indexOf(quote);
    if (at < 0) throw new Error('Missing passage');
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const point = (offset: number): [Text, number] => {
      for (const node of nodes) {
        if (offset <= node.length) return [node, offset];
        offset -= node.length;
      }
      throw new Error('Outside passage');
    };
    const range = document.createRange();
    range.setStart(...point(at));
    range.setEnd(...point(at + quote.length));
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    return sel.toString();
  }, passage);
}

async function saveUsingControl(page: Page) {
  const more = page.getByRole('button', { name: uk.reader.tools.more });
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole('dialog', { name: uk.reader.tools.title }).getByRole('button', { name: uk.reader.tools.quote }).click();
  } else {
    await page.getByRole('button', { name: uk.reader.tools.quote }).click();
  }
}

test('CUJ-22: save exactly the selected passage, then a focused sentence', async ({ page, browserName }) => {
  await page.goto('/');
  await startReading(page, TITLE, TEXT);
  expect(await choosePassage(page, PASSAGE)).toBe(PASSAGE);
  await saveUsingControl(page);
  await expect(page.getByRole('status').filter({ hasText: uk.reader.toasts.quoteAdded })).toBeVisible();
  const readHighlights = async () => ((await storedDocs(page))[0] as { highlights?: Array<{ start: number; end: number }> }).highlights;
  await expect.poll(readHighlights).toEqual([{ start: 0, end: PASSAGE.length }]);
  const cardText = page.locator('article[data-index="0"] .card-text');
  const markedText = () => cardText.locator('mark.saved-quote').allTextContents().then((parts) => parts.join(''));
  await expect.poll(markedText).toBe(PASSAGE);
  expect((await cardText.textContent())?.startsWith(PASSAGE)).toBe(true);

  // The keyboard can save the focused sentence without pointer selection.
  await page.keyboard.press('h');
  await expect.poll(readHighlights).toEqual([
    { start: 0, end: PASSAGE.length },
    { start: 0, end: TEXT.indexOf('.') + 1 }
  ]);
  await expect.poll(markedText).toBe(TEXT.slice(0, TEXT.indexOf('.') + 1));
  await page.keyboard.press('h');
  await expect(page.getByRole('status').filter({ hasText: uk.reader.toasts.quoteExists })).toBeVisible();
  const more = page.getByRole('button', { name: uk.reader.tools.more });
  if (await more.isVisible()) await more.click();
  await page.getByRole('button', { name: new RegExp(uk.bookmarks.titleWithQuotes) }).click();
  const sheet = page.getByRole('dialog', { name: uk.bookmarks.titleWithQuotes });
  await expect(sheet.getByRole('listitem')).toHaveCount(2);
  await expect(sheet.getByRole('button', { name: new RegExp(PASSAGE) })).toHaveCount(2);
  if (browserName === 'chromium') await expectNoA11yIssues(page, 'created quotes');
  await sheet.getByRole('button', { name: uk.bookmarks.removeQuote.replace('{n}', '2') }).click();
  await sheet.getByRole('button', { name: uk.bookmarks.closeWithQuotes }).click();
  await expect.poll(markedText).toBe(PASSAGE);
  // Reopen the document to verify painting comes from stored data.
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await page.getByRole('main', { name: uk.library.mainLabel }).getByRole('button', { name: new RegExp(TITLE) }).first().click();
  await expect.poll(markedText).toBe(PASSAGE);
  if (browserName === 'chromium') await expectNoA11yIssues(page, 'marked quote in reader');
});

test('CUJ-22: an invalid cross-card selection never saves an unrelated quote', async ({ page }) => {
  await page.goto('/');
  await startReading(page, TITLE, TEXT);
  await page.locator('article[data-index="0"] .card-text').evaluate((first) => {
    const second = document.querySelector('article[data-index="1"] .card-text')!;
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(second, 1);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await saveUsingControl(page);
  await expect(page.getByRole('status').filter({ hasText: uk.reader.toasts.quoteInvalid })).toBeVisible();
  expect(((await storedDocs(page))[0] as { highlights?: unknown }).highlights).toBeUndefined();
});

// Release smoke: a real quote created through the mobile UI must survive in
// the same offline library as the progress journal; a seeded quote is not
// enough for this cross-feature regression.
test.describe('saved quote offline recovery', () => {
  test.use({ serviceWorkers: 'allow', settings: { anchorMode: true, sentenceFocus: false } });
  test.skip(({ browserName }) => browserName === 'firefox', 'Playwright Firefox offline bypasses the service worker');

  test('quote and reading place survive offline reload', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) =>
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
        );
      }
    });
    await startReading(page, TITLE, TEXT);
    expect(await choosePassage(page, PASSAGE)).toBe(PASSAGE);
    await saveUsingControl(page);
    await expect(page.getByRole('status').filter({ hasText: uk.reader.toasts.quoteAdded })).toBeVisible();
    // The floating Next button is desktop-only. Use the mobile-accessible
    // card scrubber instead, without relying on a simulated hardware key.
    await page.locator('.counter-btn').click();
    await page.locator('.scrubber-bar').getByRole('slider').fill('1');
    await expectCard(page, 1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
    const library = page.getByRole('main', { name: uk.library.mainLabel });
    await expect(library).toBeVisible();
    const [before] = await storedDocs(page);
    expect(before.charOffset).toBeGreaterThan(0);
    expect(before).toMatchObject({ highlights: [{ start: 0, end: PASSAGE.length }] });

    await context.setOffline(true);
    await page.reload();
    await expect(library).toBeVisible();
    await library.getByRole('button', { name: new RegExp(TITLE) }).first().click();
    await expectCard(page, 1);
    const [after] = await storedDocs(page);
    expect(after).toMatchObject({ charOffset: before.charOffset, highlights: [{ start: 0, end: PASSAGE.length }] });
    const more = page.getByRole('button', { name: uk.reader.tools.more });
    if (await more.isVisible()) {
      await more.click();
      await page.getByRole('dialog', { name: uk.reader.tools.title })
        .getByRole('button', { name: new RegExp(uk.bookmarks.titleWithQuotes) }).click();
    } else {
      await page.getByRole('button', { name: new RegExp(uk.bookmarks.titleWithQuotes) }).click();
    }
    const quotes = page.getByRole('list', { name: uk.bookmarks.quotes });
    await quotes.getByRole('button', { name: new RegExp(PASSAGE) }).click();
    await expectCard(page, 0);
    await expect.poll(() => page.locator('article[data-index="0"] mark.saved-quote').allTextContents().then(parts => parts.join(''))).toBe(PASSAGE);
  });
});
