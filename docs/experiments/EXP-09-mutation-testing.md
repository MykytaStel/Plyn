# EXP-09 Mutation testing for core

Status: done (0.30) · Feeds: [0.30](../ROADMAP.md#0300--quality-gate) · Time box: 1 day

## Question

If we inject small bugs (mutants) into `src/core/` and `src/services/storage/backup.ts`, how many do our tests catch, and is a weekly mutation run worth its cost?

## Why it matters

Coverage shows which lines ran, not whether a test would notice a wrong result. The splitter and backup code protect the reader's position and data, so their tests must fail when the logic is wrong.

## Plan

1. Add Stryker with the Vitest runner on a branch, scoped to `src/core/splitter/`, `src/core/anchor/`, `src/services/storage/backup.ts`.
2. Run it and record: mutation score per file, run time, the surviving mutants.
3. For the 10 most important survivors: is it a missing test, or an equivalent mutant (no behaviour change)?
4. Add the missing tests and re-run.
5. Recommend a score floor and schedule for [TESTING.md L12](../TESTING.md#l12-mutation-testing).

## Success criteria

- A measured score and run time for the scoped files.
- A decision: weekly job with a floor (for example ≥ 70 % on the splitter), or not worth it.

## Constraints

- Never on every PR if it takes more than a few minutes.

## Result

Stryker 10.1 with the Vitest runner, `coverageAnalysis: perTest`, 4 workers on a laptop. About 15 minutes per run; static mutants (the abbreviation list, regex constants) take most of it, because every test runs for each one.

| File | First run | After new tests |
|---|---|---|
| `splitter/splitter.ts` | 67 % | 82 % |
| `splitter/sentences.ts` | 59 % | 82 % |
| `splitter/abbreviations.ts` (new) | – | 94 % |
| `anchor/anchor.ts` | 100 % | 100 % |
| `services/storage/backup.ts` | 78 % | 99 % |
| **All** | **72 %** | **90 %** |

What the survivors of the first run showed:

1. **A real bug.** No test used an abbreviation other than «м.», «ін.» or «Dr.». Abbreviations with a dot inside («т.д.», «т.п.», «т.ін.», «н.е.», «e.g.», «i.e.») never matched, because the sentence pattern ends a sentence at the inner dot. Cards broke after them, and sentence focus cut them in two («i.» / «e.»). Fixed in `splitter/abbreviations.ts`, shared by both, with new cases in `spec/splitter-cases.json` and `spec/sentence-cases.json`. Sentence focus also kept the text exactly as written now: it used to join an abbreviation and the next words with a single space.
2. **Missing tests, now written:** every abbreviation (`sentences.mutation.test.ts`); exact card limits, soft breaks at dashes and the 45 % rule, offsets between cards (`splitter.mutation.test.ts`); what backup validation rejects, each stat merged both ways and when missing, the unlock-time and reading-pace rules (`backup.mutation.test.ts`).
3. **Equivalent mutants, left alive** (54 in the second run, none hides a behaviour change):
   - Guards that later code makes redundant: `if (!cleanText) return []`, `if (!clean) continue`, `span.end <= span.start`, the empty-`buffer` check, `charOffset <= 0` and the early return for an offset before a card in `findCardIndexByOffset` (the loop gives the same answer).
   - The fallback boundary `boundaries[last] < length`: a duplicate boundary makes an empty slice, which is skipped.
   - `trim()` and the whitespace loops in `trimSpan` and after a break: a later trim removes the same spaces.
   - Parts of the sentence regex (`[^.!?…]+` → one character, no `|$`): the boundaries land in the same places, because the text between them is sliced, not matched.
   - The delimiter length after a dash (3 vs 2): only a trailing space differs, and `trimSpan` drops it.
   - `doc.chapters === undefined` in backup validation and the `PARTS` loop bounds in `abbreviations.ts`: the other path gives the same value.

## Decision

Worth it, weekly. It found a bug the property tests and golden files did not, in a day.

- `.github/workflows/weekly.yml` runs it every Monday and by hand before a release, never on a pull request (15 minutes).
- Floor: `thresholds.break: 80` (90 % today, room for timeouts on slower CI machines). Raise it slowly, like coverage.
- A new survivor is a missing test, or an equivalent mutant explained here.
- Not now: `ignoreStatic` (it would halve the run but skip the abbreviation list, which is where the bug was), and the rest of `src/core/` (parsers have golden files; widen the scope when the run is cheaper).
