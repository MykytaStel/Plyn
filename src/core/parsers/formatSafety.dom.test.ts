import { describe,expect,it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strToU8, zipSync, unzipSync } from 'fflate';
import { parseDocxBytes } from './docxFile';
import { readDocxParts } from './docxZip';
import { parseRtfBytes } from './rtfFile';
import { parseHtmlText } from './htmlFile';
import { parseMarkdownText } from './markdownFile';

const original = new Uint8Array(readFileSync(resolve(__dirname,'../../../spec/parsers/formats/quiet.docx')));
const zip = (files: Record<string,Uint8Array>) => zipSync(files);
const rtf = (source: string) => parseRtfBytes(strToU8(source),'test.rtf');
function mutate(bytes: Uint8Array, f:(v:DataView,central:number,local:number)=>void):Uint8Array {
  const copy=bytes.slice(),v=new DataView(copy.buffer);const e=copy.length-22;
  const cd=v.getUint32(e+16,true);
  f(v,cd,v.getUint32(cd+42,true));return copy;
}

describe('bounded DOCX ZIP and OPC',()=>{
  it('rejects missing required package structure',()=>expect(()=>parseDocxBytes(zip({'word/document.xml':strToU8('<x/>')}),'x.docx')).toThrow('format_invalid'));
  it('rejects oversized declared selected entry',()=>{
    expect(()=>readDocxParts(zip({'word/document.xml':new Uint8Array(2*1024*1024+1)}))).toThrow('format_too_large');
  });
  it('rejects forged small uncompressed length even when both headers agree',()=>{
    const bomb=zip({'word/document.xml':new Uint8Array(2*1024*1024)});
    const forged=mutate(bomb,(v,c,l)=>{v.setUint32(c+24,1,true);v.setUint32(l+22,1,true)});
    expect(()=>readDocxParts(forged)).toThrow('format_invalid');
  });
  it('rejects mismatching CRC after actual bounded inflation',()=>{
    const data=zip({'word/document.xml':strToU8('real body')});
    const forged=mutate(data,(v,c,l)=>{v.setUint32(c+16,0,true);v.setUint32(l+14,0,true)});
    expect(()=>readDocxParts(forged)).toThrow('format_invalid');
  });
  it('rejects path traversal, encrypted entries, truncated directory and overlapping local headers',()=>{
    expect(()=>readDocxParts(zip({'../word/document.xml':strToU8('x')}))).toThrow('format_invalid');
    expect(()=>readDocxParts(mutate(original,(v,c,l)=>{v.setUint16(c+8,v.getUint16(c+8,true)|1,true);v.setUint16(l+6,v.getUint16(l+6,true)|1,true)}))).toThrow('format_unsupported');
    expect(()=>readDocxParts(original.subarray(0,original.length-6))).toThrow('format_invalid');
    expect(()=>readDocxParts(mutate(original,(v,c,l)=>{const n=c+46+v.getUint16(c+28,true)+v.getUint16(c+30,true)+v.getUint16(c+32,true);v.setUint32(n+42,l,true)}))).toThrow('format_invalid');
  });
  it('rejects XML DTD, macro content type and external main document relationship',()=>{
    const parts=unzipSync(original);
    expect(()=>parseDocxBytes(zip({...parts,'word/document.xml':strToU8('<!DOCTYPE x SYSTEM "https://example.invalid/x"><x/>')}),'x.docx')).toThrow('format_unsupported');
    const types=new TextDecoder().decode(parts['[Content_Types].xml']).replace('wordprocessingml.document.main+xml','ms-word.document.macroEnabled.main+xml');
    expect(()=>parseDocxBytes(zip({...parts,'[Content_Types].xml':strToU8(types)}),'x.docx')).toThrow('format_unsupported');
    const rel=new TextDecoder().decode(parts['_rels/.rels']).replace('Target="word/document.xml"','Target="https://example.invalid/x" TargetMode="External"');
    expect(()=>parseDocxBytes(zip({...parts,'_rels/.rels':strToU8(rel)}),'x.docx')).toThrow('format_unsupported');
  });
  it('does not inflate unselected large media',()=>{
    const parts=readDocxParts(zip({'word/document.xml':strToU8('x'),'word/media/large.bin':new Uint8Array(5*1024*1024)}));
    expect([...parts.keys()]).toEqual(['word/document.xml']);
  });
});

