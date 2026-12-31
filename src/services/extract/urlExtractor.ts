import { PlynError } from '../../core/errors';
import { sanitizeArticleAuthor, sanitizePublishedAt } from '../../core/models/articleMetadata';

export interface ExtractedArticle {
  title: string;
  text: string;
  sourceUrl?: string;
  truncated?: boolean;
  author?: string;
  publishedAt?: string;
  pages?: number;
  firstPageDigest?: string;
  continuation?: 'available' | 'complete' | 'partial';
  partialReason?: string;
}

/** Mirrors worker/index.ts (the worker is outside the app's tsconfig). */
import type { ExtractErrorCode } from './extractError';
import { ExtractError } from './extractError';
export type { ExtractErrorCode } from './extractError';

export const EXTRACT_CODES: readonly string[] = [
  'method_not_allowed',
  'invalid_request',
  'invalid_url',
  'unsupported_protocol',
  'blocked_host',
  'too_many_redirects',
  'timeout',
  'response_too_large',
  'rate_limited',
  'login_required',
  'js_required',
  'upstream_error',
  'no_article',
  'network_error'
];

export { ExtractError } from './extractError';

/**
 * Витягує чистий текст статті за URL через наш Cloudflare Worker (/api/extract).
 */
export async function extractArticleFromUrl(
  rawUrl: string,
  expectedDigest?: string
): Promise<ExtractedArticle> {
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new PlynError('url_invalid');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new PlynError('offline');
  }

  let response: Response;
  try {
    response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expectedDigest ? { url, followPages: true, firstPageDigest: expectedDigest } : { url })
    });
  } catch {
    // fetch rejects only when the request never reached our server
    // (no connection, or the app is offline behind the service worker).
    throw new PlynError('offline');
  }

  const payload = (await response.json().catch(() => null)) as
    | (ExtractedArticle & { code?: string; status?: number })
    | null;

  if (!response.ok || !payload || typeof payload.text !== 'string' || !payload.text.trim() || typeof payload.title !== 'string') {
    const code =
      payload?.code && EXTRACT_CODES.includes(payload.code)
        ? (payload.code as ExtractErrorCode)
        : 'unknown';
    throw new ExtractError(code, {
      status: payload?.status ?? response.status
    });
  }

  const { title,text,sourceUrl,truncated,author,publishedAt,pages,firstPageDigest,continuation,partialReason } = payload;
  const cleanAuthor=sanitizeArticleAuthor(author), cleanDate=sanitizePublishedAt(publishedAt);
  return {title,text,...(typeof sourceUrl==='string'?{sourceUrl}:{}),...(truncated===true?{truncated:true}:{}),...(cleanAuthor?{author:cleanAuthor}:{}),...(cleanDate?{publishedAt:cleanDate}:{}),
    ...(typeof firstPageDigest==='string'&&/^[a-f0-9]{64}$/.test(firstPageDigest)?{firstPageDigest}:{}),
    ...(typeof pages==='number'&&Number.isInteger(pages)&&pages>=1&&pages<=3?{pages}:{}),
    ...(continuation==='available'||continuation==='complete'||continuation==='partial'?{continuation}:{}),
    ...(typeof partialReason==='string'&&['unsafe_next','cycle','limit','duplicate','unavailable'].includes(partialReason)?{partialReason}:{})};
}
