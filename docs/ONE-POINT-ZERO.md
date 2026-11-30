# What 1.0 means

Status: **draft for the owner** · 2026-11-30 · written in 0.34 · part of the [roadmap](ROADMAP.md) and [phases](PHASES.md)

1.0 is not a feature list. It is a promise to a reader with ADHD or dyslexia: *you can bring in a long text, read it to the end in calm short cards, and come back to it later, on your phone, offline, without help, and without losing anything.* Every criterion below checks one part of that promise, and each one can be answered yes or no.

Plyn is 1.0 when **every criterion is met on the same release candidate** (planned as 0.50). The status column is a snapshot and is updated at each release.

## A. Readers (L15, [EXP-08](experiments/EXP-08-reader-sessions.md))

Measured in reader sessions run with the [session kit](experiments/exp-08/README.md) on the release candidate or the minor release before it. A "round" is at least 5 readers, Ukrainian and English mixed.

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| A1 | Readers finish a text without help | ≥ 4 of 5 readers reach the done slide of the sample (sheet row T2 = `ok`) | not measured |
| A2 | Readers bring in their own text without help | ≥ 4 of 5 open their own article by link, paste or file and read for 5 min (T3 = `ok`) | not measured |
| A3 | Readers find their place again | ≥ 4 of 5 land on the same card after closing and reopening (T6 = `same`) | not measured |
| A4 | Comfort is findable | ≥ 4 of 5 change at least one setting they keep (T4 = `ok`) | not measured |
| A5 | Nothing feels like pressure | no reader names pressure, guilt or "too much" for the same thing as another reader without a decision on it (Q2, Q3) | not measured |
| A6 | Findings are decided | every finding hit by 2 or more readers has a decision: fixed, designed for a later release, or "intentional" with one line why | not measured |

## B. Bugs

Severity follows the 0.31 triage: **blocker** (data loss, can't read, can't import, crash), **serious** (a journey needs a workaround, a barrier for assistive tech), **cosmetic** (looks off, works). Bugs live in GitHub issues with the `bug` or `accessibility` label.

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| B1 | No open bug above cosmetic | 0 open `bug` issues marked blocker or serious | 0 open issues (none filed yet) |
| B2 | No open accessibility barrier above cosmetic | 0 open `accessibility` issues marked blocker or serious; kept axe findings in `e2e/a11y-exceptions.ts` each have a reason | 0 open; exceptions have reasons ✓ |
| B3 | The release candidate is quiet | 2 weeks on production with no new blocker or serious bug | – |
| B4 | Every fixed bug has a test | each fix since 0.31 started with a failing test (checked in the PR) | ✓ so far |

## C. Every layer is enforced ([TESTING.md § Test layers](TESTING.md#test-layers))

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| C1 | Automatic layers fail when broken | L0–L11 block every pull request; L12 (mutation, floor 80 %) and Firefox run weekly; none is report-only | ✓ since 0.30 / 0.32 |
| C2 | Floors never went down | coverage thresholds in `vitest.config.ts`, size budgets in `scripts/budgets.json` and Lighthouse scores in `lighthouserc.json` are the same or stricter than in 0.30 | ✓ |
| C3 | The weekly jobs are green | the last 4 weekly runs (mutation, Firefox, `npm audit`) are green, or each failure has an issue | to check at RC |
| C4 | Screen readers work | the four L13 runs (VoiceOver iOS and macOS, TalkBack, NVDA) pass on the release candidate ([manual-runs.md](a11y/manual-runs.md)) | not run since 0.28 (0.31 sitting waits) |
| C5 | Real phones work | the L14 release checklist passes on an iPhone, an Android phone and a desktop browser on the release candidate | waits for the 0.31 sitting |

## D. Nothing is lost

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| D1 | Every old shape still loads | every Dexie version, every `plyn_settings_v1` shape and every backup schema ever shipped has a fixture and a passing test (L5) | ✓ enforced |
| D2 | Storage survives | EXP-07 has a decision: the library survives a 2-week soak on iOS and Android, or a mitigation shipped (for example a backup reminder that stays calm) | soak not read out yet |
| D3 | Backup round-trips | backup → restore on another browser gives the same library, progress, bookmarks and thoughts (L14 A8) | ✓ in E2E; device check waits |

## E. Offline, fast, private

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| E1 | Offline | everything except URL import works in airplane mode on an installed PWA (L7 offline journey + L14 A7) | ✓ in E2E |
| E2 | Fast on a phone | Lighthouse mobile performance ≥ 0.9 (enforced); a 2 MB EPUB shows its first card in under 3 s on a mid-range Android phone (measured in 0.48) | Lighthouse ✓; book timing not measured |
| E3 | Private | user text leaves the device only through URL import (only the URL); CSP strict; privacy page matches what the app does | ✓ (0.29) |

## F. Nothing is left undecided

| # | Criterion | How it's measured | Status |
|---|---|---|---|
| F1 | Every experiment has a decision | no experiment in [the index](experiments/README.md) is `not started` or `running`; `decided: later` is fine with a line why | open: EXP-01, 05, 06, 07, 08, 10 (device check) |
| F2 | No hidden settings | every setting in `plyn_settings_v1` is reachable in Settings or removed with a migration-safe loader | ✓ since 0.33 |
| F3 | Both languages complete | every string exists in `uk.ts` and `en.ts` (enforced by TypeScript), and a Ukrainian and an English reader both took part in round A | types ✓; sessions not run |

## Not part of 1.0

The [parked list](ROADMAP.md#parked-not-planned-before-10) stays parked: sync between devices, reminders, streaks, AI summaries, coloured overlays, native apps, and OCR unless EXP-05 says yes. 1.0 doesn't wait for any of them.

## Changing these criteria

Only the owner changes this page, with one line why under **Changes**. A criterion is never loosened to make a release pass; if one turns out to be wrong, it is rewritten before the release candidate, not during it.

## Changes

- 2026-11-30 · first draft (0.34).