describe('RTF Unicode and adversarial controls',()=>{
  it('decodes scoped fallback lengths, escaped literal braces, Unicode surrogate pairs and quoted bytes',()=>{
    const result=rtf("{\\rtf1\\ansi\\ansicpg1251\\uc1 \\u1040?{\\uc2 \\u1041??}\\u1042? \\u-10179?\\u-8704? \\{x\\} \\'af\\'e6\\'e0\\'ea}");
    expect(result.text).toBe('АБВ 😀 {x} Їжак');
  });
  it('uses the declared default font codepage for legacy bytes, skips instructions/object data and preserves field result',()=>{
    expect(rtf("{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil\\fcharset204 Arial;}}\\'af\\'e6\\'e0\\'ea {\\field{\\*\\fldinst HYPERLINK \"https://example.invalid\"}{\\fldrslt link}}{\\object{\\objdata\\bin4 {}xx}} end}").text).toBe('Їжак link end');
  });
  it('rejects invalid group nesting, malformed hex, unsupported codepage and unsupported alternate representation',()=>{
    for(const bad of ['{\\rtf1 x',"{\\rtf1 \\'zz}",'{\\rtf1\\ansicpg932 x}','{\\rtf1{\\upr a}}','{\\rtf1 \\bin3 xyz}']){
      expect(()=>rtf(bad)).toThrow(/format_(?:invalid|unsupported)/);
    }
    expect(()=>rtf('{\\rtf1'+ '{'.repeat(130)+'x'+'}'.repeat(131))).toThrow('format_too_large');
  });
  it('rejects no readable text and unmatched Unicode surrogate',()=>{
    expect(()=>rtf('{\\rtf1{\\*\\hidden only}}')).toThrow('format_no_text');
    expect(()=>rtf('{\\rtf1\\u-10179?}')).toThrow('format_invalid');
  });
});

describe('text-only headings',()=>{
  it('preserves mixed HTML block text without duplication, omits script and hidden content',()=>{
    const r=parseHtmlText('<header><h1>First</h1></header><div>lead <em>inline</em><p>middle</p>tail</div><h2>Next</h2><script>evil</script><p hidden>secret</p>','x.html');
    expect(r.text).toBe('First\n\nlead inline\n\nmiddle\n\ntail\n\nNext');
    expect(r.chapters?.map(c=>c.title)).toEqual(['First','Next']);
  });
  it('does not mark fenced Markdown headings; handles setext and keeps literal code',()=>{
    const r=parseMarkdownText('# First\n\n```\n# literal\n```\n\nSecond\n------\n','x.md');
    expect(r.text).toBe('First\n\n# literal\n\nSecond');
    expect(r.chapters?.map(c=>c.title)).toEqual(['First','Second']);
  });
});

describe('format edge contracts',()=>{
  it('reads Markdown links, images, escaped punctuation, emphasis, quotes and literal fenced code',()=>{
    const r=parseMarkdownText('# Heading\n\n**Bold** and _soft_, word_id, [a link](https://example.invalid), ![image](x), \\*literal.\n\n> Quote.\n- List.\n\n~~~\n# literal\n```\n~~~\n\n## End','x.md');
    expect(r.text).toContain('Bold and soft, word_id, a link, , *literal.');
    expect(r.text).toContain('Quote.\n\n• List.');
    expect(r.text).toContain('# literal\n\n```');
    expect(r.chapters?.map(c=>c.title)).toEqual(['Heading','End']);
  });
  it('keeps incomplete Markdown delimiters readable and bounds oversized/no-text inputs',()=>{
    expect(parseMarkdownText('Unclosed [link','x.md').text).toBe('Unclosed [link');
    expect(parseMarkdownText('Unclosed [link](target','x.md').text).toBe('Unclosed [link](target');
    expect(parseMarkdownText('Unclosed *emphasis','x.md').text).toBe('Unclosed *emphasis');
    expect(parseMarkdownText('Unclosed ![image','x.md').text).toBe('Unclosed ![image');
    expect(parseMarkdownText('[not a link] and `code`','x.md').text).toBe('[not a link] and code');
    expect(()=>parseMarkdownText(' '.repeat(32769),'x.md')).toThrow('format_too_large');
    expect(()=>parseMarkdownText('   \n','x.md')).toThrow('format_no_text');
  });
  it('reads inline HTML breaks and author and skips hidden styles without mounting',()=>{
    const r=parseHtmlText('<title>Title</title><meta name="author" content="Writer"><p>one<br>two <span style="display: none !important">hidden</span><b>bold</b></p><p aria-hidden="true">secret</p>','x.html');
    expect(r).toMatchObject({title:'Title',author:'Writer',text:'one two bold'});
    expect(()=>parseHtmlText('<img src="x"><style>body{}</style>','x.html')).toThrow('format_no_text');
    expect(()=>parseHtmlText('<div>'.repeat(130)+'x'+'</div>'.repeat(130),'x.html')).toThrow('format_too_large');
  });
  it('honors explicit safe legacy HTML encoding, BOM and rejects unknown/invalid encoding',async()=>{
    const { parseHtmlFile }=await import('./htmlFile');
    const prefix=strToU8('<meta charset="windows-1251"><p>');
    const bytes=new Uint8Array([...prefix,0xaf,0xe6,0xe0,0xea,...strToU8('</p>')]);
    expect((await parseHtmlFile(new File([bytes],'x.html'))).text).toBe('Їжак');
    expect((await parseHtmlFile(new File([Uint8Array.of(0xef,0xbb,0xbf),strToU8('<p>Текст</p>')],'x.html'))).text).toBe('Текст');
    await expect(parseHtmlFile(new File(['<meta charset="shift_jis"><p>x</p>'],'x.html'))).rejects.toMatchObject({code:'format_unsupported'});
    await expect(parseHtmlFile(new File([strToU8('<meta charset="utf-8"><p>'),Uint8Array.of(0xff)],'x.html'))).rejects.toMatchObject({code:'format_unsupported'});
  });
  it('rejects byte and output/count limits without reading a giant arbitrary user file',async()=>{
    const { readFormatBytes, FormatBlocks }=await import('./formatText');
    await expect(readFormatBytes(new File(['1234'],'x'),3)).rejects.toMatchObject({code:'format_too_large'});
    const out=new FormatBlocks();expect(()=>out.add('x'.repeat(2*1024*1024))).toThrow('format_too_large');
    const chapters=new FormatBlocks();for(let i=0;i<2000;i++)chapters.add('x',0);
    expect(()=>chapters.add('y',0)).toThrow('format_too_large');
  });
});

