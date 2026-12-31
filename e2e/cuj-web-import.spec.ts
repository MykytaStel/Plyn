import { expect,reader,storedDocs,test,uk,en } from './support/app';

const url='https://example.invalid/article';
const title='Тиха стаття';
const first='Перший абзац навчальної статті розповідає як працює спокійне читання.';
const second='Наступний абзац продовжує спостереження і містить справжній приклад.';
const author='Марта Вигадана';
const publishedAt='2026-12-01T10:00:00Z';

test('whole-link paste waits for consent, then continuation is explicit and metadata is local',async({page})=>{
  const requests:unknown[]=[];
  await page.route('**/api/extract',route=>{
    const data=route.request().postDataJSON();requests.push(data);
    return route.fulfill({json:{title,text:data.followPages?first+'\n\n'+second:first,sourceUrl:url,pages:data.followPages?2:1,continuation:data.followPages?'complete':'available',author,publishedAt,firstPageDigest:'a'.repeat(64)}});
  });
  await page.goto('/');
  const text=page.getByLabel(uk.library.textLabel);
  await text.fill('Приватна чернетка.');
  // Dispatch an actual paste event at the editor, with self-written test data.
  await text.evaluate((el,value)=>{
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{getData:()=>value}});
    el.dispatchEvent(event);
  },url);
  await expect(page.getByLabel(uk.library.urlLabel)).toHaveValue(url);
  await expect(text).toHaveValue('Приватна чернетка.');
  expect(requests).toEqual([]);
  await page.getByRole('button',{name:uk.library.urlLoad}).click();
  await expect(text).toHaveValue(first);
  await expect(page.getByRole('button',{name:uk.library.continueArticle})).toBeVisible();
  expect(requests).toEqual([{url}]);
  await page.getByRole('button',{name:uk.library.continueArticle}).click();
  await expect(text).toHaveValue(first+'\n\n'+second);
  expect(requests).toEqual([{url},{url,followPages:true,firstPageDigest:'a'.repeat(64)}]);
  await expect(page.getByRole('button',{name:uk.library.continueArticle})).toHaveCount(0);
  await page.getByRole('button',{name:uk.library.start}).click();
  await expect(reader(page)).toBeVisible();
  const [doc]=await storedDocs(page);
  expect(doc).toMatchObject({text:first+'\n\n'+second,author,publishedAt});
  expect(doc).not.toHaveProperty('sourceUrl');
});

test.describe('partial continuation and manual edits',()=>{
  test.use({settings:{language:'en'}});
  test('shows incomplete result in English, and does not implicitly follow when draft changed',async({page})=>{
    let calls=0;
    await page.route('**/api/extract',route=>{
      calls++;
      const data=route.request().postDataJSON();
      return route.fulfill({json:{title,text:first,sourceUrl:url,pages:1,continuation:data.followPages?'partial':'available',firstPageDigest:'a'.repeat(64),...(data.followPages?{partialReason:'limit'}:{})}});
    });
    await page.goto('/');
    const text=page.getByLabel(en.library.textLabel);
    await page.getByRole('button',{name:en.library.fromUrl}).click();
    await page.getByLabel(en.library.urlLabel).fill(url);
    await page.getByRole('button',{name:en.library.urlLoad}).click();
    await expect(page.getByRole('button',{name:en.library.continueArticle})).toBeVisible();
    await text.fill('My private edited draft');
    await expect(page.getByRole('button',{name:en.library.continueArticle})).toHaveCount(0);
    expect(calls).toBe(1);
    await page.getByRole('button',{name:en.library.fromUrl}).click();
    await page.getByLabel(en.library.urlLabel).fill(url);
    await page.getByRole('button',{name:en.library.urlLoad}).click();
    await page.getByRole('button',{name:en.library.continueArticle}).click();
    await expect(page.getByRole('status').filter({hasText:'Import limit reached'})).toBeVisible();
    await expect(text).toHaveValue(first);
    expect(calls).toBe(3);
  });
});

test('offline whole URL preview never sends a request and keeps the draft',async({page,context})=>{
  await page.goto('/');
  const text=page.getByLabel(uk.library.textLabel);
  await text.fill('Моя чернетка.');
  let calls=0;await page.route('**/api/extract',route=>{calls++;return route.abort()});
  await context.setOffline(true);
  await text.evaluate((el,value)=>{const event=new Event('paste',{bubbles:true,cancelable:true});Object.defineProperty(event,'clipboardData',{value:{getData:()=>value}});el.dispatchEvent(event)},url);
  await expect(page.getByLabel(uk.library.urlLabel)).toHaveValue(url);
  await page.getByRole('button',{name:uk.library.urlLoad}).click();
  await expect(text).toHaveValue('Моя чернетка.');
  expect(calls).toBe(0);
});

test('a changed first-page snapshot or zero valid extra pages cannot replace the visible draft',async({page})=>{
  let mode:'changed'|'empty'='changed';
  await page.route('**/api/extract',route=>{
    const request=route.request().postDataJSON();
    const data={title,text:first,sourceUrl:url,pages:1,continuation:'available',author,publishedAt,firstPageDigest:'a'.repeat(64)};
    const result=!request.followPages?data:mode==='changed'
      ?{...data,title:'Changed title',text:'Changed first page\n\n'+second,pages:2,continuation:'complete',firstPageDigest:'b'.repeat(64)}
      :{...data,title:'Changed title',text:'Changed draft',continuation:'partial',partialReason:'unavailable'};
    return route.fulfill({json:result});
  });
  await page.goto('/');
  const text=page.getByLabel(uk.library.textLabel);
  const loadFirst=async()=>{
    await page.getByRole('button',{name:uk.library.fromUrl}).click();
    await page.getByLabel(uk.library.urlLabel).fill(url);
    await page.getByRole('button',{name:uk.library.urlLoad}).click();
    await expect(page.getByRole('button',{name:uk.library.continueArticle})).toBeVisible();
  };
  await loadFirst();
  await page.getByRole('button',{name:uk.library.continueArticle}).click();
  await expect(page.getByRole('status').filter({hasText:uk.library.feedback.articleChanged})).toBeVisible();
  await expect(text).toHaveValue(first);
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(title);
  mode='empty';
  await loadFirst();
  await page.getByRole('button',{name:uk.library.continueArticle}).click();
  await expect(page.getByRole('status').filter({hasText:'Наступна сторінка недоступна'})).toBeVisible();
  await expect(text).toHaveValue(first);
  await expect(page.getByLabel(uk.library.titleLabel)).toHaveValue(title);
});
