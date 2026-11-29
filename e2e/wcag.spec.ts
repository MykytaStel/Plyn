import type { Page } from '@playwright/test';
import {
  counter,
  expect,
  nextCard,
  openLibrarySettingsSheet,
  openSettingsSection,
  reader,
  type SettingsSectionId,
  startReading,
  test,
  uk
} from './support/app';
import { expectNoA11yIssues } from './support/axe';
import { longBookFixture, numberedText } from './support/fixtures';
import {
  applyTextSpacing,
  expectAllReachable,
  expectNoHorizontalScroll,
  expectNothingClipped,
  expectNothingOverlapping,
  expectTargetsAtLeast
} from './support/wcag';

/**
 * WCAG 2.2 AA checks axe can't make (0.28, TESTING.md § L8): reflow at
 * 320 px, 200 % zoom with larger text, text spacing, forced colors, reduced
 * motion and target size, on every screen and sheet a reader meets.
 */

// The checks inject a test stylesheet and evaluate helper functions, the way a
// reader's own user stylesheet would; the app's CSP (0.29) would block both.
// The CSP itself is covered by every other journey and by security.spec.ts.
test.use({ bypassCSP: true });

interface Screen {
  name: string;
  /** Gets the page to this screen, starting from `/`. */
  open: (page: Page) => Promise<void>;
  /** The part of the page the screen is: a sheet, or the whole view. */
  scope: string;
}

const DIALOG = '[role="dialog"]';
const SECTIONS = Object.keys(uk.settings.sections) as SettingsSectionId[];

async function openLongBook(page: Page): Promise<void> {
  await page.locator('input[type="file"][accept*=".epub"]').setInputFiles(longBookFixture());
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();
  await expect(page.locator('.counter-btn')).toHaveText(/\d+ \/ \d+/);
}

/** A reader tool: in the header on a wide screen, behind "⋯" on a narrow one. */
async function openReaderTool(page: Page, direct: RegExp, inTools: RegExp): Promise<void> {
  const button = page.locator('.reader-header').getByRole('button', { name: direct });
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await page.getByRole('button', { name: uk.reader.tools.more }).click();
  await page
    .getByRole('dialog', { name: uk.reader.tools.title })
    .getByRole('button', { name: inTools })
    .click();
}

async function backToLibrary(page: Page): Promise<void> {
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
}

const SCREENS: Screen[] = [
  {
    name: 'reader, long book with chapters',
    scope: '.view-reader',
    open: async (page) => {
      await openLongBook(page);
      await nextCard(page);
    }
  },
  {
    name: 'reader, done slide',
    scope: '.view-reader',
    open: async (page) => {
      await startReading(page, 'Короткий', numberedText(4));
      // The Done card is the slide after the last text card. With large text a
      // card may scroll inside first, so keep pressing until it is there.
      const done = page.getByRole('heading', { name: uk.reader.doneSlide.title });
      await expect(async () => {
        await page.keyboard.press('ArrowDown');
        await expect(done).toBeInViewport({ timeout: 300 });
      }).toPass({ timeout: 15_000 });
    }
  },
  {
    name: 'reader, contents and bookmarks',
    scope: DIALOG,
    open: async (page) => {
      await openLongBook(page);
      await page.keyboard.press('KeyB');
      await openReaderTool(page, new RegExp(uk.reader.contentsList), new RegExp(uk.reader.tools.contents));
      await expect(page.getByRole('dialog', { name: uk.bookmarks.titleWithContents })).toBeVisible();
    }
  },
  {
    name: 'reader, thought parking',
    scope: DIALOG,
    open: async (page) => {
      await openLongBook(page);
      await page.keyboard.press('KeyN');
      await expect(page.getByRole('dialog', { name: uk.thoughts.title })).toBeVisible();
    }
  },
  {
    name: 'reader, tools',
    scope: DIALOG,
    open: async (page) => {
      await openLongBook(page);
      const more = page.getByRole('button', { name: uk.reader.tools.more });
      // "⋯" only exists where the header is too narrow for every tool.
      test.skip(!(await more.isVisible()), 'the header shows every tool at this width');
      await more.click();
      await expect(page.getByRole('dialog', { name: uk.reader.tools.title })).toBeVisible();
    }
  },
  {
    name: 'library with three texts',
    scope: 'main',
    open: async (page) => {
      const titles = ['Перший текст', 'Другий текст', 'Третій текст з довгою назвою, яка не вміщується'];
      for (const [i, title] of titles.entries()) {
        // Different lengths: the same text again would open the copy already there.
        await startReading(page, title, numberedText(12 + i));
        await backToLibrary(page);
      }
      await expect(page.locator('.library-card')).toHaveCount(3);
    }
  },
  {
    name: 'library, achievements',
    scope: DIALOG,
    open: async (page) => {
      await page
        .getByRole('main', { name: uk.library.mainLabel })
        .getByRole('button', { name: uk.achievementsSheet.title })
        .click();
      await expect(page.getByRole('dialog', { name: uk.achievementsSheet.title })).toBeVisible();
    }
  },
  {
    name: 'library, thoughts',
    scope: DIALOG,
    open: async (page) => {
      await startReading(page, 'Думки', numberedText(12));
      await page.keyboard.press('KeyN');
      const thoughts = page.getByRole('dialog', { name: uk.thoughts.title });
      await thoughts.getByRole('textbox').fill('Купити хліб і подзвонити бабусі ввечері');
      await thoughts.getByRole('textbox').press('Enter');
      await page.keyboard.press('Escape');
      await backToLibrary(page);
      await page
        .getByRole('main', { name: uk.library.mainLabel })
        .getByRole('button', { name: uk.library.thoughtsLabel })
        .click();
      await expect(page.getByRole('dialog', { name: uk.thoughts.title })).toBeVisible();
    }
  },
  {
    name: 'settings, first screen',
    scope: DIALOG,
    open: openLibrarySettingsSheet
  },
  ...SECTIONS.map(
    (section): Screen => ({
      name: `settings, ${section}`,
      scope: DIALOG,
      open: async (page) => {
        await openLibrarySettingsSheet(page);
        await openSettingsSection(page, section);
      }
    })
  ),
  ...[1, 2, 3].map(
    (step): Screen => ({
      name: `onboarding, step ${step}`,
      scope: DIALOG,
      open: async (page) => {
        await page.getByRole('button', { name: uk.library.helpLabel }).click();
        const onboarding = page.getByRole('dialog');
        await expect(onboarding).toBeVisible();
        for (let i = 1; i < step; i += 1) {
          await onboarding.getByRole('button', { name: uk.onboarding.next }).click();
        }
      }
    })
  )
];

