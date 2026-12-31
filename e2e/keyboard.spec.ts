import type { Page } from '@playwright/test';
import {
  expect,
  expectCard,
  reader,
  savedFile,
  storedDocs,
  test,
  uk
} from './support/app';
import { epubFixture, EPUB_TITLE, longBookFixture, LONG_BOOK_CHAPTERS, numberedText } from './support/fixtures';
import { installStubSpeech, speechLog } from './support/speech';

/**
 * No mouse at all: reading, bookmarks, thoughts and settings with the keyboard
 * (TESTING.md § L8). Desktop projects only: the phone has no hardware keyboard.
 */
test.skip(({ isMobile }) => isMobile, 'keyboard journey runs on desktop projects');

/** Press Tab until the focused element has this accessible name; proves it is reachable. */
async function tabTo(page: Page, name: string | RegExp, maxPresses = 120): Promise<void> {
  const matches = (value: string) =>
    typeof name === 'string' ? value === name : name.test(value);
  for (let i = 0; i < maxPresses; i += 1) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return '';
      const labelledBy = el.getAttribute('aria-labelledby');
      const labelFor = el.id ? document.querySelector(`label[for="${el.id}"]`) : null;
      return (
        el.getAttribute('aria-label') ??
        (labelledBy ? document.getElementById(labelledBy)?.textContent : null) ??
        labelFor?.textContent ??
        // The bookmark note field is still named by its placeholder.
        el.getAttribute('placeholder') ??
        el.textContent ??
        ''
      ).trim();
    });
    if (matches(focused)) return;
  }
  throw new Error(`"${String(name)}" is not reachable with Tab`);
}

/** Press Tab until the focused element matches a CSS selector (for controls without a name). */
async function tabToSelector(page: Page, selector: string, maxPresses = 120): Promise<void> {
  for (let i = 0; i < maxPresses; i += 1) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector)) return;
  }
  throw new Error(`"${selector}" is not reachable with Tab`);
}

/** Library editor with the keyboard only: title, text, then the start button. */
async function startWithKeyboard(page: Page, title: string, text: string): Promise<void> {
  await tabTo(page, uk.library.titleLabel);
  await page.keyboard.type(title);
  await tabTo(page, uk.library.textLabel);
  await page.keyboard.insertText(text);
  await tabTo(page, uk.library.start);
  await page.keyboard.press('Enter');
  await expect(reader(page)).toBeVisible();
  await expect(page.locator('.cards-feed')).toBeFocused();
}

/** Escape from the reader; the library is back. */
async function leaveReader(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
}

/** A key press as it arrives from the Ukrainian layout: same physical key, Cyrillic `key`. */
async function pressInUkrainianLayout(page: Page, code: string, key: string): Promise<void> {
  await page.evaluate(
    ({ code, key }) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    },
    { code, key }
  );
}

const TITLE = 'Клавіатура';

