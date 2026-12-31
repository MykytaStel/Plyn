import { withSecurityHeaders } from './securityHeaders';
import { ArticleMarkupLimit, scanArticleMarkup } from './articleMarkup';

interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  EXTRACT_RATE_LIMITER?: RateLimitBinding;
}

const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_ARTICLE_CHARS = 120_000;
const MAX_TOTAL_FETCHES = 6;
const MAX_PAGES = 3;
const TOTAL_TIMEOUT_MS = 15_000;


export type ExtractErrorCode =
  | 'method_not_allowed'
  | 'invalid_request'
  | 'invalid_url'
  | 'unsupported_protocol'
  | 'blocked_host'
  | 'too_many_redirects'
  | 'timeout'
  | 'response_too_large'
  | 'rate_limited'
  | 'login_required'
  | 'js_required'
  | 'upstream_error'
  | 'no_article'
  | 'network_error';

function isPrivateIpv4Octets(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/**
 * Checks if a hostname points to localhost, a private/reserved IPv4,
 * a private/reserved IPv6, an IPv4-mapped IPv6, or a numeric/octal/hex IP.
 */
export function isBlockedHostname(rawHostname: string): boolean {
  const host = rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');

  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // Single integer / hex / octal IPv4 forms (e.g. 2130706433, 0x7f000001)
  if (/^(?:0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) {
    return true;
  }

  // Dotted IPv4 (including octal/hex parts)
  const ipv4Parts = host.split('.');
  if (
    ipv4Parts.length === 4 &&
    ipv4Parts.every((p) => /^(?:0x[0-9a-f]+|\d+)$/i.test(p))
  ) {
    const nums = ipv4Parts.map((p) => {
      if (p.startsWith('0x')) return parseInt(p, 16);
      if (p.length > 1 && p.startsWith('0')) return parseInt(p, 8);
      return Number(p);
    });
    if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    return isPrivateIpv4Octets(nums[0], nums[1]);
  }

  // IPv6 checks
  if (host.includes(':')) {
    if (host === '::' || host === '::1') return true;
    // IPv4-mapped IPv6 in dotted form: ::ffff:127.0.0.1
    const mappedDotted = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(
      host
    );
    if (mappedDotted) {
      return isPrivateIpv4Octets(
        Number(mappedDotted[1]),
        Number(mappedDotted[2])
      );
    }
    // IPv4-mapped IPv6 in hex form: ::ffff:7f00:1 or ::ffff:7f00:0001
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const a = (hi >> 8) & 0xff;
      const b = hi & 0xff;
      return isPrivateIpv4Octets(a, b);
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const firstHextet = host.split(':')[0] || '0';
    if (/^(?:fc|fd|fe[89ab]|ff)/i.test(firstHextet)) {
      return true;
    }
  }

  return false;
}

function detectHtmlCharset(
  contentType: string | null,
  bytes: Uint8Array
): string {
  if (contentType) {
    const headerMatch = /charset\s*=\s*["']?([a-zA-Z0-9._-]+)/i.exec(
      contentType
    );
    if (headerMatch?.[1]) return headerMatch[1].toLowerCase();
  }

  // Inspect first 4 KB as ASCII for <meta charset="..."> or http-equiv Content-Type
  const headSlice = bytes.subarray(0, Math.min(bytes.length, 4096));
  const asciiHead = new TextDecoder('latin1').decode(headSlice);

  const metaCharset =
    /<meta[^>]+charset\s*=\s*["']?\s*([a-zA-Z0-9._-]+)/i.exec(asciiHead) ||
    /<meta[^>]+content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)/i.exec(
      asciiHead
    );
  if (metaCharset?.[1]) return metaCharset[1].toLowerCase();

  return 'utf-8';
}

export function decodeHtmlBytes(
  bytes: Uint8Array,
  contentType: string | null
): string {
  const rawCharset = detectHtmlCharset(contentType, bytes);
  const normalized = rawCharset === 'cp1251' ? 'windows-1251' : rawCharset;

  try {
    return new TextDecoder(normalized).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

function safeFromCodePoint(cp: number, fallback: string): string {
  return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff
    ? String.fromCodePoint(cp)
    : fallback;
}

function decodeHtmlEntities(str: string): string {
  if(!str.includes("&"))return str;
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (match, code) => safeFromCodePoint(Number(code), match))
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) =>
      safeFromCodePoint(parseInt(hex, 16), match)
    );
}

export function extractTitle(html: string): string {
  return scanArticleMarkup(html,decodeHtmlEntities).title??'';
}

export function extractArticleText(html: string): string {
  return scanArticleMarkup(html, decodeHtmlEntities).text;
}

function detectFailureReason(html: string): 'login_required' | 'js_required' | 'no_article' {
  const lower = html.toLowerCase();

  if (
    /<input[^>]+type=["']password["']/i.test(html) ||
    /(?:sign in to continue|log in to continue|subscribe to read|увійдіть,? щоб|авторизуйтесь,? щоб)/i.test(
      html
    )
  ) {
    return 'login_required';
  }

  if (
    /<noscript[^>]*>[^<]*(?:javascript|js)[^<]*<\/noscript>/i.test(lower) ||
    /<div[^>]+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i.test(html) ||
    /enable javascript/i.test(lower)
  ) {
    return 'js_required';
  }

  return 'no_article';
}

function trimArticleText(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_ARTICLE_CHARS) {
    return { text, truncated: false };
  }
  const slice = text.slice(0, MAX_ARTICLE_CHARS);
  const minCut = MAX_ARTICLE_CHARS * 0.8;
  const paragraphBreak = slice.lastIndexOf('\n\n');
  const wordBreak = slice.lastIndexOf(' ');
  const cut =
    paragraphBreak > minCut ? paragraphBreak : wordBreak > minCut ? wordBreak : slice.length;
  const clean = slice.slice(0, cut);
  return { text: clean.trim(), truncated: true };
}

async function readBodyWithLimit(
  response: Pick<Response,'body'|'headers'|'arrayBuffer'>,
  maxBytes: number,
  signal: AbortSignal
): Promise<{ bytes: Uint8Array; exceeded: boolean }> {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    void response.body?.cancel().catch(() => {});
    return { bytes: new Uint8Array(0), exceeded: true };
  }

  if (!response.body) {
    const buf = new Uint8Array(await abortable(response.arrayBuffer(), signal));
    return { bytes: buf, exceeded: buf.byteLength > maxBytes };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await abortable(reader.read(), signal);
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        return { bytes: new Uint8Array(0), exceeded: true };
      }
      chunks.push(value);
    }
  } catch(err) {
    void reader.cancel().catch(() => {});
    throw err;
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes: out, exceeded: false };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function errorResponse(
  code: ExtractErrorCode,
  status: number,
  extra: Record<string, unknown> = {}
): Response {
  return jsonResponse({ code, ...extra }, status);
}

