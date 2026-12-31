import { Inflate } from 'fflate';
import { invalidFormat, oversizedFormat, unsupportedFormat } from './formatText';

export const MAX_DOCX_BYTES = 12 * 1024 * 1024;
const MAX_ENTRY_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2048;
const ALLOWED = new Set(['[Content_Types].xml','_rels/.rels','word/document.xml','word/_rels/document.xml.rels','word/styles.xml','docProps/core.xml']);

// Keep the output bounded even when a hostile deflate stream lies about its
// uncompressed size. Each incremental input is small and callback output is
// counted before it is copied into a fixed-size validated allocation.
const INFLATE_INPUT_CHUNK = 1024;
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of data) crc = CRC_TABLE[(crc ^ b) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface Entry {
  name: string;
  flags: number;
  method: number;
  crc: number;
  compressed: number;
  expanded: number;
  local: number;
  data: number;
  end: number;
}

/** A bounded standard single-disk ZIP importer for selected DOCX XML parts.
 * No filesystem extraction, ZIP64/multidisk/encryption or macro packages.
 * Validate directory and local-header agreement, non-overlapping ranges,
 * size, actual decompressed byte count and CRC before parsing XML. */
export function readDocxParts(bytes: Uint8Array): Map<string, Uint8Array> {
  if (bytes.length > MAX_DOCX_BYTES) oversizedFormat();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const check = (p: number, n: number) => {
    if (!Number.isSafeInteger(p) || !Number.isSafeInteger(n) || p < 0 || n < 0 || p + n > bytes.length) invalidFormat();
  };
  const u16 = (p: number) => { check(p, 2); return view.getUint16(p, true); };
  const u32 = (p: number) => { check(p, 4); return view.getUint32(p, true); };
  const decode = (p: number, n: number) => {
    check(p, n);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(p, p + n)); }
    catch { return unsupportedFormat(); }
  };
  if (bytes.length < 22) invalidFormat();
  let eocd = -1;
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65_557); p--) {
    if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) === bytes.length) { eocd = p; break; }
  }
  if (eocd < 0) invalidFormat();
  if (u16(eocd + 4) || u16(eocd + 6) || u16(eocd + 8) !== u16(eocd + 10)) unsupportedFormat();
  const count = u16(eocd + 10), cdSize = u32(eocd + 12), cd = u32(eocd + 16);
  if (count === 65535 || cdSize === 0xffffffff || cd === 0xffffffff) unsupportedFormat();
  if (!count || cd + cdSize !== eocd) invalidFormat();
  if (count > MAX_ZIP_ENTRIES) oversizedFormat();
  const names = new Set<string>(), entries: Entry[] = [];
  let p = cd, wantedTotal = 0;
  for (let i = 0; i < count; i++) {
    check(p, 46);
    if (p + 46 > eocd || u32(p) !== 0x02014b50) invalidFormat();
    const flags = u16(p + 8), method = u16(p + 10), crc = u32(p + 16);
    const compressed = u32(p + 20), expanded = u32(p + 24);
    const nameLen = u16(p + 28), extraLen = u16(p + 30), commentLen = u16(p + 32), local = u32(p + 42);
    const next = p + 46 + nameLen + extraLen + commentLen;
    if (next > eocd || u16(p + 34)) invalidFormat();
    if (flags & ~0x080e || compressed === 0xffffffff || expanded === 0xffffffff || local === 0xffffffff) unsupportedFormat();
    const name = decode(p + 46, nameLen);
    if (!name || name.startsWith('/') || name.includes('\\') || name.includes('\0') ||
        name.split('/').some((s, i, a) => s === '..' || s === '.' || (!s && i !== a.length - 1)) ||
        names.has(name)) invalidFormat();
    names.add(name);
    if (name.toLowerCase().includes('vbaproject') || name.toLowerCase().endsWith('.bin') && name.toLowerCase().startsWith('word/vba')) unsupportedFormat();
    check(local, 30);
    if (local >= cd || u32(local) !== 0x04034b50 || u16(local + 6) !== flags || u16(local + 8) !== method) invalidFormat();
    const ln = u16(local + 26), le = u16(local + 28), data = local + 30 + ln + le;
    if (data > cd || decode(local + 30, ln) !== name || data + compressed > cd) invalidFormat();
    let end = data + compressed;
    if (!(flags & 8)) {
      if (u32(local + 14) !== crc || u32(local + 18) !== compressed || u32(local + 22) !== expanded) invalidFormat();
    } else {
      // Optional descriptor signature, followed by exact non-ZIP64 values.
      if (end + 12 > cd) invalidFormat();
      if (u32(end) === 0x08074b50) end += 4;
      if (end + 12 > cd || u32(end) !== crc || u32(end + 4) !== compressed || u32(end + 8) !== expanded) invalidFormat();
      end += 12;
    }
    if (ALLOWED.has(name)) {
      if (expanded > MAX_ENTRY_BYTES || (wantedTotal += expanded) > MAX_TOTAL_BYTES) oversizedFormat();
      if (method !== 0 && method !== 8) unsupportedFormat();
    }
    entries.push({ name, flags, method, crc, compressed, expanded, local, data, end });
    p = next;
  }
  if (p !== eocd) invalidFormat();
  const ordered = [...entries].sort((a,b) => a.local - b.local);
  for (let i = 1; i < ordered.length; i++) if (ordered[i - 1].end > ordered[i].local) invalidFormat();

  const parts = new Map<string, Uint8Array>();
  for (const entry of entries) {
    if (!ALLOWED.has(entry.name)) continue;
    const input = bytes.subarray(entry.data, entry.data + entry.compressed);
    let output: Uint8Array;
    if (entry.method === 0) {
      if (entry.compressed !== entry.expanded) invalidFormat();
      output = input;
    } else {
      output = new Uint8Array(entry.expanded);
      let offset = 0;
      try {
        const inflater = new Inflate((chunk) => {
          if (offset + chunk.length > output.length) invalidFormat();
          output.set(chunk, offset);
          offset += chunk.length;
        });
        if (!input.length) invalidFormat();
        for (let i = 0; i < input.length; i += INFLATE_INPUT_CHUNK) {
          inflater.push(input.subarray(i, i + INFLATE_INPUT_CHUNK), i + INFLATE_INPUT_CHUNK >= input.length);
        }
      } catch { invalidFormat(); }
      if (offset !== output.length) invalidFormat();
    }
    if (crc32(output) !== entry.crc) invalidFormat();
    parts.set(entry.name, output);
  }
  return parts;
}
