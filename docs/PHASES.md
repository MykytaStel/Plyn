# Plyn phases: 0.31 → 0.50

Status: draft · 2026-12-31 · current release on `main`: **0.41.0** · separate 0.42.0 web-import candidate (not deployed) · part of the [roadmap](ROADMAP.md)

This continues [ROADMAP.md](ROADMAP.md) after the 0.30 quality gate. It is a direction, not a promise: the owner can reorder or cut anything, and every rule of the roadmap still holds (calm beats feature-rich, at most one new control on a main screen per release, at most five items per release, tests before change, experiments before risky features).

Each release below has a **prompt for a new chat**. Paste it into a fresh session as is. Every prompt ends with the [finish protocol](#finish-protocol), so finished work always lands on `main` and no branch is left behind.

## Overview

| Phase | Versions | Theme |
|---|---|---|
| [A](#phase-a--finish-the-base-031034) | 0.31–0.34 | Finish the base: findings from people, toolchain, open experiments, what 1.0 means |
| [B](#phase-b--reading-itself-035039) | 0.35–0.39 | Reading itself: coming back, focus, library, highlights, listening |
| [C](#phase-c--more-texts-come-in-well-040043) | 0.40–0.43 | More texts come in well: OCR, new formats, web import, content languages |
| [D](#phase-d--your-data-on-your-devices-044047) | 0.44–0.47 | Your data on your devices: private sync design, encrypted backup, transfer, housekeeping |
| [E](#phase-e--toward-10-048050) | 0.48–0.50 | Toward 1.0: performance at scale, polish, release candidate |

| Version | Theme | Readers notice | Size | Waits for |
|---|---|---|---|---|
| [0.31](#0310--what-people-found) | What people found | fewer bugs | M | bug bash, L13 runs |
| [0.32](#0320--toolchain-and-firefox) ✓ | Toolchain and Firefox | a little | M | – |
| [0.33](#0330--syllable-hints-decided) ✓ | Syllable hints decided | maybe | S–M | EXP-03 |
| [0.34](#0340--what-10-means) ◐ | What 1.0 means | a little | M | EXP-08 |
| [0.35](#0350--coming-back-gently) ✓ | Coming back gently | yes | M | 0.34 |
| [0.36](#0360--focus-without-noise) ✓ | Focus without noise | yes | M | 0.34 |
| [0.37](#0370--a-calm-library) ✓ | A calm library | yes | M | – |
| [0.38](#0380--highlights-and-quotes) ✓ | Highlights and quotes | yes | M–L | – |
| [0.39](#0390--listening-iii) ✓ | Listening III | yes | M | released 2026-12-31 |
| [0.40](#0400--scanned-pdfs-decided) ✓ | Scanned PDFs decided | yes | S | released 2026-12-31 |
| [0.41](#0410--more-file-formats) ✓ | More file formats | yes | M | released 2026-12-31 |
| [0.42](#0420--web-import-ii) ◐ | Web import II | yes | M | isolated candidate |
| [0.43](#0430--content-languages) | Content languages | yes | M | – |
| [0.44](#0440--private-sync-designed) | Private sync designed | nothing | M | EXP-06 |
| [0.45](#0450--encrypted-backup) | Encrypted backup | yes | M | 0.44 |
| [0.46](#0460--move-to-another-device) | Move to another device | yes | L | 0.44, 0.45 |
| [0.47](#0470--storage-housekeeping) | Storage housekeeping | a little | S–M | – |
| [0.48](#0480--fast-at-scale) | Fast at scale | faster | M | – |
| [0.49](#0490--polish-pass) | Polish pass | yes | M | everything above |
| [0.50](#0500--release-candidate) | Release candidate | fewer bugs | M | everything |

---

## Finish protocol

Every prompt below ends with "Follow the finish protocol". It means, in this order:

1. All gates are green locally: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run budgets`; `npm run test:e2e` when UI changed (with `npm run test:visual:update` and a look at the images if pixels moved on purpose).
2. For a user-visible release: `version` bumped in `package.json`, a reader-facing entry in `CHANGELOG.md`, and for a new minor version `settings.about.whatsNewVersion` and `whatsNewItems` in `uk.ts` and `en.ts`.
3. The release is ticked in this file and in [ROADMAP.md](ROADMAP.md); anything unfinished is moved to a later version with one line why.
4. Merge into `main` and push:
   ```bash
   git switch main
   git pull --ff-only origin main
   git merge --no-ff <branch> -m "Merge branch '<branch>' (release 0.xx.0)"
   git push origin main
   ```
   Pushing to `main` deploys to production. If the push is rejected or the deploy workflow fails, fix it on `main` right away.
5. Tag a release: `git tag v0.xx.0 && git push origin v0.xx.0`.
6. Clean up branches and worktrees:
   ```bash
   git branch -d <branch>
   git push origin --delete <branch>   # only if it was pushed
   git worktree prune
   git fetch --prune
   ```
   `git branch -a` shows only `main` (and `origin/main`) at the end.

---

## Phase A — Finish the base (0.31–0.34)

0.30 built every automatic gate. What is left needs people and devices, plus a few decisions that keep hidden options from lingering.

### 0.31.0 — What people found

**Goal:** the real-device bug bash (L14), the four screen-reader runs (L13) and the EXP-07 / EXP-10 device checks are done, and everything above "cosmetic" is fixed.

**Work:** prepare one checklist to run in a single sitting (release checklist + `a11y/manual-runs.md` + EXP-07 soak readout + EXP-10 install-name table); fix the findings one commit each, each with a failing test first; record what is intentionally different.

**Done when:** no open finding above "cosmetic"; EXP-07 and EXP-10 have a final decision line.

**Status (2026-11-30): waiting for people.** The one-sitting checklist is ready ([a11y/release-0.31-sitting.md](a11y/release-0.31-sitting.md)), but no one can run it yet. Releases that need no people (0.32, 0.33) go first; when the sitting happens, its fixes ship under this name in the next free version.

```text
We are working on Plyn (read AGENTS.md, docs/ROADMAP.md and docs/PHASES.md § 0.31 first). Release 0.31 "What people found".
1. Branch feat/v0.31 from an up-to-date main.
2. Build one sitting-sized checklist for me in docs/a11y/ (or docs/): the L14 release checklist from docs/TESTING.md, the four L13 runs from docs/a11y/manual-runs.md, the EXP-07 storage soak readout and the EXP-10 install-name table. Ask me to run it and paste the results.
3. Triage what I paste: blocker / serious / cosmetic. Fix everything above cosmetic, one commit per fix, each starting with a failing test (unit, component or e2e).
4. Write final decisions into EXP-07 and EXP-10, and the run results into docs/a11y/manual-runs.md.
5. Bump to 0.31.0, CHANGELOG entry for readers, whatsNew in uk.ts/en.ts.
Then follow the finish protocol in docs/PHASES.md (merge into main, push origin, tag, delete the branch locally and on origin).
```

### 0.32.0 — Toolchain and Firefox

**Goal:** dependencies are current and Firefox is covered, without readers noticing anything.

**Work:** ESLint 10 (one commit), TypeScript 7 if `typescript-eslint` supports it (otherwise write down why it waits), other majors from Dependabot one per commit; Firefox as a weekly, non-blocking Playwright project in `weekly.yml`; fix what Firefox finds.

**Done when:** all gates green, visual snapshots unchanged, Firefox runs weekly and its result is in TESTING.md.

**Status: done (2026-11-30).** ESLint 10; TypeScript 7 waits for `typescript-eslint` (IMP-03); `@types/node` stays on 22 with the Node pin. Firefox runs weekly; its first run found one real issue (URL import focus, fixed) and one tool gap (CUJ-5, TESTING.md).

```text
We are working on Plyn (read AGENTS.md, docs/IMPROVEMENTS.md § IMP-03 and docs/PHASES.md § 0.32 first). Release 0.32 "Toolchain and Firefox": no visible change for readers.
1. Branch chore/v0.32 from an up-to-date main.
2. Upgrade ESLint to 10 in its own commit; keep the same bug-catching rules.
3. Check whether typescript-eslint supports TypeScript 7 (use context7 / docs). If yes, upgrade in its own commit; if no, note in IMP-03 why it waits.
4. Apply any pending major updates one per commit, each with all gates green.
5. Add a Firefox Playwright project that runs weekly in .github/workflows/weekly.yml and does not block PRs. Fix real Firefox failures (failing test first); document known gaps in docs/TESTING.md.
6. Bump to 0.32.0 and add a short CHANGELOG line (no whatsNew items needed if nothing is visible, but keep whatsNewVersion in sync as the test requires).
Then follow the finish protocol in docs/PHASES.md.
```

### 0.33.0 — Syllable hints decided

**Goal:** EXP-03 ends with a decision, so the hidden setting does not linger. If yes: one calm display, off by default. If no: the code and setting are removed with a migration-safe settings loader.

**Work:** show me two or three display options side by side; decide; ship or remove; also the iOS rate steps left from 0.26/0.27 (EXP-02 numbers).

**Done when:** EXP-03 says "decided"; no hidden setting is left; `spec/` syllable cases stay green if shipped.

**Status: done (2026-11-30).** Decided: yes, tone (dot and gap mocked and dropped). One switch in Aids, off by default, Ukrainian only, Anchor wins. iOS rate steps come from the EXP-02 timings (`core/speech/rateCurve.ts`); 0.75× is extrapolated and waits for a listen on an iPhone (0.31 sitting). Spec: [2026-11-30-v0.33-syllable-hints-decided-design.md](superpowers/specs/2026-11-30-v0.33-syllable-hints-decided-design.md).

```text
We are working on Plyn (read AGENTS.md, docs/experiments/EXP-03-ukrainian-syllable-hints.md, docs/experiments/EXP-02-tts-word-highlighting.md and docs/PHASES.md § 0.33 first). Release 0.33 "Syllable hints decided".
1. Branch feat/v0.33 from an up-to-date main.
2. Use the brainstorming skill: show me 2–3 ways to display syllable hints in a reader card (mock them in the dev server, both languages, all four themes). Recommend one, and say honestly if dropping it is better.
3. After my decision: either ship it (Settings only, off by default, no claims about effects, tests in src/core and spec/) or remove the code and the hidden setting, keeping plyn_settings_v1 loading old shapes (add a spec/settings fixture).
4. Fix the iOS speech-rate steps using the EXP-02 measurements (rate isn't linear on iOS), with tests against the fake speechSynthesis.
5. Write the decision into EXP-03, spec in docs/superpowers/specs/, bump to 0.33.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.34.0 — What 1.0 means

**Goal:** two or three reader sessions (EXP-08) happen, and their findings plus the bug bash decide written 1.0 criteria.

**Work:** a session kit (script, consent text, observation sheet, no recordings of text); a findings summary; `docs/ONE-POINT-ZERO.md` with measurable criteria; small fixes found in sessions; reorder phases B–E here if the sessions say so.

**Done when:** the criteria are written and the owner agrees with them.

**Status (2026-11-30): kit and draft shipped, sessions wait for people.** The session kit is ready ([experiments/exp-08/](experiments/exp-08/README.md)) and [ONE-POINT-ZERO.md](ONE-POINT-ZERO.md) is a first draft for the owner. The sessions, their findings in EXP-08, small fixes, the owner's approval of the criteria and any reorder of phases B–E move to the next free version, like the 0.31 sitting. Until then the order below stands.

```text
We are working on Plyn (read AGENTS.md, docs/experiments/EXP-08-reader-sessions.md, docs/ROADMAP.md § After 0.30 and docs/PHASES.md first). Release 0.34 "What 1.0 means".
1. Branch docs/v0.34 from an up-to-date main.
2. Prepare a reader-session kit in docs/experiments/: a 30-minute script for readers with ADHD/dyslexia (Ukrainian and English), a short consent text, an observation sheet. No pressure in the copy; nothing of the reader's text is recorded.
3. Ask me to run the sessions and paste notes. Summarise findings into EXP-08 with a decision line.
4. Draft docs/ONE-POINT-ZERO.md: measurable 1.0 criteria (open bugs, enforced layers, readers finish a text without help, etc.). Ask me to approve or edit.
5. Fix small findings (failing test first). If findings change priorities, propose a reordered docs/PHASES.md and apply it after my yes.
6. Bump to 0.34.0, CHANGELOG, whatsNew if anything is visible.
Then follow the finish protocol in docs/PHASES.md.
```

---

## Phase B — Reading itself (0.35–0.39)

The order inside this phase follows the reader sessions; the themes come from what readers with ADHD struggle with most: getting back in, staying in, and finding things again.

### 0.35.0 — Coming back gently

**Goal:** opening a text after a break is easy: the reader sees where they were without hunting.

**Readers get (candidates, pick at most three):** a quiet "you were here" line with the last sentence of the previous card when returning after a long pause; "continue reading" on the library's first document; a short re-entry of one card back that never moves the saved offset.

**Tests:** progress stays a character offset (invariant 1); unit tests for the "long pause" rule; CUJ for returning after a day (fake clock).

**Status (2026-11-30): shipped one of the three.** After a pause of 8 h or more, the saved card's context line becomes "Just before: <last full sentence>" until the first move ([spec](superpowers/specs/2026-11-30-v0.35-coming-back-gently-design.md)). "Continue reading" on the library is not needed: the Easy start banner already offers the last unfinished text. "One card back" is rejected: it would fight the progress save and move the reader off their place. EXP-08 had no sessions yet, so nothing was ranked by readers; revisit after the sessions. The CUJ (CUJ-19) ages the stored time instead of faking the page clock (a faked clock also fakes `requestAnimationFrame`); the rule's unit tests use a fake clock. 0.35.1 fixed the review's smaller findings: the line no longer shortens the session's cards, a rename doesn't reset the pause (`lastReadAt`), the announcement speaks each part in its own language, and a place between two cards still gets the line.

```text
We are working on Plyn (read AGENTS.md, docs/PHASES.md § 0.35 and the EXP-08 findings first). Release 0.35 "Coming back gently".
1. Branch feat/v0.35 from an up-to-date main.
2. Use the brainstorming skill with me: which re-entry helps to ship (at most three, at most one new control on a main screen). Write the design in docs/superpowers/specs/.
3. Build it with TDD. Progress stays a character offset; nothing about re-entry is stored as a card index. Copy is calm, second person, no guilt about the break, both uk and en.
4. Tests: core rule unit tests with a fake clock, a component test, a new CUJ e2e (returning after a day), axe on any new UI, visual snapshots updated on purpose.
5. Bump to 0.35.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.36.0 — Focus without noise

**Goal:** fewer things on screen while reading, for readers who want that.

**Status: done (2026-11-30).** Three aids, all off by default and in Settings: "Start in clean screen" (zen as a saved default; zen itself already hid the toolbar), brown noise volume in three steps with softer fades and the `W` shortcut, and one gentle break suggestion after about 25 minutes of active reading (gaps capped at 2 min, background time not counted, never over read-aloud). The break suggestion is its own switch next to the eye break, which is unchanged. The audio service now has unit tests. Spec: [2026-11-30-v0.36-focus-without-noise-design.md](superpowers/specs/2026-11-30-v0.36-focus-without-noise-design.md).

**Readers get (candidates):** a "quiet reading" option that hides the toolbar until a tap or key; a gentle, optional break suggestion after a long session (no timers ticking, no pressure); brown noise volume and fade.

**Tests:** keyboard shortcuts for any new toggle in `shortcuts.ts` (Latin and Ukrainian layouts); announcer rules stay correct; reduced motion respected.

```text
We are working on Plyn (read AGENTS.md, docs/PHASES.md § 0.36 first). Release 0.36 "Focus without noise".
1. Branch feat/v0.36 from an up-to-date main.
2. Brainstorm with me which focus aids to ship (max three; new options go to Settings; no streaks or pressure). Spec in docs/superpowers/specs/.
3. Build with TDD. A new toggle gets a shortcut in src/features/reader/shortcuts.ts (by KeyboardEvent.code), an accessible name and a keyboard e2e. CardAnnouncer rules stay correct (core/reading/announce.ts tests). Respect prefers-reduced-motion.
4. If you touch the audio service, add its missing tests (TESTING.md lists it as not covered).
5. axe, visual snapshots, bump to 0.36.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.37.0 — A calm library

**Goal:** a library of many texts stays easy to scan.

**Readers get (candidates):** finished texts move to a folded "Finished" group; simple sort (recent / title / progress); optional shelves or tags only if sessions asked for them.

**Tests:** the library list never reads `texts` (light rows only); Dexie `version(5)` with migration tests if the schema changes; backup fixture for any new optional field.

```text
We are working on Plyn (read AGENTS.md — especially invariants 3 and 5 — and docs/PHASES.md § 0.37 first). Release 0.37 "A calm library".
1. Branch feat/v0.37 from an up-to-date main.
2. Brainstorm with me: grouping finished texts, sorting, maybe shelves. Recommend the calmest set. Spec in docs/superpowers/specs/.
3. Build with TDD. The library list reads only light `documents` rows, never `texts`. A schema change means a new this.version(5) and migration tests from every older version in db.migration.test.ts. New optional document fields get a spec/backups fixture (no schemaVersion bump for optional fields).
4. Component tests by role/name from dictionaries, an e2e journey, axe, visual snapshots.
5. Bump to 0.37.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.38.0 — Highlights and quotes

**Goal:** the reader can keep a sentence they liked and find it later.

**Readers get:** mark a passage on a card (stored as a character range, like bookmarks); a list of highlights in the bookmarks sheet; export highlights with bookmarks and notes to Markdown next to the existing thoughts export.

**Local candidate (2026-12-30):** implemented selection and keyboard flows, normalized ranges, migration and backups, saved quotes sheet, themes and responsive controls. Full release gates and production approval remain before deployment.

**Tests:** ranges survive a card-length change and a re-split (property test); backup `schemaVersion` 3 with a v3 fixture, v1 and v2 still import; Dexie migration.

```text
We are working on Plyn (read AGENTS.md — invariants 1, 3, 5 — and docs/PHASES.md § 0.38 first). Release 0.38 "Highlights and quotes".
1. Branch feat/v0.38 from an up-to-date main.
2. Brainstorm with me how marking a passage works on touch and keyboard without cluttering the card. Spec in docs/superpowers/specs/.
3. Highlights are character ranges into the normalized text, never card indices. Property test (fast-check, fixed seed): every range maps to the same text for every card length.
4. Storage: new Dexie version with migration tests; backup schemaVersion 3 handled in services/storage/backup.ts with a new spec/backups fixture; never edit old fixtures.
5. Export to Markdown next to bookmarks and thoughts. Keyboard e2e, axe on the sheet, visual snapshots.
6. Bump to 0.38.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.39.0 — Listening III

**Goal:** listening works like a real audio app.

**Readers get (candidates):** lock-screen and headphone controls (Media Session API), a gentle sleep timer that stops at the end of a card, remembering the listening position separately only if needed (still a character offset).

**Scope decision:** the Media Session lifecycle and the card-boundary sleep timer are the two changes for this candidate. No separate persisted listening offset: EXP-08 has not been run and there is no reader evidence to justify a second position. Reading progress remains the normalized character offset. Revisit only if reader sessions show that separate positions help.

**Tests:** fake `speechSynthesis` and fake `mediaSession` contract tests; the speech service stays the only module touching `speechSynthesis`. See the [0.39 candidate readiness and device checklist](a11y/release-0.39-listening-candidate.md) for exact local evidence and open gates.

**Local checkpoint (2026-12-30, isolated from 0.38 release):** Media Session already existed in 0.35.2. Fix the lifecycle rather than add another control: an explicit Media Session Pause cancels the queued utterances and keeps an ephemeral `paused` session; Play restarts the same verified card from its beginning, not a fabricated word position. The resume token is single-use and is invalidated by a new speech session, reader close/stop, manual navigation or a changed document/card range. No autoplay after reopening. The browser-level regression uses fake system media handlers and a stub voice; no actual iPhone/Android lock-screen, headset, system voice or background behavior has been claimed. Released 2026-12-31 as v0.39.0 after hosted CI and production browser-profile smoke; physical-device observations remain open.

**Sleep-timer checkpoint:** one optional 5/15/30/60-minute preference in Sound (off by default). A duration is saved, not an active deadline. Only explicitly starting read-aloud creates a deadline. A timed session deliberately queues one card at a time and decides at each completed card; after the deadline it finishes the current card and stops gently, without auto-next. Untimed gapless queueing is unchanged. Media pause and Play do not reset the deadline; resuming an expired paused session cannot start another utterance, while changing the preference applies to the next explicitly started session. The ordinary reading focus timer is unaffected. No real-device/background or exact OS timer claim.

```text
We are working on Plyn (read AGENTS.md, docs/superpowers/specs/2026-11-27-v0.26-listening-upgraded-design.md and docs/PHASES.md § 0.39 first). Release 0.39 "Listening III".
1. Branch feat/v0.39 from an up-to-date main.
2. Brainstorm with me: Media Session controls, a sleep timer that ends at a card boundary, anything EXP-08 asked for. Spec in docs/superpowers/specs/.
3. Build with TDD in src/services/speech (the only module touching speechSynthesis). Contract tests with a fake speechSynthesis and a fake navigator.mediaSession; check what iOS Safari and Android Chrome actually support and hide what they don't.
4. Settings only for new options. E2E with a stubbed voice, axe, visual snapshots.
5. Bump to 0.39.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

---

## Phase C — More texts come in well (0.40–0.43)

### 0.40.0 — Scanned PDFs decided

**Goal:** EXP-05 decides whether OCR is worth its size and phone speed. If yes: OCR runs on the device, lazy-loaded, Ukrainian and English. If no: a calm message explains that the PDF has no text.

```text
We are working on Plyn (read AGENTS.md — invariants 6, 7, 8 — docs/experiments/EXP-05-ocr-scanned-pdfs.md and docs/PHASES.md § 0.40 first). Release 0.40 "Scanned PDFs decided".
1. Branch exp/v0.40 from an up-to-date main.
2. Run EXP-05 inside its time box: measure bundle size, memory and time per page on a mid-range phone profile for an on-device OCR engine with Ukrainian and English. Check it fits the strict CSP (wasm means changing worker/securityHeaders.ts on purpose, with its test) and works offline.
3. Write the decision into EXP-05 and show me the numbers before building.
4. If yes: lazy-load it with dynamic import(), progress and cancel in the import UI, golden files in spec/parsers/, credits line in src/core/about/credits.ts. If no: detect text-less PDFs and show a calm message (both languages), with a test.
5. Bump to 0.40.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.41.0 — More file formats

**Goal:** `.docx`, `.md`, `.html` and `.rtf` files open with paragraphs and headings as chapters (pick by how often readers have them).

**Chosen scope:** all four formats are local file-picker imports. Binary OS file sharing remains separate until the local-only multipart service-worker route is designed and verified; existing GET text/link share stays intact. See [implementation scope](superpowers/specs/2026-12-31-v0.41-format-imports.md).

```text
We are working on Plyn (read AGENTS.md — invariant 7, the Tests section on golden files — and docs/PHASES.md § 0.41 first). Release 0.41 "More file formats".
1. Branch feat/v0.41 from an up-to-date main.
2. Propose to me which formats to add (.docx, .md, .html, .rtf, others) and how, with size cost per parser. Spec in docs/superpowers/specs/.
3. Each parser lives in src/core/parsers (no DOM unless it is a dom test), is lazy-loaded, turns headings into chapters as character offsets, and has golden files in spec/parsers/ built from public-domain or self-written fixtures (add to scripts/fixtures/build-book-fixtures.mjs). Never edit a published case.
4. File picker and share target accept the new types; e2e file-import journey per format; credits for any new dependency; budgets still pass.
5. Bump to 0.41.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.42.0 — Web import II

**Goal:** articles from the web come in cleaner and more often: multi-page articles, pasted links inside text, better messages.

```text
We are working on Plyn (read AGENTS.md, worker/, the 0.24 notes in docs/ROADMAP.md and docs/PHASES.md § 0.42 first). Release 0.42 "Web import II".
1. Branch feat/v0.42 from an up-to-date main.
2. Collect failing real-world cases with me (I paste URLs; you save the HTML as fixtures, public or self-written only). Decide together which to fix: multi-page articles, comment/“read also” noise, paste of text that is just a link, author and date.
3. Fix in the Worker with a failing fixture test first; SSRF and size/timeout limits stay; no test touches the network. Only the URL leaves the device (invariant 6).
4. Calm error copy in both languages for each new failure kind (PlynError codes in core).
5. Bump to 0.42.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.43.0 — Content languages

**Goal:** mixed and less common content languages read correctly: language detection per document with a manual override, hyphenation and voices follow it.

```text
We are working on Plyn (read AGENTS.md — Language and copy, reader cards get lang from content — and docs/PHASES.md § 0.43 first). Release 0.43 "Content languages".
1. Branch feat/v0.43 from an up-to-date main.
2. Measure how src/core/language detects Ukrainian, English, Russian-looking text, Polish, German and mixed texts; write cases into spec/. Show me the error rate.
3. Improve detection, add a per-document language override (in the document's menu, not on the reader screen), and make cards, hyphenation and voice choice follow it. Stored as an optional document field with a backup fixture.
4. Tests in core and spec, component test, e2e, axe.
5. Bump to 0.43.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

---

## Phase D — Your data on your devices (0.44–0.47)

Sync stays parked unless EXP-06 finds a way that keeps texts private. This phase builds the private parts that help on their own either way.

### 0.44.0 — Private sync designed

**Goal:** EXP-06 ends with a written design (end-to-end encryption or device-to-device) and threat model, or a clear "no". No shipping code.

```text
We are working on Plyn (read AGENTS.md — invariant 6 — docs/experiments/EXP-06-private-sync.md, src/services/sync and docs/PHASES.md § 0.44 first). Release 0.44 "Private sync designed": design only.
1. Branch docs/v0.44 from an up-to-date main.
2. Run EXP-06 in its time box: compare device-to-device (QR + WebRTC, or file), end-to-end encrypted relay, and "encrypted backup only". For each: threat model, what leaves the device, offline behaviour, cost to run, complexity, how it merges progress (character offsets, latest wins per document).
3. Recommend one and write the design in docs/superpowers/specs/ and the decision in EXP-06. Ask me to approve.
4. Update docs/PHASES.md 0.45–0.46 to match the decision.
5. Bump to 0.44.0 only if anything shipped; otherwise keep the version and merge as a docs change.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.45.0 — Encrypted backup

**Goal:** a backup file can be protected with a passphrase (Web Crypto, on the device). Plain backups still work and every old backup still imports.

```text
We are working on Plyn (read AGENTS.md — invariants 5, 8 — src/services/storage/backup.ts, the 0.44 design and docs/PHASES.md § 0.45 first). Release 0.45 "Encrypted backup".
1. Branch feat/v0.45 from an up-to-date main.
2. Design with me: optional passphrase, Web Crypto only (no new dependency if possible), a clear calm warning that a lost passphrase can't be recovered. Spec in docs/superpowers/specs/.
3. TDD: an encrypted envelope around the existing payload; wrong passphrase gives a PlynError; every fixture in spec/backups/ still imports; add encrypted fixtures. Add backup code to the Stryker scope if it isn't, keep the score floor.
4. UI in Settings → backup only. Component test, e2e backup → wipe → restore with a passphrase, axe.
5. Bump to 0.45.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.46.0 — Move to another device

**Goal:** the way chosen in 0.44 to bring a library to a second device, private by design. If 0.44 said "no sync", this release is a guided "move my library" flow built on encrypted backup.

```text
We are working on Plyn (read AGENTS.md, the approved 0.44 design in docs/superpowers/specs/, EXP-06 and docs/PHASES.md § 0.46 first). Release 0.46 "Move to another device".
1. Branch feat/v0.46 from an up-to-date main.
2. Build exactly what the 0.44 design approved, nothing wider. Texts never leave the device unencrypted; CSP changes, if any, are deliberate and tested.
3. Merge rules are pure functions in src/core with property tests (progress as character offsets, latest wins per document, bookmarks and thoughts united).
4. E2E with two browser contexts as two devices; offline behaviour tested; axe on new sheets (role="dialog", useDialogFocus, useBackLayer).
5. Bump to 0.46.0, CHANGELOG, whatsNew, privacy page and Settings → About updated.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.47.0 — Storage housekeeping

**Goal:** a big library stays healthy: see what takes space, remove finished texts' full text while keeping notes, warn calmly when the browser is low on space.

```text
We are working on Plyn (read AGENTS.md, docs/experiments/EXP-07-storage-durability.md and docs/PHASES.md § 0.47 first). Release 0.47 "Storage housekeeping".
1. Branch feat/v0.47 from an up-to-date main.
2. Brainstorm with me: per-document size in Settings, "keep notes, drop text" for finished texts (re-import restores it by content hash), a calm low-space warning from navigator.storage.estimate().
3. TDD in services/storage with fake-indexeddb; any schema change gets a new Dexie version and migration tests; backups stay compatible.
4. Component tests, e2e, axe. Bump to 0.47.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

---

## Phase E — Toward 1.0 (0.48–0.50)

### 0.48.0 — Fast at scale

**Goal:** 500 texts, a 5 M-character book and a two-hour session stay smooth on a low-end Android phone.

```text
We are working on Plyn (read AGENTS.md, scripts/budgets.json, lighthouserc.json, the 0.25 notes in docs/ROADMAP.md and docs/PHASES.md § 0.48 first). Release 0.48 "Fast at scale".
1. Branch perf/v0.48 from an up-to-date main.
2. Add benchmarks first: a 500-document library, a 5 M-character text, a long reading session (memory growth). Run them on a throttled phone profile and show me the numbers.
3. Fix the worst three bottlenecks, each with a benchmark or test that would catch a regression. Tighten budgets slowly where there is room; never loosen one to pass.
4. Bump to 0.48.0, CHANGELOG (in reader words: "faster with big libraries").
Then follow the finish protocol in docs/PHASES.md.
```

### 0.49.0 — Polish pass

**Goal:** everything feels like one calm app: copy, spacing, onboarding, empty states, docs.

```text
We are working on Plyn (read AGENTS.md, docs/ONE-POINT-ZERO.md and docs/PHASES.md § 0.49 first). Release 0.49 "Polish pass".
1. Branch polish/v0.49 from an up-to-date main.
2. Copy review of src/i18n/locales/uk.ts and en.ts: calm, short, "ти", no pressure or unsupported claims. Show me a diff table before changing.
3. Design pass in the dev server on every screen and sheet, all themes, phone and desktop: spacing, alignment, empty states, onboarding. List findings, fix after my yes, update visual snapshots on purpose.
4. Refresh README, AGENTS.md, docs/TESTING.md, docs/ROADMAP.md and this file.
5. Bump to 0.49.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```

### 0.50.0 — Release candidate

**Goal:** no new features. Every 1.0 criterion from `docs/ONE-POINT-ZERO.md` is checked; the bug bash and L13 runs pass again; what remains for 1.0 is written down.

```text
We are working on Plyn (read AGENTS.md, docs/ONE-POINT-ZERO.md, docs/TESTING.md § Release checklist and docs/PHASES.md § 0.50 first). Release 0.50 "Release candidate": no new features.
1. Branch release/v0.50 from an up-to-date main.
2. Check every 1.0 criterion and every TESTING.md layer; report a table: criterion, evidence, pass/fail.
3. Prepare the device bug bash and the four L13 runs again; ask me to run them and paste results; fix everything above cosmetic with a failing test first.
4. Write what is left for 1.0 into docs/ROADMAP.md (a short "0.50 → 1.0" section), and propose the next phases.
5. Bump to 0.50.0, CHANGELOG, whatsNew.
Then follow the finish protocol in docs/PHASES.md.
```