test.describe('One journey', () => {
test('keyboard only: add a text, read, bookmark, park a thought, settings, back', async ({ page }) => {
  await page.goto('/');

  // Add a text.
  await tabTo(page, uk.library.titleLabel);
  await page.keyboard.type(TITLE);
  await tabTo(page, uk.library.textLabel);
  await page.keyboard.insertText(numberedText(60));
  await tabTo(page, uk.library.start);
  await page.keyboard.press('Enter');
  await expect(reader(page)).toBeVisible();
  await expect(page.locator('.cards-feed')).toBeFocused();

  // Read with every navigation key.
  await expectCard(page, 0);
  await page.keyboard.press('Space');
  await expectCard(page, 1);
  await page.keyboard.press('j');
  await expectCard(page, 2);
  await page.keyboard.press('ArrowRight');
  await expectCard(page, 3);
  await page.keyboard.press('ArrowDown');
  await expectCard(page, 4);
  await page.keyboard.press('k');
  await expectCard(page, 3);
  await page.keyboard.press('Shift+Space');
  await expectCard(page, 2);
  await page.keyboard.press('ArrowUp');
  await expectCard(page, 1);
  await page.keyboard.press('ArrowLeft');
  await expectCard(page, 0);
  await page.keyboard.press('ArrowDown');
  await expectCard(page, 1);

  // Bookmark (B) in the Latin layout, remove and add again in the Ukrainian one (И).
  const bookmark = page.getByRole('button', { name: uk.reader.bookmarkRemove });
  await page.keyboard.press('KeyB');
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  await pressInUkrainianLayout(page, 'KeyB', 'и');
  await expect(page.getByRole('button', { name: uk.reader.bookmarkAdd })).toHaveAttribute('aria-pressed', 'false');
  await pressInUkrainianLayout(page, 'KeyB', 'и');
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await storedDocs(page))[0]?.bookmarkOffsets.length).toBe(1);

  // Anchor (A / Ф) and sentence focus (F / А).
  const feed = page.locator('.cards-feed');
  await page.keyboard.press('KeyA');
  await expect(feed).toHaveClass(/anchor-active/);
  await pressInUkrainianLayout(page, 'KeyA', 'ф');
  await expect(feed).not.toHaveClass(/anchor-active/);
  await pressInUkrainianLayout(page, 'KeyF', 'а');
  await expect(page.locator('.reader-toast')).toHaveText(uk.reader.toasts.focusOn);
  await page.keyboard.press('KeyF');
  await expect(page.locator('.reader-toast')).toHaveText(uk.reader.toasts.focusOff);

  // Park a thought (N / Т): focus lands in the field, Enter saves, Escape closes.
  await pressInUkrainianLayout(page, 'KeyN', 'т');
  const thoughts = page.getByRole('dialog', { name: uk.thoughts.title });
  await expect(thoughts.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('Подзвонити мамі');
  await page.keyboard.press('Enter');
  await expect(thoughts.getByText('Подзвонити мамі')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(thoughts).toHaveCount(0);

  // Bookmarks list from the toolbar.
  await tabTo(page, `${uk.reader.bookmarksList}, 1`);
  await page.keyboard.press('Enter');
  const bookmarks = page.getByRole('dialog', { name: uk.bookmarks.title });
  await expect(bookmarks).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bookmarks).toHaveCount(0);

  // Settings: open the Reading section, change card length, then close.
  await tabTo(page, uk.reader.settings);
  await page.keyboard.press('Enter');
  const settings = page.getByRole('dialog', { name: uk.settings.title });
  await expect(settings).toBeVisible();
  await tabTo(page, new RegExp(`^${uk.settings.sections.reading}`));
  await page.keyboard.press('Enter');
  // Inside a section the dialog is named after it.
  const section = page.getByRole('dialog', { name: uk.settings.sections.reading });
  await expect(section).toBeVisible();
  // A choice group is one tab stop (the checked option); arrows move inside it.
  await tabTo(page, uk.settings.lengths.medium);
  await page.keyboard.press('ArrowRight');
  await expect(section.getByRole('radio', { name: uk.settings.lengths.long })).toHaveAttribute('aria-checked', 'true');
  // Escape steps back to the list of sections, a second one closes the sheet.
  await page.keyboard.press('Escape');
  await expect(settings).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Escape leaves the reader; the library card opens with Enter.
  await page.keyboard.press('Escape');
  const library = page.getByRole('main', { name: uk.library.mainLabel });
  await expect(library).toBeVisible();
  await tabTo(page, new RegExp(`^${uk.libraryCard.open.replace('{title}', TITLE)}$`));
  await page.keyboard.press('Enter');
  await expect(reader(page)).toBeVisible();
  await expectCard(page, 1);
});
});

