# Gut Check

A tiny, phone-first tracker for bowel movements (Bristol stool scale 1–7), **vomiting**, **Imodium**, **Gas-X** and **seroma swelling** (left and right).

- **Log tab:** four KPIs (poops/day, average stool type, time between poops, seroma) and five big buttons.
  Tap **Poop** to pick a Bristol type (with a "15m / 30m / 1h ago" option), or tap Vomit or a medicine to log it instantly.
  Every log shows an **Undo** toast.
  **Several types in one poop:** tap the **+** beside a type, tap every other type that fits, then the green **Log types…** button. Logged one already? Tap **Add type** on the message that follows. It is still one poop everywhere.
  Tap **Seroma**, then a level on the left or right side: 0 None, 1 Slight (can feel it, can't see it), 2 Small (can just see it), 3 Medium (easy to see), 4 Large (very full or tight).
  This is the app's own plain scale, not a medical one. Left and right are the person's own, drawn as in a mirror. Each side of the drawing grows with its level.
  The seroma KPI shows how many days the current one has lasted (a side is active from its first level above 0 until 0 None is logged), or how many days since the last one ended.
  If an active side hasn't been logged for more than 7 days the count stops at its last entry and shows that date. Nothing older than 3 months is shown.
- **History tab:** every entry, grouped by day. Tap a row to change its time or its type (one or more); tap the trash icon twice to delete it (with Undo).
- **Did you know?** After a week of logging, the Log tab shows the most statistically significant pattern in all the data. Examples: "Stools are firmer in the 24 hours after Imodium: average type 2.8 vs 6.2", or that vomiting is more common on days with a certain medicine.
  - Each candidate pattern gets a proper test: Mann-Whitney U, Welch t, Fisher exact, chi-square, or a regression slope.
  - The p-values are Bonferroni-adjusted for the number of patterns checked. Only patterns that stay under 0.05 are shown as reliable; otherwise the strongest one is labelled "early sign".
  - **Next** cycles through the other reliable patterns.
- **Start over:** two buttons in ⚙️ Settings.
  - **Delete all entries** asks for confirmation (with a "download a backup first" button), empties the log everywhere it's saved, and offers Undo for 10 seconds. Setup is kept.
  - **Reset app (like new)** makes the phone forget everything: entries, backups, where it saves, and that it has been opened before. It then reloads and shows the setup again. A tick box also empties the Google Sheet / file first; if that fails, nothing is reset.
- **Details tab:** pattern sentences (e.g. *"After Imodium, the next poop typically comes 3h 50m later"*), plus charts for
  poops per day with medicine doses, stool type over time, type mix, medicine timing (before / during / after a poop),
  seroma per side (bigger, smaller or about the same: the first days logged in the period against the last, up to 3 each, half a level or more counts as a change),
  vomiting (how often, and how often it follows Imodium or Gas-X), time of day, and weekly averages.

No build step and no server. It's plain HTML, CSS and JS served by GitHub Pages.

## Where the data lives (and why it won't get lost)

Everything can be saved in several places at once. The badge at the top of the app says how many, e.g. "Saved in 3 places".

1. **Inside the app on the phone.** Always on. The app also keeps an **automatic backup for each of the last 30 days**, plus one taken just before "Delete all". Any of them can be restored.
2. **A spreadsheet file on the phone** (`.xlsx` or `.csv`). Android (Chrome) and computers (Chrome or Edge) only. Picking a Google Drive folder also gets the file off the phone. iPhones can't do this, so they get a **Save a copy to Files** button instead.
3. **A Google Sheet in her Google Drive** (recommended, free, works on every phone). A small Apps Script ([`google-sheet/Code.gs`](google-sheet/Code.gs)) creates the Sheet and receives the entries. Google Sheets also keeps its own version history.
4. **A private GitHub repository** (for technical users). Keeps every past version. The app refuses to save to a public repository.

How the copies stay in step:
- Every place gets every entry. If one place is unreachable (no internet, file permission expired), the others still save, and the missed changes are sent as soon as it's back.
- Anything new found in one place (another phone, a row added in Excel) is copied to the others.
- **Only deleting in the app removes an entry**, and only after a confirmation or with Undo. A missing or old copy can never wipe out data.
- If saving has been failing for over an hour, or the log is only inside the app, a warning appears on the home screen.

All copies use the same columns:

| id | timestamp | date | time | weekday | event | bristol_type | bristol_description |
|---|---|---|---|---|---|---|---|
| mwl…| 2026-11-18T08:12:00-05:00 | 2026-11-18 | 08:12 | Wed | Poop | 4 | Like a sausage or snake, smooth and soft |

A poop with several types is one row. `bristol_description` lists them all, e.g. `Types 4 + 6: Smooth snake + Mushy`, and `bristol_type` holds the one closest to their average (the looser one on a tie), because older versions of the app only understand a single number there. A poop that had several types and now has one says `Only type 4: …`.

- **Counting:** a mixed poop counts once in every total, gap and test. It adds the average of its types to every average (4 + 6 counts as 5). It is hard or loose if any part was. Only the Type mix chart shows it under each of its types.
- **Phones on version 19 or older** see a mixed poop as its single `bristol_type`, and trim its description when they save to the Sheet, file or repository. A phone on version 20 or later that has the full entry puts the list back the next time it syncs.

`event` is one of `Poop`, `Vomit`, `Imodium`, `Gas-X`, `Seroma left`, `Seroma right`. For seroma rows, `bristol_type` holds the swelling level (0 to 4) and `bristol_description` says so in words, e.g. `Swelling 2 of 4: Small (can just see it)`. The columns didn't change, so Sheets and scripts set up earlier keep working as they are. Entries logged before the rename say `MiraLAX` in old files and are read as Imodium.

## Setup

The **first time** someone opens the app, a setup wizard pops up by itself. On later visits it doesn't; the saved Google Sheet connection is used automatically. It can be reopened any time from ⚙️ → **Set up saving & backups**.

The wizard is a picture-led journey: a row of step icons at the top, a drawing of each Google screen with a pulsing dot on what to tap, and one or two short lines per step.

- **Google Drive** (recommended), in 6 small steps that all work on a phone:
  - 📋 Copy the helper code (one button)
  - 🧩 Open [script.new](https://script.new) (Apps Script in the browser) and paste it
  - 🚀 Deploy it as a Web app with access "Anyone"
  - 👍 Allow
  - 🔗 Copy the Web app link Google shows
  - ✅ Paste it in the app (one button)

  On that first connection the script **creates a "Gut Check log" Sheet in her Drive by itself**, so the Google Sheets app is never needed for setup. It also makes a secret key and locks itself to it, so nobody else can claim the Sheet afterwards.
- **I already have a Gut Check Sheet**: for a new phone. Open the Sheet (the Sheets app is fine), go to the **Connect** tab, copy cell A2, and paste it.
- **A file on this phone** (Android), or **Save a copy to Files** (iPhone).
- **Bring back old data**: import a file or restore an automatic backup.
- **GitHub**: for technical people.

What the app remembers (the Sheet connection, whether it has been opened before) is stored twice on the device: localStorage plus IndexedDB. Cookies aren't used, because they would send the Sheet's secret key to the web server on every visit.
- If the browser forgets one store, the setup comes back from the other, and the log is pulled back from the Sheet.
- If the log itself was wiped but the app's daily backup survived, it's restored automatically.

To publish the site itself: in this repo, **Settings → Pages → Deploy from a branch → `main` / root**.

## App icon not showing?

Phones save the home-screen icon when the shortcut is first added and don't refresh it. If the shortcut was added before the site was working, or before the icon was updated, it keeps a generic icon. Remove the shortcut from the home screen, open the site in Safari or Chrome, refresh, and add it to the home screen again.

## Production notes

- **Works offline.** A service worker (`sw.js`) keeps a copy of the app. When online, the page is always fetched fresh first (3-second limit), so updates arrive on the next open. Versioned files are cached together, so an update never mixes old and new code.
- **Security policy.** A Content-Security-Policy allows scripts only from this site and network calls only to `api.github.com` and Google Apps Script. There are no inline scripts and no referrer is sent. The Google Sheet link carries a 64-character secret key, and the script refuses any second claim.
- **Never loses an entry.**
  - Entries are saved before anything is drawn.
  - Every change is queued per backup place until it lands.
  - A daily copy is kept inside the app for 30 days.
  - If stored data can't be read, it is set aside, never overwritten.
  - A full phone storage shows a warning.
  - Unexpected errors show a calm message and are kept in a short log (`gl.errors` in browser storage).
- **Accessibility.**
  - Every button has a label.
  - Colors pass colorblind checks, and meaning never relies on color alone.
  - Keyboard focus is outlined.
  - All motion and 3D tilt switch off with the phone's "reduce motion" setting.

## Development

```
npm install          # once: installs Playwright for the tests
npx playwright install chromium
npm test             # statistics, Google Sheet script, and end-to-end in a phone-sized browser
npm run release      # bump the version (sw.js + index.html) before pushing a change to main
```

The end-to-end tests simulate Google and the phone's file picker. They cover:
- first visit, logging, undo and delete;
- Google Sheet setup, two phones saving at once, going offline and coming back;
- the phone file, "Did you know?", Excel export and re-import, and Reset;
- several types in one poop: picking, adding later, editing, every number, two phones, a phone on an older version, files;
- seroma: both sides, trends, two phones, old logs opened by the new version;
- full storage, reduce motion, and opening with no internet;
- that no page has script errors or security-policy violations.

GitHub runs them on every push (`.github/workflows/test.yml`).

## Files

```
index.html            page structure (+ security policy)
styles.css            dark, colorblind-safe theme, 3D and motion
app.js                logging, saving (phone, file, Google Sheet, GitHub), stats, charts, setup wizard
sw.js                 offline support and clean updates
google-sheet/Code.gs  the Google Apps Script that stores the log in a Sheet
vendor/xlsx.*         SheetJS 0.18.5 (Apache-2.0), loaded only when an Excel file is used
manifest.webmanifest  "Add to Home Screen" support
icon.svg, icon-*.png  app icon
tests/                automated tests (npm test)
scripts/release.js    version bump
```
