import type { ParsedBook } from './bookText';
import { FormatBlocks, MAX_FORMAT_DEPTH, invalidFormat, oversizedFormat, readFormatBytes, unsupportedFormat } from './formatText';

// Text-oriented subset of RTF 1.x. RTF is a stateful byte format, not a
// regex-stripped HTML document. Explicitly reject unsupported encodings and
// ambiguous Unicode/alternate representations rather than guessing.
type Destination = 'body' | 'skip' | 'fonts' | 'styles' | 'info' | 'title' | 'author' | 'field';
interface State {
  dest: Destination;
  start: boolean;
  starred: boolean;
  uc: number;
  cp: number;
  font?: number;
  hidden: boolean;
  outline?: number;
  style?: number;
  defineFont?: number;
  defineStyle?: number;
  basedOn?: number;
  captured: string;
}

const DESTINATIONS = new Set([
  'colortbl','filetbl','listtable','listoverridetable','listtext','pntext','pntxta','pntxtb','pict','nonshppict','shppict',
  'do','draw','shptxt','object','objdata','objclass','objname','result','shp','shpinst','shprslt','header','headerl','headerr','headerf',
  'footer','footerl','footerr','footerf','footnote','annotation','atnauthor','atnid','generator','datastore','themedata',
  'colorschememapping','xmlnstbl','xmlopen','xmlclose','xmlattrname','xmlattrvalue','revtbl','rsidtbl','latentstyles',
  'mmath','m','htmltag','fldinst','datafield','private','userprops','docvar','formfield','xe','tc','tcn','bkmkstart',
  'bkmkend','stylesheetname','defchp','defpap','list','listlevel','leveltext','levelnumbers','listoverride','panose'
]);
const SYMBOL_WORDS: Record<string,string> = {
  emdash:'—', endash:'–', bullet:'•', lquote:'‘', rquote:'’', ldblquote:'“', rdblquote:'”',
  enspace:' ', emspace:' ', qmspace:' ', tab:' ', line:' ', cell:' '
};
const FONT_CODEPAGES: Record<number,number> = {
  0:0,1:0,77:10000,128:932,129:949,130:1361,134:936,136:950,161:1253,162:1254,
  163:1258,177:1255,178:1256,186:1257,204:1251,222:874,238:1250,255:866
};
function supportedCp(cp: number): string | undefined {
  return cp >= 1250 && cp <= 1258 ? 'windows-' + cp : cp === 866 ? 'ibm866' : undefined;
}
function headingName(name: string): number | undefined {
  const m = /^heading\s*([1-9])\s*;?$/i.exec(name.trim());
  return m ? Number(m[1])-1 : undefined;
}
function validateUnicode(s: string): void {
  for (const c of s) if (c.length === 1 && c.charCodeAt(0) >= 0xd800 && c.charCodeAt(0) <= 0xdfff) invalidFormat();
}

