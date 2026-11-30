import {
  en,
  expect,
  leaveAndComeBack,
  nextCard,
  openLibrarySettingsSheet,
  openReaderSettings,
  openSettingsSection,
  type SettingsSectionId,
  reader,
  startReading,
  test,
  uk
} from './support/app';
import { expectNoA11yIssues } from './support/axe';
import { numberedText, specBook } from './support/fixtures';

const THEMES = ['dark', 'paper', 'gray', 'mint'] as const;
const SECTIONS = Object.keys(uk.settings.sections) as SettingsSectionId[];

// Same DOM in every engine; Chromium desktop and the phone layout are enough.
test.skip(({ browserName }) => browserName !== 'chromium', 'axe runs on Chromium projects');

// 0.29: the static privacy page, in the system's dark and light colours.
for (const colorScheme of ['dark', 'light'] as const) {
  test(`privacy page (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/privacy.html');
    await expectNoA11yIssues(page, `privacy page (${colorScheme})`);
  });
}

for (const theme of THEMES) {
  test.describe(`theme ${theme}`, () => {
    test.use({ settings: { theme } });

    test('onboarding', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: uk.library.helpLabel }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      for (let step = 1; step <= 3; step += 1) {
        await expectNoA11yIssues(page, `onboarding step ${step} (${theme})`);
        if (step < 3) await page.getByRole('button', { name: uk.onboarding.next }).click();
      }
    });

    test('library and its sheets', async ({ page }) => {
      await page.goto('/');
      await expectNoA11yIssues(page, `empty library (${theme})`);

      await startReading(page, 'Доступність', numberedText(30));
      await page.keyboard.press('KeyN');
      const thoughts = page.getByRole('dialog', { name: uk.thoughts.title });
      await thoughts.getByRole('textbox').fill('Купити хліб');
      await thoughts.getByRole('textbox').press('Enter');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: uk.reader.library, exact: true }).click();

      const library = page.getByRole('main', { name: uk.library.mainLabel });
      await expect(library).toBeVisible();
      await expectNoA11yIssues(page, `library with a text (${theme})`);

      const sheets = [
        { open: uk.reader.settings, exact: true, title: uk.settings.title },
        { open: uk.achievementsSheet.title, exact: false, title: uk.achievementsSheet.title },
        { open: uk.library.thoughtsLabel, exact: false, title: uk.thoughts.title }
      ];
      for (const sheet of sheets) {
        await library.getByRole('button', { name: sheet.open, exact: sheet.exact }).click();
        await expect(page.getByRole('dialog', { name: sheet.title })).toBeVisible();
        await expectNoA11yIssues(page, `library sheet "${sheet.title}" (${theme})`);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }

      // 0.21: Undo after deleting a text.
      await library
        .getByRole('button', { name: uk.libraryCard.delete.replace('{title}', 'Доступність') })
        .click();
      await expect(page.getByRole('button', { name: uk.library.feedback.undo })).toBeFocused();
      await expectNoA11yIssues(page, `undo toast (${theme})`);
    });

    test('settings first screen and every section (0.27)', async ({ page }) => {
      await page.goto('/');
      await openLibrarySettingsSheet(page);
      await expectNoA11yIssues(page, `settings first screen (${theme})`);
      for (const section of SECTIONS) {
        await openSettingsSection(page, section);
        await expectNoA11yIssues(page, `settings section ${section} (${theme})`);
        await page.getByRole('button', { name: uk.settings.back }).click();
        await expect(page.getByRole('dialog', { name: uk.settings.title })).toBeVisible();
      }
    });

    test('reader, coming back after a pause', async ({ page }) => {
      // 0.35: the saved card leads with what came just before.
      await page.goto('/');
      await startReading(page, 'Повернення', numberedText(30));
      await nextCard(page);
      await nextCard(page);
      await leaveAndComeBack(page, 'Повернення', 24);
      await expect(page.locator('.card-context.is-reentry')).toBeVisible();
      await expectNoA11yIssues(page, `reader, coming back (${theme})`);
    });

    test('reader and its sheets', async ({ page }) => {
      await page.goto('/');
      await startReading(page, 'Доступність', numberedText(30));
      await nextCard(page);
      await page.keyboard.press('KeyB');
      await expect(page.getByRole('button', { name: uk.reader.bookmarkRemove })).toBeVisible();
      await expectNoA11yIssues(page, `reader card (${theme})`);

      await openReaderSettings(page);
      await expectNoA11yIssues(page, `reader settings (${theme})`);
      await openSettingsSection(page, 'sound');
      await expectNoA11yIssues(page, `reader settings, sound (${theme})`);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      await page.keyboard.press('KeyN');
      await expect(page.getByRole('dialog', { name: uk.thoughts.title })).toBeVisible();
      await expectNoA11yIssues(page, `thought parking (${theme})`);
      await page.keyboard.press('Escape');

      const more = page.getByRole('button', { name: uk.reader.tools.more });
      if (await more.isVisible()) {
        await more.click();
        await expect(page.getByRole('dialog', { name: uk.reader.tools.title })).toBeVisible();
        await expectNoA11yIssues(page, `reader tools (${theme})`);
        await page
          .getByRole('dialog', { name: uk.reader.tools.title })
          .getByRole('button', { name: new RegExp(uk.reader.tools.bookmarks) })
          .click();
      } else {
        await page.getByRole('button', { name: uk.reader.bookmarksList }).click();
      }
      await expect(page.getByRole('dialog', { name: uk.bookmarks.title })).toBeVisible();
      await expectNoA11yIssues(page, `bookmarks (${theme})`);
      await page.keyboard.press('Escape');

      await page.keyboard.press('KeyZ');
      await expectNoA11yIssues(page, `zen mode (${theme})`);
      await expect(reader(page)).toBeVisible();
    });
  });
}

test('book contents (0.23)', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('input[type="file"][accept*=".epub"]')
    .setInputFiles(specBook('books/epub3-nav-fragments.epub'));
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();
  const more = page.getByRole('button', { name: uk.reader.tools.more });
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole('button', { name: uk.reader.tools.contents }).click();
  } else {
    await page.getByRole('button', { name: uk.reader.contentsList, exact: true }).click();
  }
  await expect(page.getByRole('dialog', { name: uk.bookmarks.titleWithContents })).toBeVisible();
  await expectNoA11yIssues(page, 'book contents');
});

test.describe('English interface', () => {
  test.use({ settings: { language: 'en' } });

  test('onboarding, library and settings', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expectNoA11yIssues(page, 'empty library (en)');

    await page.getByRole('button', { name: en.reader.settings, exact: true }).click();
    await expect(page.getByRole('dialog', { name: en.settings.title })).toBeVisible();
    await expectNoA11yIssues(page, 'settings (en)');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: en.library.helpLabel }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoA11yIssues(page, 'onboarding (en)');
  });
});