/** Lets sheet and card transitions finish, so boxes are measured where they end up. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 400)))
  );
}

async function largerText(page: Page): Promise<void> {
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
}

test.describe('reflows at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.goto('/');
      await screen.open(page);
      await settle(page);
      await expectNoHorizontalScroll(page);
      await expectNothingClipped(page, screen.scope);
    });
  }
});

test.describe('200 % zoom with larger text', () => {
  test.use({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 });
  for (const screen of SCREENS) {
    test(screen.name, async ({ page, browserName }) => {
      await page.goto('/');
      await largerText(page);
      await screen.open(page);
      await settle(page);
      await expectNoHorizontalScroll(page);
      await expectNothingClipped(page, screen.scope);
      if (screen.scope !== '.view-reader') await expectAllReachable(page, screen.scope);
      if (screen.scope === '.view-reader' && !screen.name.includes('done')) {
        // A card that doesn't fit, even at the shortest length, says so and scrolls (0.28).
        const { index } = await counter(page);
        const slide = page.locator(`.card-slide[data-index="${index}"]`);
        const overflows = await slide
          .locator('.card-body')
          .evaluate((el) => el.scrollHeight > el.clientHeight + 1);
        if (overflows) await expect(slide).toHaveClass(/is-overflowing/);
      }
      // Large text is where a card scrolls inside itself; axe checks that too.
      if (browserName === 'chromium') await expectNoA11yIssues(page, `${screen.name} at 200 %`);
    });
  }
});

test.describe('text spacing override', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.goto('/');
      await applyTextSpacing(page);
      await screen.open(page);
      await settle(page);
      await expectNothingClipped(page, screen.scope);
      await expectNothingOverlapping(page, screen.scope);
    });
  }
});

test.describe('forced colors', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'only Chromium emulates forced-colors in Playwright'
  );

  test('the focused toolbar button shows its focus outline', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    await openLongBook(page);
    // Keyboard focus, so :focus-visible applies: from the card feed back into the header.
    await page.locator('.cards-feed').focus();
    let style = 'none';
    for (let i = 0; i < 20 && style === 'none'; i += 1) {
      await page.keyboard.press('Shift+Tab');
      style = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el?.closest('.reader-header') || !el.matches('.icon-btn')) return 'none';
        return getComputedStyle(el).outlineStyle;
      });
    }
    expect(style).not.toBe('none');
  });
});

test.describe('reduced motion', () => {
  test('turning a card runs no animation beyond a short fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await openLongBook(page);
    await nextCard(page);
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => ({
          property: (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName,
          duration: Number(a.effect?.getTiming().duration ?? 0),
          target: (a.effect as KeyframeEffect | null)?.target?.className ?? ''
        }))
        .filter((a) => !(a.property === 'opacity' && a.duration <= 150))
    );
    expect(running).toEqual([]);
  });
});

test.describe('targets are at least 24 px', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ page }) => {
      await page.goto('/');
      await screen.open(page);
      await settle(page);
      await expectTargetsAtLeast(page, 24);
    });
  }
});
