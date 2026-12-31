import { PlynError } from '../errors';
import { cleanBlock, joinBlocks, type ChapterMarker, type ParsedBook } from './bookText';
import { titleFromFileName } from './fileName';

export const MAX_FORMAT_BYTES = 4 * 1024 * 1024;
export const MAX_FORMAT_DEPTH = 128;
const MAX_TEXT_CHARS = 2 * 1024 * 1024;
const MAX_BLOCKS = 50_000;
const MAX_MARKERS = 2_000;

export function invalidFormat(): never { throw new PlynError('format_invalid'); }
export function unsupportedFormat(): never { throw new PlynError('format_unsupported'); }
export function oversizedFormat(): never { throw new PlynError('format_too_large'); }

export async function readFormatBytes(file: File, max = MAX_FORMAT_BYTES): Promise<Uint8Array> {
  if (file.size > max) oversizedFormat();
  return new Uint8Array(await file.arrayBuffer());
}

/** Text-only import output. Bounds are shared across the new formats and
 * chapters refer to exact normalized JS UTF-16 character offsets. */
export class FormatBlocks {
  private readonly blocks: string[] = [];
  private readonly markers: ChapterMarker[] = [];
  private chars = 0;

  add(raw: string, level?: number): void {
    const text = cleanBlock(raw);
    if (!text) return;
    this.chars += text.length + 2;
    if (this.chars > MAX_TEXT_CHARS || this.blocks.length >= MAX_BLOCKS) oversizedFormat();
    if (level !== undefined) {
      if (this.markers.length >= MAX_MARKERS) oversizedFormat();
      this.markers.push({ title: text, level, blockIndex: this.blocks.length });
    }
    this.blocks.push(text);
  }

  finish(name: string, title = '', author = ''): ParsedBook {
    const result = joinBlocks(this.blocks, this.markers);
    if (!result.text) throw new PlynError('format_no_text');
    const cleanTitle = cleanBlock(title).slice(0, 120) || titleFromFileName(name);
    const cleanAuthor = cleanBlock(author).slice(0, 240);
    return { title: cleanTitle, ...(cleanAuthor ? { author: cleanAuthor } : {}), ...result };
  }
}