class ExtractFailure extends Error {
  constructor(readonly code: ExtractErrorCode, readonly status: number, readonly extra: Record<string,unknown> = {}) { super(code); }
}
function fail(code: ExtractErrorCode, status: number, extra: Record<string,unknown> = {}): never {
  throw new ExtractFailure(code,status,extra);
}
function classifyFailure(err: unknown): ExtractFailure {
  if(err instanceof ExtractFailure)return err;
  if(err instanceof ArticleMarkupLimit)return new ExtractFailure('response_too_large',413);
  if(err instanceof Error&&(err.name==='TimeoutError'||err.name==='AbortError'))return new ExtractFailure('timeout',504);
  return new ExtractFailure('network_error',502);
}

/** Fetch timeout also covers body streaming (even a stubborn stream). */
async function abortable<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  if(signal.aborted){void pending.catch(()=>{});throw signal.reason}
  let listener: (()=>void)|undefined;
  const stopped = new Promise<never>((_,reject)=>{
    listener=()=>reject(signal.reason);
    signal.addEventListener('abort',listener,{once:true});
  });
  try { return await Promise.race([pending,stopped]); }
  finally { if(listener)signal.removeEventListener('abort',listener); }
}
interface Budget { deadline:number; fetches:number; bytes:number; visited:Set<string> }
function remaining(b:Budget): number {
  const ms=b.deadline-performance.now();
  if(ms<=0)fail('timeout',504);
  return Math.max(1,Math.floor(ms));
}
function checkedUrl(value:string,base?:URL):URL {
  let url:URL;
  try {url=new URL(value,base)} catch {return fail('invalid_url',base?502:400)}
  if(url.protocol!=='http:'&&url.protocol!=='https:')fail('unsupported_protocol',400);
  if(url.username||url.password)fail('invalid_url',400);
  if(isBlockedHostname(url.hostname))fail('blocked_host',400);
  url.hash='';
  return url;
}

