# Changelog

What changed for readers, release by release. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [docs/ROADMAP.md](docs/ROADMAP.md).

## [0.42.0] — Unreleased (local candidate)

A clearer path from a web page to your reading cards.

### Added

- A whole pasted web link is offered in the existing URL bar; choose Load before fetching. Existing mixed notes are never searched for links.
- If a page explicitly declares a same-origin next page, choose Next pages to request a bounded continuation. Partial results stay readable and are identified.
- Explicit source author/publication date stay in the local library and backup when valid.

### Fixed

- Nested comments, hidden related content, short genuine paragraphs and punctuation now have targeted extraction regressions; login walls are not treated as an article just because they contain text.

### Under the hood

- No new dependencies, origins or document uploads. At most 3 pages, 6 total HTTP fetches, 2 MiB aggregate consumed HTML, 120,000 output characters and 15 seconds wall time per import. Existing per-hop and rate checks remain; each additional page is charged separately.

## [0.41.0] — 2026-12-31

More of your text files, one calm reading experience.

### Added

- Import local Markdown, saved HTML, ordinary DOCX and RTF text with genuine headings and paragraphs. RTF supports Unicode and common older code pages, including Windows-1251.
- The existing file picker accepts all eight text formats. Files stay on your device; no external resources, scripts, document layout or macros are activated. The text/link share target remains unchanged.

### Fixed

- A newer file import wins over a late result from an earlier file; invalid or unsupported formats preserve the current draft.

### Under the hood

- New parsers load only when used; the installed app reads these local files offline. DOCX archives have strict bounded XML extraction and actual decompression/CRC checks. RTF groups, input size and output are bounded. Complex or unsupported encodings/structure give an explicit message rather than a guessed conversion.
- General layout fidelity, embedded media, password-protected documents, native binary file-share and OCR are not part of this release.

## [0.40.0] — 2026-12-31

When a PDF cannot be read, know why and what to try next.

### Fixed

- If Plyn finds no readable text, it explains that scan recognition is not available and suggests a PDF with selectable text or pasting the text.
- A damaged PDF and a PDF requiring a password have their own messages. The explanation stays visible while the reader decides, and clears when the editor is dismissed or another import replaces it.
- Failed imports preserve the text, title and chapter information of the current draft. A new successful import uses only its own book metadata.

### Under the hood

- PDF worker resources are released after success or failure.
- EXP-05 found encouraging clean-scan OCR accuracy but unacceptable reading order on a two-column page. No OCR engine, language data, network request, or CSP change ships in this candidate.

## [0.39.0] — 2026-12-31

Listen in your own rhythm, and stop gently without another swipe.

### Added

- Sound settings offer an optional read-aloud sleep timer (5, 15, 30 or 60 minutes, off by default). Plyn finishes the current card after the selected time and then stops. Changing the duration applies to the next listening session.

### Fixed

- On browsers with usable Media Session controls, Pause keeps an explicit Play action available. Play restarts the same card from its beginning; it does not pretend to remember an exact spoken word. Pause does not reset the sleep timer, and reopening a text never starts speech automatically.
- A changed card, another voice action or closing the reader discards the paused session. Partial Media Session support no longer breaks read-aloud or prevents cleanup.

### Under the hood

- The saved timer duration is a normal settings preference; a running deadline is not part of a backup. The database, normalized text offsets and backup format are unchanged.
- Tested with fake voice and media controls in browsers. Physical lock-screen, headset, background playback and system voice behavior still need real-device observations.

## [0.38.0] — 2026-12-30

Keep the sentences that stay with you, without interrupting your reading.

### Added

- Select a passage on a card or save the focused sentence (the whole card when no sentence is focused). Use the quote action or the H key.
- Return to saved quotes from the existing bookmarks sheet, remove them, or export them alongside bookmarks and notes as Markdown.
- Saved passages stay marked when card length changes, and are included in local backups.

### Fixed

- Better contrast for focused sentences, spoken words and saved highlights across reading themes.
- Keyboard focus returns to the reader when the last saved item disappears; reader controls fit narrow screens.
- The library no longer flashes an empty import editor on startup; the saved theme is applied before the first paint and local storage opens sooner.

### Under the hood

- Character ranges preserve the original normalized text; older backups still import. New backup schema 3 and database migration 5 are covered by fixtures.
- Added keyboard, selection, responsive layout, accessibility and visual regression checks.

