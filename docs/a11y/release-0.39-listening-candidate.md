# Plyn 0.39 Listening III · candidate readiness

Status: **0.39 candidate, not released** (2026-12-31). No production merge, tag or physical-device verification has been performed for 0.39. With the owner's approval, 0.38.0 PR #12 was merged into main at `0dd9814e054ddcfc6210fac21934622584414934`, deployed successfully and tagged `v0.38.0`. Its tree was verified identical to the reviewed head `a721fbd85f4bedab93ce83dc8200f9056986c98f`. The local 0.39 candidate `89b0711de57aaafdc1b23e30a49eb781c9ccf4a8` was reconciled by an ordinary merge (`ce40776a9b9cbfcd639c81863d6ff90c54e76391`); its tree remained identical. Open a separate 0.39 PR with its own hosted CI and preview; this checklist is not permission to deploy 0.39.

## Scope and acceptance

| Candidate change | Contract | Evidence |
|---|---|---|
| Existing Media Session Play/Pause/Stop | Pause retains an explicit resumable session; Play restarts the exact current card from its beginning. No guessed word offset. Stop, a manual turn, another speech session, changed document/card range or reader close clear it. No autoplay. | Fake speech and media API contracts, plus CUJ-15 browser journeys. OS actions are optional; unavailable or throwing metadata/actions must not break reading. |
| Optional read-aloud sleep timer | Sound setting `0/5/15/30/60` minutes, defaults to off. Only explicit read-aloud starts a deadline. Timed audio is sent one card at a time to avoid prequeueing past the boundary. Finish the current card and stop; do not advance at expiry. Pausing never resets the deadline; an expired paused resume cannot start another utterance. Untimed gapless queueing stays as before. | Controlled clock/voice tests, Sound component, and real reader CUJ-15 with stubbed speech. |
| Storage and reader state | Only a duration preference is saved; no timer deadline, paused token or alternate position is persisted. Old settings shapes remain compatible, backup schema stays 3, normalized character offsets and Dexie schema are unchanged. | Settings compatibility fixture, validation and actual backup export/import test. |
| Candidate packaging | Package and root lock versions agree; Ukrainian and English About/What's new match the candidate release. Changelog explicitly says Unreleased. | About component and CUJ-18 privacy/metadata journey, production build and budgets. |

Separate persisted listening position: **not included**. [EXP-08](../experiments/EXP-08-reader-sessions.md) is not started; there is no reader evidence to justify two progress positions. Keep the same normalized character offset. 0.40 OCR remains a separate measured experiment, not part of this candidate.

## Reproducible local evidence

Implementation checkpoints: `4c0a1ae4efa142e70d872301ccc3b40fc86c30ad` (media pause/explicit resume) and `1c71505e24b460319ec5a9a89285c74c031ac146` (sleep timer, settings and snapshots). Before each behavioral fix, a focused failing regression reproduced the missing contract: Pause yielded `none` instead of `paused`; a timed card prequeued its successor; partial Media Session access and metadata assignment propagated exceptions. These are fake API contract failures, not observed physical-device failures.

Previous implementation checkpoint results: 1530/1530 Vitest checks, 20/20 CUJ-15 Playwright journeys across desktop Chromium/WebKit and Pixel 7/iPhone 14 browser profiles, and 16/16 Reader/Sound axe + intentional visual snapshot comparisons (4 themes × desktop/phone; snapshots compared again with no update flag), production build and budgets passed. The readiness checkpoint adds exact partial API guards, an actual backup roundtrip, and package/About metadata. Run the following locally with already installed dependencies and pinned browser builds:

```sh
npm run lint
npm run typecheck
npm test
npm run test:coverage
# Builds and serves the real production output; audio and OS media actions are stubbed.
PW_PORT=45243 npm run test:e2e -- e2e/cuj-15-listening.spec.ts e2e/cuj-18-about-privacy.spec.ts --workers=2 --retries=0
npm run budgets
# Check the update journey separately; the test intentionally modifies dist/sw.js temporarily.
PW_PORT=45244 npm run test:e2e -- e2e/sw-update.spec.ts --project=chromium --workers=1 --retries=0
```

Use an unused port rather than an unrelated existing server. For the changed Sound screen, previous checkpoint explicitly updated and inspected only the eight expected screenshots and rechecked:

