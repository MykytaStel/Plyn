import type { ParsedBook } from './bookText';
import { FormatBlocks, MAX_FORMAT_DEPTH, oversizedFormat, readFormatBytes, unsupportedFormat } from './formatText';
import { decodeTextBytes } from './textEncoding';

// Native HTML template contents have no active browsing context. Never use
// DOMParser text/html or mount this fragment: only copy its extracted strings.
const OMIT = new Set(['script','style','template','noscript','iframe','frame','frameset','object','embed','svg','math','canvas','audio','video','source','track','img','picture','form','input','button','textarea','select','option','nav','footer','meta','link','title','base','head']);
const BLOCK = new Set(['p','div','main','article','section','aside','blockquote','pre','li','dt','dd','ul','ol','dl','table','tr','td','th','figure','figcaption','header','address','hr']);

function hidden(el: Element): boolean {
  return el.hasAttribute('hidden') || el.getAttribute('aria-hidden')?.toLowerCase() === 'true' ||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!important\s*)?(?:;|$)/i.test(el.getAttribute('style') ?? '');
}

export function parseHtmlText(raw: string, name: string): ParsedBook {
  const template = document.createElement('template');
  template.innerHTML = raw;
  const root = template.content;
  const title = root.querySelector('title')?.textContent ?? '';
  const author = root.querySelector('meta[name="author" i]')?.getAttribute('content') ?? '';
  const out = new FormatBlocks();
  let buffer = '';
  let visited = 0;
  const flush = (level?: number) => { out.add(buffer, level); buffer = ''; };
  function walk(node: Node, depth: number, insideHeading = false): void {
    if (++visited > 200_000 || depth > MAX_FORMAT_DEPTH) oversizedFormat();
    if (node.nodeType === Node.TEXT_NODE) { buffer += node.textContent ?? ''; return; }
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    const el = node.nodeType === Node.ELEMENT_NODE ? node as Element : null;
    const tag = el?.localName ?? '';
    if (el && (OMIT.has(tag) || hidden(el))) return;
    if (tag === 'br') { buffer += ' '; return; }
    const heading = /^h([1-6])$/.exec(tag);
    const boundary = !insideHeading && (Boolean(heading) || BLOCK.has(tag));
    if (boundary) flush();
    for (const child of node.childNodes) walk(child, depth + 1, insideHeading || Boolean(heading));
    if (boundary) flush(heading ? Number(heading[1]) - 1 : undefined);
  }
  walk(root, 0);
  flush();
  return out.finish(name, title, author);
}

export async function parseHtmlFile(file: File): Promise<ParsedBook & { confident: boolean }> {
  const bytes = await readFormatBytes(file);
  const hasBom = (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) ||
    (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  // The ASCII meta declaration is meaningful before decoding the body.
  // Restrict explicit legacy encodings to the known single-byte set.
  const header = new TextDecoder('windows-1252').decode(bytes.subarray(0, 1024));
  const declared = !hasBom ? /<meta\b[^>]*\bcharset\s*=\s*["']?([a-z0-9_-]+)/i.exec(header)?.[1].toLowerCase() : undefined;
  if (declared) {
    const label = declared === 'utf8' ? 'utf-8' : declared;
    if (!['utf-8','windows-1250','windows-1251','windows-1252','iso-8859-1','koi8-u'].includes(label)) unsupportedFormat();
    let text: string;
    try { text = new TextDecoder(label, { fatal: true }).decode(bytes); }
    catch { return unsupportedFormat(); }
    return { ...parseHtmlText(text, file.name), confident: true };
  }
  const decoded = decodeTextBytes(bytes);
  return { ...parseHtmlText(decoded.text, file.name), confident: decoded.confident };
}
