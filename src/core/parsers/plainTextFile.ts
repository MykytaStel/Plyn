import { titleFromFileName } from './fileName';
import { decodeTextBytes } from './textEncoding';

/** Keep the existing legacy-text decoder lazy, like every other file format. */
export async function parsePlainTextFile(file: File) {
  const {text,confident}=decodeTextBytes(new Uint8Array(await file.arrayBuffer()));
  return {title:titleFromFileName(file.name),text:text.trim(),confident};
}
