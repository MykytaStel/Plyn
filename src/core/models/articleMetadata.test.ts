import {describe,expect,it} from 'vitest';
import {sanitizeArticleAuthor,sanitizePublishedAt} from './articleMetadata';
import {wholeWebLink} from './webLink';
describe('source metadata remains explicit',()=>{
  it.each([null,{},'','<html>','A\nB','a'.repeat(1025),'a'.repeat(241)])('rejects untrusted author %s',value=>expect(sanitizeArticleAuthor(value)).toBeUndefined());
  it('normalizes an ordinary author',()=>expect(sanitizeArticleAuthor('  Ada   Example  ')).toBe('Ada Example'));
  it.each(['2024-02-29','2026-12-01T10:12:14Z','2026-12-01T10:12:14.123+14:00'])('retains source date %s',date=>expect(sanitizePublishedAt(date)).toBe(date));
  it.each([undefined,{},'2026-02-29','2026-04-31','2026-13-01','2026-01-00','100-01-01','0999-01-01','2026-12-01T25:00:00Z','2026-12-01T10:65:11Z','2026-12-01T10:00:61Z','2026-12-01T10:00:00+14:15','2026-12-01T10:00:00+20:00','2026-12-01T10:00:00+02:90','2026-12-01T10:00:00','tomorrow','x'.repeat(41)])('omits invalid or ambiguous date %s',date=>expect(sanitizePublishedAt(date)).toBeUndefined());
  it.each(['my note https://example.invalid','https://example.invalid note','javascript:alert(1)','https://user:password@example.invalid/','https://','https://[bad]'])('never offers nonwhole or unsafe link %s',input=>expect(wholeWebLink(input)).toBeUndefined());
  it('offers the exact visible link without a network call',()=>expect(wholeWebLink(' https://example.invalid/a?x=1 ')).toBe('https://example.invalid/a?x=1'));
});
