import type { Page } from '@playwright/test';
import {
  counter,
  expect,
  nextCard,
  openReaderSettings,
  openSettingsSection,
  reader,
  startReading,
  storedDocs,
  test,
  uk,
  visibleCardOffset
} from './support/app';
import { numberedText, specBook } from './support/fixtures';
import { installStubSpeech, speechLog } from './support/speech';

/**
 * CUJ-15 (0.26): listening follows the spoken word, moves from card to card
 * without waiting for the scroll, and stops where a new chapter begins.
 * A stub voice stands in for the engine (no real audio in CI).
 */

/** Speak calls so far: the stub voice logs every utterance the app sends. */
const speakCount = async (page: Page) =>
  (await speechLog(page)).filter((e) => e.event === 'speak').length;

/** Listening has stopped: the highlight is gone and no new card gets spoken. */
async function expectSilent(page: Page): Promise<void> {
  await expect(page.locator('.is-spoken')).toHaveCount(0);
  const before = await speakCount(page);
  await page.waitForTimeout(400);
  expect(await speakCount(page)).toBe(before);
}

async function startListening(page: Page): Promise<void> {
  await page.keyboard.press('s');
}

test.use({ settings: { ttsAutoAdvance: true, ttsWordHighlight: true } });

test.beforeEach(async ({ page }) => {
  await installStubSpeech(page);
});

test('CUJ-15: listening follows the word and crosses cards', async ({ page }) => {
  await page.goto('/');
  await startReading(page, 'Слухаю', numberedText(30));
  await startListening(page);

  const spoken = page.locator('.card-slide .is-spoken');
  await expect(spoken).toHaveCount(1);
  const first = await spoken.textContent();
  await expect.poll(async () => spoken.textContent()).not.toBe(first);

  await expect.poll(async () => (await counter(page)).index, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  // The queue carried the voice across cards: one cancel at the start, none since.
  const log = await speechLog(page);
  const firstSpeak = log.findIndex((e) => e.event === 'speak');
  expect(log.slice(firstSpeak).filter((e) => e.event === 'cancel')).toHaveLength(0);
  expect(log.find((e) => e.event === 'speak')?.lang).toBe('uk-UA');
});

test('CUJ-15: listening stops at the first card of the next chapter', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('input[type="file"][accept*=".epub"]')
    .setInputFiles(specBook('books/epub3-nav-fragments.epub'));
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue('Тиха книга');
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();

  const [doc] = await storedDocs(page);
  const chapters = doc.chapters!;
  const second = chapters.findIndex((c) => c.title === 'Розділ 2');
  const next = chapters[second + 1];
  expect(next.title).toBe('Частина друга');

  // Walk to the card where "Розділ 2" starts, then listen from there.
  while ((await visibleCardOffset(page, doc.title)) + 1 < chapters[second].offset) {
    await nextCard(page);
  }
  await startListening(page);

  await expect(page.getByRole('status').filter({ hasText: next.title })).toBeVisible({ timeout: 20_000 });
  await expectSilent(page);
  // The feed rests on the card where the new chapter begins, and progress says so.
  const offset = await visibleCardOffset(page, doc.title);
  expect(offset).toBeLessThanOrEqual(next.offset);
  await expect
    .poll(async () => (await storedDocs(page))[0].charOffset)
    .toBeGreaterThanOrEqual(offset);
  // Nothing of the new chapter was spoken.
  const chapterOpening = doc.text.slice(next.offset, next.offset + 20);
  const spokenTexts = (await speechLog(page)).filter((e) => e.event === 'speak').map((e) => e.text ?? '');
  expect(spokenTexts.some((t) => t.includes(chapterOpening))).toBe(false);
});

test('CUJ-15: a manual turn stops listening', async ({ page }) => {
  await page.goto('/');
  await startReading(page, 'Гортаю', numberedText(30));
  await startListening(page);
  await expect(page.locator('.is-spoken')).toHaveCount(1);
  await page.evaluate(() => ((window as unknown as { __speechPause: boolean }).__speechPause = true));
  await nextCard(page);
  await page.evaluate(() => ((window as unknown as { __speechPause: boolean }).__speechPause = false));
  await expectSilent(page);
});

/** Browser-level contract only: exercise the real reader with scriptable OS
 * media controls, not a claim about lock-screen hardware or voice quality. */
