import { sanitizeArticleAuthor, sanitizePublishedAt } from '../src/core/models/articleMetadata';

/** Bounded HTML text extraction, not a renderer or complete HTML5 DOM. */
const MAX_DEPTH = 128;
const MAX_TOKENS = 30_000;
const MAX_VISIBLE_CHARS = 150_000;
const MAX_MARKUP_DELIMITERS = 16_000;
const MAX_TAG_CHARS = 8192;
const MAX_BLOCKS = 30_000;
const MAX_LINKS = 32;
const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const RAW = new Set(['script','style','noscript','textarea']);
const EXCLUDED = new Set(['nav','header','footer','aside','form','dialog','svg','iframe','object','audio','video','select','button','canvas','template']);
const SEMANTIC = new Set(['p','h1','h2','h3','h4','h5','h6','blockquote','li','pre','figcaption','td','th']);
const BLOCK = new Set([...SEMANTIC,'main','article','body','div','section','ul','ol','table','tr','figure','address','dl','dt','dd','hr','header','footer','aside','nav','form','dialog','template']);
const BOILERPLATE = /^(?:читайте також|читай також|підписуйтесь на|підписатися на|поділитися|read also|read more|related articles|share this|subscribe to|cookie policy|accept all cookies|sign in to continue|log in to read)/i;
// Exact lexical class/id tokens, never arbitrary substring matching
// (e.g. a real 'entry-content social-ready' body must be preserved).
const NOISE_TOKEN = /^(?:related(?:[-_](?:articles|posts|content|items|list|block|links|news))?|read[-_]?(?:also|more)|comments?(?:[-_](?:list|section|thread|container|wrapper))?|cookie(?:[-_](?:banner|consent|notice))?|newsletter|subscribe|sidebar|promo|banner|advert(?:isement)?|menu|breadcrumb|recommend(?:ations)?|share(?:[-_]buttons)?|social(?:[-_]buttons)?)$/i;

export class ArticleMarkupLimit extends Error {}
type Decode = (value: string) => string;
type Frame = { tag: string; excluded: boolean; hidden: boolean; main?: number; article?: number; semantic: boolean; head: boolean; nextAllowed: boolean };
type Block = { text: string; main?: number; article?: number; semantic: boolean };
type Attrs = Map<string,string>;
export interface MarkupResult { scanTruncated:boolean; title?:string; text: string; readingScope: boolean; articleScope:boolean; author?: string; publishedAt?: string; nextHrefs: string[]; ambiguousNext: boolean }

function attrs(raw: string, decode: Decode): Attrs {
  const result = new Map<string,string>();
  const pattern = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g;
  let match: RegExpExecArray|null;
  while ((match = pattern.exec(raw))) {
    const key = match[1].toLowerCase();
    if (!result.has(key)) result.set(key, decode(match[2] ?? match[3] ?? match[4] ?? ''));
  }
  return result;
}

function tagEnd(html: string, from: number): number {
  let quote='';
  const end=Math.min(html.length,from+MAX_TAG_CHARS);
  for (let i=from;i<end;i++) {
    const c=html[i];
    if(quote){if(c===quote)quote='';continue}
    if(c==='"'||c==="'"){quote=c;continue}
    if(c==='>')return i;
  }
  if(end<html.length)throw new ArticleMarkupLimit('tag');
  return -1;
}

function hiddenBy(a: Attrs): boolean {
  return a.has('hidden') || a.get('aria-hidden')?.toLowerCase()==='true' ||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)(?:\s*!important)?\s*(?:;|$)/i.test(a.get('style')??'');
}
function noiseBy(a: Attrs): boolean {
  return [a.get('class'),a.get('id')].some(value => value?.split(/\s+/).some(token=>NOISE_TOKEN.test(token)));
}
function unique(values: string[], sanitize: (s:unknown)=>string|undefined): string|undefined {
  const cleaned = new Set(values.map(sanitize));
  return cleaned.size===1 ? [...cleaned][0] : undefined;
}

