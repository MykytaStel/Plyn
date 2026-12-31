import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeHtmlBytes, extractArticleText, extractTitle, handleExtract, isBlockedHostname } from './index';

/**
 * 0.30: the paths of /api/extract the first suites left out. Each answer the
 * reader can get is a calm `code` the client turns into copy; no test touches
 * the network (fetch is stubbed).
 */

const PARA = 'Це довгий абзац статті, який точно має більше ніж сорок символів для імпорту.';

function post(url: string, headers: Record<string, string> = {}): Request {
  return new Request('https://plyn.test/api/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ url })
  });
}

function stubFetch(handler: (url: string) => Response | Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => handler(typeof input === 'string' ? input : input.toString()))
  );
}

const html = (body: string, headers: Record<string, string> = { 'content-type': 'text/html' }) =>
  new Response(`<html><head><title>T</title></head><body>${body}</body></html>`, { status: 200, headers });

async function code(res: Response): Promise<string | undefined> {
  return ((await res.json()) as { code?: string }).code;
}

afterEach(() => vi.unstubAllGlobals());

describe('rate limit', () => {
  it('answers rate_limited when the limiter says no, keyed by the client IP', async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const res = await handleExtract(post('https://example.com/', { 'cf-connecting-ip': '203.0.113.7' }), {
      EXTRACT_RATE_LIMITER: { limit }
    });
    expect(res.status).toBe(429);
    expect(await code(res)).toBe('rate_limited');
    expect(limit).toHaveBeenCalledWith({ key: '203.0.113.7' });
  });

  it('lets the request through when the limiter allows it', async () => {
    stubFetch(() => html(`<article><p>${PARA}</p></article>`));
    const limit = vi.fn(async () => ({ success: true }));
    const res = await handleExtract(post('https://example.com/'), { EXTRACT_RATE_LIMITER: { limit } });
    expect(res.status).toBe(200);
    expect(limit).toHaveBeenCalledWith({ key: 'anonymous' });
  });
});

describe('upstream failures', () => {
  it('a server error upstream is upstream_error with its status', async () => {
    stubFetch(() => new Response('oops', { status: 500 }));
    const res = await handleExtract(post('https://example.com/'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: 'upstream_error', status: 500 });
  });

  it('a timeout is timeout (504)', async () => {
    stubFetch(() => {
      throw Object.assign(new Error('slow'), { name: 'TimeoutError' });
    });
    const res = await handleExtract(post('https://example.com/'));
    expect(res.status).toBe(504);
    expect(await code(res)).toBe('timeout');
  });

  it('any other fetch failure is network_error', async () => {
    stubFetch(() => {
      throw new TypeError('connection reset');
    });
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('network_error');
  });

  it('a redirect to another protocol is unsupported_protocol', async () => {
    stubFetch(() => new Response(null, { status: 302, headers: { location: 'ftp://example.com/file' } }));
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('unsupported_protocol');
  });

  it('a declared size over the cap is refused before reading the body', async () => {
    stubFetch(
      () =>
        new Response('small', {
          status: 200,
          headers: { 'content-type': 'text/html', 'content-length': String(3 * 1024 * 1024) }
        })
    );
    const res = await handleExtract(post('https://example.com/'));
    expect(res.status).toBe(413);
  });

  it('a 401 is login_required with its status', async () => {
    stubFetch(() => new Response('no', { status: 401 }));
    expect(await (await handleExtract(post('https://example.com/'))).json()).toEqual({
      code: 'login_required',
      status: 401
    });
  });
});

describe('pages without an article', () => {
  it('a login form is login_required', async () => {
    stubFetch(() => html('<form><input type="password" name="p"></form>'));
    const res = await handleExtract(post('https://example.com/'));
    expect(res.status).toBe(422);
    expect(await code(res)).toBe('login_required');
  });

  it('"увійдіть, щоб" is login_required too', async () => {
    stubFetch(() => html('<p>Увійдіть, щоб читати</p>'));
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('login_required');
  });

  it('an empty app shell is js_required', async () => {
    stubFetch(() => html('<div id="root"></div>'));
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('js_required');
  });

  it('a page that asks to enable JavaScript is js_required', async () => {
    stubFetch(() => html('<p>Please enable JavaScript.</p>'));
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('js_required');
  });

  it('anything else is no_article', async () => {
    stubFetch(() => html('<p>Hi.</p>'));
    expect(await code(await handleExtract(post('https://example.com/')))).toBe('no_article');
  });
});

