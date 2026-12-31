# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Cursor, Copilot, etc.) and human contributors working on **Plyn**.

## What Plyn is

Plyn is an offline-first PWA that splits long text (pasted text, web articles, `.pdf`, `.epub`) into short cards and shows them one at a time. It is built for readers with ADHD and dyslexia. The UI is Ukrainian-first, with English as a second language.

**Product principle: calm and uncluttered beats feature-rich.** Every new control competes for the attention of a reader who is easily overloaded. Before adding UI, ask whether the feature can live in Settings, be merged with an existing one, or be skipped. Polish over speed. There is no rush to a "v1".

## Commands

```bash
npm ci            # install (Node 22, same as CI)
npm run dev       # Vite dev server
npm test          # Vitest: node + dom projects (must pass)
npm run test:coverage  # tests with coverage; fails under the thresholds in vitest.config.ts (CI runs this)
npm run test:mutation  # Stryker on the splitter, anchor and backup (~15 min; weekly in CI, fails under 80 %)
npm run test:e2e  # Playwright: journeys, axe, keyboard, offline, visual (builds first; must pass)
npm run test:visual:update  # rebuild the visual snapshots on purpose, then review the images
npm run lint      # ESLint: hooks, a11y, floating promises (must pass)
npm run budgets   # gzip size budgets for dist/ (scripts/budgets.json); run after build
npm run typecheck # tsc -b --noEmit
npm run build     # tsc -b + vite build + PWA service worker (must pass)
npm run preview   # serve the production build locally
```

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` before every commit, and `npm run test:e2e` before a PR that touches UI. CI runs all five on every pull request (e2e after the others), plus `npm run budgets` and Lighthouse CI (`lighthouserc.json`) after the build, and every PR gets a preview URL (`.github/workflows/preview.yml`).

## Deployment

Every pull request runs `.github/workflows/ci.yml` (lint, typecheck, tests, build). Every push to `main` triggers `.github/workflows/deploy.yml`: the same checks → build → deploy to Cloudflare Workers (`wrangler.jsonc`). **Pushing to `main` is a production release.** Bump `version` in `package.json` for user-visible changes and add an entry to `CHANGELOG.md` (written for readers). A new minor version also updates Settings → About: `settings.about.whatsNewVersion` and `whatsNewItems` in both dictionaries (a test fails until they match `package.json`).

## Finishing work

When a piece of work is done, it does not stay on a branch. Follow the finish protocol in `docs/PHASES.md`:

1. All gates green locally (`lint`, `typecheck`, `test`, `build`, `budgets`; `test:e2e` when UI changed).
2. Merge into `main` and push: `git switch main && git pull --ff-only origin main && git merge --no-ff <branch> && git push origin main` (this deploys; fix a failed deploy right away).
3. Tag a release (`v0.xx.0`) when the version was bumped.
4. Delete the branch locally and on origin (`git branch -d <branch>`, `git push origin --delete <branch>`), then `git worktree prune` and `git fetch --prune`. At the end `git branch -a` shows only `main`.

The release plan and a ready prompt for each new chat (0.31 → 0.50) are in `docs/PHASES.md`.

## Stack

- React 19, TypeScript (strict), Vite 8
- Zustand for state (`src/store/`)
- Dexie / IndexedDB for the library, stats and thoughts (`src/services/storage/db.ts`). Since 0.25 `documents` holds light rows (no text) and `texts` holds the text: read a whole document with `loadDocument`, write one with `putDocument`; the library list must never read `texts`.
- `vite-plugin-pwa` (Workbox `generateSW`, prompt-style updates registered in `src/services/pwa/registerApp.ts`) for offline use and the Web Share Target
- Cloudflare Worker (`worker/index.ts`): serves static assets and `/api/extract` (URL → article text). Security headers and the CSP live in `worker/securityHeaders.ts` (build → `dist/_headers`, `vite preview`, API responses)
- Vitest (Node environment) for unit tests

## Layout

```
src/
  core/        Pure logic, no DOM or React. Splitter, anchor, parsers, presets, achievements, stats.
  features/    React UI by feature: library, reader (hooks in reader/hooks/), settings, onboarding,
               thoughts, achievements; shared/ holds useBackLayer and useDialogFocus.
  services/    Side effects: storage (Dexie, localStorage, backup), speech (Web Speech TTS: voices, per-card queue, word ranges; the only module touching `speechSynthesis`),
               audio (brown noise), extract (URL import client), navigation (back stack over
               history), screen (Wake Lock), pwa (updates, lazy-chunk retry), sync (future contract only).
  store/       Zustand stores: reader session and settings.
  styles/      tokens.css (themes, CSS variables), base.css, controls.css, fonts.css (@font-face),
               index.css (imports every stylesheet in cascade order). Component styles live
               next to their features (features/*/*.css) but are imported only from index.css.
  assets/      Self-hosted fonts.
spec/          Shared JSON fixtures (splitter cases), meant to be reused by future native apps.
worker/        Cloudflare Worker.
```

Keep `src/core/` free of DOM, React and storage imports so that it stays testable and portable.

## Invariants (do not break)

1. **Progress is a character offset, not a card index.** `PlynDocument.charOffset`, `bookmarkOffsets` and `chapters[].offset` point into the *normalized* text (`normalizeText` in `src/core/splitter/splitter.ts`). Card length can change at any time, so never persist card indices as the source of truth.
2. **The splitter is shared behaviour.** If you change `splitTextIntoCards`, update `spec/splitter-cases.json` and keep every case green.
3. **Dexie schema changes need a new `this.version(n)`.** Never edit an existing version's stores. Database name: `plyn_library_v2` (now version 5). Every upgrade gets a test from each older version (`db.migration.test.ts`).
4. **localStorage keys are versioned**: `plyn_settings_v1`, `plyn_onboarding_done_v1`, `plyn_progress_journal_v1` (last reading place, applied on start if newer than IndexedDB). Adding a field with a default is fine (loaders merge over defaults and ignore unknown fields, as with `keepScreenOn` in 0.22); renaming a field or changing its meaning means a new key plus a migration.
5. **Backups stay compatible.** `PlynBackupPayload.schemaVersion` must be bumped and handled in `services/storage/backup.ts` when the shape changes (now 3: documents with highlights, stats, thoughts, settings; optional document fields such as `author` and `chapters` don't bump it, but get a fixture). Every version still imports: add a fixture to `spec/backups/` for a new schema and never edit an old one.
6. **Everything works offline.** User text never leaves the device, except URL import, which sends only the URL to `/api/extract`. New assets must match the Workbox `globPatterns` in `vite.config.ts`.
7. **Heavy parsers are lazy-loaded.** `pdfjs-dist` (and any future OCR) must be loaded with dynamic `import()` only when used.
8. **The CSP stays strict** (0.29, `worker/securityHeaders.ts`): no inline `<script>` or `<style>`, no `style="…"` in HTML strings, no `eval` or `new Function`, nothing from another origin. Set styles through React's `style` prop (CSSOM) or a class. A new kind of resource (wasm, a new origin) means changing the policy on purpose, with its test. Static pages in `public/` (such as `privacy.html`) link their CSS as a file. Every new runtime dependency gets a line in `src/core/about/credits.ts` (a test checks it).

## Fonts

Fonts are chosen per script, using CSS per-glyph fallback:

| Preset (`data-font`) | Latin | Cyrillic |
|---|---|---|
| `sans` (default, also UI) | Fixel Text | Fixel Text |
| `hyperlegible` | Atkinson Hyperlegible | Fixel Text |
| `dyslexic` | OpenDyslexic | Andika |
| `serif` | Literata | Literata |

OpenDyslexic, Atkinson Hyperlegible and Lexend have **no Cyrillic glyphs**. They are kept for English text. Do not put a Latin-only font last in a stack used for Ukrainian. Before adding a font, check that it has Cyrillic (including `і ї є ґ`). Fixel Text is self-hosted under OFL 1.1 (`src/assets/fonts/fixel/OFL.txt`).

## Language and copy

- The UI is available in Ukrainian (default) and English. All UI strings live in `src/i18n/locales/{uk,en}.ts`. `uk.ts` is the source of truth, and `en.ts` must match its shape (TypeScript enforces this).
- Every new string needs both languages. Use `useI18n()` in components and `currentI18n()` in handlers and stores. Plurals go through `plural()` (Intl.PluralRules); numbers and dates go through Intl.
- `src/core/` stays language-free: it returns ids, dates and error codes (`PlynError`), never copy.
- `noHardcodedCyrillic.test.ts` fails if Cyrillic appears in `src/features/` or `src/core/` outside comments.
- Reader cards get `lang` from the *content* language, not the UI language (hyphenation and TTS depend on it).
- Code, identifiers, commit messages and docs: English. Existing Ukrainian code comments are fine to leave as they are.
- Copy tone: calm, short, second person ("ти"), no pressure or guilt (no streak-shaming).
- Don't claim scientific effects the evidence doesn't support. "Anchor" (bold word starts) is offered as a comfort option, not as a proven speed-up.

## Accessibility

- Every interactive element is keyboard-reachable and has an accessible name.
- The reader supports keyboard control (Space / arrows / j / k, plus single-letter toggles that work in both the Latin and Ukrainian layouts). Toggles match `KeyboardEvent.code` (physical key), so they work in any layout. Add new ones in `src/features/reader/shortcuts.ts`.
- Respect user settings for theme, spacing and column width. Don't hard-code font sizes inside reader cards.
- Screen readers hear each new card, and the done slide, through `features/reader/CardAnnouncer.tsx`; its rule is `core/reading/announce.ts` (silent during read-aloud, behind a sheet or a toast, when focus is in the card, and on a re-split). `ANNOUNCE_SCROLL_CHANGES` is the one switch for swipes.
- Choice groups (`role="radiogroup"`) use `features/shared/useRadioGroup.ts`: arrows move and select, one tab stop.
- Sizes are in `rem` (`styles/noPxFontSize.test.ts` enforces it), so text follows the reader's setting. On iPhone and iPad the root also follows the system text size (`services/screen/systemTextSize.ts`).
- Motion respects `prefers-reduced-motion`, forced colors and `prefers-contrast` (`styles/a11y-media.css`); `scrollToCard` is instant under reduced motion.
- Cards may be shorter than the Settings value when the text doesn't fit (`core/reading/cardFit.ts`, `features/reader/hooks/useCardFit.ts`); the saved setting never changes. Targets are at least 24 px.
- axe fails at every impact. A kept finding goes into `e2e/a11y-exceptions.ts` with a reason. Manual screen-reader runs: `docs/a11y/manual-runs.md`.

## Tests

- Coverage thresholds are enforced per area (`vitest.config.ts`, TESTING.md § Coverage targets). Raise them slowly; never lower one to make a change pass, add the missing test instead.
- Mutation testing (Stryker, `stryker.config.json`) runs weekly on the splitter, anchor and backup code and fails under its score floor. A surviving mutant is a missing test or an equivalent mutant: kill it or explain it in EXP-09.
- Vitest has two projects (`vitest.config.ts`):
  - `node`: `src/**/*.test.ts` and `worker/**/*.test.ts`. Pure logic, storage, property-based and `spec/` contract tests.
  - `dom` (jsdom + Testing Library): `src/**/*.test.tsx` and `src/**/*.dom.test.ts`. Parsers that need a DOM, and components.
- Storage tests import `fake-indexeddb/auto` and reset `db` in `beforeEach` (see `src/services/storage/db.test.ts`).
- Property tests use `fast-check` with a fixed `seed`. A failing property is a finding about shared behaviour: fix the code or discuss and update `spec/`, never weaken the property.
- In component tests, query by role and accessible name, and take copy from the dictionaries (`uk.onboarding.skip`), never literal strings.
- Add a test for every change in `src/core/`, `src/services/storage/` and `worker/`. A bug fix starts with a failing test.
- Compatibility (L5): every `plyn_settings_v1` shape ever written is a fixture in `spec/settings/` (a new settings field needs a new fixture: a test checks the newest one has every field); every Dexie version upgrades in `db.migration.test.ts`; every backup schema has a fixture in `spec/backups/`.
- Parsers have golden files in `spec/parsers/` (`txt-encodings.json`, `books.json`): bytes in, exact text and chapters out. Book fixtures are built by `scripts/fixtures/build-book-fixtures.mjs`; expectations are written by hand. Never edit a published case, add a new one.
- Fixtures are public domain or self-written. No test touches the network.
- `npm run lint` (bug-catching rules only) and `npm run typecheck` run in CI with the tests. `npm run test:coverage` writes a report to `coverage/` (no threshold yet).
- Every E2E journey runs under the production CSP and fails on a violation (the fixture in `e2e/support/app.ts`); only `wcag.spec.ts` bypasses it, because it injects test CSS. `PW_PORT` moves the preview server off 4173 when that port is taken (a stale server there would be tested instead).
- E2E (Playwright, `e2e/`): critical journeys `cuj-*.spec.ts`, `a11y.spec.ts` (axe, fails on serious/critical), `keyboard.spec.ts`, `visual.spec.ts` (screenshots, Chromium) and PWA checks, against the production build on Chromium, WebKit, Pixel 7 and iPhone 14. Use the fixture in `e2e/support/app.ts` (fresh storage, onboarding skipped, other hosts blocked, `/api/extract` mocked), build files in memory (`e2e/support/fixtures.ts`), and check progress in IndexedDB, not only on screen.
- New sheets: `role="dialog"` with `useDialogFocus` (focus in, Tab inside, back to the opener) and `useBackLayer` (back closes it). A CSS or icon change that moves pixels updates the visual snapshots in the same PR, on purpose.
- A UI change keeps every journey green. A new screen or sheet gets an axe scan in `a11y.spec.ts`; a kept a11y finding goes into `e2e/a11y-exceptions.ts` with a reason.
- Still check UI changes by eye in `npm run dev`, and on a phone with the PR preview before release.
- The plan for the full test suite (layers, tools, CI gates, release checklist) is in `docs/TESTING.md`. The release plan is in `docs/ROADMAP.md`.

## Commits

- Conventional prefixes: `feat:`, `fix:`, `refactor:`, `chore:`, `ci:`, `docs:`.
- One logical change per commit. Don't commit `dist/`, `.env*`, `.wrangler/` or local agent files (`.claude/launch.json`, `.claude/settings.local.json`).