test.describe('Reader', () => {
test('after the thoughts sheet closes, Space turns the page again', async ({ page }) => {
  await page.goto('/');
  await tabTo(page, uk.library.textLabel);
  await page.keyboard.insertText(numberedText(60));
  await tabTo(page, uk.library.start);
  await page.keyboard.press('Enter');
  await expect(reader(page)).toBeVisible();
  await expectCard(page, 0);

  await tabTo(page, uk.reader.parkThought);
  await page.keyboard.press('Enter');
  const thoughts = page.getByRole('dialog', { name: uk.thoughts.title });
  await expect(thoughts).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.keyboard.press('Space');
  await expectCard(page, 1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('every reader toggle works from the keyboard', async ({ page }) => {
  await installStubSpeech(page);
  await page.goto('/');
  await startWithKeyboard(page, 'Перемикачі', numberedText(60));
  const feed = page.locator('.cards-feed');
  const toast = page.locator('.reader-toast');

  await page.keyboard.press('KeyA');
  await expect(feed).toHaveClass(/anchor-active/);
  await page.keyboard.press('KeyA');
  await expect(feed).not.toHaveClass(/anchor-active/);
  // The toolbar button works too, and focus stays on it (it does not jump to the feed).
  await tabTo(page, new RegExp(`${uk.reader.anchor}$`));
  await page.keyboard.press('Enter');
  await expect(feed).toHaveClass(/anchor-active/);
  await expect(page.getByRole('button', { name: new RegExp(`${uk.reader.anchor}$`) })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(feed).not.toHaveClass(/anchor-active/);
  await feed.focus();

  await page.keyboard.press('KeyF');
  await expect(toast).toHaveText(uk.reader.toasts.focusOn);
  await page.keyboard.press('KeyF');
  await expect(toast).toHaveText(uk.reader.toasts.focusOff);

  await page.keyboard.press('KeyB');
  await expect(toast).toHaveText(uk.reader.toasts.bookmarkAdded);
  await expect.poll(async () => (await storedDocs(page))[0]?.bookmarkOffsets.length).toBe(1);
  await page.keyboard.press('KeyB');
  await expect(toast).toHaveText(uk.reader.toasts.bookmarkRemoved);
  await expect.poll(async () => (await storedDocs(page))[0]?.bookmarkOffsets.length).toBe(0);

  await page.keyboard.press('KeyS');
  await expect(page.getByRole('button', { name: uk.reader.stopSpeech })).toBeVisible();
  await expect.poll(async () => (await speechLog(page)).some((e) => e.event === 'speak')).toBe(true);
  await page.keyboard.press('KeyS');
  await expect(page.getByRole('button', { name: uk.reader.speak })).toBeVisible();
  expect((await speechLog(page)).some((e) => e.event === 'cancel')).toBe(true);

  await page.keyboard.press('KeyZ');
  await expect(reader(page)).toHaveClass(/is-zen/);
  await page.keyboard.press('KeyZ');
  await expect(reader(page)).not.toHaveClass(/is-zen/);

  await page.keyboard.press('KeyN');
  await expect(page.getByRole('dialog', { name: uk.thoughts.title })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Focus does not hunt for a control: Space still turns the page.
  await page.keyboard.press('Space');
  await expectCard(page, 1);
});

test('Escape leaves zen first, then the reader', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Тиша', numberedText(30));
  await page.keyboard.press('KeyZ');
  await expect(reader(page)).toHaveClass(/is-zen/);
  await page.keyboard.press('Escape');
  await expect(reader(page)).toBeVisible();
  await expect(reader(page)).not.toHaveClass(/is-zen/);
  await leaveReader(page);
});

test('W turns brown noise on and off, in either layout (0.36)', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Шум', numberedText(30));
  await page.keyboard.press('KeyW');
  await expect(page.getByText(uk.reader.toasts.noiseOn)).toBeVisible();
  await pressInUkrainianLayout(page, 'KeyW', 'ц');
  await expect(page.getByText(uk.reader.toasts.noiseOff)).toBeVisible();
  // The cards still turn: the key did not take focus anywhere.
  await page.keyboard.press('Space');
  await expectCard(page, 1);
  await leaveReader(page);
});

test.describe('start in quiet mode (0.36)', () => {
  test.use({ settings: { startInZen: true } });

  test('a text opens without panels; Escape brings them back, Z hides them again', async ({ page }) => {
    await page.goto('/');
    await startWithKeyboard(page, 'Тихий старт', numberedText(30));
    await expect(reader(page)).toHaveClass(/is-zen/);
    await page.keyboard.press('Space');
    await expectCard(page, 1);
    await page.keyboard.press('Escape');
    await expect(reader(page)).not.toHaveClass(/is-zen/);
    await expect(page.locator('.reader-header')).toBeVisible();
    await page.keyboard.press('KeyZ');
    await expect(reader(page)).toHaveClass(/is-zen/);
    await page.keyboard.press('Escape');
    await leaveReader(page);
  });
});

test('progress button → scrubber → arrows move the card; the progress is stored', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Скраббер', numberedText(60));
  await tabTo(page, uk.reader.progressHint);
  await page.keyboard.press('Enter');
  const scrubber = page.getByRole('slider');
  await expect(scrubber).toBeVisible();
  // The same bar opens from the counter, and Escape closes it first.
  await page.keyboard.press('Escape');
  await expect(scrubber).toHaveCount(0);
  await expect(reader(page)).toBeVisible();

  await tabToSelector(page, '.counter-btn');
  await page.keyboard.press('Enter');
  await tabToSelector(page, 'input[type="range"]');
  await expect(scrubber).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expectCard(page, 1);
  await page.keyboard.press('ArrowRight');
  await expectCard(page, 2);
  await page.keyboard.press('ArrowLeft');
  await expectCard(page, 1);
  await page.keyboard.press('End');
  await expect
    .poll(async () => {
      const nums = (await page.locator('.counter-btn').textContent())?.match(/\d+/g)?.map(Number);
      return nums && nums.length >= 2 && nums[0] === nums[1];
    })
    .toBe(true);
  await page.keyboard.press('Home');
  await expectCard(page, 0);
  await page.keyboard.press('ArrowRight');
  await expectCard(page, 1);
  // The store counter alone is not enough after a virtualized jump: the
  // actual second slide must have landed in the feed viewport.
  await expect.poll(() => page.locator('.cards-feed').evaluate((feed) =>
    Math.round(feed.scrollTop / feed.clientHeight)
  )).toBe(1);
  await expect
    .poll(async () => (await storedDocs(page))[0]?.charOffset)
    .toBeGreaterThan(0);
});

test('contents sheet: choose a chapter with the keyboard', async ({ page }) => {
  await page.goto('/');
  await tabTo(page, uk.library.titleLabel);
  await page.keyboard.press('Shift+Tab');
  // Import through the file button, the way a keyboard user does.
  await tabTo(page, new RegExp(uk.library.filePickerLabel));
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.keyboard.press('Enter')
  ]);
  await chooser.setFiles(longBookFixture());
  await expect(page.getByLabel(uk.library.titleLabel)).not.toHaveValue('');
  await tabTo(page, uk.library.start);
  await page.keyboard.press('Enter');
  await expect(reader(page)).toBeVisible();

  const [doc] = await storedDocs(page);
  const chapter = doc.chapters!.find((c) => c.title === LONG_BOOK_CHAPTERS[2])!;
  await tabTo(page, uk.reader.contentsList);
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: uk.bookmarks.titleWithContents });
  await expect(sheet).toBeVisible();
  await tabTo(page, new RegExp(LONG_BOOK_CHAPTERS[2]));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => (await storedDocs(page))[0].charOffset).toBeGreaterThanOrEqual(chapter.offset);
  // Back where we started: the feed can be read with Space again.
  await page.keyboard.press('Space');
  await expect.poll(async () => (await storedDocs(page))[0].charOffset).toBeGreaterThan(chapter.offset);
});

