import { describe, expect, it } from 'vitest';
import worker from './index';
import {
  API_SECURITY_HEADERS,
  CONTENT_SECURITY_POLICY,
  CSP_DIRECTIVES,
  PERMISSIONS_POLICY,
  SECURITY_HEADERS,
  renderHeadersFile
} from './securityHeaders';

const directive = (name: string) => CSP_DIRECTIVES.find(([n]) => n === name)?.[1];

describe('Content Security Policy (IMP-02)', () => {
  it('allows no inline script, inline style or eval', () => {
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-inline|unsafe-eval|unsafe-hashes|\*/);
  });

  it('loads scripts and styles only from the app itself', () => {
    expect(directive('script-src')).toBe("'self'");
    expect(directive('style-src')).toBe("'self'");
    expect(directive('connect-src')).toBe("'self'");
  });

  it('cannot be framed, embed plugins or change its base URL', () => {
    expect(directive('frame-ancestors')).toBe("'none'");
    expect(directive('object-src')).toBe("'none'");
    expect(directive('base-uri')).toBe("'none'");
  });

  it('names each directive once', () => {
    const names = CSP_DIRECTIVES.map(([n]) => n);
    expect(new Set(names).size).toBe(names.length);
  });

  it('is enforced, never report-only', () => {
    expect(Object.keys(SECURITY_HEADERS)).toContain('Content-Security-Policy');
    expect(Object.keys(SECURITY_HEADERS)).not.toContain('Content-Security-Policy-Report-Only');
  });
});

describe('Permissions-Policy', () => {
  it('denies hardware Plyn never uses', () => {
    for (const feature of ['camera', 'microphone', 'geolocation']) {
      expect(PERMISSIONS_POLICY).toContain(`${feature}=()`);
    }
  });

  it('keeps the features Plyn uses (Wake Lock, Web Share, autoplay)', () => {
    expect(PERMISSIONS_POLICY).not.toMatch(/screen-wake-lock|web-share|autoplay/);
  });
});

describe('_headers file', () => {
  it('applies every header to every path', () => {
    const file = renderHeadersFile();
    const lines = file.split('\n');
    expect(lines).toContain('/*');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(lines).toContain(`  ${name}: ${value}`);
    }
  });
});

describe('Worker responses', () => {
  const env = {
    ASSETS: { fetch: async () => new Response('asset', { headers: { 'Content-Type': 'text/html' } }) }
  };

  it('/api/extract carries the API headers', async () => {
    const res = await worker.fetch(new Request('https://plyn.test/api/extract'), env);
    expect(res.status).toBe(405);
    for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
      expect(res.headers.get(name)).toBe(value);
    }
    expect(res.headers.get('Content-Type')).toMatch(/application\/json/);
  });

  it('assets pass through as Cloudflare served them (their headers come from _headers)', async () => {
    const res = await worker.fetch(new Request('https://plyn.test/'), env);
    expect(await res.text()).toBe('asset');
  });
});