export function parseRtfBytes(bytes: Uint8Array, name: string): ParsedBook {
  if (bytes.length > 4 * 1024 * 1024) oversizedFormat();
  // ISO-8859-1 via code units, not TextDecoder latin1's Windows-1252 mapping:
  // keep literal bytes intact until the active RTF code page is known.
  let source = '';
  for (let i=0;i<bytes.length;i+=8192) source+=String.fromCharCode(...bytes.subarray(i,i+8192));
  source=source.trim();
  if (!/^\{\\rtf1(?:[\s\\{}])/.test(source)) invalidFormat();

  const out = new FormatBlocks();
  const fonts = new Map<number,number>();
  const styles = new Map<number,{ level?:number;base?:number }>();
  const decoders = new Map<number,TextDecoder>();
  const stack: State[] = [];
  let st: State = { dest:'body',start:true,starred:false,uc:1,cp:1252,hidden:false,captured:'' };
  let rootSeen=false,rootClosed=false, skip=0, pos=0, tokens=0;
  let paragraph='', paragraphLevel:number|undefined, paragraphHasText=false, title='',author='';
  let textChars=0, defaultFont:number|undefined;

  function styleLevel(id: number | undefined): number | undefined {
    const seen=new Set<number>();
    while(id!==undefined && !seen.has(id) && seen.size<32){
      seen.add(id);const s=styles.get(id);
      if(s?.level!==undefined)return s.level;id=s?.base;
    }
    return undefined;
  }
  function add(s:string):void {
    if(!s)return;
    if(st.dest==='title'||st.dest==='author'||st.dest==='styles'){
      st.captured+=s;
      if(st.captured.length>4096)oversizedFormat();
      return;
    }
    if(st.dest!=='body'||st.hidden)return;
    if(!paragraphHasText && s.trim()){
      paragraphLevel=st.outline??styleLevel(st.style);
      paragraphHasText=true;
    }
    paragraph+=s;textChars+=s.length;
    if(textChars>2*1024*1024)oversizedFormat();
  }
  function flush():void {
    validateUnicode(paragraph);
    out.add(paragraph,paragraphLevel!==undefined&&paragraphLevel<9?paragraphLevel:undefined);
    paragraph='';paragraphLevel=undefined;paragraphHasText=false;
  }
  function char(s:string):void {
    if(skip>0){skip--;return;}
    add(s);
  }
  function byte(b:number):void {
    if(skip>0){skip--;return;}
    if(st.dest==='skip'||st.dest==='fonts'||st.dest==='info'||st.dest==='field'||st.hidden)return;
    const fontCp=st.font===undefined?undefined:fonts.get(st.font);
    if(fontCp===-1)unsupportedFormat();
    if(b<0x80){
      if(b===9){add(' ');return;}
      if(b<32||b===127)invalidFormat();
      add(String.fromCharCode(b));return;
    }
    const cp=fontCp || st.cp;
    const encoding=supportedCp(cp);
    if(!encoding)unsupportedFormat();
    const decoder=decoders.get(cp)??new TextDecoder(encoding);
    decoders.set(cp,decoder);const decoded=decoder.decode(Uint8Array.of(b));
    if(decoded.includes('\ufffd'))unsupportedFormat();
    add(decoded);
  }
  function close():void {
    if(!stack.length)invalidFormat();
    if(st.dest==='styles'&&st.defineStyle!==undefined){
      styles.set(st.defineStyle,{level:st.outline??headingName(st.captured),base:st.basedOn});
    }
    if(st.dest==='title')title=st.captured;
    if(st.dest==='author')author=st.captured;
    const parent=stack.pop()!;
    // Text nested inside metadata/style group contributes to its parent;
    // destination entry itself does not leak into the normal body.
    if(['title','author','styles'].includes(st.dest)&&parent.dest===st.dest&&st.defineStyle===parent.defineStyle){
      parent.captured+=st.captured;
    }
    st=parent;skip=0;
    if(!stack.length){rootClosed=true;flush()}
  }
  function destination(word:string):boolean{
    if(!st.start)return false;
    st.start=false;
    if(st.dest==='skip')return true;
    if(word==='fonttbl'){st.dest=st.dest==='body'?'fonts':'skip';return true}
    if(word==='stylesheet'){st.dest=st.dest==='body'?'styles':'skip';return true}
    if(word==='info'){st.dest=st.dest==='body'?'info':'skip';return true}
    if(st.dest==='info'){
      st.dest=word==='title'?'title':word==='author'?'author':'skip';return true;
    }
    if(word==='field'){st.dest=st.dest==='body'?'field':'skip';return true}
    if(word==='fldrslt'&&st.dest==='field'){st.dest='body';return true}
    if(DESTINATIONS.has(word)||st.starred){st.dest='skip';return true}
    return false;
  }
  function control(word:string,n:number|undefined):void {
    if(destination(word))return;
    if(st.dest==='skip'||st.dest==='info'||st.dest==='field')return;
    if(word==='rtf'){if(n!==1)unsupportedFormat();return}
    if(word==='ansicpg'){
      if(n===undefined||!supportedCp(n))unsupportedFormat();st.cp=n;return;
    }
    if(['mac','pc','pca'].includes(word))unsupportedFormat();
    if(word==='ansi'){st.cp=1252;return}
    if(word==='uc'){
      if(n===undefined||n<0||n>16)invalidFormat();st.uc=n;return;
    }
    if(word==='u'){
      if(n===undefined||n< -32768||n>65535)invalidFormat();
      add(String.fromCharCode(n&0xffff));skip=st.uc;return;
    }
    if(word==='upr'||word==='ud'||word==='fromhtml')unsupportedFormat();
    if(word==='deff'&&n!==undefined&&st.dest==='body'){defaultFont=n;st.font=n;return}
    if(word==='f'&&n!==undefined){
      if(st.dest==='fonts'){st.defineFont=n;fonts.set(n,0)}else st.font=n;
      return;
    }
    if(word==='fcharset'&&st.dest==='fonts'&&st.defineFont!==undefined&&n!==undefined){
      fonts.set(st.defineFont,FONT_CODEPAGES[n]??-1);return;
    }
    if(word==='cpg'&&st.dest==='fonts'&&st.defineFont!==undefined&&n!==undefined){fonts.set(st.defineFont,n);return}
    if(word==='s'&&n!==undefined){
      if(st.dest==='styles')st.defineStyle=n;else st.style=n;
      return;
    }
    if(word==='sbasedon'&&st.dest==='styles'){st.basedOn=n;return}
    if(word==='outlinelevel'){
      if(n===undefined||n<0||n>9)invalidFormat();st.outline=n;
      if(st.dest==='body'&&paragraphHasText)paragraphLevel=n;
      return;
    }
    if(st.dest==='fonts')return;
    if(word==='pard'){st.outline=undefined;st.style=undefined;return}
    if(word==='plain'){st.hidden=false;st.font=defaultFont;return}
    if(word==='v'||word==='deleted'){st.hidden=n!==0;return}
    if(word==='par'||word==='row'||word==='page'||word==='sect'){
      if(st.dest==='body'&&!st.hidden)flush();else if(st.dest==='title'||st.dest==='author'||st.dest==='styles')add(' ');
      return;
    }
    if(Object.hasOwn(SYMBOL_WORDS,word))char(SYMBOL_WORDS[word]);
    // Other formatting controls are intentionally not rendered.
  }

  while(pos<source.length){
    if(++tokens>4_000_000)oversizedFormat();
    const c=source[pos++];
    if(rootClosed){if(!/\s/.test(c))invalidFormat();continue}
    if(c==='{'){
      if(skip>0)invalidFormat();
      if(stack.length>=MAX_FORMAT_DEPTH)oversizedFormat();
      if(!rootSeen)rootSeen=true;
      stack.push(st);
      st={...st,start:true,starred:false,captured:''};skip=0;
      continue;
    }
    if(c==='}'){if(skip>0)invalidFormat();close();continue}
    if(!rootSeen||!stack.length)invalidFormat();
    if(c==='\r'||c==='\n')continue;
    if(c!=='\\'){
      if(st.start&&!/\s/.test(c))st.start=false;
      byte(c.charCodeAt(0));continue;
    }
    if(pos>=source.length)invalidFormat();
    const symbol=source[pos++];
    if(symbol==='*'){if(skip>0)invalidFormat();if(st.start)st.starred=true;else invalidFormat();continue}
    if(symbol==="'"){
      const hex=source.slice(pos,pos+2);if(!/^[0-9a-f]{2}$/i.test(hex))invalidFormat();pos+=2;st.start=false;byte(parseInt(hex,16));continue;
    }
    if(!/[a-z]/i.test(symbol)){
      st.start=false;
      if(symbol==='\\'||symbol==='{'||symbol==='}')char(symbol);
      else if(symbol==='~')char(' ');
      else if(symbol==='_')char('‑');
      else if(symbol==='-'){if(skip>0)skip--}
      else if(symbol==='\r'||symbol==='\n'){/* line formatting */}
      else unsupportedFormat();
      continue;
    }
    const start=pos-1;
    while(pos<source.length&&/[a-z]/i.test(source[pos])){pos++;if(pos-start>64)invalidFormat()}
    const word=source.slice(start,pos).toLowerCase();
    const ns=pos;if(source[pos]==='-')pos++;
    const digits=pos;while(pos<source.length&&/\d/.test(source[pos])){pos++;if(pos-digits>10)invalidFormat()}
    if(pos===digits&&digits!==ns)invalidFormat();
    const n=pos>digits?Number(source.slice(ns,pos)):undefined;
    if(source[pos]===' ')pos++;
    if(n!==undefined&&!Number.isSafeInteger(n))invalidFormat();
    if(skip>0&&!Object.hasOwn(SYMBOL_WORDS,word))invalidFormat();
    if(word==='bin'){
      if(n===undefined||n<0||pos+n>source.length)invalidFormat();
      if(st.dest!=='skip'&&st.dest!=='fonts')unsupportedFormat();
      pos+=n;continue;
    }
    control(word,n);
  }
  if(!rootSeen||!rootClosed||stack.length)invalidFormat();
  validateUnicode(title);validateUnicode(author);
  return out.finish(name,title,author);
}

export async function parseRtfFile(file: File): Promise<ParsedBook> {
  return parseRtfBytes(await readFormatBytes(file), file.name);
}
