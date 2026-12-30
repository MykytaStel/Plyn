# Plyn test plan

Status: updated for 0.30.0 · part of the [roadmap](ROADMAP.md)

**Goal for 0.30:** every layer below exists, runs automatically where it can, and blocks a broken release. Readers trust Plyn with their texts and their progress, so the tests protect those first.

## Where we are (0.30.0)

- New in 0.20: L7 and L8. Playwright runs CUJ-1…5, an axe scan of every screen and sheet in all four themes (and the English UI), and a keyboard-only journey, against the production build with its service worker. Projects: Desktop Chromium, Desktop WebKit, Pixel 7 (Chromium), iPhone 14 (WebKit); 56 runs, about 1.5 min locally. Every PR also gets a preview URL ([IMP-13](IMPROVEMENTS.md#imp-13-preview-deployments)).
- Findings fixed in 0.20: muted text, the paper accent, the first-card hint and achievement toasts were below 4.5:1 contrast in some themes; four buttons had a name that did not contain their visible text; the library card was a `role="button"` with buttons inside it; offline URL import blamed the site; a reload within 250 ms of a swipe lost that card (now journaled in `plyn_progress_journal_v1`).
- Vitest: 27 test files, 142 tests, in two projects: `node` (core, storage, worker, property, spec) and `dom` (jsdom + Testing Library). Run time about 1.5 s.
- New in 0.19: L0 (ESLint + typecheck in CI), L2 (EPUB parser, onboarding component), L3 (`db.ts`, backup round trip, reader store with `fake-indexeddb`), L4 (`fast-check` properties for the splitter, sentences, anchor, language detection, backup validation), more L5 fixtures (`spec/anchor-cases.json`, `sentence-cases.json`, `language-cases.json`).
- Findings fixed in 0.19: lost stats updates under concurrency ([IMP-04](IMPROVEMENTS.md#imp-04-atomic-progress-stats)); splitter offsets drifting when sentences had no space between them, and leading `?` / `…` being dropped (now cards are exact slices of the normalized text).
- New in 0.21: L5 backup fixtures (`spec/backups/`), CUJ-6 (backup → wipe → restore, download on desktop and share sheet on phones), CUJ-7 (thought parking), CUJ-8 (bookmark note → Markdown) and CUJ-11 (delete → Undo), axe on the Undo toast. Vitest: 33 files, 172 tests; Playwright: 76 runs.
- New in 0.22: L9 visual regression (`e2e/visual.spec.ts`, 48 snapshots on Chromium desktop and Pixel 7), CUJ-9 (back button), CUJ-10 (share target), Screen Wake Lock, a service worker update arriving mid-text, and the manifest icons. Unit tests for the back stack, wake lock and lazy-chunk retry; a component test for sheet focus. Vitest: 38 files, 197 tests; Playwright: 236 runs (visual and some PWA checks on Chromium only).
- New in 0.26: `tts.ts` contract tests against a fake `speechSynthesis` (`test/fakeSpeech.ts`), CUJ-15 with a stubbed voice (`e2e/support/speech.ts`), a spoken-word visual per theme.
- New in 0.28: the accessibility audit. L8 now fails at every impact and checks WCAG 2.2 AA with `best-practice` and `target-size` (`e2e/wcag.spec.ts`: reflow, 200 % zoom, text spacing, forced colors, reduced motion, 24 px targets); `e2e/keyboard.spec.ts` has 19 keyboard journeys (desktop projects), `cuj-17-zen-header.spec.ts` (CUJ-17) is new, and a guard test keeps every font size in `rem`. Unit tests for the card announcer, `useRadioGroup`, the card fit and the system text size. Vitest: 78 files, 588 tests. The manual L13 runs have a kit: [a11y/manual-runs.md](a11y/manual-runs.md).
- New in 0.29: L11 is enforced. `e2e/security.spec.ts` checks the security headers on the app, a deep link, the privacy page, the manifest and the service worker, that `dist/_headers` matches, and that inline script is blocked; every journey fails on a CSP violation (fixture in `e2e/support/app.ts`; `wcag.spec.ts` bypasses CSP because it injects test CSS). `npm audit --audit-level=high` blocks the `checks` job. CUJ-18 (About and the privacy page), a CUJ-4 case for a book with a 600 kB chapter, an axe scan of the privacy page in dark and light, and the language-neutral install name. CUJ-11 on iPhone found two slow-write races in the reader store (fixed, `useReaderStore.race.test.ts`).
- New in 0.30 (quality gate): coverage thresholds block CI (see [Coverage targets](#coverage-targets)); mutation testing with Stryker runs weekly (`.github/workflows/weekly.yml`, L12, [EXP-09](experiments/EXP-09-mutation-testing.md)); the compatibility matrix is complete (Dexie 1, 2 and 3 → 4, every `plyn_settings_v1` shape from git history in `spec/settings/`, every backup fixture). New tests for the reader session (`useReaderStore.session.test.ts`), every `/api/extract` answer (`worker/extract.branches.test.ts`) and untidy EPUBs (`epub.edges.dom.test.ts`). The CUJ-9 WebKit issue is fixed: Safari does not focus a button on click, so sheets now remember the control last pressed (`useDialogFocus`).
- Known flaky (0.30, once in the full run, 0 of 20 when repeated under load): `keyboard.spec.ts` › a bookmark with a note, Chromium. After a bookmark is chosen, the reader once stayed on the card it was on; likely the smooth scroll racing the sheet closing. Watch it; fix with a failing test if it comes back.
- Known flaky (0.32, once in the full run, 0 of 10 when repeated): `keyboard.spec.ts` › progress button → scrubber → arrows, Chromium. The counter still read "1 / 30" after the arrow key; likely the same scroll timing under load. Watch it together with the one above.
- New in 0.32: Firefox runs weekly and does not block pull requests (`firefox` project, only with `PW_FIREFOX=1`; job in `weekly.yml`). First run: 128 passed, 3 failed. One was a real finding (the URL import field opened above its button without taking focus; fixed, `LibraryView.test.tsx`), one a test that read CSP violations from console text Firefox does not send (now the DOM event), one a tool gap (below). ESLint 10.
- Firefox known gaps (0.32): CUJ-5 is skipped, because Playwright's Firefox offline mode fails the reload (`NS_ERROR_OFFLINE`) before the service worker sees it; offline in Firefox is a hand check. axe, the visual baseline, CPU throttling and the service-worker update run on Chromium only, as on every other non-Chromium project.
- Not covered yet: real voices (checked by ear on the PR preview), the error screen in a browser (component test only).
- CI: `ci.yml` runs `checks` (lint, typecheck, tests with coverage, build) and then `e2e` (Playwright) on every pull request; `deploy.yml` reuses it, so production deploys only after both. `preview.yml` uploads a Worker version per PR and comments its URL.
- Lint has no warnings since 0.28: the pointer-only targets (progress bar, card feed, words) are real buttons or have keyboard equivalents.

### Coverage baseline (0.19.0, v8, lines / branches)

| Area | Lines | Branches |
|---|---|---|
| `src/core/` | 98 % | 83 % |
| `src/services/storage/` | 89 % | 89 % |
| other `src/services/` | 7 % | 2 % |
| `src/store/` | 29 % | 12 % |
| `src/features/` | not measurable yet | – |
| `worker/` | 37 % | 34 % |
| **Total** | **63 %** | **61 %** |

`src/features/`: files no test imports are reported with 0 lines by v8, so the number would mislead. It becomes meaningful with component tests (L2) and E2E (L7). Run `npm run test:coverage` for the current numbers.

## Test layers

| # | Layer | Proves | Tool | Runs | Introduced | Enforced (blocks merge) |
|---|---|---|---|---|---|---|
| L0 | Static checks | types, hooks rules, a11y lint, no hard-coded copy | `tsc -b`, ESLint, i18n guard | every PR | 0.19 ✓ | 0.19 ✓ |
| L1 | Core unit | pure logic gives the right answer | Vitest (node) | every PR | exists ✓ | 0.30 ✓ (coverage floor) |
| L2 | DOM unit and components | parsers that need a DOM, component behaviour | Vitest (jsdom) + Testing Library | every PR | 0.19 ✓ | 0.19 ✓ |
| L3 | Storage integration | IndexedDB code saves, reads, migrates | Vitest + `fake-indexeddb` | every PR | 0.19 ✓ | 0.19 ✓ |
| L4 | Property-based | invariants hold for any input | `fast-check` | every PR | 0.19 ✓ | 0.19 ✓ |
| L5 | Contract and compatibility | shared behaviour, old backups, old schemas | Vitest + `spec/` fixtures | every PR | splitter exists; backups 0.21 | 0.21 ✓ (full matrix 0.30 ✓) |
| L6 | Worker runtime | `/api/extract`: every answer and limit | Vitest (Node, `fetch` stubbed) | every PR | 0.24 ✓ | 0.24 ✓ (workerd pool not adopted) |
| L7 | End-to-end and PWA | real journeys in real browsers, offline | Playwright | every PR | 0.20 ✓ | 0.20 ✓ |
| L8 | Automated accessibility | no detectable a11y violations | `@axe-core/playwright` | every PR | 0.20 ✓ | 0.28 ✓ (all impacts) |
| L9 | Visual regression | themes and fonts don't break by accident | Playwright screenshots (Linux CI) | every PR | 0.22 ✓ | 0.22 ✓ |
| L10 | Performance budgets | size and speed stay in budget | bundle-size script, Lighthouse CI | every PR | 0.25 ✓ | 0.25 ✓ |
| L11 | Security checks | SSRF blocked, headers and CSP present, no known-vulnerable deps | Vitest, Playwright, `npm audit` | every PR / weekly | 0.24 | 0.29 ✓ |
| L12 | Mutation testing | the tests actually catch bugs | Stryker (splitter, anchor, backup) | weekly | 0.30 ✓ ([EXP-09](experiments/EXP-09-mutation-testing.md)) | 0.30 ✓ (score floor, weekly job) |
| L13 | Manual assistive-tech runs | works with real screen readers | VoiceOver, TalkBack, NVDA | 0.28, then before each minor release | 0.28 (kit: [manual-runs.md](a11y/manual-runs.md)) | release checklist |
| L14 | Release checklist on devices | installed PWA works on real phones | people, ~20 min | every release | 0.20 ✓ | every release |
| L15 | Reader sessions | the product actually helps | moderated sessions ([EXP-08](experiments/EXP-08-reader-sessions.md)) | 0.30, then twice a year | 0.30 | – |

"Enforced" means the CI job fails, or for manual layers, the release does not ship until it is done.

## Layers in detail

### L0 Static checks

- `npm run typecheck` (`tsc -b --noEmit`) and `npm run lint` in CI from 0.19 ([IMP-10](IMPROVEMENTS.md#imp-10-lint-and-typecheck-scripts)).
- ESLint with `typescript-eslint`, `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y`. Start with errors only for hooks rules and a11y; style is not a goal.
- The hard-coded Cyrillic guard (`src/i18n/noHardcodedCyrillic.test.ts`) stays. Since 0.19 its glob excludes `*.test.ts` (which also covers `*.dom.test.ts`) and `*.test.tsx`.
- Two `jsx-a11y` rules are off on purpose (`no-autofocus`: sheets focus their input; `label-has-associated-control`: switches use `htmlFor`), five are warnings until 0.28. Reasons are in `eslint.config.js`.

### L1 Core unit

- Every module in `src/core/` has a `*.test.ts` next to it (existing rule in AGENTS.md).
- Missing today: `core/parsers/epub.ts` and `core/parsers/pdf.ts` (they need L2 or a pure helper), `core/errors.ts`.
- When the PDF work lands (0.24), keep the paragraph logic as a pure function over text items in `src/core/`, so it is L1-testable without pdf.js.

### L2 DOM unit and component tests

- Vitest `projects`: `node` keeps `src/**/*.test.ts`; `dom` runs `src/**/*.test.tsx` and `src/**/*.dom.test.ts` in jsdom. jsdom, not happy-dom, because the EPUB parser needs reliable `application/xhtml+xml` parsing.
- Testing Library with `user-event`. Query by role and accessible name, which also checks accessibility.
- Assert copy through the dictionaries (`uk.settings.title`), never with literal strings, so a copy change does not break tests and the Cyrillic guard stays meaningful.
- First targets (0.19):
  1. ✓ EPUB parser with two fixture books (one EPUB 2, one EPUB 3), built in memory with `fflate`.
  2. Every sheet: opens with focus inside, closes on Escape, returns focus. (Moved to 0.22 with focus management.)
  3. Segmented controls behave as radio groups. ✓ `role="radio"` and `aria-checked` (onboarding); arrow keys: 0.28.
  4. Language switch changes the UI without reload. ✓ for onboarding; Settings sheet ✓ in a real browser (CUJ-1, 0.20).
  5. ✓ Onboarding: shown once, then never again (`plyn_onboarding_done_v1`).

### L3 Storage integration

- `fake-indexeddb/auto` in a setup file; a fresh database per test.
- Targets (0.19, all ✓ in `db.test.ts`, `backup.roundtrip.test.ts`, `useReaderStore.test.ts`):
  1. `createDocument`, `updateDocument` (bookmarks deduplicated and sorted), `renameDocument`, `removeDocument`.
  2. `findDocumentByText` and the "reopen instead of duplicate" path in the reader store.
  3. `recordProgressDelta`: totals, daily counts, achievements unlocked once, and concurrent calls not losing updates ([IMP-04](IMPROVEMENTS.md#imp-04-atomic-progress-stats)).
  4. Backup export → import round trip; import never deletes; newer `updatedAt` wins; stats merge takes the maximum.
  5. `migrateLegacyLocalSession` moves `plyn_session_v1` once and removes it.
- From 0.25: open a database created at each old `version(n)` and check the upgrade to the newest.

### L4 Property-based

`fast-check`, with a fixed seed in CI and the seed printed on failure. Since 0.19: `splitter.property.test.ts`, `core/properties.test.ts`, and the backup property in `backup.test.ts`. Properties 1–5 below all hold.

1. Splitter: for any text and any card length, `startOffset` never decreases, `endOffset` never passes the end of the normalized text, and every non-whitespace character belongs to exactly one card. Card offsets come from an `indexOf` search with a fallback (`splitter.ts:146`), so a failing property here is a finding about shared behaviour: discuss it and update `spec/splitter-cases.json`, don't weaken the property.
2. Offsets: for every card, `findCardIndexByOffset(card.startOffset)` returns that card. For any offset, switching card length and back lands on a card containing that offset.
3. Anchor: tokens joined give back the original text.
4. `validateBackupPayload`: any input either returns a valid payload or throws a `PlynError`, never anything else.
5. Language detection: never throws, always returns a known id.

### L5 Contract and compatibility

`spec/` holds JSON fixtures that future native apps will reuse. Tests read them, so web and native share one definition of correct.

- Exists: `spec/splitter-cases.json` (with `expectedOffsets` since 0.19), `spec/anchor-cases.json`, `spec/sentence-cases.json`, `spec/language-cases.json` (0.19, run by `src/core/spec.test.ts`).
- Backups (0.21): `spec/backups/v1-0.18.json` and `v2-0.21.json`, imported into an empty library by `src/services/storage/backup.compat.test.ts`. A new backup schema adds a fixture; old fixtures are never edited.
- Add ([IMP-17](IMPROVEMENTS.md#imp-17-shared-spec-fixtures)): `spec/parsers/` expected outputs (0.23).
- Compatibility matrix (complete in 0.30):
  1. Every backup fixture ever published imports without loss. ✓ `spec/backups/` (v1-0.18, v2-0.21, 0.23, 0.26, 0.27; the shape has not changed since), `backup.compat.test.ts`.
  2. Every Dexie version upgrades to the newest. ✓ versions 1, 2 and 3 → 4, with data and empty, `db.migration.test.ts`.
  3. Every past `plyn_settings_v1` shape loads with defaults merged. ✓ ten shapes taken from git history (0.6 → 0.27) in `spec/settings/`, `settingsStorage.compat.test.ts`; a test fails when a settings field is added without a new fixture.
  4. `/api/extract` responses always carry a `code` the client knows. ✓ 0.19 (`worker/extract.test.ts`), every answer since 0.30 (`worker/extract.branches.test.ts`).

### L6 Worker runtime

- Today `worker/extract.test.ts` runs in Node. From 0.24, run Worker tests in `workerd` with `@cloudflare/vitest-pool-workers`, so `fetch`, `TextDecoder` encodings and streaming behave like production.
- Outbound `fetch` is mocked with a fixture corpus (`test/fixtures/html/`). No test touches the network.
- Cases: article detection per fixture site, charsets (UTF-8, Windows-1251), redirects, timeouts, oversized pages, every error `code`.

### L7 End-to-end and PWA

- Playwright against `npm run build && npm run preview`, so the real service worker is tested.
- Projects: Desktop Chromium, Desktop WebKit, Pixel 7 (Chromium), iPhone 14 (WebKit). Firefox (Desktop) runs weekly, not blocking (from 0.32): `PW_FIREFOX=1 npx playwright test --project=firefox`.
- `/api/extract` is mocked with `page.route`. Fonts are self-hosted, so no external requests are expected: every request to another host is aborted (`e2e/support/app.ts`).
- Each test starts in a fresh browser context (clean IndexedDB and localStorage). Onboarding is skipped unless a test asks for it (`test.use({ onboarding: true })`); settings can be seeded with `test.use({ settings: {...} })`.
- The service worker is blocked by default, because it hides requests from `page.route`. CUJ-5 turns it on and waits until it controls the page before going offline.
- Progress is checked in IndexedDB (`storedDocs`, `expectStoredOffset`), not only on screen: invariant 1 is about `charOffset`.
- Fixtures are built in memory (`e2e/support/fixtures.ts`): a numbered Ukrainian text, an EPUB zipped with `fflate`, a hand-written one-page PDF. No binary files in the repo.
- Copy comes from the dictionaries (`uk.library.start`), never literal strings.
- Run: `npm run test:e2e` (builds and starts `vite preview` on port 4173; reuses a running one locally). One project: `npx playwright test --project=chromium`. Debug: `npx playwright test --ui`. The first time: `npx playwright install chromium webkit`.
- Files: `e2e/cuj-*.spec.ts` (journeys), `e2e/a11y.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/visual.spec.ts`, PWA checks (`sw-update`, `wake-lock`, `pwa-icons`), helpers in `e2e/support/`.
- `sw-update.spec.ts` simulates a deploy by changing one revision character in `dist/sw.js` (same length) and restores it; `registration.update()` is not routable. It runs on desktop Chromium only, so no other run touches the file at once.
- Where Playwright cannot download its own browser (a sandbox), `PW_CHROMIUM_EXECUTABLE=/path/to/chromium` runs the Chromium projects on a local one. Pixel output may then differ slightly from CI.

### L8 Automated accessibility

- `@axe-core/playwright` (WCAG 2.2 A/AA tags) scans onboarding (all steps), the library (empty and with a text), the reader, zen mode and every sheet (settings, awards, Thought Parking, tools, bookmarks), in all four themes, plus the English UI. Chromium projects only: the DOM is the same in every engine.
- 0.20: fail on `serious` and `critical`. Since 0.28: fail at every impact (WCAG 2.2 A/AA plus `best-practice`, with `target-size` on) on any violation not listed in `e2e/a11y-exceptions.ts` with a reason. The list has three entries: the faded previous-card echo (`.card-context`, decorative and `aria-hidden`, full contrast under `prefers-contrast: more` and forced colors), the counter's target size (axe subtracts the progress hit area that sits behind it), and a card that scrolls inside itself with very large text (`.card-body`, scrolled by the reader keys from the focused card feed).
- Since 0.28, `e2e/wcag.spec.ts` checks what axe can't on every screen and sheet: reflow at 320 px, 200 % zoom with larger text (with an axe pass), the 1.4.12 text-spacing override, the focus outline under forced colors (Chromium only), reduced motion after turning a card, and 24 px targets (helpers in `e2e/support/wcag.ts`).
- Keyboard journey (desktop projects): add a text with Tab only, read with Space / Shift+Space / arrows / j / k, toggle bookmark, anchor, sentence focus and Thought Parking by physical key in Latin and Ukrainian layouts, open bookmarks and settings with Enter, close with Escape, reopen the text from the library.

### L9 Visual regression

- Since 0.22: `e2e/visual.spec.ts`, Playwright `toHaveScreenshot()` on Chromium desktop and Pixel 7: the reader card with Ukrainian and English text in 4 themes × 4 font presets, the empty library and the reader settings sheet per theme (48 images). Animations off, caret hidden, `maxDiffPixelRatio: 0.01`; the storage line is masked.
- Runs on Linux in CI, so font rendering is stable. Snapshots change only on purpose: `npm run test:visual:update` locally, or the "Visual baseline" workflow, which renders them on the CI runner: push a commit with `[visual-baseline]` in its message to a branch (not `main`) and the images are committed back to it; run by hand, they are uploaded as an artifact. Pixels from another machine's Chromium differ by a few per cent on the phone layout, so the committed baseline always comes from the runner. Updated images are reviewed in the PR like code.
- Required before splitting `tokens.css` ([IMP-09](IMPROVEMENTS.md#imp-09-split-tokenscss)).

### L10 Performance budgets

Starting budgets (adjust after measuring in 0.25):

| Budget | Limit |
|---|---|
| Initial JS (gzip) | measured in 0.25, then +5 % max per release |
| `pdfjs-dist` | never in the initial bundle (lazy-load invariant) |
| Lighthouse performance (mobile) | ≥ 90 |
| Lighthouse accessibility | 100 |
| Lighthouse PWA / best practices | ≥ 90 |
| Split 1 M characters | < 500 ms in a Web Worker on CI hardware |
| Library with 50 books, first render | < 300 ms on a throttled phone profile |

### L11 Security checks

1. SSRF (0.24): private IPv4 and IPv6, IPv4-mapped IPv6, numeric and decimal hosts, `localhost.` with a trailing dot, and a public URL that redirects to any of these.
2. Limits (0.24): slow upstream hits the timeout; huge page hits the size limit; both return a calm `code`.
3. Headers (0.29 ✓): CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-*`, `X-Frame-Options` and HSTS on every static response (`e2e/security.spec.ts`); a stricter API policy on `/api/extract` (`worker/securityHeaders.test.ts`). One source: `worker/securityHeaders.ts`.
4. CSP (0.29 ✓): enforced, no `unsafe-*`; no CSP violation in the console during any E2E journey.
5. Dependencies (0.29 ✓): `npm audit --audit-level=high` on every PR, blocking.

### L12 Mutation testing

Stryker with the Vitest runner on `src/core/` and `src/services/storage/backup.ts`, weekly. Scope: `src/core/splitter/`, `src/core/anchor/`, `src/services/storage/backup.ts` (`stryker.config.json`). [EXP-09](experiments/EXP-09-mutation-testing.md) result (0.30): the score is 90 % (splitter 84 %, anchor 100 %, backup 99 %), about 15 minutes on a laptop. It runs weekly and by hand before a release (`.github/workflows/weekly.yml`) and fails under 80 % (`thresholds.break`). Raise the floor slowly, like coverage. A surviving mutant is a missing test, or an equivalent mutant: say why in EXP-09.

### L13 Manual assistive-technology runs

Run with VoiceOver on iPhone, VoiceOver on macOS, TalkBack on Android and NVDA with Firefox or Chrome on Windows. Each run: about 30 minutes. How to switch each one on, what a pass sounds like and the results table to paste into the release PR are in [a11y/manual-runs.md](a11y/manual-runs.md).

1. Open the app. The library title and each document's name and progress are announced.
2. Open a document. The first card's text is read once; the toolbar is not re-read on every card.
3. Move to the next card (swipe gesture or keyboard). The new card text is read once, and the toolbar is not.
4. Add a bookmark with a note. The state change is announced.
5. Park a thought and return to the same card.
6. Open Settings, change the font and theme, close. Focus returns to the Settings button.
7. Start read-aloud. Plyn's voice and the screen reader don't talk at once.
8. At 200 % zoom and with system "larger text": no clipped controls, no horizontal scroll in the reader; with large system text the cards shorten and nothing is clipped.

### L14 Release checklist on devices

See [Release checklist](#release-checklist) below.

### L15 Reader sessions

Moderated sessions with readers who have ADHD or dyslexia. Not a pass/fail gate: findings become issues. Method and ethics in [EXP-08](experiments/EXP-08-reader-sessions.md).

## Critical user journeys

E2E (L7) covers these. Each journey is one spec file (`e2e/cuj-<n>-*.spec.ts`). ✓ = in CI.

| ID | Journey | From |
|---|---|---|
| CUJ-1 | First run: onboarding → sample text → first card; switch UI to English and back | 0.20 ✓ |
| CUJ-2 | Paste text → read 10 cards → reload → the same card is on screen (same `charOffset`) | 0.20 ✓ |
| CUJ-3 | Change card length mid-text → the same sentence stays on screen; bookmarks still point to the same text | 0.20 ✓ |
| CUJ-4 | Import `.epub` and `.pdf` fixtures → right title, right first card | 0.20 ✓ |
| CUJ-5 | Load once, go offline, reload → library and reading work; URL import shows the offline message | 0.20 ✓ |
| CUJ-6 | Backup → clear storage → restore → same library, bookmarks, notes and thoughts | 0.21 ✓ |
| CUJ-7 | Park a thought mid-text → find it in the library → return to the text | 0.21 ✓ |
| CUJ-8 | Bookmark with a note → export Markdown → file contains the note | 0.21 ✓ |
| CUJ-9 | Back button: sheet closes → reader closes → library stays | 0.22 ✓ |
| CUJ-10 | Share target: open `/?title=…&text=…` → the text lands in the import box | 0.22 ✓ |
| CUJ-11 | Delete a document → undo → it is back with its progress | 0.21 ✓ |
| CUJ-15 | Read aloud with auto-advance across cards, word highlight, stop at a chapter (stubbed voice) | 0.26 ✓ |
| CUJ-18 | Settings → About shows this version; the privacy page opens, reads in both languages, is precached | 0.29 ✓ |

## Coverage targets

Coverage is a smoke alarm, not a goal. Thresholds rise slowly so tests stay meaningful.

Enforced since 0.30 in `vitest.config.ts` (`coverage.thresholds`); `npm run test:coverage` fails below them, and CI runs it on every pull request. Measured at 0.30: core 98 / 87, storage 96 / 92, services 85 / 86, store 97 / 86, worker 98 / 94 (lines / branches).

| Area | 0.19 | 0.23 | 0.30 (enforced) |
|---|---|---|---|
| `src/core/` lines / branches | report only (98 / 83) | 85 / 80 | 90 / 85 |
| `src/services/storage/` | report only (89 / 89) | 80 / 70 | 90 / 80 |
| other `src/services/` | report only | – | 70 / 60 |
| `src/store/` | report only | – | 70 / 60 |
| `src/features/` | report only | – | covered by CUJs and L2, no line threshold |
| `worker/` | report only | – | 85 / 80 |

## CI pipeline (0.30)

On every pull request:

1. `checks` (≈ 2 min): `npm ci` → lint → typecheck → Vitest (node + dom, with coverage) → build → bundle budget. ✓ except the budget (0.25).
2. `e2e` (≈ 6 min, needs `checks`): Playwright on Chromium and WebKit (desktop and phone), axe, visual snapshots, against the built preview. ✓ except snapshots (0.22).
3. Preview deploy to a Workers preview URL, for checking on a real phone ([IMP-13](IMPROVEMENTS.md#imp-13-preview-deployments)). ✓ (`preview.yml`, alias `pr-<number>`).

On push to `main`: the same jobs, then deploy. Deploy needs both jobs green.

Weekly (`.github/workflows/weekly.yml`, Monday, also by hand): mutation testing (fails under the floor) and `npm audit`. Dependabot opens grouped update PRs weekly. Since 0.32 also Firefox E2E (non-blocking). Not yet: a separate full Lighthouse run (Lighthouse runs on every PR).

## Rules

1. **A bug fix starts with a failing test** that reproduces it.
2. **No network in tests.** Mock `/api/extract` in E2E and upstream `fetch` in Worker tests.
3. **Fixtures are public domain or self-written.** For example, Ukrainian classics (Franko, Lesya Ukrainka, Kotsiubynsky) and Project Gutenberg texts. Never real users' texts.
4. **Flaky tests are fixed or quarantined within a day.** Quarantined tests (`test.fixme`) get an issue and are fixed or deleted within a week. 0.30 ships with zero quarantined tests.
5. **Snapshot and golden-file updates are reviewed like code.**
6. **Test names describe behaviour**, in English: `keeps the reading position when card length changes`.

## File layout (target)

```
src/**/*.test.ts         L1, L3, L4, L5  (node)
src/**/*.test.tsx        L2              (jsdom)
src/**/*.dom.test.ts     L2              (jsdom, no JSX)
test/setup-dom.ts        jsdom setup (Testing Library cleanup)
worker/**/*.test.ts      L6
e2e/*.spec.ts            L7, L8, L9
e2e/support/             helpers, fixtures loader
spec/                    shared JSON cases and backup fixtures (also for native apps)
test/fixtures/           binary and HTML fixtures (epub, pdf, fb2, txt, html)
```

## Reproducible mobile smoke

After installing the pinned browser builds (`npx playwright install chromium webkit`), run `npm run test:smoke:mobile`. This subset uses the production build on Pixel 7 (Chromium) and iPhone 14 (WebKit) profiles, including onboarding, reading place, quote selection/export/removal, quote + progress recovery offline, backup/restore, back-navigation and wake-lock behaviour. It is supplemental to the full PR CI gate, not a substitute for it.

These are browser device profiles, not physical phones or the operating system’s installed PWA. A successful automated smoke must not be reported as VoiceOver/TalkBack, native PWA installation, physical screen wake, system share sheet, actual airplane mode or hardware gesture verification. Those remain separate real-device observations and can be recorded after deploy when release proceeds without the owner’s phone.

## Release checklist

About 20 minutes. Before starting, the PR's `e2e` job must be green: it already covers first run, resume after reload, card length, EPUB/PDF import, offline, axe and the keyboard (CUJ-1…5). This checklist is for what a real phone adds: install, gestures, voices, airplane mode, update from the previous version.

Do it on the PR preview (the "Preview" comment on the PR, `pr-<number>` alias) or on production right after deploy, on one iPhone and one Android phone with the installed PWA. Write "checklist ok" and the devices in the release PR.

1. Update from the previous version: library, progress and bookmarks are still there.
2. Open a document, read 20 cards with swipes; the counter and progress move.
3. Change card length and font; the same text stays on screen.
4. Read one card aloud; double-tap a word to hear it.
5. Park a thought, add a bookmark with a note.
6. Import one file (EPUB or PDF) and one URL.
7. Turn on airplane mode, close and reopen the app: everything except URL import works.
8. Make a backup, then restore it.
9. Switch the UI language and back.
10. Glance at all four themes in the reader.
11. Android: in the reader, back closes an open sheet, then returns to the library; it never closes the app mid-text. iPhone: the edge swipe does the same.
12. The home-screen icon is the Plyn card, not a screenshot (iOS) or a cropped square (Android).
13. Read for two minutes without touching the screen: it does not dim.
14. With the previous version installed, open Plyn after the deploy: the library offers "Update now"; the reader is never interrupted.
15. Settings → About shows the new version; "More about privacy" opens the privacy page, also in airplane mode (0.29).
16. Install from scratch: the home-screen name is "Plyn" in both UI languages; switch the language after installing and note whether anything changes (EXP-10 device table).
17. With a keyboard on iPad or a Mac (Safari): open and close a sheet; focus returns to the button that opened it (0.30).
