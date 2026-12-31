/** Optional source-provided article metadata; no URL or guesses are persisted. */
export function sanitizeArticleAuthor(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length>1024 || [...value].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127||c==='<'||c==='>')) return undefined;
  const author = value.replace(/\s+/g, ' ').trim();
  return author && author.length <= 240 ? author : undefined;
}

/** Retain genuine ISO calendar dates only, never infer a date or timezone. */
export function sanitizePublishedAt(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length>40) return undefined;
  const date = value.trim();
  const parts = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2}))?$/.exec(date);
  if (!parts) return undefined;
  const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return undefined;
  if (parts[4] !== undefined) {
    const hour = Number(parts[4]), minute = Number(parts[5]), second = Number(parts[6]), zone = parts[7];
    if (hour > 23 || minute > 59 || second > 59 || (zone !== 'Z' && (Number(zone.slice(1,3)) > 14 || Number(zone.slice(4)) > 59 || (Number(zone.slice(1,3))===14&&Number(zone.slice(4))!==0))) || !Number.isFinite(Date.parse(date))) return undefined;
  }
  return date;
}