## [0.37.1] — 2026-12-02

Under-the-hood cleanup and test reliability improvements, with no changes to reading or the interface.

### Under the hood

- Extracted import handling (`useLibraryImport`, `LibraryEditor`) from `LibraryView` and screen-reader announcements (`useCardAnnouncement`) and brown noise (`useBrownNoise`) from `ReaderView`.
- Hardened the keyboard scrubber E2E check against scroll-settling timing.
- Synced `docs/ROADMAP.md` and `docs/PHASES.md` with the 0.37 release state.

## [0.37.0] — 2026-12-02

A calm library: a library of many texts stays easy to scan, without adding management clutter.

### Added

- Finished texts in the "All" tab move into a collapsed-by-default "Finished" group below active texts (when both active and finished texts are present, and no search is active).
- Simple library sorting (Recent, By title, By progress) in the library header when there are two or more texts, remembered in `localStorage`.

### Changed

- Settings → About lists what's new in 0.37.

## [0.36.0] — 2026-12-02

Focus without noise: fewer things on screen and in your ears, only if you want that. Everything new is off until you turn it on.

### Added

- Settings → Reading → "Start in clean screen": every text opens without panels. A tap, Enter or Esc brings them back, and Z hides them again.
- Settings → Sound → "Noise volume" (soft, medium, fuller), shown while you read. Medium is the level you had before.
- The W key turns brown noise on and off while you read (the same key on the Ukrainian layout, Ц).
- Settings → Reading → "Gentle break suggestion": after about 25 minutes of actual reading, one quiet note says a short pause is fine too. It appears once per text you open, never while a text is read aloud, and shows no timer or numbers. Time on one card for a long while, or with the app in the background, doesn't count.

### Changed

- Brown noise fades in and out more gently, without a click.
- Settings → About lists what's new in 0.36.

### Under the hood

- The brown noise service has its own tests now.
- Three new settings fields with defaults; settings saved by earlier versions load unchanged, and a new fixture checks the new shape.

## [0.35.2] — 2026-12-02

Listening controls on the lock screen, cleaner web imports, and reliability fixes.

### Added

- Lock-screen and headphone controls (play, pause, stop, previous/next card) while listening via the Media Session API.
- OpenGraph and Twitter Card meta tags so shared links show a clean preview.

### Fixed

- Web article import now rejects non-text responses (such as PDFs or images) before downloading the body, and decodes emoji and astral Unicode HTML entities properly.
- Brown noise now resumes cleanly after iOS audio interruptions and disconnects all audio nodes on stop.

### Under the hood

- Enabled the Cloudflare Workers rate limiter binding (`EXTRACT_RATE_LIMITER`, 20 req/min) in `wrangler.jsonc`.
- Added unit tests for brown noise and Media Session integration.

## [0.35.1] — 2026-11-30

Small fixes to the "Just before:" line from 0.35.

### Fixed

- The line no longer makes the cards shorter for the rest of the session on a small screen. If only the line doesn't fit, that one card scrolls a little until you read on.
- Renaming a text in the library no longer hides the line: the pause is counted from when you last read, not from the last change.
- Screen readers say "Just before:" in the app's language, and the sentence and the card each in their own language.
- The line also appears when your saved place falls between two cards.

### Under the hood

- Documents remember when they were last read (`lastReadAt`). Backups carry it; older backups still import, and a new fixture checks it.

## [0.35.0] — 2026-11-30

Coming back gently: opening a text after a break shows where you were, without hunting.

### Added

- When you open a text after a break of 8 hours or more, the card you stopped on starts with a quiet "Just before:" line: the last full sentence you read. It goes away as soon as you read on. There is nothing to turn on, and your place stays exactly where it was.
- Screen readers hear that line first, then the card.

### Changed

- Settings → About lists what's new in 0.35.

### Under the hood

- The line comes from the text before your saved place (a character position), never from a card number, so it works with any card length.
- A new end-to-end journey checks coming back after a day.

## [0.34.0] — 2026-11-30

No change in the app: groundwork for deciding what 1.0 means.

### Changed

- Settings → About lists what's new in 0.34.

### Under the hood