async function fetchPage(start:URL,b:Budget,origin?:string) {
  let currentUrl=start;
  for(let hop=0;hop<=MAX_REDIRECTS;hop++){
    if(origin!==undefined&&currentUrl.origin!==origin)fail('blocked_host',400);
    if(b.visited.has(currentUrl.href))fail('too_many_redirects',502);
    if(b.fetches>=MAX_TOTAL_FETCHES)fail('too_many_redirects',502);
    const signal=AbortSignal.timeout(Math.min(FETCH_TIMEOUT_MS,remaining(b)));
    b.visited.add(currentUrl.href);
    b.fetches++;
    const response=await abortable(fetch(currentUrl.href,{
      headers:{'User-Agent':'Mozilla/5.0 (compatible; PlynReader/1.0; +https://plyn.app)',Accept:'text/html,application/xhtml+xml'},
      redirect:'manual',signal
    }),signal);
    if(response.status>=300&&response.status<400&&response.headers.has('location')){
      void response.body?.cancel().catch(()=>{});
      if(hop===MAX_REDIRECTS)fail('too_many_redirects',502);
      currentUrl=checkedUrl(response.headers.get('location')??'',currentUrl);
      continue;
    }
    if(response.status===401||response.status===403){
      void response.body?.cancel().catch(()=>{});
      fail('login_required',422,{status:response.status});
    }
    if(!response.ok){
      void response.body?.cancel().catch(()=>{});
      fail('upstream_error',502,{status:response.status});
    }
    const contentType=response.headers.get('content-type');
    const mediaType=contentType?.split(';')[0].trim().toLowerCase();
    if(mediaType&&!['text/html','application/xhtml+xml','text/plain'].includes(mediaType)){
      void response.body?.cancel().catch(()=>{});
      fail('no_article',422);
    }
    const {bytes,exceeded}=await readBodyWithLimit(response,MAX_RESPONSE_BYTES-b.bytes,signal);
    if(exceeded)fail('response_too_large',413);
    b.bytes+=bytes.byteLength;
    remaining(b);
    const html=decodeHtmlBytes(bytes,contentType);
    const failure=detectFailureReason(html);
    // A strong login/subscription marker is a hold even in an article-shaped
    // wall. Never append its text or follow a link through that wall.
    if(failure==='login_required')fail(failure,422);
    const markup=scanArticleMarkup(html,decodeHtmlEntities);
    if(markup.text.length<40)fail(failure,422);
    remaining(b);
    return {...markup,title:markup.title||currentUrl.hostname,url:currentUrl};
  }
  return fail('too_many_redirects',502);
}
type Next = {kind:'none'} | {kind:'unsafe'} | {kind:'valid';url:URL};
function nextPage(page:Awaited<ReturnType<typeof fetchPage>>,origin:string):Next {
  if(page.ambiguousNext)return {kind:'unsafe'};
  if(!page.nextHrefs.length)return {kind:'none'};
  try {
    const links=new Set(page.nextHrefs.map(href=>checkedUrl(href,page.url).href));
    if(links.size!==1)return {kind:'unsafe'};
    const url=new URL([...links][0]);
    return url.origin===origin?{kind:'valid',url}:{kind:'unsafe'};
  } catch {return {kind:'unsafe'}}
}

/** Longest exact suffix/prefix overlap, linear in paragraph count.
 * Intentional repeats elsewhere in the article must be kept. */