describe('long articles', () => {
  it('are cut at a paragraph break and marked truncated', async () => {
    const paragraphs = Array.from({ length: 2000 }, (_, i) => `<p>${PARA} ${i}</p>`).join('');
    stubFetch(() => html(`<article>${paragraphs}</article>`));
    const body = (await (await handleExtract(post('https://example.com/'))).json()) as {
      text: string;
      truncated?: boolean;
    };
    expect(body.truncated).toBe(true);
    expect(body.text.length).toBeLessThanOrEqual(120_000);
    expect(body.text.endsWith(`${PARA} ${body.text.split('\n\n').length - 1}`)).toBe(true);
  });

  it('a short one is returned whole, with the host as the title when the page has none', async () => {
    stubFetch(() => new Response(`<article><p>${PARA}</p></article>`, { status: 200 }));
    const body = (await (await handleExtract(post('https://news.example.org/a'))).json()) as {
      title: string;
      truncated?: boolean;
    };
    expect(body.title).toBe('news.example.org');
    expect(body.truncated).toBeUndefined();
  });
});

describe('helpers', () => {
  it('blocks IPv4-mapped IPv6 in hex form and private IPv6 ranges', () => {
    expect(isBlockedHostname('[::ffff:7f00:1]')).toBe(true);
    expect(isBlockedHostname('[::ffff:c0a8:0101]')).toBe(true);
    expect(isBlockedHostname('[::ffff:0808:0808]')).toBe(false);
    expect(isBlockedHostname('[fd12::1]')).toBe(true);
    expect(isBlockedHostname('[fe80::1]')).toBe(true);
    expect(isBlockedHostname('[2606:4700::1111]')).toBe(false);
    expect(isBlockedHostname('printer.local')).toBe(true);
    expect(isBlockedHostname('')).toBe(true);
    expect(isBlockedHostname('256.1.1.1')).toBe(true);
  });

  it('reads the charset from a <meta http-equiv> tag', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('<meta http-equiv="Content-Type" content="text/html; charset=windows-1251">'),
      0xcf,
      0xf0,
      0xe8,
      0xe2,
      0xb3,
      0xf2
    ]);
    expect(decodeHtmlBytes(bytes, null)).toContain('Привіт');
  });

  it('an unknown charset falls back to UTF-8', () => {
    const bytes = new TextEncoder().encode('Привіт');
    expect(decodeHtmlBytes(bytes, 'text/html; charset=x-no-such')).toBe('Привіт');
  });

  it('prefers og:title in either attribute order, and decodes entities', () => {
    expect(extractTitle('<meta content="A &amp; B" property="og:title"><title>X</title>')).toBe('A & B');
    expect(extractTitle('<title>  Line\n  two &#8212; &#x41;</title>')).toBe('Line two — A');
    expect(extractTitle('<p>none</p>')).toBe('');
  });

  it('uses <main> when there is no article, and plain text when there are no paragraphs', () => {
    const main = `<main>${`<p>${PARA}</p>`.repeat(6)}</main><p>Footer text that is long enough to count here.</p>`;
    expect(extractArticleText(main)).not.toContain('Footer');
    expect(extractArticleText('<div>Just some loose text without any block tags at all.</div>')).toBe(
      'Just some loose text without any block tags at all.'
    );
  });

  it('decodes astral Unicode HTML entities such as emoji', () => {
    expect(extractArticleText(`<article><p>${PARA} &#128512; &#x1F680;</p></article>`)).toBe(
      `${PARA} 😀 🚀`
    );
  });
});

describe('content-type guard', () => {
  it('rejects binary content types such as application/pdf before reading the body', async () => {
    const cancel = vi.fn(async () => {});
    const body = new ReadableStream({
      cancel
    });
    stubFetch(
      () =>
        new Response(body, {
          status: 200,
          headers: { 'content-type': 'application/pdf' }
        })
    );
    const res = await handleExtract(post('https://example.com/doc.pdf'));
    expect(res.status).toBe(422);
    expect(await code(res)).toBe('no_article');
  });
});

const file = new URL('../wrangler.jsonc', import.meta.url);
const config = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(file, 'utf8'));

describe('Worker preview configuration', () => {
  it('keeps production extraction limits unchanged and gives Previews a separate namespace', () => {
    expect(config.error).toBeUndefined();
    const production = config.config.ratelimits;
    const preview = config.config.previews?.ratelimits;
    expect(production).toEqual([
      { name: 'EXTRACT_RATE_LIMITER', namespace_id: '1001', simple: { limit: 20, period: 60 } }
    ]);
    expect(preview).toHaveLength(1);
    expect(preview[0].name).toBe(production[0].name);
    expect(preview[0].simple).toEqual(production[0].simple);
    expect(preview[0].namespace_id).toMatch(/^[1-9]\d*$/);
    expect(preview[0].namespace_id).not.toBe(production[0].namespace_id);
  });

  it('keeps assets at the top level and does not give Preview production routes', () => {
    expect(config.config.assets).toMatchObject({ directory: './dist', binding: 'ASSETS' });
    expect(config.config.previews).toBeDefined();
    expect(config.config.previews.assets).toBeUndefined();
    expect(config.config.previews.routes).toBeUndefined();
  });
});
