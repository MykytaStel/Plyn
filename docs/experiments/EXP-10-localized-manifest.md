# EXP-10 Localized install name and manifest

Status: decided (desk research; device check pending; part D of the [0.31 sitting](../a11y/release-0.31-sitting.md), waiting for people) · Feeds: [0.29](../ROADMAP.md#0290--trust-privacy-security-about) · Time box: 1 day

## Question

Can the installed app's name, description and install prompt follow the reader's UI language (Ukrainian or English), and what happens to an already installed app when the language changes?

## Why it matters

Today `vite.config.ts` hard-codes a Ukrainian manifest (`name`, `description`, `lang: 'uk'`). An English-speaking reader who installs Plyn sees a Ukrainian name and description. This was a deliberate non-goal in the i18n design until the English market launch; this experiment prepares that decision.

## What we know

- The manifest is a static file linked from `index.html`. Options: one manifest per language and swapping the `<link rel="manifest">` at runtime, or a language-neutral name ("Plyn") with a short English description.
- Guess: browsers read the manifest at install time; changing it later may not rename the installed app, and may differ between iOS and Android.

## Plan

1. Build two manifests on a branch and swap the link based on the saved UI language before install.
2. Install on iOS Safari, Android Chrome, desktop Chrome in each language; record the name and description shown.
3. Switch language after install and record whether anything changes.
4. Compare with the simplest option: neutral name "Plyn" and a bilingual or English description.

## Success criteria

- A per-platform table of what the reader sees.
- A recommendation that never shows a reader a name in a language they did not choose, or the simplest neutral option if swapping is unreliable.

## Constraints

- Default language stays Ukrainian (owner's decision in the i18n design).
- Works offline and with the existing Workbox setup.

## Result

Desk research on 2026-11-29, without the device runs in the plan (steps 2–3 are still to do on real phones):

| Platform | What it reads | When | After a language change |
|---|---|---|---|
| Android Chrome | manifest `name` / `short_name` | at install (WebAPK minted from the manifest) | the WebAPK updates only when Chrome re-checks the manifest it was minted from; a swapped `<link>` points at a different file, which Chrome may treat as a new app |
| Desktop Chrome / Edge | manifest `name` | at install | same as Android: an update check compares the same manifest URL |
| iOS / iPadOS Safari | `apple-mobile-web-app-title`, else `document.title` | at "Add to Home Screen" | never; the reader can rename the icon by hand |

So swapping manifests per language would at best fix the name in the language of the day the app was installed, and at worst create a second app identity on Chromium. The manifest-localization proposal (`name_localized` and friends) is not shipped in a stable browser that Plyn targets.

## Decision

Ship the simplest neutral option (0.29): `name` and `short_name` are "Plyn" in every language, the description carries both languages (`Спокійне читання короткими картками · Calm reading in short cards`), `lang` stays `uk` (the default UI language; vite-plugin-pwa would otherwise write `en`), and `apple-mobile-web-app-title` stays "Plyn". A reader never sees an install name in a language they did not choose. Revisit when manifest localization ships in Chrome and Safari; the device table above should be confirmed on the next real-device bug bash (0.30, release checklist).