test('CUJ-15: media Pause retains explicit Play and Stop clears the session', async ({ page }) => {
  await page.addInitScript(() => {
    const actions = new Map<MediaSessionAction, MediaSessionActionHandler>();
    const session = {
      playbackState: 'none',
      metadata: null,
      setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
        if (handler) actions.set(action, handler);
        else actions.delete(action);
      }
    };
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session });
    Object.assign(window, {
      __dispatchMedia: (action: MediaSessionAction) => actions.get(action)?.({ action }),
      __hasMediaPlay: () => actions.has('play')
    });
  });
  const dispatch = (action: MediaSessionAction) => page.evaluate((name) => {
    (window as unknown as { __dispatchMedia: (action: MediaSessionAction) => void }).__dispatchMedia(name);
  }, action);
  const playback = () => page.evaluate(() => navigator.mediaSession.playbackState);
  const hasPlay = () => page.evaluate(() =>
    (window as unknown as { __hasMediaPlay: () => boolean }).__hasMediaPlay()
  );

  await page.goto('/');
  await startReading(page, 'Медіа-пауза', numberedText(30));
  expect(await hasPlay()).toBe(false);
  expect(await speakCount(page)).toBe(0);
  // Freeze only the synthetic word clock so Pause cannot race a card boundary.
  await page.evaluate(() => ((window as unknown as { __speechPause: boolean }).__speechPause = true));
  await startListening(page);
  await expect.poll(playback).toBe('playing');
  await expect.poll(() => speakCount(page)).toBe(2);
  const first = (await speechLog(page)).find((entry) => entry.event === 'speak')?.text;
  await dispatch('pause');
  await expect.poll(playback).toBe('paused');
  expect(await hasPlay()).toBe(true);
  await expectSilent(page);
  const before = await speakCount(page);
  await dispatch('play');
  await dispatch('play');
  await expect.poll(playback).toBe('playing');
  await expect.poll(() => speakCount(page)).toBe(before + 2);
  const spoken = (await speechLog(page)).filter((entry) => entry.event === 'speak');
  expect(spoken[before]?.text).toBe(first);

  await dispatch('stop');
  await expect.poll(playback).toBe('none');
  expect(await hasPlay()).toBe(false);
  await expectSilent(page);
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  const library = page.getByRole('main', { name: uk.library.mainLabel });
  await expect(library).toBeVisible();
  await library.getByRole('button', { name: /Медіа-пауза/ }).first().click();
  await expect(reader(page)).toBeVisible();
  expect(await hasPlay()).toBe(false);
  await expectSilent(page);
});


/** The actual reader Sound control selects a timer. Only the app clock and
 * the speech engine are faked: no wait of five real minutes is needed. */
test('CUJ-15: Sound sleep timer finishes a card before stopping read-aloud', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __sleepClock: number };
    w.__sleepClock = Date.now();
    Date.now = () => w.__sleepClock;
  });
  await page.goto('/');
  await startReading(page, 'Таймер читання', numberedText(30));
  await openReaderSettings(page);
  await openSettingsSection(page, 'sound');
  const select = page.getByRole('combobox', { name: uk.settings.sleepTimer });
  await expect(select).toHaveValue('0');
  await select.selectOption('5');
  await expect(select).toHaveValue('5');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(reader(page)).toBeVisible();
  expect(await speakCount(page)).toBe(0);

  await page.evaluate(() => ((window as unknown as { __speechPause: boolean }).__speechPause = true));
  await startListening(page);
  await expect.poll(() => speakCount(page)).toBe(1);
  await page.evaluate(() => {
    const w = window as unknown as { __sleepClock: number };
    w.__sleepClock += 300_001;
  });
  // Merely crossing the clock deadline while the card is still speaking does
  // not cancel it or prepare another utterance.
  expect(await speakCount(page)).toBe(1);
  await expect(page.getByText(uk.reader.toasts.sleepTimerDone)).toHaveCount(0);
  await page.evaluate(() => ((window as unknown as { __speechPause: boolean }).__speechPause = false));
  await expect(page.getByRole('status').filter({ hasText: uk.reader.toasts.sleepTimerDone })).toBeVisible();
  await expectSilent(page);
  expect(await speakCount(page)).toBe(1);
  expect((await counter(page)).index).toBe(0);
});