function chooseScope(blocks: Block[], key: 'main'|'article'): Block[] {
  const groups = new Map<number,Block[]>();
  for (const block of blocks) {
    const id=block[key];
    if(id===undefined)continue;
    const group=groups.get(id)??[]; group.push(block);groups.set(id,group);
  }
  // Multiple real paragraphs are stronger than one long teaser; prefer the
  // meaningful main region over unrelated earlier article cards.
  let best:Block[]|undefined,bestScore=-1;
  for (const group of groups.values()) {
    const chars=group.reduce((n,b)=>n+b.text.length,0);
    if(chars<40)continue;
    const meaningful=group.filter(b=>b.semantic && b.text.length>=25).length;
    const score=meaningful*100_000+Math.min(chars,99_999);
    if(score>bestScore){best=group;bestScore=score}
  }
  if(key==='article'&&best&&blocks.some(b=>b.main!==undefined)){
    const outside=blocks.filter(b=>b.article===undefined);
    const meaningful=(group:Block[])=>group.filter(b=>b.semantic&&b.text.length>=25).length;
    if(meaningful(outside)>meaningful(best))return outside;
  }
  return best??blocks;
}

/** Scan once; nested hidden/noise ancestry is never flattened back into text. */
export function scanArticleMarkup(html: string, decode: Decode): MarkupResult {
  // Cheap preflight before allocating frames for a densely malformed markup
  // document. Includes raw-text delimiters conservatively; fail honestly.
  let delimiter=-1,count=0;
  while((delimiter=html.indexOf('<',delimiter+1))>=0)if(++count>MAX_MARKUP_DELIMITERS)throw new ArticleMarkupLimit('markup');

  const stack:Frame[]=[{tag:'',excluded:false,hidden:false,semantic:false,head:false,nextAllowed:true}];
  const blocks:Block[]=[];
  const authors:string[]=[], dates:string[]=[], titles:string[]=[], ogTitles:string[]=[], nextHrefs:string[]=[];
  let ambiguousNext=false, nextScope=0, tokens=0, pos=0, bodySeen=false,visibleChars=0,scanTruncated=false;
  let pending:string[]=[], pendingFrame:Frame|undefined;
  function flush(){
    if(!pending.length)return;
    const text=decode(pending.join('')).replace(/\s+/g,' ').trim();
    if(text&&pendingFrame&&(!BOILERPLATE.test(text)||(pendingFrame.semantic&&(pendingFrame.main!==undefined||pendingFrame.article!==undefined)))){
      if(blocks.length>=MAX_BLOCKS)throw new ArticleMarkupLimit('blocks');
      blocks.push({text,main:pendingFrame.main,article:pendingFrame.article,semantic:pendingFrame.semantic});
    }
    pending=[];pendingFrame=undefined;
  }
  function append(text:string){
    const f=stack[stack.length-1];
    if(f.excluded||f.head||!text)return;
    if(!pendingFrame)pendingFrame=f;
    const free=MAX_VISIBLE_CHARS-visibleChars;
    if(text.length>free){pending.push(text.slice(0,free));visibleChars+=free;scanTruncated=true;return}
    pending.push(text);visibleChars+=text.length;
  }
  function close(tag:string){
    let i=stack.length-1;while(i>0&&stack[i].tag!==tag)i--;
    if(i===0)return;
    if(BLOCK.has(tag)||stack.slice(i).some(f=>BLOCK.has(f.tag)))flush();
    stack.length=i;
  }
  const tagStart=/<\/?([A-Za-z][A-Za-z0-9:-]*)/y;
  while(pos<html.length&&!scanTruncated){
    if(++tokens>MAX_TOKENS)throw new ArticleMarkupLimit('tokens');
    const at=html.indexOf('<',pos);
    if(at<0){append(html.slice(pos));break}
    if(at>pos)append(html.slice(pos,at));
    pos=at;
    if(html.startsWith('<!--',at)){
      const end=html.indexOf('-->',at+4);pos=end<0?html.length:end+3;continue;
    }
    tagStart.lastIndex=at;
    const start=tagStart.exec(html);
    if(!start){
      // Skip declarations, but a literal less-than sign in prose is text.
      if(html[at+1]==='!'){const end=tagEnd(html,at+2);pos=end<0?html.length:end+1;continue}
      append('<');pos++;continue;
    }
    if(start[0].length>MAX_TAG_CHARS)throw new ArticleMarkupLimit("tag");
    const end=tagEnd(html,at+start[0].length);
    if(end<0){append(html.slice(at));break}
    const tag=start[1].toLowerCase();
    pos=end+1;
    if(html[at+1]==='/'){close(tag);continue}
    const a=attrs(html.slice(at+start[0].length,end),decode);
    const f=stack[stack.length-1];
    const head=f.head||tag==='head';
    const hidden=f.hidden||hiddenBy(a),noise=noiseBy(a);
    if(tag==='body')bodySeen=true;
    // Only explicit metadata in the document head (or leading meta fragment).
    if(tag==='meta'&&!f.excluded&&!hidden&&!noise&&(head||(!bodySeen&&stack.length===1))){
      const name=(a.get('property')??a.get('name')??a.get('itemprop')??'').toLowerCase();
      const value=a.get('content');
      if(value!==undefined){
        if(name==='og:title')ogTitles.push(value);
        if(['author','article:author'].includes(name)&&!/^https?:\/\//i.test(value))authors.push(value);
        if(['article:published_time','datepublished'].includes(name))dates.push(value);
      }
    }
    // Explicit next relation only, never an arbitrary page-number link.
    if(!hidden&&f.nextAllowed&&!noise&&(tag==='link'||tag==='a')&&a.get('rel')?.toLowerCase().split(/\s+/).includes('next')){
      const href=a.get('href')?.trim();
      if(!href||href.length>2048||nextHrefs.length>=MAX_LINKS)ambiguousNext=true;
      else nextHrefs.push(href);
    }
    if(RAW.has(tag)||tag==='title'){
      const closePattern=new RegExp('</'+tag+'(?=[\\s/>])','ig');
      closePattern.lastIndex=pos;
      const closeAt=closePattern.exec(html)?.index??-1;
      // Skip raw text to its closing tag; no markup in it can supply content.
      const closeEnd=closeAt<0?-1:tagEnd(html,closeAt+tag.length+2);
      if(tag==='title'&&!f.excluded&&!hidden&&!noise&&(head||(!bodySeen&&stack.length===1))&&closeAt>=0)titles.push(decode(html.slice(pos,closeAt)).replace(/\s+/g,' ').trim());
      pos=closeEnd<0?html.length:closeEnd+1;
      continue;
    }
    if(tag==='br'){append(' ');continue}
    if(tag==='p'||tag==='li')close(tag); // common optional HTML end tags
    if(BLOCK.has(tag))flush();
    if(VOID.has(tag))continue;
    if(stack.length>=MAX_DEPTH)throw new ArticleMarkupLimit('depth');
    const parent=stack[stack.length-1];
    const excluded=parent.excluded||hidden||EXCLUDED.has(tag)||noise;
    stack.push({tag,excluded,hidden,head,main:!excluded&&(tag==='main'||a.get('role')==='main')?++nextScope:parent.main,
      article:!excluded&&tag==='article'?++nextScope:parent.article,semantic:parent.semantic||SEMANTIC.has(tag),
      nextAllowed:parent.nextAllowed&&!hidden&&!noise&&(!EXCLUDED.has(tag)||tag==='nav')});
  }
  flush();
  const main=chooseScope(blocks,'main');
  const selected=chooseScope(main,'article');
  // Short semantic blocks are meaningful; loose incidental labels are not.
  const hasSemantic=selected.some(b=>b.semantic);
  const reading=selected.filter(b=>b.semantic||!hasSemantic||b.text.length>=25);
  const cleanTitle=(value:unknown)=>typeof value==='string'&&value.trim()&&value.trim().length<=240?value.replace(/\s+/g,' ').trim():undefined;
  return {scanTruncated,title:unique(ogTitles,cleanTitle)??unique(titles,cleanTitle),text:reading.map(b=>b.text).join('\n\n'),readingScope:reading.some(b=>b.main!==undefined||b.article!==undefined),articleScope:reading.some(b=>b.article!==undefined),
    author:unique(authors,sanitizeArticleAuthor),publishedAt:unique(dates,sanitizePublishedAt),nextHrefs,ambiguousNext};
}
