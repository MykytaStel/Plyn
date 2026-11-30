import { test as base } from '@playwright/test';
import { expect, test } from './support/app';
import { SECURITY_HEADERS } from '../worker/securityHeaders';

/**
 * 0.29 (IMP-02, TESTING.md § L11): the production build is served with the
 * security headers and an enforced CSP. `vite preview` sends the same headers
 * as dist/_headers does on Cloudflare (both come from worker/securityHeaders.ts).
 */

const PATHS = ['/', '/privacy.html', '/manifest.webmanifest', '/sw.js', '/some/deep/link'];

for (const path of PATHS) {
  test(`${path} carries every security header`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    const headers = res.headers();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers[name.toLowerCase()], name).toBe(value);
    }
    expect(headers['content-security-policy-report-only']).toBeUndefined();
  });
}

test('the build writes the same headers for Cloudflare', async ({ request }) => {
  // _headers is read by Workers Static Assets and never served there; vite
  // preview serves it as a plain file, which lets this test read it.
  const file = await (await request.get('/_headers')).text();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    expect(file).toContain(`  ${name}: ${value}`);
  }
});

test('the app starts under the CSP without a violation', async ({ page }) => {
  // The `test` fixture fails on any violation. File imports (pdf.js worker,
  // splitter worker) run under the same check in CUJ-4 and CUJ-14.
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
});

base('the CSP is enforced: inline script does not run', async ({ page }) => {
  await page.goto('/');
  // The DOM event, not console text: Firefox does not report CSP blocks to
  // the page console (0.32).
  const { ran, violations } = await page.evaluate(async () => {
    const w = window as unknown as { __inlineRan?: boolean };
    let count = 0;
    document.addEventListener('securitypolicyviolation', () => (count += 1));
    const script = document.createElement('script');
    script.textContent = 'window.__inlineRan = true';
    document.head.append(script);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { ran: Boolean(w.__inlineRan), violations: count };
  });
  expect(ran).toBe(false);
  expect(violations).toBeGreaterThan(0);
});
