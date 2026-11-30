// EXP-03: cost of syllable hints on one 500-word Ukrainian card.
// Deterministic input (spec words in a fixed order). Needs Node 22.18+/24 (runs .ts directly):
//   node scripts/bench-syllables.mjs
import { readFileSync } from 'node:fs';
import { tokenizeWithAnchors } from '../src/core/anchor/anchor.ts';
import { SYLLABLE_HINT_MIN, syllableBreaks } from '../src/core/syllables/syllables.ts';

const spec = JSON.parse(readFileSync(new URL('../spec/syllable-cases.json', import.meta.url), 'utf8'));
const words = spec.cases.map((c) => c.word);
const card = Array.from({ length: 500 }, (_, i) => words[(i * 7) % words.length]).join(' ');

function tokensOnly() {
  return tokenizeWithAnchors(card).length;
}
function withBreaks() {
  let hinted = 0;
  for (const t of tokenizeWithAnchors(card)) {
    if (t.type === 'word' && syllableBreaks(t.lead + t.rest).length + 1 >= SYLLABLE_HINT_MIN) hinted++;
  }
  return hinted;
}

function perCall(fn, runs) {
  const samples = [];
  for (let r = 0; r < 7; r++) {
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) fn();
    samples.push((performance.now() - t0) / runs);
  }
  samples.sort((a, b) => a - b);
  return samples[3]; // median of 7
}

perCall(withBreaks, 200); // warm-up
const base = perCall(tokensOnly, 1000);
const full = perCall(withBreaks, 1000);
console.log(`words: 500, hinted: ${withBreaks()}`);
console.log(`tokenise only:        ${base.toFixed(3)} ms/card`);
console.log(`tokenise + syllables: ${full.toFixed(3)} ms/card`);
console.log(`added by the hints:   ${(full - base).toFixed(3)} ms/card`);
