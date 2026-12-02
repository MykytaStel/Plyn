import { expect, startReading, test, uk } from './support/app';
import { expectNoA11yIssues } from './support/axe';

test('CUJ-20: finished texts fold quietly and sort persists across reloads', async ({
  page
}) => {
  await page.goto('/');

  // First text: short enough to finish in one card + done slide.
  await startReading(page, 'Яблуня', 'Короткий текст для завершення.');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.counter-btn')).toHaveText(uk.reader.done);
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();

  // Second text: left active.
  await page.getByRole('button', { name: uk.library.expandEditor }).click();
  await startReading(page, 'Абрикос', 'Другий текст, який ще читається.');
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();

  const library = page.getByRole('main', { name: uk.library.mainLabel });
  await expect(library.getByRole('heading', { level: 3, name: 'Абрикос' })).toBeVisible();
  await expect(library.getByRole('heading', { level: 3, name: 'Яблуня' })).toHaveCount(0);

  const toggle = library.getByRole('button', { name: `${uk.library.finishedGroup} (1)` });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(library.getByRole('heading', { level: 3, name: 'Яблуня' })).toBeVisible();

  await expectNoA11yIssues(page, 'calm library with sort and folded finished group');

  const sortSelect = library.getByRole('combobox', { name: uk.library.sortLabel });
  await sortSelect.selectOption('title');
  await expect(sortSelect).toHaveValue('title');

  await page.reload();
  await expect(
    page.getByRole('combobox', { name: uk.library.sortLabel })
  ).toHaveValue('title');
});
