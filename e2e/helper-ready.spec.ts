import { expect, startReading, test, uk } from './support/app';

/** Isolated contract for the test helper, not an app/reader behavior claim.
 * Simulate a library that mounts the "add text" action only after a delayed
 * metadata load. The previous isVisible-only helper skipped it forever. */
test('fixture helper waits for a delayed populated library before opening its editor', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'helper contract is browser-independent; app journeys cover all engines');
  test.setTimeout(15_000);
  await page.route('**/__helper-ready', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><main id="library"></main>'
  }));
  await page.goto('/__helper-ready');
  const library = page.locator('#library');
  await expect(library).toBeAttached();
  const reading = startReading(page, 'Synthetic title', 'Synthetic text');
  // Keep the UI genuinely absent while the helper begins, then expose the
  // same accessible controls that the normal library mounts after loading.
  await page.waitForTimeout(200);
  await page.evaluate(({ expand, title, text, start, readerName }) => {
    const main = document.querySelector('#library')!;
    const toggle = document.createElement('button');
    toggle.textContent = expand;
    toggle.addEventListener('click', () => {
      toggle.remove();
      const titleInput = document.createElement('input');
      titleInput.setAttribute('aria-label', title);
      const textInput = document.createElement('textarea');
      textInput.setAttribute('aria-label', text);
      const startButton = document.createElement('button');
      startButton.textContent = start;
      startButton.addEventListener('click', () => {
        const reader = document.createElement('section');
        reader.setAttribute('role', 'region');
        reader.setAttribute('aria-label', readerName);
        reader.textContent = titleInput.value + ': ' + textInput.value;
        main.replaceChildren(reader);
      });
      main.append(titleInput, textInput, startButton);
    });
    main.append(toggle);
  }, {
    expand: uk.library.expandEditor,
    title: uk.library.titleLabel,
    text: uk.library.textLabel,
    start: uk.library.start,
    readerName: uk.reader.mainLabel
  });
  await reading;
  await expect(page.getByRole('region', { name: uk.reader.mainLabel })).toHaveText('Synthetic title: Synthetic text');
});
