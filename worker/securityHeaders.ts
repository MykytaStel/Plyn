/**
 * Security headers (0.29, IMP-02): one source for every place Plyn is served.
 *
 * - Static assets on Cloudflare: `dist/_headers`, written at build time by the
 *   plugin in `vite.config.ts` (Workers Static Assets read that file).
 * - `vite preview` (E2E, Lighthouse): the same headers through `preview.headers`.
 * - Worker responses (`/api/extract`): `withSecurityHeaders` in `worker/index.ts`.
 *
 * The policy is enforced, not report-only. Nothing in it allows inline script,
 * inline `<style>` or eval: React sets `style` through the CSSOM, which CSP does
 * not restrict, and pdf.js 6 no longer evaluates code.
 */

/** Directives of the app's Content Security Policy, in the order they are sent. */
export const CSP_DIRECTIVES: ReadonlyArray<readonly [string, string]> = [
  ['default-src', "'self'"],
  ['script-src', "'self'"],
  ['style-src', "'self'"],
  // Vite inlines small SVGs as data: URIs; saved files use blob: links.
  ['img-src', "'self' data: blob:"],
  // Small font subsets are inlined by Vite as data: URIs.
  ['font-src', "'self' data:"],
  // URL import posts to /api/extract on the same origin; nothing else is fetched.
  ['connect-src', "'self'"],
  // The splitter and pdf.js workers, and the service worker.
  ['worker-src', "'self'"],
  ['manifest-src', "'self'"],
  ['media-src', "'self' blob:"],
  ['object-src', "'none'"],
  ['base-uri', "'none'"],
  ['form-action', "'self'"],
  ['frame-ancestors', "'none'"]
];

export const CONTENT_SECURITY_POLICY = CSP_DIRECTIVES.map(([name, value]) => `${name} ${value}`).join(
  '; '
);

/**
 * Features Plyn never uses. Only names every engine recognises: an unknown
 * one makes Chrome log an error on every page load. Wake Lock, Web Share and
 * audio stay allowed (their default is 'self').
 */
const DENIED_FEATURES = [
  'accelerometer',
  'camera',
  'geolocation',
  'gyroscope',
  'magnetometer',
  'microphone',
  'payment',
  'usb'
];

export const PERMISSIONS_POLICY = DENIED_FEATURES.map((feature) => `${feature}=()`).join(', ');

/** Headers for every static response (the app, its assets, the privacy page, the service worker). */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': PERMISSIONS_POLICY,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000'
};

/** API responses are JSON, never a document: they may load nothing at all. */
export const API_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  ...SECURITY_HEADERS,
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"
};

/** The `_headers` file for Workers Static Assets: one rule for every path. */
export function renderHeadersFile(headers: Readonly<Record<string, string>> = SECURITY_HEADERS): string {
  const lines = Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`);
  return ['# Written by the build (worker/securityHeaders.ts). Do not edit.', '/*', ...lines, ''].join(
    '\n'
  );
}

/** A copy of `response` with the given headers set (existing ones are replaced). */
export function withSecurityHeaders(
  response: Response,
  headers: Readonly<Record<string, string>> = API_SECURITY_HEADERS
): Response {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(headers)) out.headers.set(name, value);
  return out;
}
