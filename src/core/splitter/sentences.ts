import { continuesAfterAbbreviation } from './abbreviations';

/**
 * Розбиває текст однієї картки на окремі речення для режиму «Фокус-речення»
 * (підсвічування одного речення за раз, щоб погляд не перестрибував).
 */
export function splitCardIntoSentences(text: string): string[] {
  const cleanText = (text || '').trim();
  if (!cleanText) return [];

  // Split at the end of each sentence match; characters the pattern skips
  // (a leading "?" or "…") stay with the next sentence instead of vanishing.
  const boundaries: number[] = [];
  for (const match of cleanText.matchAll(/[^.!?…]+(?:[.!?…]+[»”)"']*|$)/g)) {
    boundaries.push((match.index ?? 0) + match[0].length);
  }
  if (boundaries.length === 0 || boundaries[boundaries.length - 1] < cleanText.length) {
    boundaries.push(cleanText.length);
  }

  // Each sentence is a slice of the card's text, so joining one across an
  // abbreviation keeps the text exactly as written.
  const sentences: { from: number; to: number }[] = [];
  let from = 0;

  for (const to of boundaries) {
    const clean = cleanText.slice(from, to).trim();
    const start = from;
    from = to;
    if (!clean) continue;

    const prev = sentences[sentences.length - 1];
    if (prev && continuesAfterAbbreviation(cleanText.slice(prev.from, prev.to).trim(), clean)) {
      prev.to = to;
      continue;
    }
    sentences.push({ from: start, to });
  }

  return sentences.map(({ from: a, to: b }) => cleanText.slice(a, b).trim());
}
