import type { ParsedBook } from './bookText';
import { FormatBlocks, MAX_FORMAT_DEPTH, invalidFormat, oversizedFormat, readFormatBytes, unsupportedFormat } from './formatText';
import { MAX_DOCX_BYTES, readDocxParts } from './docxZip';

const MAIN_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE_RELS = new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument']);
const STYLE_RELS = new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles','http://purl.oclc.org/ooxml/officeDocument/relationships/styles']);
const CORE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';
const WORD_NS = new Set(['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main']);
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const DC = 'http://purl.org/dc/elements/1.1/';

function xml(data: Uint8Array): Document {
  let source: string;
  try {
    const encoding = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' :
      data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : 'utf-8';
    source = new TextDecoder(encoding, { fatal: true }).decode(data);
  } catch { return unsupportedFormat(); }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) unsupportedFormat();
  const parsed = new DOMParser().parseFromString(source, 'application/xml');
  if (parsed.getElementsByTagNameNS('*', 'parsererror').length) invalidFormat();
  const queue: Array<[Element, number]> = [[parsed.documentElement, 1]];
  let count = 0;
  while (queue.length) {
    const [el, depth] = queue.pop()!;
    if (++count > 200_000 || depth > MAX_FORMAT_DEPTH) oversizedFormat();
    for (const child of el.children) queue.push([child, depth + 1]);
  }
  return parsed;
}
function requirePart(parts: Map<string, Uint8Array>, name: string): Uint8Array {
  return parts.get(name) ?? invalidFormat();
}
function children(el: Element, ns: string, name: string): Element[] {
  return [...el.children].filter(c => c.namespaceURI === ns && c.localName === name);
}
function first(el: Element | undefined, ns: string, name: string): Element | undefined {
  return el ? children(el, ns, name)[0] : undefined;
}
function val(el: Element | undefined, ns: string): string | undefined { return el?.getAttributeNS(ns, 'val') ?? undefined; }
function level(value: string | undefined): number | undefined {
  return value !== undefined && /^[0-9]$/.test(value) ? Number(value) : undefined;
}
function namedLevel(name: string): number | undefined {
  const m = /^heading\s*([1-9])$/i.exec(name);
  return m ? Number(m[1]) - 1 : undefined;
}
const SKIP_WORD = new Set(['del','moveFrom','drawing','pict','object','altChunk','instrText','fldChar','delText','pPr','rPr','sdtPr']);