- A kit for short reader sessions with people who have ADHD or dyslexia: a 30-minute script in Ukrainian and English, a consent text and an observation sheet. Nothing of what a reader reads is recorded, and there is no audio, video or screenshots.
- A first draft of what 1.0 means ([docs/ONE-POINT-ZERO.md](docs/ONE-POINT-ZERO.md)): readers finish a text without help and find their place again, no open bug above cosmetic, every test layer enforced, nothing lost, nothing left undecided. It is still a draft for the owner.
- The sessions themselves haven't happened yet. Their findings, and any small fixes, will ship in a later version.

## [0.33.0] — 2026-11-30

### Added

- Syllables in long words (Settings → Aids, off by default). In Ukrainian text, every other syllable of a long word is a little lighter, for example са**мо**стій**ність**. Nothing is added to the word, so copying, search and read-aloud stay the same. It is not shown together with Anchor.

### Fixed

- Read-aloud speeds on iPhone and iPad. There, 0.75× was hardly slower than normal and 1.5× was more than twice as fast. Each step now asks the voice for the speed it names. 0.75× is based on fewer measurements, so tell us if it sounds too slow.

### Changed

- Settings → About lists what's new in 0.33.

## [0.32.0] — 2026-11-30

No new features: tools updated, and Plyn is now checked in Firefox.

### Fixed

- The “From URL” field takes keyboard focus when you open it, and its button tells a screen reader whether the field is open. The field opens above the button, so with a keyboard you used to have to go back to find it. Found by the first Firefox run.

### Changed

- Settings → About lists what's new in 0.32.

### Under the hood

- The end-to-end tests run in Firefox every week. They don't block a release; what they find gets fixed. One journey (offline after a reload) can't run in Firefox's test mode, so offline in Firefox is checked by hand.
- ESLint 10, with the same bug-catching rules. TypeScript 7 waits until the lint tooling supports it.
- 0.31 (the bug bash on real devices and the screen-reader runs) waits for people. The checklist is ready, and its fixes will ship when the runs are done.

## [0.30.0] — 2026-11-29

No new features: a quality gate before deciding what 1.0 means.

### Fixed

- In Safari on a Mac or an iPad, closing a sheet puts the keyboard focus back on the button that opened it. Safari does not focus a button when you click it, so focus used to land at the top of the page.
- Abbreviations with a dot inside, such as «т.д.», «т.п.», «н.е.», «e.g.» and «i.e.», no longer end a sentence. A card used to break right after them, and sentence focus cut them in two. Found by the new mutation tests. Your place in a text stays where it was: it is saved as a position in the text, not as a card number.

### Changed

- Settings → About lists what's new in 0.30.

### Under the hood

- Coverage thresholds block CI, per area (`vitest.config.ts`): core 90 / 85, storage 90 / 80, services 70 / 60, store 70 / 60, worker 85 / 80 (lines / branches). New tests to get there: the reading session in the reader store, every answer of `/api/extract`, untidy EPUBs.
- Mutation testing with Stryker on the splitter, anchor and backup code (`npm run test:mutation`), weekly in `.github/workflows/weekly.yml` with a score floor, together with `npm audit` (EXP-09: the score went from 72 % to 90 % with new tests, and the weekly run fails under 80 %).
- The compatibility matrix is complete: Dexie versions 1, 2 and 3 upgrade to 4; ten `plyn_settings_v1` shapes from git history (0.6 to 0.27) load in `spec/settings/`, and a test asks for a new fixture when a settings field is added; every backup fixture restores.
- Docs: TESTING.md (every automated layer enforced, release checklist items for 0.29 and 0.30), the roadmap after 0.30, AGENTS.md and README.

## [0.29.0] — 2026-11-29

See what Plyn does with your data, and who makes it.

### Added

- Settings → About Plyn: the version, what's new in it, privacy in three sentences, and the fonts and libraries Plyn is built from, with their licenses. Plyn is made by Mykyta Stelmashenko; the source and the full list of changes are on GitHub.
- A privacy page in plain words, in Ukrainian and English. It opens from About and works offline too.

### Changed

- The installed app is simply called "Plyn", whatever your interface language. Its description is in both languages.
- The version moved from under the Settings list into About.

### Fixed

- A bookmark or note added right after turning a card, or "finished" reached while turning, is always saved. On a slow phone it could be overwritten by the saved place a moment later, and a turn made while a bookmark saved could be undone.
- A big book (a chapter over half a megabyte) unzips without freezing the screen, in Plyn's own background worker.

