# Daily Log

A personal, phone-friendly web app for logging my day: water, food, fibre, Gudlax, stool, medicines, symptoms, sleep, weight and notes.

## How it works
- One file: `index.html`. No server, no sign-in.
- Type a short line like `water 200` or `idli 3 sambar` and it goes into the right category.
- Water is added up against a 2500 ml target.
- "Copy Today" and "Copy Last 3 Days" make a text summary to paste into Claude.
- The day changes at 4 AM.
- Works as a home-screen app on the phone.

## Where the data lives
Only in the browser on the phone. It is not in this repo.
Use **Backup > Export JSON Backup** often, and keep the file somewhere safe.

## Hosting
Hosted as a free static site (Render or Netlify). Publish directory: the repo root. No build step.

## Tests
`node tests/time-tests.js` checks the time reading (3.45 pm, 3:45, 15:45, quarter to 4, tomorrow 9 am) and the AI-sentence check. It needs Playwright.

## AI tests
`node tests/ai-tests.js` runs about 50 sentences through the local parser and a mocked AI, and checks the local parser gives the same category as `detectCategory` on a sample backup (`tests/fixtures`). `node tests/action-tests.js` checks every AI action (a correct request, a refused bad value, a skipped card, and the 5-second undo). `deno test supabase/functions/ai/test.ts` tests the Edge Function logic. They run in CI (`ai-tests.yml`) on every push. No keys are used.

## Test APK
Pushes to branches `fix/task1`, `feat/water-plan`, `feat/ai-v2`, `feat/ai-ui` and `feat/history-rewards` build a separate test app (pre-release `app-test`). The website is bundled inside it and it installs next to the normal app. The normal `app-latest` build is not touched.

## History tests
`node tests/history-tests.js` checks the History calendar, search, editing days up to 30 days back (counted in 4 AM days), the best and worst day scoring, the done-to-do log, the backup round trip, 390 px layout and reduced motion. `node scripts/p5-shots.js` writes the Phase 5 screenshots to `docs/ui-shots/`.

## Home tests
`node tests/home-p2-tests.js` checks the Phase 2 Home: the order of the cards (scene, week, morning line, Next up, check-in, to-dos, friends), Next up never saying "All set" while a sip or to-do is due, the week strip opening that day in History, to-do swipe (edit, delete, undo), the "Show copy buttons" switch in Settings > Data, the pour tip shown once above the tab bar, the same tab bar on every tab, the 3 themes in light and dark, 320 px and reduced motion. `node tests/home-next-tests.js` checks the Next up logic. `node scripts/p2-shots.js before|after` writes the Phase 2 screenshots to `docs/ui-shots/p2/`.

## Morning welcome tests
`node tests/welcome-tests.js` checks the morning welcome logic (Phase 3, Part A): the daily sleep record (stored as a Sleep entry in the day's diary), hours across midnight, the pre-filled bed and wake times, the water plan moving to the logged wake time, skip, showing once per day across the 4 AM rollover, and morning lines that do not repeat within 30 days (with an AI line when AI is on).

## Design system
`design/` holds the design foundation: `tokens.css` (every colour, size, space, radius, shadow and motion value), `components.css` + `components.js` (the kit, `ds-` classes), `icons.js` (Phosphor icons, offline), `RULES.md` (the design rules every screen follows) and `AUDIT.md`. Open `design/gallery.html` to see every component in every theme and mode. `node tests/design-tests.js` checks the kit (no raw colours, spacing scale, contrast, 44 px targets, sheet, swipe, reduced motion).
