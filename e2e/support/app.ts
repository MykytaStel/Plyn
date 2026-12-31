import { test as base, expect, type Page } from '@playwright/test';
import { en } from '../../src/i18n/locales/en';
import { uk } from '../../src/i18n/locales/uk';

export { en, uk, expect };

export interface StoredDoc {
  id: string;
  title: string;
  text: string;
  charOffset: number;
  bookmarkOffsets: number[];
  author?: string;
  publishedAt?: string;
  chapters?: Array<{ title: string; offset: number; level: number }>;
}

interface Options {
  /** Show the first-run onboarding (only CUJ-1 wants it). */
  onboarding: boolean;
  /** Partial `plyn_settings_v1` written before the app starts. */
  settings: Record<string, unknown> | null;
}

/** Console text of a blocked load, in Chromium, WebKit and Firefox wording. */
export const CSP_MESSAGE = /Content Security Policy|Refused to (load|execute|apply|connect|evaluate|frame|create)/i;

/**
 * Every test gets a fresh browser context (clean IndexedDB and localStorage).
 * Nothing leaves localhost: any other host is aborted, and `/api/extract`
 * must be mocked by the test that needs it (TESTING.md rule 2).
 *
 * 0.29: every journey runs under the production CSP (`vite preview` sends it)
 * and fails on any violation, unless the test bypasses CSP on purpose.
 */
export const test = base.extend<Options>({
  onboarding: [false, { option: true }],
  settings: [null, { option: true }],
  page: async ({ page, onboarding, settings, bypassCSP }, provide) => {
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (CSP_MESSAGE.test(msg.text())) cspViolations.push(msg.text());
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        console.error(
          `Content Security Policy violation: ${e.effectiveDirective} blocked ${e.blockedURI || 'inline'}`
        );
      });
    });
    await page.context().route(
      (url) => url.hostname !== 'localhost' && url.protocol !== 'data:' && url.protocol !== 'blob:',
      (route) => route.abort()
    );
    await page.route('**/api/extract', (route) =>
      route.fulfill({ status: 500, json: { code: 'network_error' } })
    );
    await page.addInitScript(
      ({ skipOnboarding, settingsJson }) => {
        // Only on the very first load of this context, so reloads keep what the test did.
        if (sessionStorage.getItem('e2e_seeded')) return;
        sessionStorage.setItem('e2e_seeded', '1');
        if (skipOnboarding) localStorage.setItem('plyn_onboarding_done_v1', '1');
        if (settingsJson) localStorage.setItem('plyn_settings_v1', settingsJson);
      },
      { skipOnboarding: !onboarding, settingsJson: settings ? JSON.stringify(settings) : null }
    );
    await provide(page);
    if (!bypassCSP) expect(cspViolations, 'no CSP violations on this journey').toEqual([]);
  }
});

/** Paste a text into the library editor and start reading. */
export async function startReading(page: Page, title: string, text: string): Promise<void> {
  const editorToggle = page.getByRole('button', { name: uk.library.expandEditor });
  const titleField = page.getByLabel(uk.library.titleLabel);
  // The returning library loads IndexedDB metadata asynchronously. Wait for
  // either the empty-library editor or the populated-library expand action.
  await expect(titleField.or(editorToggle).first()).toBeVisible();
  if (await editorToggle.isVisible()) await editorToggle.click();
  await titleField.fill(title);
  await page.getByLabel(uk.library.textLabel).fill(text);
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();
}

export function reader(page: Page) {
  return page.getByRole('region', { name: uk.reader.mainLabel });
}

/** The "3 / 12" counter in the reader header. */
export async function counter(page: Page): Promise<{ index: number; total: number }> {
  const button = page.locator('.counter-btn');
  await expect(button).toHaveText(/\d+ \/ \d+/);
  const [current, total] = ((await button.textContent()) ?? '').match(/\d+/g)!.map(Number);
  return { index: current - 1, total };
}

export async function expectCard(page: Page, index: number): Promise<void> {
  await expect(page.locator('.counter-btn')).toHaveText(new RegExp(`^${index + 1} / \\d+`));
}

/** Text of the card that is on screen now. */
export async function visibleCardText(page: Page): Promise<string> {
  const { index } = await counter(page);
  return (await page.locator(`.card-slide[data-index="${index}"] .card-text`).innerText()).trim();
}

/** Next card with the keyboard (works on every project, also the phone). */
export async function nextCard(page: Page, key = 'ArrowDown'): Promise<void> {
  const { index } = await counter(page);
  await page.keyboard.press(key);
  await expectCard(page, index + 1);
}

/**
 * Reads documents straight from IndexedDB, the source of truth for progress.
 * Since 0.25 the text lives in its own `texts` table; it is joined back here.
 */
export async function storedDocs(page: Page): Promise<StoredDoc[]> {
  return page.evaluate(
    () =>
      new Promise<StoredDoc[]>((resolve, reject) => {
        const open = indexedDB.open('plyn_library_v2');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const hasTexts = db.objectStoreNames.contains('texts');
          const tx = db.transaction(hasTexts ? ['documents', 'texts'] : ['documents'], 'readonly');
          const docs = tx.objectStore('documents').getAll();
          const texts = hasTexts ? tx.objectStore('texts').getAll() : null;
          tx.oncomplete = () => {
            db.close();
            const byId = new Map(
              ((texts?.result ?? []) as Array<{ id: string; text: string }>).map((t) => [t.id, t.text])
            );
            resolve(
              (docs.result as StoredDoc[]).map((d) => ({ ...d, text: byId.get(d.id) ?? d.text }))
            );
          };
          tx.onerror = () => reject(tx.error);
        };
      })
  );
}