describe('more DOCX ZIP verification',()=>{
  it('accepts stored XML and validated standard data descriptors',()=>{
    const raw=strToU8('plain XML example');
    expect([...readDocxParts(zipSync({'word/document.xml':[raw,{level:0}]})).get('word/document.xml')!]).toEqual([...raw]);
    const original=zipSync({'word/document.xml':raw});
    const old=new DataView(original.buffer,original.byteOffset,original.byteLength),e=original.length-22,c=old.getUint32(e+16,true);
    const crc=old.getUint32(c+16,true),compressed=old.getUint32(c+20,true),expanded=old.getUint32(c+24,true);
    const copy=new Uint8Array(original.length+16);copy.set(original.subarray(0,c));copy.set(original.subarray(c),c+16);
    const v=new DataView(copy.buffer);v.setUint16(6,v.getUint16(6,true)|8,true);v.setUint16(c+16+8,v.getUint16(c+16+8,true)|8,true);
    v.setUint32(14,0,true);v.setUint32(18,0,true);v.setUint32(22,0,true);
    v.setUint32(c,0x08074b50,true);v.setUint32(c+4,crc,true);v.setUint32(c+8,compressed,true);v.setUint32(c+12,expanded,true);
    v.setUint32(e+16+16,c+16,true);
    expect([...readDocxParts(copy).get('word/document.xml')!]).toEqual([...raw]);
    v.setUint32(c+8,0,true);
    expect(()=>readDocxParts(copy)).toThrow('format_invalid');
  });
  it('rejects unsupported selected methods, local/directory mismatch, duplicate names and impossible archive headers',()=>{
    const data=zip({'word/document.xml':strToU8('x')});
    expect(()=>readDocxParts(mutate(data,(v,c,l)=>{v.setUint16(c+10,14,true);v.setUint16(l+8,14,true)}))).toThrow('format_unsupported');
    expect(()=>readDocxParts(mutate(data,(v,c)=>v.setUint32(c+42,0xffffffff,true)))).toThrow('format_unsupported');
    expect(()=>readDocxParts(mutate(data,(v,_c,l)=>v.setUint16(l+8,0,true)))).toThrow('format_invalid');
    const dup=zip({'a.xml':strToU8('x'),'b.xml':strToU8('y')});
    const d=mutate(dup,(v,c)=>{const n=c+46+v.getUint16(c+28,true)+v.getUint16(c+30,true)+v.getUint16(c+32,true);v.setUint8(n+46,97)});
    expect(()=>readDocxParts(d)).toThrow('format_invalid');
    expect(()=>readDocxParts(Uint8Array.of(1,2))).toThrow('format_invalid');
    const multidisk=data.slice();new DataView(multidisk.buffer).setUint16(multidisk.length-22+4,1,true);
    expect(()=>readDocxParts(multidisk)).toThrow('format_unsupported');
  });
  it('does not trust unlinked metadata or arbitrary styles parts and rejects external style relationships',()=>{
    const files=unzipSync(original);
    const parts={...files};delete parts['word/_rels/document.xml.rels'];
    const noStyles=parseDocxBytes(zip(parts),'x.docx');
    expect(noStyles.chapters).toBeUndefined();
    const root=new TextDecoder().decode(files['_rels/.rels']).replace(/<Relationship Id="rId2"[^>]*\/>/,'');
    expect(parseDocxBytes(zip({...files,'_rels/.rels':strToU8(root)}),'x.docx').title).toBe('x');
    const badStyle=new TextDecoder().decode(files['word/_rels/document.xml.rels']).replace('Target="styles.xml"','Target="https://example.invalid/styles" TargetMode="External"');
    expect(()=>parseDocxBytes(zip({...files,'word/_rels/document.xml.rels':strToU8(badStyle)}),'x.docx')).toThrow('format_unsupported');
  });
  it('keeps visible Word text, explicit body-level style, line breaks and one alternate-content branch',()=>{
    const files=unzipSync(original);
    const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const xml='<w:document xmlns:w="'+w+'" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/><w:outlineLvl w:val="9"/></w:pPr><w:r><w:t>body</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>hidden</w:t></w:r><w:r><w:rPr><w:vanish w:val="0"/></w:rPr><w:t> visible</w:t></w:r><w:r><w:rPr><w:vanish w:val="false"/></w:rPr><w:t> also</w:t></w:r><w:r><w:rPr><w:vanish w:val="off"/></w:rPr><w:t> kept</w:t></w:r><w:r><w:tab/><w:t>next</w:t><w:br/><w:t>line</w:t></w:r></w:p><mc:AlternateContent><mc:Choice><w:p><w:r><w:t>choice</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>fallback</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent></w:body></w:document>';
    const r=parseDocxBytes(zip({...files,'word/document.xml':strToU8(xml)}),'x.docx');
    expect(r.text).toBe('body visible also kept next line\n\nfallback');expect(r.chapters).toBeUndefined();
    expect(()=>parseDocxBytes(zip({...files,'word/document.xml':strToU8('<bad>')}),'x.docx')).toThrow('format_invalid');
  });
});

