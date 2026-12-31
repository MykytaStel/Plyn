import { en, expect, reader, storedDocs, test, uk } from './support/app';
import { specBook } from './support/fixtures';
import { readFileSync } from 'node:fs';
const golden = JSON.parse(readFileSync(new URL('../spec/parsers/formats.json', import.meta.url), 'utf8')) as { cases: Array<{ file:string;title:string;text:string;author?:string;chapters?:Array<{title:string;offset:number;level:number}> }> };

const input = 'input[type="file"][accept*=".docx"]';
for (const data of golden.cases) {
  test('new local format: '+data.file+' preserves reading text and chapter offsets', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: uk.library.filePickerLabel })).toBeVisible();
    await page.locator(input).setInputFiles(specBook('formats/'+data.file));
    await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(data.title);
    await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(data.text);
    await page.getByRole('button', { name: uk.library.start }).click();
    await expect(reader(page)).toBeVisible();
    const [doc] = await storedDocs(page);
    expect(doc.text).toBe(data.text);
    expect(doc.author).toBe(data.author);
    expect(doc.chapters).toEqual(data.chapters);
    for (const c of doc.chapters ?? []) expect(doc.text.slice(c.offset,c.offset+c.title.length)).toBe(c.title);
  });
}

test('saved HTML is inert text: no external or same-origin resource requests', async ({ page }) => {
  const attempted: string[]=[];
  page.on('request', r=>{if(/format-leak|example\.invalid/.test(r.url()))attempted.push(r.url())});
  await page.goto('/');
  const html='<head><title>Safe note</title><meta http-equiv="refresh" content="0;url=/format-leak/refresh"><link rel="stylesheet" href="/format-leak/css"><style>@import url("/format-leak/style");</style></head>'+
    '<script src="/format-leak/script">window.__formatExecuted=true</script><iframe src="/format-leak/frame"></iframe>'+
    '<img src="/format-leak/img" srcset="/format-leak/srcset 2x" onerror="window.__formatExecuted=true"><img src="https://example.invalid/format-leak">'+
    '<object data="/format-leak/object"></object><svg><image href="/format-leak/svg"></image></svg><video poster="/format-leak/poster"><source src="/format-leak/video"></video>'+
    '<h1>First</h1><p>Readable text.</p><h2>Second</h2><p>Next.</p><div hidden>Do not read.</div>';
  await page.locator(input).setInputFiles({name:'inert.html',mimeType:'text/html',buffer:Buffer.from(html)});
  await expect(page.getByLabel(uk.library.textLabel)).toHaveValue('First\n\nReadable text.\n\nSecond\n\nNext.');
  expect(attempted).toEqual([]);
  expect(await page.evaluate(()=>Boolean((window as unknown as {__formatExecuted?:boolean}).__formatExecuted))).toBe(false);
});

test.describe('new format errors preserve a prior draft',()=>{
  test.use({settings:{language:'en'}});
  test('invalid DOCX and unsupported RTF are clear, then a valid import recovers', async ({page})=>{
    await page.goto('/');
    const title=page.getByLabel(en.library.titleLabel), text=page.getByLabel(en.library.textLabel);
    await title.fill('Keep draft');await text.fill('Do not replace this text.');
    await page.locator(input).setInputFiles({name:'bad.docx',mimeType:'application/octet-stream',buffer:Buffer.from('not ZIP')});
    await expect(page.getByRole('status').filter({hasText:en.errors.format_invalid})).toBeVisible();
    await page.locator(input).setInputFiles({name:'bad.rtf',mimeType:'application/rtf',buffer:Buffer.from('{\\rtf1\\ansicpg932 unsupported}')});
    await expect(page.getByRole('status').filter({hasText:en.errors.format_unsupported})).toBeVisible();
    await expect(title).toHaveValue('Keep draft');await expect(text).toHaveValue('Do not replace this text.');
    await page.locator(input).setInputFiles(specBook('formats/quiet.docx'));
    await expect(title).toHaveValue('Тиха нотатка');
    await expect(text).toHaveValue(golden.cases.find(c=>c.file==='quiet.docx')!.text);
  });
});

test.describe('offline file formats',()=>{
  test.use({serviceWorkers:'allow'});
  test.skip(({browserName})=>browserName==='firefox','Firefox offline bypasses the service worker');
  test('after app installation, every new parser imports a local file without network',async({page,context})=>{
    await page.goto('/');
    await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;
      if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));
    });
    await context.setOffline(true);await page.reload();
    for(const data of golden.cases.filter(x=>x.file!=='legacy-uk.rtf')){
      await page.locator(input).setInputFiles(specBook('formats/'+data.file));
      await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(data.title);
      await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(data.text);
    }
  });
});

test('a requested URL finishing late cannot overwrite a newer local DOCX draft',async({page})=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve});
  await page.route('**/api/extract',async route=>{
    await gate;
    await route.fulfill({json:{title:'Stale article',text:'This is the older URL response.'}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:uk.library.fromUrl}).click();
  await page.getByLabel(uk.library.urlLabel).fill('https://example.invalid/article');
  const requested=page.waitForRequest('**/api/extract');
  await page.getByRole('button',{name:uk.library.urlLoad}).click();
  await requested;
  await page.locator(input).setInputFiles(specBook('formats/quiet.docx'));
  const data=golden.cases.find(c=>c.file==='quiet.docx')!;
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(data.title);
  const response=page.waitForResponse('**/api/extract');
  release();
  await (await response).finished();
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(data.title);
  await expect(page.getByLabel(uk.library.textLabel)).toHaveValue(data.text);
  await page.getByRole('button',{name:uk.library.start}).click();
  await expect(reader(page)).toBeVisible();
  const [doc]=await storedDocs(page);
  expect(doc.author).toBe(data.author);expect(doc.chapters).toEqual(data.chapters);
});
