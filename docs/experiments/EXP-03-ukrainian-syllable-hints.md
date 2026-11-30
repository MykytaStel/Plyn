# EXP-03 Ukrainian syllable hints

Status: decided: yes (tone) · Feeds: [0.27](../ROADMAP.md#0270--reading-comfort-ii) · Time box: 2 days

## Question

Can a small rule-based syllabifier in `src/core/` split Ukrainian (and English) words into syllables accurately enough, and can we display the hints in a way readers find calm, not noisy?

## Why it matters

Reading long words syllable by syllable is a common support technique for dyslexic readers in Ukrainian schools. A visible split (`са·мо·стій·ність`) could make long words less intimidating. A wrong split is worse than none: it teaches the wrong shape of the word.

## What we know

- Ukrainian syllable division is fairly regular: one vowel per syllable, with rules for consonant clusters, `й`, the soft sign and the apostrophe.
- Spoken syllables and hyphenation points differ. For reading support we want spoken syllables.
- English syllabification is irregular; a hyphenation dictionary (like Liang's patterns) is heavy. English may be out of scope.
- Guess: hints are most useful only for words with 4+ syllables, not every word.

## Plan

1. Write a list of 500 Ukrainian words with expected syllables (from school materials and dictionaries), including clusters, apostrophes, `дж` / `дз`, compound words.
2. Implement `splitSyllables(word, lang)` as a pure function and measure accuracy on the list.
3. Prototype three displays in the reader on a branch: middle dot, thin gap, alternating subtle weight. Only for words above a length threshold.
4. Show the prototype to 2–3 readers (can be combined with [EXP-08](EXP-08-reader-sessions.md)) and ask which, if any, they would keep on.

## Success criteria

- ≥ 98 % accuracy on the Ukrainian word list.
- At least 2 of 3 readers would keep one of the displays on for long texts.
- No measurable slowdown when rendering a card (< 2 ms per card).

## Constraints

- Off by default. Words keep their real characters, so copy, search, TTS and offsets are unaffected (hints are display-only: CSS or non-text spans).
- Works with the Anchor option at the same time, or the two are mutually exclusive by design.
- No claims of a proven speed-up in copy.

## Result

- **Cases.** `spec/syllable-cases.json` has 535 words, grouped by rule. The owner reviewed 50 of them (`docs/experiments/exp-03/review-sample.md`) and accepted the rules, including four debatable ones: doubled consonants are not split (зна·ння), the apostrophe acts as й (сім'·я), syllables stay open even where they look odd (е·кскур·сі·я), and дж / дз are never split, even at a prefix boundary.
- **Accuracy: 100 % (535 of 535).** Read this with care: the list was written from the same rules the splitter implements, and the owner reviewed only a sample. It shows that the code follows the rules, not that the rules match every dictionary. A word list from an outside source would be a stronger test.
- **Splitter.** `splitSyllables` and `syllableBreaks` in `src/core/syllables/` (pure, no DOM). Words with other letters (Latin, digits) are returned whole, so English is out of scope. Property tests (fixed seed) check that the syllables join back, that each has one vowel, and that none starts with ь or an apostrophe.
- **Cost.** About 0.85 ms per 500-word card (`node scripts/bench-syllables.mjs`), under the 2 ms target. React creating the extra spans is not included.
- **Displays (0.33).** Mocked side by side in the dev server ([`experiments/exp-03/`](../../experiments/exp-03/index.html): both languages, four themes, every font, with and without Anchor):
  - *dot* (`са·мо·стій·ність`): clearest, but busiest, and it makes lines longer (the sample card wrapped to one more line);
  - *gap*: reads as separate words, which works against word-boundary recognition. Rejected;
  - *tone* (alternate syllables in the muted text colour): calmest, with no reflow and contrast ≥ 4.5:1 in every theme, but nearly invisible together with Anchor.
- **Reader criterion** (would 2 of 3 readers keep one display on): not run. The owner decided from the mock.

## Decision

**Yes, tone, in 0.33** (owner, 2026-11-30). Design: [specs/2026-11-30-v0.33-syllable-hints-decided-design.md](../superpowers/specs/2026-11-30-v0.33-syllable-hints-decided-design.md).

1. A switch in Settings → Aids, off by default; the existing `syllableHints` field in `plyn_settings_v1`, so no new key, fixture or backup schema.
2. Ukrainian cards only, words with 4 or more syllables. Every other syllable is in `--text-muted`; colour only, the word's own characters, nothing added.
3. Anchor wins: with Anchor on, no syllables are drawn, so a word never carries two kinds of emphasis. The setting's hint says so.
4. No claims about effects in copy.
5. Open: ask readers in the EXP-08 sessions whether they keep it on. If no one does, removing it later only needs the settings loader to keep ignoring the field.
