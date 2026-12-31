import { en, expect, reader, storedDocs, test, uk } from './support/app';
import { OUTLINED_PDF_CHAPTERS, outlinedPdfFixture, PDF_TEXT, pdfFixture, specBook, whitespacePdfFixture } from './support/fixtures';

for (const [language, m] of [['uk', uk], ['en', en]] as const) {
  test.describe(`PDF import feedback (${language})`, () => {
    test.use({ settings: { language } });
    test('valid scan and whitespace PDF give a practical message, different from invalid and protected PDF', async ({ page }) => {
      await page.goto('/');
      const file = page.locator('input[type="file"][accept*=".pdf"]');
      const title = page.getByLabel(m.library.titleLabel);
      const text = page.getByLabel(m.library.textLabel);
      await title.fill('Test draft');
      await text.fill('Keep this existing draft.');
      const cases = [
        [specBook('pdf/synthetic-image-only.pdf'), m.errors.pdf_no_text],
        [whitespacePdfFixture(), m.errors.pdf_no_text],
        [{ name: 'corrupt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Not a PDF') }, m.errors.pdf_invalid],
        [specBook('pdf/synthetic-password.pdf'), m.errors.pdf_password_required]
      ] as const;
      for (const [fixture, message] of cases) {
        await file.setInputFiles(fixture);
        await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible();
        await expect(title).toHaveValue('Test draft');
        await expect(text).toHaveValue('Keep this existing draft.');
        if (fixture.name === 'synthetic-image-only.pdf') {
          await page.waitForTimeout(4200);
          await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible();
        }
      }
      // Feedback is an explanation, not a transient toast. The next valid import clears it.
      await page.waitForTimeout(4200);
      await expect(page.getByRole('status').filter({ hasText: m.errors.pdf_password_required })).toBeVisible();
      await file.setInputFiles(pdfFixture());
      await expect(text).toHaveValue(PDF_TEXT);
      await expect(page.getByText(m.errors.pdf_password_required)).toHaveCount(0);
    });
  });
}

test('a failed scan preserves the previously imported PDF outline when saving the draft', async ({ page }) => {
  await page.goto('/');
  const file = page.locator('input[type="file"][accept*=".pdf"]');
  await file.setInputFiles(outlinedPdfFixture());
  await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(/Chapter Two/);
  await file.setInputFiles(specBook('pdf/synthetic-image-only.pdf'));
  await expect(page.getByRole('status').filter({ hasText: uk.errors.pdf_no_text })).toBeVisible();
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();
  const [doc] = await storedDocs(page);
  expect(doc.chapters?.map(chapter => chapter.title)).toEqual(OUTLINED_PDF_CHAPTERS);
  expect(doc.text.slice(doc.chapters![0].offset)).toMatch(/^Chapter One/);
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await expect(page.getByRole('main', { name: uk.library.mainLabel })).toBeVisible();
  await expect(page.getByText(uk.errors.pdf_no_text)).toHaveCount(0);
});

test('collapsing the editor dismisses a PDF explanation without losing the draft', async ({ page }) => {
  await page.goto('/');
  const title = page.getByLabel(uk.library.titleLabel);
  const text = page.getByLabel(uk.library.textLabel);
  await title.fill('Existing library document');
  await text.fill('Existing text in the library.');
  await page.getByRole('button', { name: uk.library.start }).click();
  await expect(reader(page)).toBeVisible();
  await page.getByRole('button', { name: uk.reader.library, exact: true }).click();
  await page.getByRole('button', { name: uk.library.expandEditor }).click();
  await title.fill('Keep the draft');
  await text.fill('Keep the current draft text.');
  await page.locator('input[type="file"][accept*=".pdf"]').setInputFiles(specBook('pdf/synthetic-image-only.pdf'));
  await expect(page.getByRole('status').filter({ hasText: uk.errors.pdf_no_text })).toBeVisible();
  await page.getByRole('button', { name: uk.library.collapseEditor }).click();
  await expect(page.getByText(uk.errors.pdf_no_text)).toHaveCount(0);
  await page.getByRole('button', { name: uk.library.expandEditor }).click();
  await expect(title).toHaveValue('Keep the draft');
  await expect(text).toHaveValue('Keep the current draft text.');
  await expect(page.getByText(uk.errors.pdf_no_text)).toHaveCount(0);
});
