import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractArticleText, handleExtract } from './index';

const first = 'Перше речення цієї навчальної статті пояснює як працює спокійне читання.';
const second = 'Друге речення продовжує думку і додає читачеві ще один простий приклад.';
const third = 'Останнє речення має залишитися в готовому тексті без рекламних вставок.';
const noise = 'Зайвий текст стороннього коментаря не належить основній навчальній статті.';
const related = 'Стороння рекомендація пропонує зовсім інший матеріал на цьому сайті.';
const p = (text: string) => '<p>'+text+'</p>';
const content = p(first)+p(second)+p(third);
const article = (body: string, head='') => '<html><head><title>Тиха нотатка</title>'+head+'</head><body><article>'+body+'</article></body></html>';
const root='https://example.invalid/story';
function post(url=root, followPages=false, firstPageDigest?:string):Request {
  return new Request('https://plyn.test/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,followPages,firstPageDigest})});
}
function mock(pages: Record<string, string|Response>){
  const spy=vi.fn(async(input: RequestInfo | URL)=>{
    const value=pages[String(input)];
    if(value===undefined)throw new Error('unplanned request: '+String(input));
    return typeof value==='string'?new Response(value,{headers:{'content-type':'text/html; charset=utf-8'}}):value;
  });
  vi.stubGlobal('fetch',spy);
  return spy;
}
afterEach(()=>vi.unstubAllGlobals());
async function continued(url=root){
  const initial=await (await handleExtract(post(url))).json();
  vi.mocked(fetch).mockClear();
  return post(url,true,initial.firstPageDigest);
}

describe('0.42 single-page article extraction',()=>{
  it('preserves clean controls and substantive wrapper names',()=>{
    expect(extractArticleText(article('<div class="entry-content social-ready">'+content+'</div>'))).toBe([first,second,third].join('\n\n'));
  });
  it('skips nested comments and related containers without swallowing sibling article text',()=>{
    expect(extractArticleText(article(p(first)+'<div class="comments"><div class="thread">'+p(noise)+'</div></div>'+p(second)+'<section class="read-also"><section class="item">'+p(related)+'</section></section>'+p(third)))).toBe([first,second,third].join('\n\n'));
  });
  it('keeps short real headings and paragraphs, and does not inject punctuation whitespace',()=>{
    const html=article('<h2>Початок</h2>'+p('У тексті є <strong>важливе слово</strong>, а після нього — кома.')+p('Чому?')+p(second));
    expect(extractArticleText(html)).toBe(['Початок','У тексті є важливе слово, а після нього — кома.','Чому?',second].join('\n\n'));
  });
  it('prefers meaningful main article over unrelated earlier teaser and ignores hidden text',()=>{
    const html='<article>'+p(related.repeat(6))+'</article><main><article>'+p(first)+'<div hidden>'+p(noise)+'</div><section aria-hidden="true">'+p(related)+'</section>'+p(second)+p(third)+'</article></main>';
    expect(extractArticleText(html)).toBe([first,second,third].join('\n\n'));
  });
  it('does not mistake a login wall for a readable article',async()=>{
    mock({[root]:'<html><body><form><input type="password"></form><div class="login"><p>Sign in to continue accessing the full original article content on our site.</p><p>This page is restricted and requires an active subscription before you can read the whole article.</p></div></body></html>'});
    const res=await handleExtract(post());
    expect(res.status).toBe(422);expect(await res.json()).toEqual({code:'login_required'});
  });
  it('returns trustworthy explicit author/date, omits ambiguous invalid values',async()=>{
    const head='<meta name="author" content="Вигадана Авторка"><meta property="article:published_time" content="2026-12-01T10:00:00Z">';
    mock({[root]:article(content,head)});
    expect(await (await handleExtract(post())).json()).toMatchObject({author:'Вигадана Авторка',publishedAt:'2026-12-01T10:00:00Z'});
    mock({[root]:article(content,'<meta name="author" content="One"><meta name="author" content="Two"><meta property="article:published_time" content="2026-02-31">')});
    const result=await (await handleExtract(post())).json();
    expect(result).not.toHaveProperty('author');expect(result).not.toHaveProperty('publishedAt');
  });
});

describe('0.42 multipage explicit consent',()=>{
  it('returns only first page and indicates available continuation without extra fetch',async()=>{
    const fetch=mock({[root]:article(p(first)+p(second),'<link rel="next" href="/story?page=2">'),[root+'?page=2']:article(p(third))});
    const res=await (await handleExtract(post())).json();
    expect(res).toMatchObject({text:first+'\n\n'+second,continuation:'available',pages:1});
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('only on explicit consent follows same-origin rel-next and deduplicates overlapping paragraphs',async()=>{
    const fetch=mock({[root]:article(p(first)+p(second),'<link rel="next" href="/story?page=2">'),[root+'?page=2']:article(p(second)+p(third))});
    const res=await (await handleExtract(await continued())).json();
    expect(res).toMatchObject({text:[first,second,third].join('\n\n'),pages:2,continuation:'complete'});
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('does not follow cross-origin next links and preserves first-page text',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="https://elsewhere.invalid/story2">')});
    const data=await (await handleExtract(await continued())).json();
    expect(data).toMatchObject({continuation:'partial',pages:1,text:[first,second,third].join('\n\n')});expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('stops same-origin continuation redirects before requesting any other origin',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="/story?page=2">'),[root+'?page=2']:new Response(null,{status:302,headers:{location:'https://example.org/elsewhere'}})});
    const data=await (await handleExtract(await continued())).json();
    expect(data).toMatchObject({continuation:'partial',pages:1});expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('rejects loop and repeated-page content without pretending it is complete',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="/story?page=2">'),[root+'?page=2']:article(content,'<link rel="next" href="/story?page=3">')});
    const data=await (await handleExtract(await continued())).json();
    expect(data).toMatchObject({continuation:'partial',pages:1});expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('retains previously imported text on later login wall, never bypasses it',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="/story?page=2">'),[root+'?page=2']:new Response('Forbidden',{status:403})});
    expect(await (await handleExtract(await continued())).json()).toMatchObject({text:[first,second,third].join('\n\n'),continuation:'partial',pages:1});
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('bounded continuation and difficult markup',()=>{
  it('rejects a structurally hidden or comment next link, ignores raw script fake closing tag',async()=>{
    const html=article(p(first)+'<script>var text="</scripture><p>LEAK</p><link rel=next href=/else>";</script>'+
      '<div hidden data-href=/path/>'+p(noise)+'<a rel="next" href="/hidden">Next</a></div>'+
      '<div class="comments"><a rel="next" href="/comment2">Next</a></div>'+p(second)+p(third));
    const fetch=mock({[root]:html});
    const data=await (await handleExtract(post(root,false))).json();
    expect(data.text).toBe([first,second,third].join('\n\n'));
    expect(data).not.toHaveProperty('continuation');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('conflicting next links are partial, and fragment-only self link stops',async()=>{
    let fetch=mock({[root]:article(content,'<link rel="next" href="/p2"><link rel="next" href="/p3">')});
    expect(await (await handleExtract(await continued())).json()).toMatchObject({continuation:'partial',partialReason:'unsafe_next'});
    expect(fetch).toHaveBeenCalledTimes(1);
    fetch=mock({[root]:article(content,'<link rel="next" href="#top">')});
    expect(await (await handleExtract(await continued())).json()).toMatchObject({continuation:'partial',partialReason:'cycle'});
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('hard-caps at three genuine pages and charges rate limit for each additional page',async()=>{
    const p2=root+'?page=2',p3=root+'?page=3';
    const fetch=mock({[root]:article(p(first),'<link rel="next" href="?page=2">'),[p2]:article(p(second),'<link rel="next" href="?page=3">'),[p3]:article(p(third),'<link rel="next" href="?page=4">')});
    const limit=vi.fn(async()=>({success:true}));
    const data=await (await handleExtract(await continued(),{EXTRACT_RATE_LIMITER:{limit}})).json();
    expect(data).toMatchObject({pages:3,continuation:'partial',partialReason:'limit',text:[first,second,third].join('\n\n')});
    expect(fetch).toHaveBeenCalledTimes(3);expect(limit).toHaveBeenCalledTimes(3);
  });
  it('does not fetch later page when additional rate charge is refused',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="/story?page=2">')});
    const limit=vi.fn().mockResolvedValueOnce({success:true}).mockResolvedValueOnce({success:false});
    const data=await (await handleExtract(await continued(),{EXTRACT_RATE_LIMITER:{limit}})).json();
    expect(data).toMatchObject({pages:1,continuation:'partial',partialReason:'unavailable'});expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('caps all six HTTP requests including redirect hops across pages',async()=>{
    const pages:Record<string,string|Response>={[root]:article(p(first),'<link rel="next" href="/p2">')};
    for(let i=2;i<=6;i++)pages['https://example.invalid/p'+i]=new Response(null,{status:302,headers:{location:'/p'+(i+1)}});
    const fetch=mock(pages);
    expect(await (await handleExtract(await continued())).json()).toMatchObject({pages:1,continuation:'partial',partialReason:'limit'});
    expect(fetch).toHaveBeenCalledTimes(6);
  });
  it('enforces cumulative streamed body budget, not merely per page',async()=>{
    const padded='<!--'+' '.repeat(1_100_000)+'-->';
    const fetch=mock({[root]:article(content,'<link rel="next" href="?page=2">')+padded,[root+'?page=2']:article(p(third.replace('Останнє','Четверте')))+padded});
    const data=await (await handleExtract(await continued())).json();
    expect(data).toMatchObject({pages:1,continuation:'partial',partialReason:'limit'});
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('stops before extra fetch once wall deadline passes',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="?page=2">')});
    const request=await continued();
    const clock=vi.spyOn(performance,'now');
    let n=0;clock.mockImplementation(()=>n++<6?0:16_000);
    try{
      const data=await (await handleExtract(request)).json();
      expect(data).toMatchObject({pages:1,continuation:'partial',partialReason:'limit'});
      expect(fetch).toHaveBeenCalledTimes(1);
    }finally{clock.mockRestore()}
  });
  it('bounds malformed deep markup, rejects credential-bearing URL without fetch',async()=>{
    let fetch=mock({[root]:article('<div>'.repeat(140)+content+'</div>'.repeat(140))});
    expect((await handleExtract(post())).status).toBe(413);expect(fetch).toHaveBeenCalledTimes(1);
    fetch=mock({});
    expect((await handleExtract(post('https://a:b@example.invalid/story'))).status).toBe(400);expect(fetch).not.toHaveBeenCalled();
  });
});

describe('markup fidelity controls',()=>{
  it('keeps real article paragraph starting with former boilerplate words and nested templates inert',()=>{
    const legitimate='Read more about the following experiment, which is described here in full detail.';
    const html=article(p(first)+'<template><template>'+p(noise)+'</template>'+p(related)+'</template>'+p(legitimate)+p(third));
    expect(extractArticleText(html)).toBe([first,legitimate,third].join('\n\n'));
  });
  it('does not let a secondary article card steal main-region body paragraphs',()=>{
    expect(extractArticleText('<main>'+p(first)+p(second)+'<article>'+p(related)+'</article>'+p(third)+'</main>')).toBe([first,second,third].join('\n\n'));
  });
  it('ignores fake metadata in scripts and uses actual quoted title, with conservative wall handling',async()=>{
    const html='<html><head><script>var x=\'<meta property="og:title" content="FAKE"><meta name="author" content="FAKE">\';</script><title>Real &amp; title</title><meta name="author" content="Actual"></head><body><article>'+content+'</article></body></html>';
    mock({[root]:html});
    expect(await (await handleExtract(post())).json()).toMatchObject({title:'Real & title',author:'Actual'});
    mock({[root]:'<main><form><input type=password></form><p>Sign in to continue.</p><p>Only subscribers may read the rest of the article, please login.</p></main>'});
    expect(await (await handleExtract(post())).json()).toMatchObject({code:'login_required'});
  });
});

it('raw closing-tag offsets remain correct with Unicode whose lowercase length differs',()=>{
  expect(extractArticleText(article(p('İstanbul — важливий приклад для цієї навчальної статті.')+
    '<SCRIPT>not reader text</SCRIPT>'+p(third)))).toBe('İstanbul — важливий приклад для цієї навчальної статті.\n\n'+third);
});

it('keeps intentional repeated non-boundary paragraphs and removes a multi-block overlap',async()=>{
  const fourth='Четвертий абзац додає новий матеріал до нашого навчального прикладу.';
  mock({[root]:article(p(first)+p(second)+p(third),'<link rel="next" href="?page=2">'),
    [root+'?page=2']:article(p(second)+p(third)+p(fourth)+p(first))});
  expect(await (await handleExtract(await continued())).json()).toMatchObject({text:[first,second,third,fourth,first].join('\n\n'),pages:2,continuation:'complete'});
});
it('rejects an unusually large incoming URL request before any upstream fetch',async()=>{
  const fetch=mock({});
  const res=await handleExtract(post('https://example.invalid/'+('a'.repeat(9000))));
  expect(await res.json()).toEqual({code:'invalid_request'});expect(fetch).not.toHaveBeenCalled();
});

it('fails dense markup cheaply and flags exceptionally long visible text as truncated',async()=>{
  let fetch=mock({[root]:article('<b>x</b>'.repeat(8500))});
  expect((await handleExtract(post())).status).toBe(413);expect(fetch).toHaveBeenCalledTimes(1);
  fetch=mock({[root]:article(p('Long words '.repeat(20000)))});
  const result=await (await handleExtract(post())).json();
  expect(result).toMatchObject({truncated:true,pages:1});
  expect(result.text.length).toBeLessThanOrEqual(120000);expect(fetch).toHaveBeenCalledTimes(1);
});

describe('reviewer origin, first-page identity and restricted content',()=>{
  it('pins the initial reread to the exact origin authorized for continuation',async()=>{
    const alternate='https://different.invalid/article';
    const pages={[root]:new Response(null,{status:302,headers:{location:alternate}}),[alternate]:article(content,'<link rel="next" href="?page=2">'),[alternate+'?page=2']:article(p('A genuinely different website could return its own article.'))};
    const fetch=mock(pages);
    const result=await handleExtract(post(root,true,'a'.repeat(64)));
    expect(result.status).toBe(400);expect(await result.json()).toMatchObject({code:'blocked_host'});
    expect(fetch.mock.calls.map(([input])=>String(input))).toEqual([root]);
    // Ordinary first import retains the pre-existing checked redirect contract.
    const ordinary=mock(pages);
    const normal=await (await handleExtract(post(root,false))).json();
    expect(normal).toMatchObject({sourceUrl:alternate,continuation:'available'});
    expect(ordinary.mock.calls.map(([input])=>String(input))).toEqual([root,alternate]);
  });
  it('never returns an article-shaped login or subscription wall even with no rel-next',async()=>{
    const wall=article(p('Sign in to continue.')+p('Only subscribers may read the rest of this article after they activate their account.')+p(related));
    for(const followed of [false,true]){
      const fetch=mock({[root]:wall});
      const result=await handleExtract(post(root,followed,followed?'a'.repeat(64):undefined));
      expect(result.status).toBe(422);expect(await result.json()).toEqual({code:'login_required'});
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });
  it('stops before appending later article-shaped subscription wall even if it declares no next page',async()=>{
    const fetch=mock({[root]:article(content,'<link rel="next" href="?page=2">'),[root+'?page=2']:article(p('Subscribe to read this article.')+p(related))});
    const result=await (await handleExtract(await continued())).json();
    expect(result).toMatchObject({pages:1,continuation:'partial',partialReason:'unavailable',text:[first,second,third].join('\n\n')});
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('returns identical SHA-256 first-page identity across valid continuation, changes on changed snapshot',async()=>{
    const pages={[root]:article(p(first)+p(second),'<link rel="next" href="?page=2">'),[root+'?page=2']:article(p(third))};
    mock(pages);
    const initial=await (await handleExtract(post())).json();
    const full=await (await handleExtract(post(root,true,initial.firstPageDigest))).json();
    expect(initial.firstPageDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(full.firstPageDigest).toBe(initial.firstPageDigest);
    mock({[root]:article(p(second)+p(first),'<link rel="next" href="?page=2">'),[root+'?page=2']:article(p(third))});
    const result=await (await handleExtract(post(root,true,initial.firstPageDigest))).json();
    expect(result.firstPageDigest).not.toBe(initial.firstPageDigest);
    expect(result).toMatchObject({pages:1,continuation:'partial'});
  });
  it('head metadata ignores inert templates, hidden metas and hidden title',async()=>{
    const html='<html><head><title hidden>Fake hidden title</title><title>Real title</title>'+
      '<meta name="author" content="Real Author">'+
      '<meta hidden name="author" content="Fake Author"><meta name="author" aria-hidden="true" content="Other Fake">'+
      '<template><meta property="article:published_time" content="2026-07-01"><meta name="author" content="Bogus"><title>Fake template title</title></template>'+
      '<meta property="article:published_time" content="2026-12-01"></head><body><article>'+content+'</article></body></html>';
    mock({[root]:html});
    expect(await (await handleExtract(post())).json()).toMatchObject({title:'Real title',author:'Real Author',publishedAt:'2026-12-01'});
  });
});

it('first-page identity includes the explicit continuation relation, not just text',async()=>{
  mock({[root]:article(content,'<link rel="next" href="?page=2">')});
  const initial=await (await handleExtract(post())).json();
  mock({[root]:article(content,'<link rel="next" href="/other-article">')});
  const changed=await (await handleExtract(post())).json();
  expect(initial.text).toBe(changed.text);
  expect(initial.firstPageDigest).not.toBe(changed.firstPageDigest);
});

it('requires a lowercase SHA-256 prior public snapshot before any continuation fetch',async()=>{
  const fetch=mock({});
  for(const digest of [undefined,'','abc','A'.repeat(64)]){
    expect(await (await handleExtract(post(root,true,digest))).json()).toEqual({code:'invalid_request'});
  }
  expect(fetch).not.toHaveBeenCalled();
});

it('does not request changed content or a changed same-origin next relation',async()=>{
  mock({[root]:article(content,'<link rel="next" href="?page=2">')});
  const initial=await (await handleExtract(post())).json();
  for(const html of [article(p(second)+p(first),'<link rel="next" href="?page=2">'),article(content,'<link rel="next" href="/different">')]){
    const fetch=mock({[root]:html,[root+'?page=2']:article(p(third)),'https://example.invalid/different':article(p(third))});
    const res=await (await handleExtract(post(root,true,initial.firstPageDigest))).json();
    expect(res).toMatchObject({pages:1,continuation:'partial',partialReason:'unavailable'});
    expect(res.firstPageDigest).not.toBe(initial.firstPageDigest);
    expect(fetch.mock.calls.map(([input])=>String(input))).toEqual([root]);
  }
});