```sh
PW_PORT=45242 npm run test:e2e -- e2e/visual.spec.ts e2e/a11y.spec.ts --project=chromium --project=phone --grep 'settings sound section|reader and its sheets' --workers=2 --retries=0
```

Final readiness verification: **passed on the packaged local 0.39.0 candidate (2026-12-30)**: both newly reproduced optional-media failures fixed; 49/49 focused contract/backup/About tests; lint/typecheck; full 1533/1533 tests in 106 files; coverage gate passed (lines 87.64%, branches 82.32%, functions 80.41%, statements 85.98%; existing per-directory thresholds unchanged); production build and all size budgets passed; 28/28 CUJ-15 and CUJ-18 journeys across all four browser profiles with zero retries; separate Chromium service-worker update journey 1/1 passed, including no interruption mid-text. The previous 0.39 Sound visual/axe evidence remains relevant because this readiness checkpoint did not alter that screen. This targeted suite is supplemental; the full new 0.39 PR CI gate (including full E2E, coverage, audit, Lighthouse, build and preview checks) remains pending. The 0.38 PR's green hosted CI is not evidence for the 0.39 head.

Post-reconciliation repeat (2026-12-31, exact merge `ce40776a9b9cbfcd639c81863d6ff90c54e76391`): Node 24.23.0 local runner, lint/typecheck, 1533/1533 tests with identical coverage, production build/budgets, and 28/28 listening/privacy browser journeys passed. The PR CI will check the pinned Node 22 environment as configured in `.nvmrc`. Only release-status documentation changed after the identical-tree reconciliation.

## Physical listening smoke (not run)

Use only a consented device and a synthetic/sample text in the approved candidate preview, or after an explicitly approved release. Note device model, OS and browser version, PWA vs browser tab, and actual candidate version/hash. Do not record a reader's text, history, identity or other personal data. For VoiceOver/TalkBack/NVDA, follow [manual-runs.md](manual-runs.md) and the normal [release checklist](../TESTING.md#release-checklist).

1. In Sound, leave timer **Off** and enable auto-advance. Start read-aloud deliberately with an available system voice. Try the browser/OS lock-screen or headphone media controls **only if offered**. Pause, then Play: the same spoken card starts from its beginning. Stop releases the media session; reopen the text and confirm no autoplay. Record actions not offered as **unsupported**, not as a pass or a failure of the in-app reader.
2. Choose a 5-minute sleep timer and start actively reading aloud through multiple cards. When time crosses the deadline partway through a card, it finishes that card and no successor starts. If the current text ends before the timer, ordinary reading completion is fine. Change the setting while reading: it applies only to the next explicit session.
3. Pause before expiry, then resume before expiry: the original deadline still applies. Pause before expiry and wait beyond it: pressing the old media Play must not resume the expired session. An explicit fresh in-app start can start a new timed session; no background or automatic restart is expected.
4. Separately try foreground, locked screen and background, with and without headphones. Use a normal local voice if available (no network reliance); record actual foreground/OS lifecycle behavior, including speech suspension or controls not present. Do not infer lock-screen behavior from a desktop WebKit or iPhone browser profile.
5. With screen reader enabled, verify Sound's timer label, selected duration, disabled behavior when speech is unavailable, help text, and completion's quiet announcement. Verify closing/reopening the reader keeps the ordinary reading place and does not autoplay.

| Device / mode / exact build | OS controls present | Pause → Play / Stop | Timer boundary / expired pause | Background / real headset | Screen reader | Result |
|---|---|---|---|---|---|---|
| Physical iPhone / Safari or installed PWA | not run | not run | not run | not run | not run | not run |
| Physical Android / Chrome or installed PWA | not run | not run | not run | not run | not run | not run |
| macOS Safari / headset / VoiceOver | not run | not run | not run | not run | not run | not run |

The earlier 0.38 Android emulator boot/Chrome launch did not complete a native app journey; it is not counted as 0.39 verification. Browser profile tests use fake speech and OS handlers. They verify the app's callback and state contracts, **not** actual system voice quality, hardware action availability, OS background execution, native PWA installation, VoiceOver/TalkBack or an exact physical sleep deadline. Keep these as genuine outstanding observations; if the owner chooses to release without them, explicitly record that choice and perform them at the next feasible opportunity rather than marking them passed.