function overlappingBlocks(previous:string[],next:string[]):number {
  const prefix=new Uint32Array(next.length);
  for(let i=1,k=0;i<next.length;i++){
    while(k&&next[i]!==next[k])k=prefix[k-1];
    if(next[i]===next[k])k++;
    prefix[i]=k;
  }
  let matched=0;
  for(const block of previous){
    while(matched&&(matched===next.length||block!==next[matched]))matched=prefix[matched-1];
    if(block===next[matched])matched++;
  }
  return matched;
}
export async function handleExtract(request: Request, env?:Partial<Env>):Promise<Response>{
  if(request.method!=='POST')return errorResponse('method_not_allowed',405);
  const budget:Budget={deadline:performance.now()+TOTAL_TIMEOUT_MS,fetches:0,bytes:0,visited:new Set()};
  const clientKey=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')||'anonymous';
  async function chargePage(){
    if(env?.EXTRACT_RATE_LIMITER){
      const {success}=await abortable(env.EXTRACT_RATE_LIMITER.limit({key:clientKey}),AbortSignal.timeout(remaining(budget)));
      if(!success)fail('rate_limited',429);
    }
  }
  try {
    await chargePage();
    let rawUrl:string,followPages:boolean,expectedDigest:string|undefined;
    try{
      const body=await readBodyWithLimit(request,8192,AbortSignal.timeout(remaining(budget)));
      if(body.exceeded)fail('invalid_request',400);
      const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body.bytes)) as {url?:string;followPages?:boolean;firstPageDigest?:string};
      rawUrl=(data.url||'').trim();
      if(data.followPages!==undefined&&typeof data.followPages!=='boolean')fail('invalid_request',400);
      followPages=data.followPages===true;
      expectedDigest=data.firstPageDigest;
      if(followPages&&(typeof expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(expectedDigest)))fail('invalid_request',400);
    }catch {return errorResponse('invalid_request',400)}
    const start=checkedUrl(rawUrl);
    // A new ordinary import can follow checked redirects. A continuation
    // reread is already consent-bound to the previously returned final origin.
    const first=await fetchPage(start,budget,followPages?start.origin:undefined);
    const origin=first.url.origin;
    // Opaque public-source identity. The reader returns only this public digest
    // to bind explicit consent before fetching any next page. Never persist it.
    const snapshot=new TextEncoder().encode(JSON.stringify([first.url.href,first.title,first.text,first.author??'',first.publishedAt??'',first.nextHrefs,first.ambiguousNext,first.scanTruncated]));
    const hash=await abortable(crypto.subtle.digest('SHA-256',snapshot),AbortSignal.timeout(remaining(budget)));
    const firstPageDigest=Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
    let page=first, pages=1;
    let text=first.text;
    let continuation:'available'|'complete'|'partial'|undefined;
    let partialReason:'unsafe_next'|'cycle'|'limit'|'duplicate'|'unavailable'|undefined;
    // Only exact page repetitions or contiguous boundary overlap are removed.
    // Repeated prose elsewhere is not a duplicate just because it is identical.
    const earlierBlocks=first.text.split('\n\n');
    const pageTexts=new Set([first.text]);
    while(true){
      if(followPages&&expectedDigest!==firstPageDigest){continuation='partial';partialReason='unavailable';break}
      const next=nextPage(page,origin);
      if(next.kind==='none'){if(pages>1)continuation='complete';else if(followPages){continuation='partial';partialReason='unavailable'}break}
      if(next.kind==='unsafe'){continuation='partial';partialReason='unsafe_next';break}
      if(budget.visited.has(next.url.href)){continuation='partial';partialReason='cycle';break}
      if(page.scanTruncated||pages>=MAX_PAGES||budget.fetches>=MAX_TOTAL_FETCHES||budget.bytes>=MAX_RESPONSE_BYTES||text.length>=MAX_ARTICLE_CHARS||performance.now()>=budget.deadline){
        continuation='partial';partialReason='limit';break;
      }
      if(!followPages){continuation='available';break}
      try {
        await chargePage();
        const candidate=await fetchPage(next.url,budget,origin);
        if(pageTexts.has(candidate.text)){continuation='partial';partialReason='duplicate';break}
        const candidateBlocks=candidate.text.split('\n\n');
        const newBlocks=candidateBlocks.slice(overlappingBlocks(earlierBlocks,candidateBlocks));
        if(!newBlocks.length){continuation='partial';partialReason='duplicate';break}
        text+='\n\n'+newBlocks.join('\n\n');
        earlierBlocks.push(...newBlocks);pageTexts.add(candidate.text);
        page=candidate;pages++;
      } catch(err) {
        const failure=classifyFailure(err);
        continuation='partial';
        partialReason=['response_too_large','timeout','too_many_redirects'].includes(failure.code)?'limit':'unavailable';
        break;
      }
    }
    const trimmed=trimArticleText(text);
    if(first.scanTruncated||page.scanTruncated)trimmed.truncated=true;
    if(trimmed.truncated&&continuation){continuation='partial';partialReason='limit'}
    return jsonResponse({title:first.title,text:trimmed.text,sourceUrl:first.url.href,pages,firstPageDigest,
      ...(first.author?{author:first.author}:{}),...(first.publishedAt?{publishedAt:first.publishedAt}:{}),
      ...(trimmed.truncated?{truncated:true}:{}),...(continuation?{continuation}:{}),...(partialReason?{partialReason}:{})});
  } catch(err){
    const failure=classifyFailure(err);
    return errorResponse(failure.code,failure.status,failure.extra);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/extract') {
      return withSecurityHeaders(await handleExtract(request, env));
    }
    // Static assets get their headers from dist/_headers (vite.config.ts).
    return env.ASSETS.fetch(request);
  }
};
