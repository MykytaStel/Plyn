# Manual assistive-technology runs (0.28)

Status: run kit · part of [TESTING.md § L13](../TESTING.md#l13-manual-assistive-technology-runs) · not run yet: waiting for people, together with the 0.31 sitting ([release-0.31-sitting.md](release-0.31-sitting.md))

Automated checks (axe, the WCAG checks in `e2e/wcag.spec.ts`, the keyboard journeys) cannot tell what a screen reader actually says. These runs can. Each takes about 30 minutes. Use the PR preview URL, or `npm run preview`, on the real device. Start with a fresh install, or clear site data, so the onboarding shows.

You need one text to open. The built-in sample is fine. For step 8, paste a long article too.

## 1. Set up each platform

### VoiceOver on iPhone or iPad (Safari)

- **Switch on:** Settings → Accessibility → VoiceOver. Or say "Hey Siri, turn on VoiceOver". Triple-click the side button works if you set it in Accessibility Shortcut.
- **Gestures:** swipe right or left = next or previous item; double-tap = activate; two-finger swipe up = read from the top; two-finger tap = pause or resume speech; three-finger swipe = scroll; two-finger scrub (a "Z") = back / close a sheet.
- **200 % zoom:** Settings → Accessibility → Zoom → on, then double-tap with three fingers. Also set Display & Text Size → Larger Text to the largest size (turn on Larger Accessibility Sizes).
- **Larger text:** Settings → Accessibility → Display & Text Size → Larger Text.
- **High contrast:** Display & Text Size → Increase Contrast, and try Smart Invert.
- **Reduced motion:** Display & Text Size → Motion → Reduce Motion.

### VoiceOver on macOS (Safari)

- **Switch on:** Cmd+F5, or System Settings → Accessibility → VoiceOver.
- **Keys:** VO = Control+Option. VO+Right / VO+Left = next / previous item; VO+Space = activate; VO+A = read from here; Control = stop speech; VO+Shift+Down / Up = into / out of a group; Escape = close a sheet.
- **200 % zoom:** Cmd and + in Safari until it reads 200 %. For 320 px reflow, narrow the window (or zoom to 400 %).
- **Larger text:** Safari does not follow a system text size on the Mac; use page zoom.
- **High contrast:** System Settings → Accessibility → Display → Increase contrast.
- **Reduced motion:** System Settings → Accessibility → Display → Reduce motion.

### TalkBack on Android (Chrome)

- **Switch on:** Settings → Accessibility → TalkBack. Or hold both volume keys for 3 seconds if the shortcut is set.
- **Gestures:** swipe right or left = next or previous item; double-tap = activate; two-finger swipe = scroll; swipe down then left = back; swipe up then left = home.
- **200 % zoom:** Chrome menu → Settings → Accessibility → Text scaling (up to 200 %); also turn on Display size and text → Font size → largest.
- **Larger text:** Settings → Display → Font size and style (and Display size).
- **High contrast:** Settings → Accessibility → High contrast text (or Color and motion → High contrast).
- **Reduced motion:** Settings → Accessibility → Remove animations.

### NVDA on Windows (Firefox or Chrome)

- **Switch on:** start NVDA (Ctrl+Alt+N). Firefox is the usual pair; Chrome also works.
- **Keys:** the NVDA key is Insert (or Caps Lock). Down / Up arrow = next / previous line in browse mode; Tab = next control; Enter or Space = activate; NVDA+Space = switch between browse and focus mode; Ctrl = stop speech; NVDA+Down = read from here; Escape = close a sheet.
- **200 % zoom:** Ctrl and + in the browser until it reads 200 %. For 320 px reflow, use 400 %.
- **Larger text:** Windows Settings → Accessibility → Text size (100 % to 225 %). Chrome and Firefox follow the browser text size, not this slider, so also raise the browser's minimum or default font size.
- **High contrast:** Windows Settings → Accessibility → Contrast themes (try Aquatic and Night sky). Firefox honours it by default; Chrome follows the Windows contrast theme.
- **Reduced motion:** Windows Settings → Accessibility → Visual effects → Animation effects off.

## 2. The eight steps

Do all eight on each platform. Write down what you heard in the notes column, not only pass or fail.

| # | Step | Pass sounds like |
|---|---|---|
| 1 | Open the app. | The library heading, then each text's title and progress. Nothing is read twice. |
| 2 | Open a text. | The first card's text is read once. The toolbar is not read. |
| 3 | Move to the next card (swipe, or arrow or Space on a keyboard). | The new card text is read once, and the toolbar is not. |
| 4 | Add a bookmark with a note. | The change is announced: "Card bookmarked" (English) or "Картку додано в закладки" (Ukrainian). The note field has a name. |
| 5 | Park a thought, then return to the same card. | The thought is saved and announced. You come back to the same card, and its text is read once. |
| 6 | Open Settings, change the font and the theme, close it. | Each group says its name and which option is selected ("selected, 2 of 4"). Arrow keys move between options where there is a keyboard. After closing, focus is back on the Settings button. |
| 7 | Start read-aloud (the speaker button). | Plyn's voice and the screen reader don't talk at once. The card announcer stays quiet while Plyn reads aloud, so the screen reader doesn't read each card on top of the voice. |
| 8 | Turn on 200 % zoom and the largest system text. Open a long text. | Nothing is clipped, no horizontal scroll in the reader. With large system text, the cards shorten, nothing is clipped. Every control is still reachable and has a name. Then start read-aloud at the largest text and let it run across several cards: it keeps reading, and does not stop by itself when a card is shortened. |

Also look at these while you are there:

- High contrast on: the progress bar, outlines of the focused control and the selected option are visible.
- Reduced motion on: turning a card does not slide; it just changes.

### Extra check: does the announcer double-read when moving by swipe?

On a touch screen, a swipe in the reader can move the screen reader's focus and the card at the same time. If, in step 3, the new card text is read twice (once by the focus move, once by Plyn's announcer):

1. Set `ANNOUNCE_SCROLL_CHANGES` to `false` in `src/core/reading/announce.ts`. Cards turned by scrolling are then not announced; cards turned by keys, buttons and the scrubber still are.
2. Rebuild and run step 3 again.
3. If the double reading is gone and nothing is lost, keep the switch off and say so in the notes. If a card is now not read at all, turn it back on and report a blocker.

## 3. Results to paste into the PR

Mark each step P (pass), F (fail) or - (not run). Anything that makes a step unusable is a blocker: describe it in the last column.

| Platform | OS version | Browser | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Double-read on swipe? | Blocker notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| VoiceOver iOS | | Safari | | | | | | | | | | |
| VoiceOver macOS | | Safari | | | | | | | | | | |
| TalkBack | | Chrome | | | | | | | | | | |
| NVDA | | Firefox or Chrome | | | | | | | | | | |

The 0.28 release is done when all four rows are filled in with no blocker.