### Security

- Plyn now tells your browser to load code, styles and fonts only from Plyn's own site, and to keep the app out of other sites' frames (an enforced Content Security Policy and other security headers). Nothing changes in how you read.

### Under the hood

- One source for the headers: `worker/securityHeaders.ts`. The build writes `dist/_headers` for Cloudflare, `vite preview` sends the same headers, and `/api/extract` responses get a stricter API policy.
- Every E2E journey fails on a CSP violation; `e2e/security.spec.ts` checks the headers on every kind of response and that inline script is blocked. New journey CUJ-18 (About and the privacy page).
- `npm audit --audit-level=high` blocks CI. lucide-react 1.84.
- Books unzip in `core/parsers/unzip.worker.ts` instead of fflate's async unzip, whose blob: workers the CSP blocks. New CUJ-4 case: an EPUB with a 600 kB chapter.
- The reader store applies a document change before saving it (`saveDocChange`); `useReaderStore.race.test.ts` replays the slow-write races. `PW_PORT` moves the E2E preview server off a taken port.
- EXP-10 decided the install name: neutral "Plyn" (browsers read the manifest once, at install). The device check is part of the 0.30 bug bash.
- The About credits are checked against `package.json` and each package's own license.

## [0.28.0] — 2026-11-29

Works with screen readers, large text and system contrast settings.

### Added

- Screen readers read each new card as you move through the text, once, without repeating the toolbar. It stays quiet while Plyn reads aloud, while a sheet is open, and when the cards are re-split. The end of the text is read too.
- Text follows your system text size: on iPhone and iPad with Dynamic Type, on Android and desktop with the browser's font size. If a card doesn't fit the screen, it gets shorter by itself so nothing is cut off. Your card length in Settings stays as you set it.
- High contrast, forced colors and reduced motion are respected. With reduced motion, cards change without sliding.

### Changed

- Arrow keys move between the options in every choice (theme, font, spacing, width, card length, timer, voice speed, language).
- Tap areas that were small are at least 24 px, including the progress bar, which is easier to hit.
- The reader header and the font choices make room when the text is large.
- The first screen of onboarding scrolls if it doesn't fit.
- With the keyboard, the card area shows a clear outline when it has focus.

### Fixed

- Tab no longer jumps the reader to the end of the text.
- Switching the anchor on or off keeps focus where you were.
- The close button of the tools sheet is named after the sheet.
- "Undo" after deleting a text always finds the restored text.

### Under the hood

- Announcer: `features/reader/CardAnnouncer.tsx` with its rule in `core/reading/announce.ts`. Choice groups share `features/shared/useRadioGroup.ts`. Card fit: `core/reading/cardFit.ts` and `useCardFit`. System text size: `services/screen/systemTextSize.ts`. Reduced motion, forced colors and contrast: `styles/a11y-media.css`.
- Every font size is in `rem`; a guard test keeps it that way.
- Gates: axe fails at every impact (WCAG 2.2 AA, best-practice, target size) except three documented exceptions; `e2e/wcag.spec.ts` checks reflow, 200 % zoom, text spacing, forced colors, reduced motion and target size; `e2e/keyboard.spec.ts` covers every feature by keyboard; lint has no warnings.
- Run kit for VoiceOver, TalkBack and NVDA: `docs/a11y/manual-runs.md`. The four manual runs are still to do before this release ships.
- EXP-08 (sessions with real readers) moves to 0.30.

## [0.27.0] — 2026-11-27

Reading comfort, calmer settings.

### Added

- A quiet "about 12 min left" next to the card counter: time to the end of the chapter, or of the text. It learns your own pace as you read (after about 20 cards; until then it assumes a calm pace). Time spent listening, in a sheet or away from the app doesn't count. Hide it in Settings → Reading. The library shows the same estimate on each text, and "Finished" on a finished one.
- If you parked thoughts while reading, the end of the text says so and opens them under "From this reading". Leave a text early and the library offers the same link for a moment.
- Save Thought Parking to a Markdown file. On a phone, thoughts, bookmarks and backups open the share sheet, so you can send them to Notes or Files.

### Changed