/** Waits until the debounced progress write has reached IndexedDB. */
export async function expectStoredOffset(page: Page, title: string, offset: number): Promise<void> {
  await expect
    .poll(async () => (await storedDocs(page)).find((d) => d.title === title)?.charOffset)
    .toBe(offset);
}

/** The `startOffset` of the card on screen, as the splitter computed it. */
export async function visibleCardOffset(page: Page, title: string): Promise<number> {
  const text = await visibleCardText(page);
  const doc = (await storedDocs(page)).find((d) => d.title === title)!;
  // Card text is an exact slice of the normalized document text (invariant 1).
  const start = doc.text.indexOf(text);
  expect(start, 'card text is a slice of the stored text').toBeGreaterThanOrEqual(0);
  return start;
}

/** Reader settings: a header button on desktop, behind "⋯" on the phone toolbar. */
export async function openReaderSettings(page: Page): Promise<void> {
  const direct = page.getByRole('button', { name: uk.reader.settings, exact: true });
  if (await direct.isVisible()) {
    await direct.click();
  } else {
    await page.getByRole('button', { name: uk.reader.tools.more }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: uk.reader.tools.settings, exact: true })
      .click();
  }
  await expect(page.getByRole('dialog', { name: uk.settings.title })).toBeVisible();
}

export type SettingsSectionId = keyof typeof uk.settings.sections;

/** The Settings button of the library header. */
export async function openLibrarySettingsSheet(page: Page): Promise<void> {
  const library = page.getByRole('main', { name: uk.library.mainLabel });
  await library.getByRole('button', { name: uk.reader.settings, exact: true }).click();
  await expect(page.getByRole('dialog', { name: uk.settings.title })).toBeVisible();
}

/**
 * From the first screen of Settings into one section (0.27). A row's accessible
 * name starts with the section title; the dialog is then named after it.
 * `dict` lets a test that runs in English pass `en`.
 */
export async function openSettingsSection(
  page: Page,
  section: SettingsSectionId,
  dict: typeof uk | typeof en = uk
): Promise<void> {
  const title = dict.settings.sections[section];
  await page
    .getByRole('dialog', { name: dict.settings.title })
    .getByRole('button', { name: new RegExp(`^${title}`) })
    .click();
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
}

/**
 * Saves a file the way this device does (`services/files/saveFile`): a download
 * on a desktop, the share sheet on a touch device that has one (stubbed, so the
 * test reads the file it was given). Returns the file's name and text.
 */
export async function savedFile(
  page: Page,
  save: () => Promise<void>
): Promise<{ name: string; text: string }> {
  const shares = await page.evaluate(
    () => matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function'
  );
  if (!shares) {
    const [download] = await Promise.all([page.waitForEvent('download'), save()]);
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
    return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
  }
  await page.evaluate(() => {
    const w = window as unknown as { __sharedFile?: Promise<{ name: string; text: string }> };
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: { files: File[] }) => {
        const file = data.files[0];
        w.__sharedFile = file.text().then((text) => ({ name: file.name, text }));
        return Promise.resolve();
      }
    });
  });
  await save();
  await page.waitForFunction(() => Boolean((window as unknown as { __sharedFile?: unknown }).__sharedFile));
  return page.evaluate(
    () => (window as unknown as { __sharedFile: Promise<{ name: string; text: string }> }).__sharedFile
  );
}

/**
 * 0.35: the reader leaves a text and comes back `hours` later. The app only
 * learns about time through the document's `updatedAt` and `Date.now()`, so
 * the stored `updatedAt` and `lastReadAt` (and the progress journal's `at`, the time of the
 * last move, if a place is still journaled) is moved back by `hours`, then the app starts again
 * (a reload, as after a night) and the text is opened from the library.
 * A faked page clock is avoided on purpose: `clock.install()` also fakes
 * requestAnimationFrame (the scroll to the saved card then races the real
 * IntersectionObserver), and `clock.setFixedTime()` freezes `Date.now()`,
 * which the reader uses to tell keys from scrolling.
 */
export async function leaveAndComeBack(page: Page, title: string, hours: number): Promise<void> {
  const offset = await visibleCardOffset(page, title);
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
  // Leaving writes the place; age it only after that write has landed.
  await expectStoredOffset(page, title, offset);
  const doc = (await storedDocs(page)).find((d) => d.title === title);
  if (!doc) throw new Error(`no stored document "${title}"`);
  await page.evaluate(
    ({ id, ms }) =>
      new Promise<void>((resolve, reject) => {
        const key = 'plyn_progress_journal_v1';
        const journal = localStorage.getItem(key);
        if (journal) {
          const entry = JSON.parse(journal) as { at: number };
          localStorage.setItem(key, JSON.stringify({ ...entry, at: entry.at - ms }));
        }
        const open = indexedDB.open('plyn_library_v2');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('documents', 'readwrite');
          const store = tx.objectStore('documents');
          const get = store.get(id);
          get.onsuccess = () => {
            const doc = get.result;
            store.put({
              ...doc,
              updatedAt: doc.updatedAt - ms,
              // Since 0.35.1 the pause is counted from lastReadAt.
              ...(typeof doc.lastReadAt === 'number' ? { lastReadAt: doc.lastReadAt - ms } : {})
            });
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { id: doc.id, ms: hours * 60 * 60 * 1000 }
  );
  await page.reload();
  const library = page.getByRole('main', { name: uk.library.mainLabel });
  await expect(library).toBeVisible();
  await library.getByRole('button', { name: new RegExp(title) }).first().click();
  await expect(reader(page)).toBeVisible();
}
