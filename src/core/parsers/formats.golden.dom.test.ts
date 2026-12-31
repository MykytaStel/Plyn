import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import golden from '../../../spec/parsers/formats.json';
import { normalizeText } from '../splitter/splitter';
import { parseMarkdownFile } from './markdownFile';
import { parseHtmlFile } from './htmlFile';
import { parseDocxFile } from './docxFile';
import { parseRtfFile } from './rtfFile';

const dir=resolve(__dirname,'../../../spec/parsers/formats');
describe('0.41 original format golden files',()=>{
  it.each(golden.cases)('$file',async expected=>{
    const file=new File([readFileSync(resolve(dir,expected.file))],expected.file);
    const parsed=await (expected.file.endsWith('.md')?parseMarkdownFile(file):
      expected.file.endsWith('.html')?parseHtmlFile(file):
      expected.file.endsWith('.docx')?parseDocxFile(file):parseRtfFile(file));
    expect(parsed.title).toBe(expected.title);
    expect(parsed.author).toBe(expected.author);
    expect(parsed.text).toBe(expected.text);
    expect(parsed.chapters).toEqual(expected.chapters);
    expect(normalizeText(parsed.text)).toBe(parsed.text);
    for(const c of parsed.chapters??[])expect(parsed.text.slice(c.offset,c.offset+c.title.length)).toBe(c.title);
  });
});
