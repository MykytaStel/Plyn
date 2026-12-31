import { FormatBlocks, oversizedFormat, readFormatBytes } from './formatText';
import { decodeTextBytes } from './textEncoding';
import type { ParsedBook } from './bookText';

/** A bounded, forward-only plain-text inline reader. Common link/emphasis
 * forms are stripped; unsupported Markdown syntax remains readable text,
 * never HTML. Do not run whole-document backtracking expressions. */
function inline(line: string): string {
  let out = '';
  for (let i = 0; i < line.length;) {
    const c = line[i];
    if (c === '\\' && i + 1 < line.length && /[\\`*_{}[\]()#+.!-]/.test(line[i + 1])) {
      out += line[i + 1]; i += 2; continue;
    }
    const image = c === '!' && line[i + 1] === '[';
    if (c === '[' || image) {
      const begin = i + (image ? 2 : 1), end = line.indexOf(']', begin);
      if (end < 0) { out += line.slice(i); break; }
      if (line[end + 1] === '(') {
        const stop = line.indexOf(')', end + 2);
        if (stop < 0) { out += line.slice(i); break; }
        if (!image) out += line.slice(begin, end);
        i = stop + 1; continue;
      }
      out += line.slice(i, end + 1); i = end + 1; continue;
    }
    if (c === '*' || c === '_' || c === '`') {
      const count = line[i + 1] === c && c !== '`' ? 2 : 1;
      if (c === '_' && /[\p{L}\p{N}]/u.test(line[i - 1] ?? '')) { out += c; i++; continue; }
      const marker = c.repeat(count), end = line.indexOf(marker, i + count);
      if (end < 0) { out += line.slice(i); break; }
      out += line.slice(i + count, end); i = end + count; continue;
    }
    out += c; i++;
  }
  return out;
}

/** Plain reading text from common Markdown, not a Markdown-to-HTML renderer.
 * Fenced code is literal text, not a source of section headings. */
export function parseMarkdownText(raw: string, name: string): ParsedBook {
  const out = new FormatBlocks();
  let fence: string | null = null;
  let paragraph: string[] = [];
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const flush = () => {
    if (paragraph.length) out.add(paragraph.join(' '));
    paragraph = [];
  };
  const heading = (rawTitle: string, level: number) => {
    flush();
    out.add(inline(rawTitle), level);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 32_768) oversizedFormat();
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) {
        fence = null;
      } else out.add(line);
      continue;
    }
    if (f) {
      flush();
      fence = f[1];
      continue;
    }
    const atx = /^ {0,3}(#{1,6})(?:\s+|$)(.*?)\s*$/.exec(line);
    if (atx) {
      heading(atx[2].replace(/\s+#+$/, ''), atx[1].length - 1);
      continue;
    }
    if (!paragraph.length && line.trim() && /^ {0,3}(?:=+|-+)\s*$/.test(lines[i + 1] ?? '')) {
      heading(line, lines[++i].trim().startsWith('=') ? 0 : 1);
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    // Read common formatting without rendering markup or quadratic rescans.
    if (/^ {0,3}(?:[-*+]|\d+\.)\s+/.test(line)) {
      flush();
      out.add(inline(line.replace(/^ {0,3}(?:[-*+] |\d+\. )/,"• ")));
    } else paragraph.push(inline(line.replace(/^>\s?/, "")));
  }
  flush();
  return out.finish(name);
}

export async function parseMarkdownFile(file: File): Promise<ParsedBook & { confident: boolean }> {
  const decoded = decodeTextBytes(await readFormatBytes(file));
  return { ...parseMarkdownText(decoded.text, file.name), confident: decoded.confident };
}
