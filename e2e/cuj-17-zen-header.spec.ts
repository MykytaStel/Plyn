import { expect, reader, startReading, test, uk } from './support/app';
import { numberedText } from './support/fixtures';

/**
 * CUJ-17 (0.28): in clean-screen mode the hidden header buttons do not take taps;
 * a tap where the back button was only leaves zen.
 */
test('CUJ-17: zen: a tap where the hidden back button was does not leave the reader', async ({ page }) => {
  await page.goto('/');
  await startReading(page, 'Zen', numberedText(20));
  const back = reader(page).locator('.reader-header button').first();
  const box = (await back.boundingBox())!;
  await page.keyboard.press('KeyZ');
  await expect(reader(page)).toHaveClass(/is-zen/);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(reader(page)).toBeVisible();
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toHaveCount(0);
  await expect(reader(page)).not.toHaveClass(/is-zen/);
});
