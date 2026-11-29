/** Abbreviations that do not end a sentence (splitter and sentence focus). */
export const ABBREVIATIONS: ReadonlySet<string> = new Set([
  'т.д.', 'т.п.', 'т.ін.', 'н.е.', 'р.', 'рр.', 'м.', 'вул.', 'с.', 'ст.',
  'ім.', 'див.', 'напр.', 'тис.', 'млн.', 'млрд.', 'ін.',
  'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'e.g.', 'i.e.', 'etc.', 'vs.'
]);

/**
 * Leading parts of abbreviations with a dot inside: "т." of "т.д.", "e." of
 * "e.g.". The sentence pattern ends a sentence at that inner dot.
 */
const PARTS: ReadonlySet<string> = new Set(
  [...ABBREVIATIONS].flatMap((abbr) => {
    const parts: string[] = [];
    for (let dot = abbr.indexOf('.'); dot !== -1 && dot < abbr.length - 1; dot = abbr.indexOf('.', dot + 1)) {
      parts.push(abbr.slice(0, dot + 1));
    }
    return parts;
  })
);

/**
 * Whether the sentence `next` continues `prev` because `prev` ends with an
 * abbreviation, whole ("м.") or cut at its inner dot ("т." + "д. та інше").
 * Both are trimmed. Found by mutation testing (0.30, EXP-09): until then
 * "т.д.", "e.g." and the like ended a sentence.
 */
export function continuesAfterAbbreviation(prev: string, next: string): boolean {
  const last = prev.slice(prev.search(/\S+$/)).toLowerCase();
  if (ABBREVIATIONS.has(last)) return true;
  if (!PARTS.has(last)) return false;
  const joined = last + next.split(/\s/, 1)[0].toLowerCase();
  return ABBREVIATIONS.has(joined) || PARTS.has(joined);
}