test('a bookmark with a note is saved with the keyboard', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Закладка', numberedText(40));
  await page.keyboard.press('Space');
  await expectCard(page, 1);
  await page.keyboard.press('KeyB');
  await expect.poll(async () => (await storedDocs(page))[0]?.bookmarkOffsets.length).toBe(1);
  const [bookmarkOffset] = (await storedDocs(page))[0].bookmarkOffsets;
  // Read on, so the bookmark has somewhere to take you back from.
  await page.keyboard.press('Space');
  await expectCard(page, 2);

  await tabTo(page, `${uk.reader.bookmarksList}, 1`);
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: uk.bookmarks.title });
  await expect(sheet).toBeVisible();
  await tabTo(page, uk.bookmarks.notePlaceholder);
  await page.keyboard.type('Повернутися сюди');
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => Object.values(((await storedDocs(page))[0] as { bookmarkNotes?: Record<string, string> }).bookmarkNotes ?? {}))
    .toEqual(['Повернутися сюди']);

  // The bookmark itself takes you back to its card and closes the sheet.
  // (Enter leaves the note field, so Tab finds the bookmark again.)
  await tabToSelector(page, '.bookmark-item');
  await page.keyboard.press('Space');
  await expect(sheet).toHaveCount(0);
  await expect(reader(page)).toBeVisible();
  await expectCard(page, 1);
  await expect.poll(async () => (await storedDocs(page))[0].charOffset).toBe(bookmarkOffset);
});

