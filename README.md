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

## Design system
`design/` holds the design foundation: `tokens.css` (every colour, size, space, radius, shadow and motion value), `components.css` + `components.js` (the kit, `ds-` classes), `icons.js` (Phosphor icons, offline), `RULES.md` (the design rules every screen follows) and `AUDIT.md`. Open `design/gallery.html` to see every component in every theme and mode. `node tests/design-tests.js` checks the kit (no raw colours, spacing scale, contrast, 44 px targets, sheet, swipe, reduced motion).
