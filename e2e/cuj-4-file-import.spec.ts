import { titleFromFileName } from '../src/core/parsers/fileName';
import { expect, reader, test, uk } from './support/app';
import {
  BIG_CHAPTER_TITLE,
  bigChapterBookFixture,
  EPUB_FIRST_LINE,
  EPUB_TITLE,
  epubFixture,
  PDF_TEXT,
  PDF_FILE_NAME,
  pdfFixture,
  specBook
} from './support/fixtures';

const cases = [
  { kind: 'epub', file: epubFixture, title: EPUB_TITLE, firstCard: EPUB_FIRST_LINE },
  { kind: 'pdf', file: pdfFixture, title: titleFromFileName(PDF_FILE_NAME), firstCard: PDF_TEXT },
  // 0.23: FictionBook in Windows-1251, and an old .txt in Windows-1251.
  {
    kind: 'fb2',
    file: () => specBook('books/fb2-windows-1251.fb2'),
    title: 'Вечір над річкою',
    firstCard: 'Вечір над річкою'
  },
  {
    kind: 'txt (Windows-1251)',
    file: () => specBook('txt/uk-windows-1251.txt'),
    title: titleFromFileName('uk-windows-1251.txt'),
    firstCard: 'Ранок у Карпатах'
  }
];

for (const c of cases) {
  test(`CUJ-4: import .${c.kind} → right title, right first card`, async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type="file"][accept*=".epub"]').setInputFiles(c.file());

    await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(c.title);
    await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(new RegExp(c.firstCard.slice(0, 20)));
    await page.getByRole('button', { name: uk.library.start }).click();

    await expect(reader(page)).toBeVisible();
    await expect(page.locator('.card-slide[data-index="0"] .card-text')).toContainText(c.firstCard);
  });
}

// 0.29: a big book unzips in the app's own worker; the CSP (worker-src 'self')
// would block fflate's blob: workers. The fixture fails on any violation.
test('CUJ-4: a book with a chapter over 512 kB imports under the CSP', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"][accept*=".epub"]').setInputFiles(bigChapterBookFixture());
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(BIG_CHAPTER_TITLE);
  await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(/^Абзац 1 великої глави/);
});
