# 0.31 sitting: one checklist for devices and screen readers

One sitting, about 3 hours with breaks. It gathers four things that need a person and a real device:

- **A.** The release checklist (L14, [TESTING.md § Release checklist](../TESTING.md#release-checklist)), ~20 min per phone.
- **B.** The four screen-reader runs (L13, [manual-runs.md](manual-runs.md)), ~30 min each.
- **C.** The EXP-07 storage soak readout ([EXP-07](../experiments/EXP-07-storage-durability.md)), ~5 min per install.
- **D.** The EXP-10 install-name table ([EXP-10](../experiments/EXP-10-localized-manifest.md)), ~5 min per platform.

Use production (`0.30.0`, it is live) unless a step says otherwise. You don't need to finish everything: a `-` (not run) is a fine answer. Paste the **Results** block at the end back into the chat.

## Before you start (5 min)

1. Devices: an iPhone (Safari), an Android phone (Chrome), a Mac (Safari), a Windows PC with NVDA (Firefox or Chrome). An iPad with a keyboard is a bonus for A17.
2. On each phone, note whether Plyn 0.30 (or older) is already installed as a home-screen app. Keep that install: it is the one for A1, A14 and part C.
3. Have one EPUB or PDF on each phone, and one article URL to import.

Suggested order, so each device is set up once:

1. **Part C first on every existing install** (opening the app later changes "last opened", so read it before anything else).
2. iPhone: A1–A16 → B row "VoiceOver iOS" → D row "iOS".
3. Android: A1–A16 → B row "TalkBack" → D row "Android".
4. Mac: B row "VoiceOver macOS" → A17 → D row "Desktop Chrome" (if Chrome is on the Mac).
5. Windows: B row "NVDA".

## A. Release checklist on the phones (L14)

Do it on the installed PWA. `P` pass, `F` fail (write what you saw), `-` not run.

| # | Check |
|---|---|
| A1 | Update from the previous version: library, progress and bookmarks are still there. |
| A2 | Open a document, read 20 cards with swipes; the counter and progress move. |
| A3 | Change card length and font; the same text stays on screen. |
| A4 | Read one card aloud; double-tap a word to hear it. |
| A5 | Park a thought, add a bookmark with a note. |
| A6 | Import one file (EPUB or PDF) and one URL. |
| A7 | Airplane mode on, close and reopen the app: everything except URL import works. |
| A8 | Make a backup, then restore it. |
| A9 | Switch the UI language and back. |
| A10 | Glance at all four themes in the reader. |
| A11 | Android: back closes an open sheet, then returns to the library; never closes the app mid-text. iPhone: the edge swipe does the same. |
| A12 | The home-screen icon is the Plyn card, not a screenshot (iOS) or a cropped square (Android). |
| A13 | Read for two minutes without touching the screen: it does not dim. |
| A14 | With an older version installed, open Plyn after a deploy: the library offers "Update now"; the reader is never interrupted. (If nothing was pending, write `-`.) |
| A15 | Settings → About shows the version; "More about privacy" opens the privacy page, also in airplane mode. |
| A16 | (Done in part D.) |
| A17 | With a keyboard on iPad or a Mac (Safari): open and close a sheet; focus returns to the button that opened it. |
| A18 | (0.33) Read one card aloud at 0.75×, 1× and 1.5×: each step sounds slower / normal / faster, none painfully slow. Turn on Settings → Aids → Syllables: long words show a calm tone, also in all four themes. |

## B. Screen-reader runs (L13)

Setup per platform and what each step should sound like: [manual-runs.md § 1–2](manual-runs.md#1-set-up-each-platform). Start with cleared site data so onboarding shows (on the phones, use a Safari / Chrome **tab**, not the installed app, so part C data stays).

The eight steps, short:

1. Open the app: library heading, then each title and progress, nothing twice.
2. Open a text: first card read once, toolbar not read.
3. Next card: new card read once, toolbar not. (Touch: does a swipe read it twice? See the extra check in manual-runs.md.)
4. Bookmark with a note: "Card bookmarked" / "Картку додано в закладки"; the note field has a name.
5. Park a thought, return: saved and announced, back on the same card, read once.
6. Settings, change font and theme, close: group names and "selected, 2 of 4"; focus back on Settings.
7. Read-aloud: Plyn's voice and the screen reader never talk at once.
8. 200 % zoom + largest text, long text: nothing clipped, no horizontal scroll; read-aloud keeps going across shortened cards.

Also: high contrast (progress bar, focus outline, selected option visible) and reduced motion (cards change, don't slide).

## C. EXP-07 storage soak readout

On every install that has **not been opened for a while** (ideally 2 weeks or more), open Plyn, go straight to Settings → "Your library", and note:

- How long since you last opened it (rough is fine).
- Did the library survive? (all texts, progress, bookmarks; `yes` / `partly` / `no`)
- What Settings says: "The browser promised to keep your library" = **granted**; "may clear your library" = **not granted**.
- If not granted: tap "Ask the browser to keep it" and write what happened (granted / "said no" / a prompt appeared).

If you have no install that sat unused, write `no soak` for that row and just note the persist state; that is still useful.

## D. EXP-10 install-name table

On each platform: remove Plyn if installed (**only after** part A and C on that device), switch the UI language, install from scratch, and look at the home-screen / app name. Then switch the UI language and look again.

- iOS: Safari → Share → Add to Home Screen. Note the name in the dialog and under the icon.
- Android: Chrome → menu → Install app. Note the name in the prompt and under the icon, and in Settings → Apps.
- Desktop Chrome: install icon in the address bar. Note the name in the prompt and in the window title / app list.

Expected everywhere: "Plyn", in both languages, and nothing changes after switching.

---

## Results (copy this block, fill it in, paste it back)

```text
Devices and versions:
- iPhone: model, iOS __, Safari
- Android: model, Android __, Chrome __
- Mac: macOS __, Safari __
- Windows: __, NVDA __, Firefox/Chrome __

A. Release checklist (P / F / -)
| #   | iPhone | Android | Notes |
| A1  |  |  |  |
| A2  |  |  |  |
| A3  |  |  |  |
| A4  |  |  |  |
| A5  |  |  |  |
| A6  |  |  |  |
| A7  |  |  |  |
| A8  |  |  |  |
| A9  |  |  |  |
| A10 |  |  |  |
| A11 |  |  |  |
| A12 |  |  |  |
| A13 |  |  |  |
| A14 |  |  |  |
| A15 |  |  |  |
| A17 | (iPad/Mac): |  |  |
| A18 |  |  |  |

B. Screen readers (P / F / -)
| Platform        | OS | Browser | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Contrast | Motion | Double-read on swipe? | Notes |
| VoiceOver iOS   |    | Safari  |   |   |   |   |   |   |   |   |          |        |                       |       |
| VoiceOver macOS |    | Safari  |   |   |   |   |   |   |   |   |          |        | n/a                   |       |
| TalkBack        |    | Chrome  |   |   |   |   |   |   |   |   |          |        |                       |       |
| NVDA            |    |         |   |   |   |   |   |   |   |   |          |        | n/a                   |       |

C. EXP-07 storage soak
| Install                | Unused for | Survived? | Persist state | After "Ask" | Notes |
| iPhone Safari tab      |            |           |               |             |       |
| iPhone home-screen app |            |           |               |             |       |
| Android Chrome tab     |            |           |               |             |       |
| Android installed      |            |           |               |             |       |
| Mac Safari             |            |           |               |             |       |
| Desktop Chrome         |            |           |               |             |       |
| Firefox                |            |           |               |             |       |

D. EXP-10 install name
| Platform       | UI language at install | Name in prompt | Name on home screen / app list | After switching language |
| iOS Safari     |                        |                |                                |                          |
| Android Chrome |                        |                |                                |                          |
| Desktop Chrome |                        |                |                                |                          |

Anything else you noticed (wording, layout, things that felt off):
-
```
