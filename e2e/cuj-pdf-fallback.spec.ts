import { en, expect, test, uk } from './support/app';
import { PDF_TEXT, pdfFixture, specBook, whitespacePdfFixture } from './support/fixtures';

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