- Settings are calmer: presets on top, then five sections (Appearance, Reading, Aids, Sound and voice, Language and library), each with a one-line summary of what's on. A section opens on its own screen; back returns to the list.
- Backup and restore moved from the library into Settings → Language and library. Restore is offered only from the library, not in the middle of a text.
- The voice list looks like the other controls: the arrow stays inside, and the text is large enough that iPhone doesn't zoom in.
- The browser no longer adds its own hyphens to card text; a word longer than the line still wraps.
- Calmer placeholders ("For example: Chapter 3", "What’s on your mind?"), and the backup file is named by your local date.

### Under the hood

- Reading pace: `src/core/reading/pace.ts` (moving average, 60–600 words per minute, 20 samples before it's used) and `timeLeft.ts`; samples are written with the progress delta in one transaction. Stored as `stats.readingPace`; a backup import keeps the pace with more samples.
- New settings `showTimeLeft` (on) and `syllableHints` (off, hidden) in `plyn_settings_v1` (defaults, no migration). Backups stay schema 2; new fixture `spec/backups/v2-0.27.json`.
- `src/core/export/thoughtsMarkdown.ts` escapes Markdown markers so a thought stays plain text; one `saveFile` helper (`src/services/files/`) for every export.
- Settings split into `features/settings/sections/` with summaries in `settingsSummary.ts`. New journey `e2e/cuj-16-settings.spec.ts`; axe scans every section in all four themes; new visual baselines for the first screen and the Sound section.
- EXP-03 (syllable hints for long Ukrainian words): rules and 535 cases reviewed, splitter and three display prototypes on the `exp/03-syllable-hints` branch. Not in this release; the display is still being chosen.

## [0.26.0] — 2026-11-27

Listening, upgraded.

### Added

- The word being read aloud can be highlighted, so your eyes can follow the voice. Turn it on in Settings → Sound. It works with most system voices; with a voice that doesn't say where it is, the highlight simply stays hidden.
- Choose a voice for Ukrainian and one for English in Settings → Sound. You hear a short sample as soon as you pick one. Voices that need the internet are marked.
- With "Keep listening" on, listening stops at the start of a new chapter and shows its title. Turn read-aloud on again (or press S) to keep listening.

### Changed

- "Keep listening" no longer pauses between cards: the next card starts right away, and the screen follows.
- A double tap on a word speaks it in your chosen voice.
- A speed, voice or highlight change while listening applies from the next card.

### Under the hood

- EXP-02 measured where browsers report the spoken word (iOS Safari and Chrome, macOS Chromium: yes, for Ukrainian). Probe page in `experiments/exp-02/`.
- `src/services/speech/tts.ts` now owns voices, a per-card queue in one session, word ranges and the 3-second "no word positions" rule; pure helpers `src/core/speech/wordRange.ts` and `src/core/reading/chapterBoundary.ts`.
- New settings `ttsWordHighlight` and `ttsVoices` in `plyn_settings_v1` (defaults, no migration). Backups stay schema 2; new fixture `spec/backups/v2-0.26.json`.
- Tests against a fake `speechSynthesis` (`test/fakeSpeech.ts`), and a stubbed voice for journeys (`e2e/support/speech.ts`): new journey `e2e/cuj-15-listening.spec.ts` and a spoken-word visual per theme.

## [0.25.0] — 2026-11-27

Light and fast.

### Added

- PDFs with their own table of contents get "Contents", like EPUB and FB2 books: tap a chapter to go there.
- A new book with contents opens at its first chapter, past the title page and imprint. Nothing is cut: the title page is one swipe back.

### Changed

- Big books no longer lag. Moving to the next card, changing the column width or the card length is instant even in a book with 10,000 cards.
- The library opens fast however many big books it holds, and adding a text you already have is found at once.
- Opening a very long book or changing the card length no longer freezes the screen: the splitting runs in the background.
- The app loads a little less code at start: EPUB and FB2 support loads when you open such a book.

### Under the hood

- The reader keeps only the cards around the current one in the page (about a dozen); the rest are spacers of the same height (`src/core/reading/feedWindow.ts`). A far jump (scrubber, contents, bookmarks, "start again") moves the window first, then scrolls. New journey `e2e/cuj-13-long-book.spec.ts`.
- Dexie `version(4)` (IMP-06): texts live in a `texts` table; `documents` keeps light rows with `textHash`, `textLength` and `wordCount`. The upgrade moves every text in one transaction; tests upgrade from version 1 and 3. Duplicates are found by `textHash` (`src/core/text/textHash.ts`, cyrb53) and confirmed by comparing the text. Backups keep the text inline, unchanged (schema 2).
- Texts of 100,000+ characters are split in a Web Worker (`src/services/splitter/`), with a main-thread fallback; the result is exactly `splitTextIntoCards`.
- PDF outline → chapters: `reconstructPdfDocument` also returns where each page starts; `src/core/parsers/pdfOutline.ts` points each outline entry at its heading on that page, or at the page start. New journey `e2e/cuj-14-pdf-contents.spec.ts`.
- `tokens.css` split into tokens, base, controls and per-feature files (IMP-09), imported in the old cascade order from `src/styles/index.css`; the built CSS is byte-identical.
- CI budgets: `npm run budgets` (gzip sizes in `scripts/budgets.json`) and Lighthouse CI (`lighthouserc.json`: performance ≥ 0.9, accessibility ≥ 0.95, best practices ≥ 0.9 on a mobile profile). `e2e/perf-library.spec.ts`: 50 books of 200,000 characters render in under 300 ms with the CPU slowed 4×.
- `dexie-react-hooks` 4.4, TypeScript 6.0 (`types` now listed in `tsconfig.json`). TypeScript 7 waits for `typescript-eslint` support.
- 1 M-character splitter test (`splitter.large.test.ts`).

## [0.24.0] — 2026-11-27

PDFs and web articles import well.

### Added

- PDFs now rebuild real paragraphs from line positions and indents, rejoin words hyphenated across lines (`сло-` / `во`) while keeping Ukrainian and English compound words intact (`науково-технічний`, `well-known`), and drop running headers, footers and page numbers.
- Web articles from older Ukrainian sites in Windows-1251 open without broken letters.
- Clearer, calmer messages when a website asks for a login or requires JavaScript, or when a very long article is trimmed to its first part.

### Changed

- News articles import with fewer menus, sidebars and "read also" blocks mixed into the text.

### Under the hood

- Hardened `/api/extract` (`IMP-01`): manual redirect loop (max 5 hops) with SSRF checks on every hop (IPv4, IPv6, IPv4-mapped IPv6, numeric hosts), 10 s timeout, 2 MB streamed byte cap, and optional Workers rate-limiting binding.
- Pure `src/core/parsers/pdfLayout.ts` with shared golden fixtures in `spec/parsers/pdf-cases.json` and Worker extraction/SSRF tests in `worker/extract.test.ts`.

## [0.23.0] — 2026-11-26

Books import well.

### Added

- Books keep their contents. For an EPUB or FB2 with chapters, the bookmarks sheet shows "Contents": tap a chapter to go there. Plyn marks the chapter you are in.
- The author of a book appears under its title in the library, and search finds books by author.
- FB2 books (`.fb2` and `.fb2.zip`) import, including old files in Windows-1251.
- Old `.txt` files in Windows-1251, KOI8-U or UTF-16 open without broken letters. If Plyn is not sure about a file, it says so calmly.

### Changed

- Big books no longer freeze the screen while they import.

### Under the hood

- Golden files for every parser in `spec/parsers/`: one self-written text in nine encodings, and self-written EPUB and FB2 books with hand-written expected text and chapters.
- New browser journey: open a book's contents and jump to a chapter. Import journeys for FB2 and a Windows-1251 `.txt`.
- Backups keep the author and the contents of a book. They are still version 2, so older versions can read them.

## [0.22.0] — 2026-11-26

Feels like an app.

### Added

- The back gesture on Android (and the browser's back button) closes the open sheet, then returns from the text to the library. It no longer leaves Plyn in the middle of a text.
- The screen stays on while you read or listen. After 10 minutes without moving on it may turn off again. Settings → "Keep the screen on" turns this off.
- Proper home-screen icons on iPhone and Android.
- A new version of Plyn never reloads the page while you read. When one is ready, the library says so quietly, with "Update now"; otherwise it opens next time you come back.
- When a sheet opens, the keyboard and screen readers move into it, and come back to the button that opened it when it closes.

### Under the hood

- Visual checks: every theme and font is compared with saved screenshots before each change.
- The reader screen is split into small parts, so new features are safer to add.
- Newer build tools (Vite 8): the app builds much faster.
- New browser journeys: the back button, sharing a text into Plyn, keeping the screen on, and an update arriving while you read.

## [0.21.0] — 2026-11-26

Your library is safe.

### Added

- Plyn asks the browser to keep your library, so it isn't cleared when the device runs low on space. Settings → "Your library" shows how much Plyn takes and whether the browser agreed, with a button to ask again.
- Backups now also keep your Thought Parking notes and settings. Older backups still import. Settings from a backup are applied only on a device that has none of its own, for example after you clear the browser.
- On a phone, "Backup" opens the share sheet, so the file goes to Files, iCloud or Drive in one step.
- Deleted a text by mistake? "Undo" stays for a few seconds and brings it back with your place and bookmarks.
- If something breaks, a calm screen offers to save a backup and reload, instead of a blank page.
- Settings now show which version of Plyn you have, at the very bottom.

### Fixed

- A bookmark or a bookmark note added within a quarter of a second after moving to a new card is no longer lost after a reload.

### Under the hood

- Backup files from every version are kept in `spec/backups/` and imported on every change.
- New browser journeys: backup → clear the device → restore, delete → Undo, parking a thought mid-text, and exporting bookmark notes to Markdown.

## [0.20.0] — 2026-11-26

Safety net II. Plyn is now checked in real browsers (Chrome and Safari, desktop and phone) before every change, including offline and with the keyboard only. Those checks found a few things worth fixing.

### Fixed

- Your place is kept even if you close the app or reload right after swiping to a new card.
- Importing from a link while offline now says calmly that it needs the internet, instead of blaming the site.
- Easier to read in the Paper, Gray and Mint themes: secondary text, the first-card hint, the Paper buttons and award messages have stronger contrast.
- Screen readers hear the same words you see on the "Library", "Anchor", awards, thoughts and bookmark-count buttons.
- A text in the library opens with one clear button, which screen readers and the keyboard can reach. Rename and delete stay separate.

### Under the hood

- Playwright journeys: first run, coming back to the same card after a reload, changing card length, EPUB and PDF import, offline use, and a keyboard-only session in the Latin and Ukrainian layouts.
- Automatic accessibility checks (axe) on every screen and sheet, in all four themes.
- Every pull request gets its own preview link, so changes can be tried on a phone before they reach you.

## [0.19.0] — 2026-11-26

Safety net I. Almost nothing new to see: this release protects your texts and your place in them with tests that run before every change.

### Fixed

- Reading statistics no longer lose a card when you swipe fast while read-aloud is on.
- Text written without a space after a full stop (for example `т.д.` or `год.Потім`) keeps its exact spelling on the card, and your place in it is saved precisely.
- A text that starts with `?`, `!` or `…` no longer loses that first character on the card or in sentence focus.

### Under the hood

- Tests for the library database, backup export and import, the splitter (property-based), the EPUB parser and onboarding.
- Every pull request runs lint, typecheck, tests with coverage and the build before anything reaches production.
- `/api/extract` answers with an error code only (the app shows the message in your language since 0.17).

## Before 0.19

A short summary of earlier releases (details live in the git tags).

- **0.18.0** — Calmer toolbar: a "⋯" menu keeps the phone toolbar to four actions; Settings opens from the library and is grouped into sections; the same text opens the copy already in your library instead of a duplicate.
- **0.17.0–0.17.1** — English interface next to Ukrainian; card language follows the text, not the interface; Escape closes sheets; long titles wrap; readable titles from file names.
- **0.16.0** — Cyrillic reading fonts: Fixel Text and Andika.
- **0.15.0** — ADHD and dyslexia suite: one-tap presets, Thought Parking, offline brown noise, word-by-word read-aloud, sentence ruler, narrow column, PDF import.
- **0.10.0** — Read-aloud with speed and auto-advance, bookmark notes and Markdown export, 7-day rhythm, library filters, 5-card easy start.
- **0.8.x** — Sentence focus, onboarding, Web Share Target, mint theme, letter spacing, Zen mode, library search, JSON backup.
- **0.5 and earlier** — Cards, IndexedDB library, file import (EPUB, URL), bookmarks, focus timer, dyslexia fonts, achievements.

[0.20.0]: https://github.com/MykytaStel/Plyn/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/MykytaStel/Plyn/compare/v0.18.0...v0.19.0