test('Settings in the reader: timer and brown noise with the keyboard', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Інструменти', numberedText(40));
  await tabTo(page, uk.reader.settings);
  await page.keyboard.press('Enter');
  const settings = page.getByRole('dialog', { name: uk.settings.title });
  await expect(settings).toBeVisible();

  await tabTo(page, new RegExp(`^${uk.settings.sections.reading}`));
  await page.keyboard.press('Enter');
  const reading = page.getByRole('dialog', { name: uk.settings.sections.reading });
  await expect(reading).toBeVisible();
  await tabToSelector(page, '[role="radiogroup"][aria-label="' + uk.settings.timer + '"] [role="radio"]');
  await page.keyboard.press('ArrowRight');
  await expect(reading.getByRole('radio', { checked: true, name: /\d+/ }).last()).toBeVisible();
  await expect(page.locator('.reader-toast')).toContainText(/\d/);
  await page.keyboard.press('Escape');

  await tabTo(page, new RegExp(`^${uk.settings.sections.sound}`));
  await page.keyboard.press('Enter');
  const sound = page.getByRole('dialog', { name: uk.settings.sections.sound });
  await expect(sound).toBeVisible();
  await tabTo(page, uk.settings.brownNoise);
  await page.keyboard.press('Space');
  await expect(sound.getByRole('checkbox', { name: uk.settings.brownNoise })).toBeChecked();
  await page.keyboard.press('Space');
  await expect(sound.getByRole('checkbox', { name: uk.settings.brownNoise })).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the tools sheet on a narrow screen: every tool is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await startWithKeyboard(page, 'Вузький', numberedText(40));
  const feed = page.locator('.cards-feed');

  const more = page.getByRole('button', { name: uk.reader.tools.more });
  const openTools = async () => {
    await tabTo(page, uk.reader.tools.more);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: uk.reader.tools.title })).toBeVisible();
  };

  // A tool closes the sheet and gives focus back to "⋯".
  await openTools();
  await expect(page.getByRole('button', { name: uk.reader.tools.close })).toBeFocused();
  await tabTo(page, new RegExp(`${uk.reader.tools.anchor}$`));
  await page.keyboard.press('Space');
  await expect(feed).toHaveClass(/anchor-active/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(more).toBeFocused();

  await openTools();
  await tabTo(page, uk.reader.tools.sentenceFocus);
  await page.keyboard.press('Enter');
  await expect(page.locator('.reader-toast')).toHaveText(uk.reader.toasts.focusOn);

  await openTools();
  await expect(page.getByRole('switch', { name: uk.reader.tools.sentenceFocus })).toHaveAttribute('aria-checked', 'true');
  await tabTo(page, uk.reader.tools.settings);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: uk.settings.title })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Zen from the sheet, left with Escape.
  await openTools();
  await tabTo(page, uk.reader.tools.zen);
  await page.keyboard.press('Enter');
  await expect(reader(page)).toHaveClass(/is-zen/);
  await page.keyboard.press('Escape');
  await expect(reader(page)).not.toHaveClass(/is-zen/);
});

test('the done slide: restart, then back to the library, with the keyboard', async ({ page }) => {
  await page.goto('/');
  await startWithKeyboard(page, 'Кінець', numberedText(8));
  // Jump to the last card with the scrubber, then one more step.
  await tabToSelector(page, '.counter-btn');
  await page.keyboard.press('Enter');
  await tabToSelector(page, 'input[type="range"]');
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Space');
  await expect(page.locator('.counter-btn')).toHaveText(uk.reader.done);

  await tabTo(page, uk.reader.doneSlide.restart);
  await page.keyboard.press('Enter');
  await expectCard(page, 0);

  await tabToSelector(page, '.counter-btn');
  await page.keyboard.press('Enter');
  await tabToSelector(page, 'input[type="range"]');
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Space');
  await expect(page.locator('.counter-btn')).toHaveText(uk.reader.done);
  await tabTo(page, uk.reader.doneSlide.backToLibrary);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
});
});

test.describe('Library', () => {
  test('add a text and start reading', async ({ page }) => {
    await page.goto('/');
    await startWithKeyboard(page, 'Мій текст', numberedText(30));
    expect((await storedDocs(page)).map((d) => d.title)).toEqual(['Мій текст']);
  });

  test('import a file through the file button (Enter)', async ({ page }) => {
    await page.goto('/');
    await tabTo(page, new RegExp(uk.library.filePickerLabel));
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.keyboard.press('Enter')
    ]);
    await chooser.setFiles(epubFixture());
    await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(EPUB_TITLE);
    await tabTo(page, uk.library.start);
    await page.keyboard.press('Enter');
    await expect(reader(page)).toBeVisible();
    expect((await storedDocs(page))[0].title).toBe(EPUB_TITLE);
  });

  test('import by URL: open the field, type, Enter', async ({ page }) => {
    await page.route('**/api/extract', (route) =>
      route.fulfill({ json: { title: 'Стаття з мережі', text: 'Перший абзац статті.\n\nДругий абзац статті.' } })
    );
    await page.goto('/');
    await tabTo(page, uk.library.fromUrl);
    await page.keyboard.press('Enter');
    // The field opens above the button and takes focus (0.32, found by Firefox).
    await expect(page.getByRole('textbox', { name: uk.library.urlLabel })).toBeFocused();
    await page.keyboard.type('https://example.org/article');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue('Стаття з мережі');
    await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(/Перший абзац статті/);
    await tabTo(page, uk.library.start);
    await page.keyboard.press('Enter');
    await expect(reader(page)).toBeVisible();
    expect((await storedDocs(page))[0].title).toBe('Стаття з мережі');
  });

  test('delete a text, then Undo with the keyboard', async ({ page }) => {
    await page.goto('/');
    await startWithKeyboard(page, 'Зайвий', numberedText(20));
    await leaveReader(page);
    const library = page.getByRole('main', { name: uk.library.mainLabel });
    const before = (await storedDocs(page))[0];

    await tabTo(page, uk.libraryCard.delete.replace('{title}', 'Зайвий'));
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await storedDocs(page)).length).toBe(0);
    // Undo took the focus; Tab away and back, then Enter.
    await expect(page.getByRole('button', { name: uk.library.feedback.undo })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: uk.library.feedback.undo })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(library.getByRole('button', { name: uk.libraryCard.open.replace('{title}', 'Зайвий') })).toBeFocused();
    expect(await storedDocs(page)).toEqual([before]);
  });
});