export function parseDocxBytes(bytes: Uint8Array, name: string): ParsedBook {
  const parts = readDocxParts(bytes);
  const types = xml(requirePart(parts, '[Content_Types].xml'));
  if (types.documentElement.namespaceURI !== CT_NS || types.documentElement.localName !== 'Types') invalidFormat();
  const overrides = [...types.getElementsByTagNameNS(CT_NS, 'Override')];
  const mainParts = overrides.filter(e => e.getAttribute('ContentType') === MAIN_TYPE);
  if (mainParts.length !== 1 || mainParts[0].getAttribute('PartName') !== '/word/document.xml' ||
      overrides.some(e => /macroEnabled|vbaProject/i.test(e.getAttribute('ContentType') ?? ''))) unsupportedFormat();
  const rels = xml(requirePart(parts, '_rels/.rels'));
  if (rels.documentElement.namespaceURI !== REL_NS || rels.documentElement.localName !== 'Relationships') invalidFormat();
  const office = [...rels.getElementsByTagNameNS(REL_NS, 'Relationship')].filter(e => OFFICE_RELS.has(e.getAttribute('Type') ?? ''));
  if (office.length !== 1 || !['word/document.xml','/word/document.xml'].includes(office[0].getAttribute('Target') ?? '') ||
      ![null,'Internal'].includes(office[0].getAttribute('TargetMode'))) unsupportedFormat();
  const doc = xml(requirePart(parts, 'word/document.xml'));
  const ns = doc.documentElement.namespaceURI ?? '';
  if (!WORD_NS.has(ns) || doc.documentElement.localName !== 'document') unsupportedFormat();
  const body = first(doc.documentElement, ns, 'body') ?? invalidFormat();

  const linkedCore = [...rels.getElementsByTagNameNS(REL_NS, 'Relationship')].filter(e => e.getAttribute('Type') === CORE_REL);
  if (linkedCore.length > 1) invalidFormat();
  const useCore = linkedCore.length === 1 && [null,'Internal'].includes(linkedCore[0].getAttribute('TargetMode')) &&
    ['docProps/core.xml','/docProps/core.xml'].includes(linkedCore[0].getAttribute('Target') ?? '');
  let useStyles = false;
  const docRelationships = parts.get('word/_rels/document.xml.rels');
  if (docRelationships) {
    const r = xml(docRelationships);
    if (r.documentElement.namespaceURI !== REL_NS || r.documentElement.localName !== 'Relationships') invalidFormat();
    const linked = [...r.getElementsByTagNameNS(REL_NS,'Relationship')].filter(e => STYLE_RELS.has(e.getAttribute('Type') ?? ''));
    if (linked.length > 1) invalidFormat();
    if (linked.length === 1) {
      if (![null,'Internal'].includes(linked[0].getAttribute('TargetMode')) ||
          !['styles.xml','/word/styles.xml'].includes(linked[0].getAttribute('Target') ?? '')) unsupportedFormat();
      useStyles = true;
    }
  }
  const styles = new Map<string, { own?: number; base?: string }>();
  const stylePart = useStyles ? requirePart(parts,'word/styles.xml') : undefined;
  if (stylePart) {
    const s = xml(stylePart);
    if (s.documentElement.namespaceURI !== ns || s.documentElement.localName !== 'styles') invalidFormat();
    for (const st of children(s.documentElement, ns, 'style')) {
      if (st.getAttributeNS(ns, 'type') !== 'paragraph') continue;
      const id = st.getAttributeNS(ns, 'styleId');
      if (!id) continue;
      if (styles.has(id)) invalidFormat();
      const own = level(val(first(first(st,ns,'pPr'),ns,'outlineLvl'),ns)) ??
        namedLevel(val(first(st,ns,'name'),ns) ?? id);
      styles.set(id, { own, base: val(first(st,ns,'basedOn'),ns) });
    }
  }
  function styleLevel(id: string | undefined): number | undefined {
    const seen = new Set<string>();
    while (id && seen.size < 32 && !seen.has(id)) {
      seen.add(id);
      const style = styles.get(id);
      const own = style?.own ?? namedLevel(id);
      if (own !== undefined) return own;
      id = style?.base;
    }
    return undefined;
  }
  function alternate(el: Element): Element | undefined {
    return children(el,MC,'Fallback')[0] ?? children(el,MC,'Choice')[0];
  }
  function textOf(el: Element): string {
    if (el.namespaceURI === MC && el.localName === 'AlternateContent') {
      const chosen = alternate(el); return chosen ? textOf(chosen) : '';
    }
    if (el.namespaceURI === ns && SKIP_WORD.has(el.localName)) return '';
    if (el.namespaceURI === ns && el.localName === 't') return el.textContent ?? '';
    if (el.namespaceURI === ns && ['tab','br','cr'].includes(el.localName)) return ' ';
    if (el.namespaceURI === ns && el.localName === 'r') {
      const vanish = first(first(el,ns,'rPr'),ns,'vanish');
      // OOXML ST_OnOff: presence is on, except explicit false/off/0.
      if (vanish && !['false','off','0'].includes(val(vanish,ns) ?? 'true')) return '';
    }
    return [...el.children].map(textOf).join('');
  }
  const out = new FormatBlocks();
  function walk(el: Element): void {
    if (el.namespaceURI === MC && el.localName === 'AlternateContent') {
      const chosen = alternate(el); if (chosen) walk(chosen);
      return;
    }
    if (el.namespaceURI === ns && SKIP_WORD.has(el.localName)) return;
    if (el.namespaceURI === ns && el.localName === 'p') {
      const props = first(el,ns,'pPr');
      const n = level(val(first(props,ns,'outlineLvl'),ns)) ?? styleLevel(val(first(props,ns,'pStyle'),ns));
      out.add(textOf(el), n !== undefined && n < 9 ? n : undefined);
      return;
    }
    for (const child of el.children) walk(child);
  }
  walk(body);
  const core = useCore ? requirePart(parts,'docProps/core.xml') : undefined;
  let title = '', author = '';
  if (core) {
    const metadata = xml(core);
    title = metadata.getElementsByTagNameNS(DC,'title')[0]?.textContent ?? '';
    author = metadata.getElementsByTagNameNS(DC,'creator')[0]?.textContent ?? '';
  }
  return out.finish(name,title,author);
}

export async function parseDocxFile(file: File): Promise<ParsedBook> {
  return parseDocxBytes(await readFormatBytes(file, MAX_DOCX_BYTES), file.name);
}
