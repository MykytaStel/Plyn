# Plyn roadmap: 0.19 → 0.30, and after

Status: draft · 2026-12-30 · current release on `main`: **0.37.1** · 0.38.0 PR #12 awaiting release approval · separate local 0.39.0 candidate (not deployed) · next: [PHASES.md](PHASES.md) (0.31 → 0.50)

This is a direction, not a promise. Each release gets its own short design in `docs/superpowers/specs/` before work starts, and the owner can reorder or cut anything.

Related documents:

- [TESTING.md](TESTING.md): the full test plan (every layer, tools, CI gates).
- [IMPROVEMENTS.md](IMPROVEMENTS.md): engineering improvements, referenced below as `IMP-xx`.
- [experiments/](experiments/README.md): time-boxed experiments, referenced below as `EXP-xx`.

## Rules for this roadmap

1. **Calm beats feature-rich.** No release adds more than one new control to a main screen. New options go to Settings first.
2. **Tests before change.** The first two releases build the safety net. Every later release has its own "Tests" line, and 0.30 adds no features: it is the quality gate.
3. **Experiments before risky features.** A feature that depends on an experiment waits for the experiment's decision. A "no" is a valid result.
4. **Max five items per release.** If a release grows, split it.
5. **Pushing to `main` is a production release.** Work happens on a branch; when it is done and every gate is green locally, it is merged into `main`, pushed to origin and the branch is deleted (the [finish protocol](PHASES.md#finish-protocol)).

Size is a rough guess in focused working days: **S** ≈ 1 day, **M** ≈ 2–4 days, **L** ≈ 1–2 weeks.

## Overview

| Version | Theme | Readers notice | New test layer | Size | Waits for |
|---|---|---|---|---|---|
| [0.19](#0190--safety-net-i-test-foundation) ✓ | Safety net I: test foundation | nothing | DOM, storage, property, coverage | M | – |
| [0.20](#0200--safety-net-ii-end-to-end-and-accessibility) ✓ | Safety net II: end-to-end & a11y | nothing | E2E, automated a11y, offline | M | 0.19 |
| [0.21](#0210--your-library-is-safe) ✓ | Your library is safe | yes | backup & migration compat | M | EXP-07 |
| [0.22](#0220--feels-like-an-app) ✓ | Feels like an app | yes | visual regression | M | 0.20 |
| [0.23](#0230--books-import-well) ✓ | Books import well | yes | parser golden files | M | EXP-04 |
| [0.24](#0240--pdfs-and-web-articles-import-well) ✓ | PDFs & web articles import well | yes | Worker & SSRF tests | L | EXP-01 |
| [0.25](#0250--light-and-fast) ✓ | Light and fast | faster | performance budgets | M | 0.22 (visual baseline) |
| [0.26](#0260--listening-upgraded) ✓ | Listening, upgraded | yes | TTS contract tests | M | EXP-02 |
| [0.27](#0270--reading-comfort-ii) | Reading comfort II | yes | – | M | EXP-03 |
| [0.28](#0280--accessibility-audit) | Accessibility audit | yes | manual assistive-tech runs | M | – |
| [0.29](#0290--trust-privacy-security-about) | Trust: privacy, security, about | a little | security tests | S–M | EXP-10 |
| [0.30](#0300--quality-gate) | Quality gate | fewer bugs | all layers enforced, mutation | M | everything |

---

## 0.19.0 — Safety net I: test foundation

**Status: shipped.** Design: [specs/2026-11-26-v0.19-safety-net-design.md](superpowers/specs/2026-11-26-v0.19-safety-net-design.md). Moved on: sheet focus tests → 0.22 (with focus management); Settings language-switch component test → 0.20 (CUJ-1); 10 `jsx-a11y` warnings → 0.28.

**Goal:** the code that touches the reader's data (storage, backup, progress) is covered by tests that run on every pull request.

**Work:**

1. CI on pull requests: lint, typecheck, test, build ([IMP-10](IMPROVEMENTS.md#imp-10-lint-and-typecheck-scripts), [IMP-12](IMPROVEMENTS.md#imp-12-pull-request-workflow)).
2. Vitest split into a `node` project (core) and a `dom` project (jsdom + Testing Library) ([TESTING.md § L2–L4](TESTING.md#l2-dom-unit-and-component-tests)).
3. Storage integration tests with `fake-indexeddb`: `db.ts`, backup export → import round trip, progress stats.
4. Property-based tests for the splitter: cards cover the text exactly, offsets only grow, offset → card → offset round-trips for every card length.
5. Coverage report (no threshold yet) and the baseline written into TESTING.md.

**Under the hood:** upgrade Vitest first, then dependency bot and Node pin ([IMP-03](IMPROVEMENTS.md#imp-03-dependency-hygiene)); fix the non-atomic stats update ([IMP-04](IMPROVEMENTS.md#imp-04-atomic-progress-stats)); remove the legacy Ukrainian `error` field from `/api/extract` ([IMP-11](IMPROVEMENTS.md#imp-11-remove-expired-compatibility-code)); start `CHANGELOG.md` ([IMP-14](IMPROVEMENTS.md#imp-14-changelog-and-release-notes)); first shared fixtures in `spec/` ([IMP-17](IMPROVEMENTS.md#imp-17-shared-spec-fixtures)).

**Done when:** a PR that breaks `createDocument`, backup import or the splitter fails CI. AGENTS.md "Tests" section describes the new layout.

## 0.20.0 — Safety net II: end-to-end and accessibility

**Status: shipped.** Design: [specs/2026-11-26-v0.20-safety-net-ii-design.md](superpowers/specs/2026-11-26-v0.20-safety-net-ii-design.md). Added beyond the plan: an iPhone (WebKit) project, an axe pass on the English UI, and the a11y fixes axe found (contrast in three themes, label-in-name, the library card's nested buttons). Kept as a documented exception for 0.28: the faded previous-card echo. Preview URLs need a first real PR to confirm the comment step.

**Goal:** the five journeys that matter most are checked in a real browser before every release, including offline.

**Work:**

1. Playwright against `vite preview`: Chromium, WebKit and a phone viewport.
2. Critical journeys CUJ-1…CUJ-5 from [TESTING.md § Critical journeys](TESTING.md#critical-user-journeys): first run, paste → read → reload resumes at the same place, card length change keeps the place, file import, offline after first load.
3. axe-core checks on the library, the reader and every sheet, in all four themes.
4. A keyboard-only journey (no mouse) through reading, bookmarks and settings.
5. E2E runs on every PR; `/api/extract` is mocked, so tests never hit the network.

**Under the hood:** a preview deployment per PR, so the release checklist runs on a real phone before merge ([IMP-13](IMPROVEMENTS.md#imp-13-preview-deployments)).

**Done when:** all CUJs are green on Chromium and WebKit, axe reports no serious or critical issues, and the release checklist in TESTING.md points to these runs.

## 0.21.0 — Your library is safe

**Status: shipped.** Design: [specs/2026-11-26-v0.21-library-safe-design.md](superpowers/specs/2026-11-26-v0.21-library-safe-design.md). Added beyond the plan: the app version at the bottom of Settings, and CUJ-11 (undo delete). Moved on: the EXP-07 two-week soak on real devices (interim decision in the experiment); the error screen has a component test only.

**Goal:** a reader never loses their texts, bookmarks or thoughts, even on iOS Safari.

**Experiment first:** [EXP-07 Storage durability](experiments/EXP-07-storage-durability.md).

**Readers get:**

1. The app asks the browser to keep its storage (`navigator.storage.persist()`), and Settings shows a calm line: how much is stored and whether it is protected.
2. Backup v2: Thought Parking notes and settings are included. v1 backups still import ([IMP-05](IMPROVEMENTS.md#imp-05-backup-v2)).
3. On phones, "Save backup" opens the share sheet, so the file can go to Files / iCloud / Drive in one step.
4. Deleting a document shows "Undo" for a few seconds instead of a confirm dialog.
5. If the app crashes, a calm screen offers to save a backup first ([IMP-07](IMPROVEMENTS.md#imp-07-error-boundary)).

**Tests:** a compatibility suite that imports every backup fixture (`spec/backups/v1-*.json`, `v2-*.json`); E2E for backup → wipe → restore; undo-delete journey.

**Done when:** a backup made in 0.18 restores fully in 0.21, and a v2 backup contains everything the reader created.

## 0.22.0 — Feels like an app

**Status: shipped.** Design: [specs/2026-11-26-v0.22-feels-like-an-app-design.md](superpowers/specs/2026-11-26-v0.22-feels-like-an-app-design.md). Changed from the plan: Vite and `vite-plugin-pwa` upgraded in one step (the old plugin does not accept Vite 8); `lucide-react` 1.x upgraded too, checked against the visual baseline. Added: CUJ-10 (share target), an update journey and a manifest check. Moved on: the real-Android "back never closes the app" check is in the release checklist; the visual baseline is rendered on the CI runner (the "Visual baseline" workflow, `[visual-baseline]` in a commit message).

**Goal:** the installed PWA behaves like a native app: the back gesture, the screen, the icon and updates do what a reader expects.

**Readers get:**

1. Android back / browser back closes the open sheet, then returns from the reader to the library. It never exits the app mid-text.
2. The screen stays on while reading or listening (Screen Wake Lock), with a switch in Settings.
3. Proper home-screen icons on iOS and Android ([IMP-16](IMPROVEMENTS.md#imp-16-png-and-maskable-icons)).
4. Updates never interrupt reading: no reload mid-text, no broken lazy imports after a deploy ([IMP-15](IMPROVEMENTS.md#imp-15-service-worker-updates)).
5. Focus moves into a sheet when it opens and returns to its button when it closes.

**Under the hood:** split `ReaderView.tsx` into hooks before adding navigation ([IMP-08](IMPROVEMENTS.md#imp-08-split-readerview)); upgrade Vite, `vite-plugin-pwa` and icons, one PR each ([IMP-03](IMPROVEMENTS.md#imp-03-dependency-hygiene)).

**Tests:** visual regression baseline (themes × font presets × phone/desktop) before any CSS refactor; E2E for back-button flows; unit tests for the navigation state.

**Done when:** on a real Android phone, back never closes the app from the reader, and visual snapshots are stable in CI.

## 0.23.0 — Books import well

**Status: shipped.** Design: [specs/2026-11-26-v0.23-books-import-well-design.md](superpowers/specs/2026-11-26-v0.23-books-import-well-design.md). EXP-04 said yes to FB2. "Off the main thread" means decompression in workers and chunked parsing, because `DOMParser` is not available in a Web Worker. Added beyond the plan: the author in the library and in search.

**Goal:** a long book opens fast and keeps its structure.

**Experiment first:** [EXP-04 FB2 and plain-text encodings](experiments/EXP-04-fb2-and-txt-encodings.md).

**Readers get:**

1. EPUB chapters: a "Contents" list in the bookmarks sheet that jumps to a chapter. Chapters are stored as character offsets, like bookmarks.
2. Title and author from EPUB metadata instead of the file name.
3. `.txt` files in any common encoding (UTF-8, UTF-16, Windows-1251) open without broken letters.
4. FB2 import, if EXP-04 says yes.
5. Big files parse off the main thread, so the screen never freezes during import.

**Tests:** golden-file tests for every parser (fixture in → expected text and chapters out), using public-domain books only; `spec/` gains parser cases for future native apps ([IMP-17](IMPROVEMENTS.md#imp-17-shared-spec-fixtures)).

**Done when:** a 1 MB EPUB imports without a frozen screen on a mid-range phone and its chapters match the book's table of contents.

## 0.24.0 — PDFs and web articles import well

**Goal:** text from PDFs and websites reads like the original: paragraphs, no page numbers, no broken words.

**Experiment first:** [EXP-01 PDF paragraph reconstruction](experiments/EXP-01-pdf-paragraphs.md). Optional, decided separately: [EXP-05 OCR for scanned PDFs](experiments/EXP-05-ocr-scanned-pdfs.md).

**Readers get:**

1. PDF paragraphs rebuilt from line positions; words split across lines (`сло-` / `во`) are joined; running headers, footers and page numbers are dropped.
2. Web articles from older Ukrainian sites in Windows-1251 import without broken letters.
3. Better article detection on news sites (fewer menus and "read also" blocks in the text).
4. Clear, calm messages when a site needs a login or JavaScript.

**Under the hood:** the extractor gets redirect checks, a timeout, a size limit and rate limiting ([IMP-01](IMPROVEMENTS.md#imp-01-harden-apiextract)).

**Tests:** the Worker runs in its real runtime (`@cloudflare/vitest-pool-workers`); a corpus of saved HTML pages and PDF fixtures with expected output; SSRF cases (redirect to a private address, IPv6, numeric hosts).

**Done when:** the fixture corpus passes and no test makes a real network call.

## 0.25.0 — Light and fast

**Goal:** a library of 50 books opens instantly and the bundle stays small.

**Readers get:** a faster library and a faster first open. Nothing new to learn.

**Work:**

0. ✓ The reader renders only the cards around the current one, so a 10,000-card book scrolls, re-splits and changes column width without lag.
1. ✓ Document metadata and text live in separate tables, so the library list never loads full texts (Dexie `version(4)`, with migration) ([IMP-06](IMPROVEMENTS.md#imp-06-split-metadata-from-text)).
2. ✓ Duplicate detection uses a content hash instead of scanning every text.
3. ✓ Splitting very long texts runs in a Web Worker.
4. ✓ Budgets in CI: JS and CSS size, Lighthouse performance / accessibility / best-practices scores. Lighthouse 12 has no PWA category any more; installability and offline stay covered by the PWA journeys (`cuj-5-offline`, `pwa-icons`, `sw-update`).
5. ✓ Split `tokens.css` into tokens and per-feature files ([IMP-09](IMPROVEMENTS.md#imp-09-split-tokenscss)). One change instead of one PR per feature: the files are imported in the old order, and the built CSS is byte-identical.
6. ✓ PDFs with an outline get chapters, and a new book with contents opens at its first chapter (the title page stays one swipe back). No guessing which text is "front matter".

**Under the hood:** ✓ `dexie-react-hooks` 4.4 with the migration; ✓ TypeScript 6.0. TypeScript 7 waits until `typescript-eslint` supports it (its typed rules need the TypeScript API) ([IMP-03](IMPROVEMENTS.md#imp-03-dependency-hygiene)).

**Tests:** migration tests v1 → v4 and v3 → v4 with fake-indexeddb; benchmark for a 1 M-character text; bundle-size and Lighthouse gates.

**Done when:** the library with 50 fixture books renders in under 300 ms on a throttled phone profile, and budgets fail CI when exceeded.

## 0.26.0 — Listening, upgraded

**Status: shipped.** Design: [specs/2026-11-27-v0.26-listening-upgraded-design.md](superpowers/specs/2026-11-27-v0.26-listening-upgraded-design.md). EXP-02 decided yes (iOS Safari and Chrome, macOS Chromium). Moved on: rate steps on iOS, where the rate isn't linear (EXP-02: 26 s at 0.75, 24 s at 1, 10 s at 1.5), to 0.27 or later.

**Goal:** listening helps reading: the reader can follow the spoken word with their eyes.

**Experiment first:** [EXP-02 TTS word highlighting](experiments/EXP-02-tts-word-highlighting.md).

**Readers get:**

1. ✓ The word being spoken is highlighted, where the browser's voice supports it. Off by default, a switch in Settings.
2. ✓ Choose a voice per content language (Ukrainian, English) in Settings.
3. ✓ Listening continues across cards without gaps; a clear stop point at the end of a chapter.

**Tests:** `services/speech/tts.ts` tested against a fake `speechSynthesis` (boundary events, cancel, session ids); E2E with a stubbed voice.

**Done when:** highlighting never lags more than one word behind on the browsers EXP-02 marked as supported, and is hidden where it is not.

## 0.27.0 — Reading comfort II

**Status: shipped.** Design: [specs/2026-11-27-v0.27-reading-comfort-ii-design.md](superpowers/specs/2026-11-27-v0.27-reading-comfort-ii-design.md). Added beyond the plan: Settings in five sections with summaries (layout B), the voice list fix and a design pass. The time-left estimate also shows in the library. Moved on: syllable hints (EXP-03 built and reviewed, display not yet chosen; the setting stays hidden) and rate steps on iOS, to 0.28 or later.

**Goal:** small, optional helps for dyslexia and time blindness, without new clutter.

**Experiment first:** [EXP-03 Ukrainian syllable hints](experiments/EXP-03-ukrainian-syllable-hints.md).

**Readers get:**

1. Syllable hints for long words (for example `са·мо·стій·ність`), if EXP-03 says yes. Off by default.
2. A calm "about 12 min left" estimate based on the reader's own pace, not on an average. Can be hidden.
3. At the end of a session, a quiet link to the thoughts parked during it.
4. Export Thought Parking to Markdown, like bookmarks.

**Tests:** syllable rules in `src/core/` with a large case list in `spec/`; time-left estimate unit tests (no pace yet, very slow, very fast, paused).

**Done when:** each new option is in Settings, off by default where it changes the text, and copy is reviewed for pressure or guilt.

## 0.28.0 — Accessibility audit

**Goal:** Plyn works with screen readers, zoom and system contrast settings, checked by people and tools.

**Status: built, waiting for the four manual runs.** Design: [specs/2026-11-28-v0.28-accessibility-audit-design.md](superpowers/specs/2026-11-28-v0.28-accessibility-audit-design.md). Run kit: [a11y/manual-runs.md](a11y/manual-runs.md). EXP-08 (sessions with real readers) moves to 0.30. Known and not fixed: CUJ-9 focus after back on WebKit and iPhone.

**Work:**

1. Manual runs with VoiceOver (iOS, macOS), TalkBack (Android) and NVDA (Windows), following the script in [TESTING.md § L13](TESTING.md#l13-manual-assistive-technology-runs).
2. WCAG 2.2 AA review: 200 % zoom and 320 px reflow, text spacing override, forced colors / high contrast, reduced motion, target sizes.
3. Card changes are announced politely to screen readers, without repeating the toolbar.
4. Fix everything found; record what is intentionally different and why.

**Tests:** axe gate tightened to zero violations of any level that is not documented as a known exception; keyboard E2E for every feature.

**Done when:** the four assistive-tech runs complete with no blocker.

## 0.29.0 — Trust: privacy, security, about

**Status: built.** EXP-10 decided by desk research: a neutral install name "Plyn" and a bilingual description (swapping manifests per language is unreliable); the device table is confirmed in the 0.30 bug bash. Added beyond the plan: who makes Plyn and a link to the source in About, an API-only CSP for `/api/extract`, and CUJ-18.

**Goal:** a new reader, especially an English-speaking one, can see what Plyn does with their data and who made it.

**Experiment first:** [EXP-10 Localized install name and manifest](experiments/EXP-10-localized-manifest.md).

**Readers get:**

1. "About" in Settings: version, what's new, privacy in three sentences, font and library licenses.
2. A plain privacy page: texts stay on the device; URL import sends only the URL.
3. The install name and description in the reader's UI language, if EXP-10 finds a reliable way.

**Under the hood:** security headers and a Content Security Policy ([IMP-02](IMPROVEMENTS.md#imp-02-security-headers-and-csp)), dependency updates and audit ([IMP-03](IMPROVEMENTS.md#imp-03-dependency-hygiene)), `CHANGELOG.md` ([IMP-14](IMPROVEMENTS.md#imp-14-changelog-and-release-notes)).

**Tests:** header and CSP checks in E2E (no CSP violations in the console on any journey); `npm audit` in CI.

**Done when:** the CSP is enforced (not report-only) with no violations, and About shows the right version.

## 0.30.0 — Quality gate

**Status: built; the device bug bash and the manual runs are still to do.** Coverage thresholds are enforced; Stryker runs weekly with a score floor ([EXP-09](experiments/EXP-09-mutation-testing.md)); the compatibility matrix is complete (Dexie 1–3 → 4, ten settings shapes from git history, every backup fixture). Fixed on the way: focus after closing a sheet in Safari (the CUJ-9 WebKit issue from 0.28), and abbreviations with a dot inside («т.д.», «e.g.») that ended a sentence (found by mutation testing). Not done here, because they need people and devices: the real-device bug bash (L14, with the EXP-10 install-name table), the four assistive-tech runs (L13, from 0.28) and the reader sessions (EXP-08). 0.30 ships to `main` after the bug bash.

**Goal:** no new features. Every test layer exists, runs in CI and blocks a broken release. This is the base for deciding what 1.0 means.

**Work:**

1. Coverage thresholds enforced ([TESTING.md § Coverage](TESTING.md#coverage-targets)).
2. Mutation testing on `src/core/` ([EXP-09](experiments/EXP-09-mutation-testing.md)); surviving mutants in the splitter and backup code are killed or explained.
3. The full compatibility matrix: every backup fixture, every Dexie version migration, every past `plyn_settings_v1` shape.
4. A bug bash on real devices with the [release checklist](TESTING.md#release-checklist), and fixes for everything above "cosmetic".
5. Docs refreshed: AGENTS.md, README, TESTING.md, this roadmap (with the plan after 0.30).

**Done when:** every row in the [TESTING.md layer table](TESTING.md#test-layers) says "enforced" and the release checklist passes on iPhone, Android and desktop.

---

## After 0.30 (proposal, for the owner to decide)

The detailed plan with a prompt per release is in [PHASES.md](PHASES.md).

0.39 Listening III is a **local release candidate**, not a deployed or merged release: Media Session lifecycle and optional card-boundary sleep timer. The scope decision, reproducible evidence and pending device/release gates are in [the 0.39 candidate checklist](a11y/release-0.39-listening-candidate.md). PR #12 (0.38) is still separate; leave that exact head unchanged until the owner authorizes its production release.

0.30 is the base for deciding what 1.0 means. A calm order of what is open:

1. **Finish the gate with people:** the bug bash on iPhone, Android and desktop, the four screen-reader runs, and two or three reader sessions (EXP-08). Their findings decide 0.31. As of 2026-11-30 no one can run them yet; the checklist is ready ([a11y/release-0.31-sitting.md](a11y/release-0.31-sitting.md)) and the releases that need no people go first.
2. **Toolchain majors** one per PR, as IMP-03 says: ESLint 10, then TypeScript 7 when typescript-eslint supports it.
3. **Syllable hints:** ✓ decided in 0.33: tone, off by default.
4. **Firefox** as a weekly, non-blocking E2E project (TESTING.md § L7).
5. **1.0 criteria:** ◐ first draft in 0.34 ([ONE-POINT-ZERO.md](ONE-POINT-ZERO.md)), with a session kit ([EXP-08](experiments/EXP-08-reader-sessions.md)). It is finalised after the bug bash and sessions, with the owner's yes.
6. **Coming back gently:** ✓ 0.35: a "Just before:" line on the saved card after a pause of 8 h or more (phase B, [PHASES.md](PHASES.md#0350--coming-back-gently)).
7. **Focus without noise:** ✓ 0.36: start in clean screen, brown noise volume and the `W` key, and one gentle break suggestion, all opt-in ([PHASES.md](PHASES.md#0360--focus-without-noise)).

## Parked (not planned before 1.0)

| Idea | Why parked |
|---|---|
| Sync between devices | Needs a design that keeps texts private (end-to-end encryption or device-to-device). Explored in [EXP-06](experiments/EXP-06-private-sync.md); backup via share sheet (0.21) covers the basic need. |
| Reminders and push notifications | Easily turns into pressure. Revisit only as strictly opt-in, after reader sessions (EXP-08). |
| Streaks, leaderboards, more achievements | Streak-shaming conflicts with the copy tone. The existing calm achievements stay. |
| AI summaries or simplification | Text would leave the device; accuracy can't be checked by the reader. |
| Colored overlays as a dyslexia "fix" | Evidence is weak. Calm themes already exist; any new tint would be a comfort option without claims. |
| Native iOS / Android apps | After 1.0. `spec/` fixtures keep the shared behaviour ready ([IMP-17](IMPROVEMENTS.md#imp-17-shared-spec-fixtures)). |
| OCR for scanned PDFs | Depends on [EXP-05](experiments/EXP-05-ocr-scanned-pdfs.md): size and phone speed may be too costly. |

## How a release moves

1. Pick the next version here. If it waits for an experiment, run the experiment first.
2. Write a short design in `docs/superpowers/specs/` (why, what, approaches considered).
3. Branch, build, add the tests listed under the version.
4. Open a PR; CI must be green. Check the preview on a phone ([IMP-13](IMPROVEMENTS.md#imp-13-preview-deployments)).
5. Bump `version`, update `CHANGELOG.md`, merge to `main` and push (this deploys), tag the release, delete the branch locally and on origin.
6. Tick the version here and move anything unfinished to a later version.