describe('additional RTF behavior',()=>{
  it('supports cp1252, named heading styles, special punctuation, tabs and visible text only',()=>{
    const r=rtf("{\\rtf1\\ansi{\\stylesheet{\\s1 Heading 1;}{\\s2\\sbasedon1 Heading 2;}}\\pard\\s1 First\\par\\pard caf\\'e9\\tab \\emdash  \\lquote note\\rquote {\\v hidden text}\\par\\pard\\s2 Next\\par\\pard text\\line line}");
    expect(r.text).toBe('First\n\ncafé — ‘note’\n\nNext\n\ntext line');
    expect(r.chapters?.map(c=>c.level)).toEqual([0,1]);
  });
  it('rejects malformed Unicode, control arguments, unknown symbols, invalid binary and trailing material',()=>{
    for(const bad of ['{\\rtf1\\uc17 x}','{\\rtf1\\uc-1 x}','{\\rtf1\\u99999?}','{\\rtf1\\u x}','{\\rtf1\\outlinelevel10 x}','{\\rtf1\\u- x}','{\\rtf1\\! x}','{\\rtf1{\\pict\\bin100 a}}','{\\rtf1 x} trailing','{\\rtf1 x\\* x}']){
      expect(()=>rtf(bad),bad).toThrow(/format_(?:invalid|unsupported)/);
    }
  });
  it('rejects unsupported font codepage when literal bytes need it and supports explicit unicode despite fallback font',()=>{
    expect(()=>rtf("{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil\\fcharset128 Japanese;}}\\'81\\'40}")).toThrow('format_unsupported');
    expect(rtf('{\\rtf1\\uc0\\u1031\\u1078}').text).toBe('Їж');
  });
});

describe('RTF destination ancestry and fallback boundaries',()=>{
  it('never promotes a field result inside an excluded font or stylesheet to reader text',()=>{
    const r=rtf('{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;{\\field{\\*\\fldinst X}{\\fldrslt LEAKfont}}}}{\\stylesheet{\\s1 Heading 1;{\\field{\\*\\fldinst X}{\\fldrslt LEAKstyle}}}}\\pard Visible {\\field{\\*\\fldinst X}{\\fldrslt link}}}');
    expect(r.text).toBe('Visible link');
  });
  it('rejects missing or structurally ambiguous Unicode fallbacks without swallowing the following text',()=>{
    for(const bad of ['{\\rtf1\\uc1\\u1040\\par X}','{\\rtf1\\uc1\\u1040{?}X}','{\\rtf1\\uc1\\u1040}','{\\rtf1\\uc2\\u1040?\\u1041??}']){
      expect(()=>rtf(bad),bad).toThrow('format_invalid');
    }
    expect(rtf('{\\rtf1\\uc1\\u1040?\\par X}').text).toBe('А\n\nX');
  });
  it('rejects raw control bytes in visible text',()=>{
    expect(()=>rtf('{\\rtf1 x'+String.fromCharCode(0)+'y}')).toThrow('format_invalid');
  });
});
