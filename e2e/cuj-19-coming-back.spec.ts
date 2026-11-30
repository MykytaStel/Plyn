import {
  expect,
  expectCard,
  expectStoredOffset,
  leaveAndComeBack,
  nextCard,
  startReading,
  test,
  uk,
  visibleCardOffset
} from './support/app';
import { numberedText } from './support/fixtures';

const TITLE = 'Повернення після перерви';

test('CUJ-19: back after a day → what came just before, the place unchanged', async ({ page }) => {
  await page.goto('/');
  await startReading(page, TITLE, numberedText(40));
  for (let i = 0; i < 3; i += 1) await nextCard(page);
  const offset = await visibleCardOffset(page, TITLE);
  const before = (await page.locator('.card-slide[data-index="2"] .card-text').innerText()).trim();

  await leaveAndComeBack(page, TITLE, 24);
  await expectCard(page, 3);
  const line = page.locator('.card-slide[data-index="3"] .card-context.is-reentry');
  await expect(line).toBeVisible();
  const shown = (await line.innerText()).trim();
  expect(shown.startsWith(uk.reader.reentryLabel)).toBe(true);
  const sentence = shown.slice(uk.reader.reentryLabel.length).trim();
  expect(sentence.length).toBeGreaterThan(0);
  expect(before.endsWith(sentence)).toBe(true);
  // A screen reader hears it first, then the card.
  await expect(page.locator('[aria-live="polite"].sr-only')).toHaveText(
    new RegExp(`^${uk.reader.reentryLabel}`)
  );
  await expectStoredOffset(page, TITLE, offset);

  // The first move ends it, also on the way back.
  await nextCard(page);
  await expect(page.locator('.card-context.is-reentry')).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await expectCard(page, 3);
  await expect(page.locator('.card-context.is-reentry')).toHaveCount(0);
});

test('CUJ-19: back after an hour → the usual card, no extra line', async ({ page }) => {
  await page.goto('/');
  await startReading(page, TITLE, numberedText(40));
  for (let i = 0; i < 3; i += 1) await nextCard(page);

  await leaveAndComeBack(page, TITLE, 1);
  await expectCard(page, 3);
  await expect(page.locator('.card-context.is-reentry')).toHaveCount(0);
});