test.describe('Settings', () => {
  test('each section opens with Enter; Escape returns focus to its row', async ({ page }) => {
    await page.goto('/');
    await tabTo(page, uk.reader.settings);
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: uk.settings.title });
    await expect(sheet).toBeVisible();

    for (const title of Object.values(uk.settings.sections)) {
      await tabTo(page, new RegExp(`^${title}`));
      const row = page.locator(':focus');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: title })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeVisible();
      await expect(row).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a radio group changes with the arrows and is stored', async ({ page }) => {
    await page.goto('/');
    await tabTo(page, uk.reader.settings);
    await page.keyboard.press('Enter');
    await tabTo(page, new RegExp(`^${uk.settings.sections.appearance}`));
    await page.keyboard.press('Enter');
    const section = page.getByRole('dialog', { name: uk.settings.sections.appearance });
    await tabTo(page, uk.settings.themes.dark);
    await page.keyboard.press('ArrowRight');
    await expect(section.getByRole('radio', { name: uk.settings.themes.paper })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
    await page.keyboard.press('ArrowLeft');
    await expect(section.getByRole('radio', { name: uk.settings.themes.dark })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowRight');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('plyn_settings_v1') ?? '{}'));
    expect(saved.theme).toBe('paper');
  });

  test('backup export with Enter', async ({ page }) => {
    await page.goto('/');
    await startWithKeyboard(page, 'Для копії', numberedText(10));
    await leaveReader(page);
    await tabTo(page, uk.reader.settings);
    await page.keyboard.press('Enter');
    await tabTo(page, new RegExp(`^${uk.settings.sections.languageLibrary}`));
    await page.keyboard.press('Enter');
    await tabTo(page, uk.settings.backupSave);
    const file = await savedFile(page, () => page.keyboard.press('Enter'));
    expect(file.name).toMatch(/^plyn-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(file.text).documents[0].title).toBe('Для копії');
  });
});

test.describe('Onboarding', () => {
  test.use({ onboarding: true });

  test('complete it with the keyboard and try the sample', async ({ page }) => {
    await page.goto('/');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uk.onboarding.step1.title })).toBeVisible();
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await tabTo(page, uk.onboarding.next);
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('heading', { name: uk.onboarding.step2.title })).toBeVisible();

    // The theme choice is a radio group: one stop, arrows change it.
    await tabTo(page, uk.settings.themes.dark);
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('radio', { name: uk.settings.themes.paper })).toHaveAttribute('aria-checked', 'true');
    await tabTo(page, uk.onboarding.step2.anchorOn);
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('button', { name: uk.onboarding.step2.anchorOff })).toBeVisible();

    await tabTo(page, uk.onboarding.next);
    await page.keyboard.press('Enter');
    await tabTo(page, uk.onboarding.trySample);
    await page.keyboard.press('Enter');
    await expect(reader(page)).toBeVisible();
    await expectCard(page, 0);
    await page.keyboard.press('Space');
    await expectCard(page, 1);
    expect(await page.evaluate(() => localStorage.getItem('plyn_onboarding_done_v1'))).toBe('1');
  });

  test('Escape closes it and the library is usable', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await startWithKeyboard(page, 'Після знайомства', numberedText(10));
  });
});
