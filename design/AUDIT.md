# Style audit of `index.html` (Task 01, step 0)

Audited on `main` at `54e5791`. No changes were made to `index.html`.
Counts come from all 14 `<style>` blocks (about 294 KB of CSS, 2,660 rules). The full lists are in the appendices at the end.

## Summary

| What | Unique values | Uses |
|---|---|---|
| Hex colours (base / Forest) | 254 | 666 |
| Hex colours inside `body.theme-volcano …` | 51 | 163 |
| Hex colours inside `body.theme-himalaya …` | 8 | 12 |
| `rgba()` colours (all scopes) | 325 | 612 |
| Hex colours written in JS / HTML (outside `<style>`, mostly inline SVG and canvas) | 274 | 436 |
| Font sizes | 34 (incl. half sizes like 13.5px, 14.5px, 16.5px) | about 470 |
| Border radii | 37 | about 450 |
| Box shadows | 87 | about 130 |
| Font families | 3 real families (Bricolage Grotesque display, Instrument Sans body, Caveat handwriting) + monospace | |
| `prefers-reduced-motion` blocks | 16 | |
| `text-overflow: ellipsis` | 16 | |
| `text-transform: uppercase` | 15 | |
| Dashed borders | 10 | |
| Emoji characters in the file | 20 distinct (moods, food, pills, water drop, bell, charts) | 27 |

How themes work today:
- Forest is the default (no class). A small set of variables exists on `:root` (`--forest`, `--fern`, `--leaf`, `--mist`, `--moss`, `--sage`, `--cream`, `--driftwood`, `--sand`, `--foam`, `--sea`, `--ink`, `--radius`), plus sky and head variables on `body` that change with `data-mood` (dawn/day/dusk/night) and `data-wx` (weather).
- Volcano and Himalaya are `body.theme-volcano` / `body.theme-himalaya` classes (saved in `daily_log_theme_v1`). They mostly **do not** re-map variables; they repeat selectors with raw hex values (177 Volcano rules, 20 Himalaya rules).
- Newer screens (Home v2, + sheet, AI v3, Settings tab) use a separate neutral "iOS" palette written as raw values: `#111`, `#fff`, `#f4f4f2`, `#5b5c60`, `rgba(17,17,17,.07)` and a `--sx-*` set on Home.
- There is no dark mode as such. Forest has a night "mood" for the sky only; Volcano is dark by design.

## Colour groups: same colour, different hex

Groups below are colours that look the same (CIE76 ΔE < 7). The first value is the most used; the rest should collapse into it. "Uses" = total uses of the group.

| Role it plays | Uses | Values that should become one token |
|---|---|---|
| White surface | 150 | `#ffffff` 119, `#f6f6f4` 7, `#f1f0e8` 6, `#f0f0ee`, `#f3f3f4`, `#f4f4f2`, `#eef0ef`, `#f1f1f2`, `#ecedee`, `#f3f3f1`, `#eeeeec`, `#f2f2f0`, `#f1f1ef`, `#fafaf8` (14 values) |
| Near-black text / dark surface | 88 | `#111111` 55, `#000000` 12, `#1b120e`, `#16181d`, `#1b1210`, `#0d0e10`, `#1a1b1f`, `#15171c`, `#1c1411`, `#1c1d22`, `#0f0908`, `#1c1114` (12 values) |
| Cream (Forest light surface) | 58 | `#fefae0` 32, `#f4ebd8` 7, `#edf1d6` 4, `#fff1e2`, `#f7f4e3`, `#fff1dc`, `#eef1d6`, `#eef2dc`, `#f6f3df`, `#e9ecd9`, `#fffbe8`, `#f3efd4`, `#fbf0d2`, `#e9efd9` (14 values) |
| Volcano light text (peach) | 46 | `#ffe3c8` 27, `#ffd9bd` 8, `#eee0c9`, `#f3dccb`, `#f5e6cb`, `#e8d4b8`, `#f7eac9`, `#f1dccb`, `#f0d2bb` (9 values) |
| Forest green (accent) | 29 | `#40513b` 23, `#4c5b46`, `#2f4a38`, `#44523d`, `#3f5239` |
| Neutral secondary text | 26 | `#5b5c60` 16, `#6b6c70` 6, `#55565a` 3, `#55646d` |
| Volcano orange (accent) | 22 | `#e8641a` 18, `#e8590c` 4 (plus near: `#e8541a`, `#ff6a1a`, `#ff7a1a`, `#ff7a2f`, `#d4572a`) |
| Volcano near-black (text on orange) | 15 | `#1f120c` 12, `#2a1a12`, `#2a1d18`, `#241917` |
| Moss (Forest secondary text) | 15 | `#5f6f52` 9, `#526247` 3, `#5d6b55`, `#5d6b57` |
| Warm off-white tint | 15 | `#fbf6ea`, `#f6ebe0`, `#fff3e6`, `#f1eee3`, `#e7eedb`, `#e9e4d6`, `#f6e6dc`, `#e9e9e6`, `#fff4e8` |
| Forest ink | 14 | `#2c3828` 8, `#2e3c2a`, `#2c3a28`, `#1f3a2d`, `#2f3a2b`, `#2e4136` |
| Fern (Forest "good") | 12 | `#609966` 11, `#66996a` |
| Pale tinted fills | 11 | 11 one-off values from `#dfeee8` to `#e2f3e0` |
| Terracotta (warn / Forest orange) | 9 + 7 | `#b4532a`, `#b8542a`; `#e2763a`, `#d8662b` |
| Brown (warn text) | 9 | `#8a4519` 6, `#8e4b12`, `#8e3d1c` |
| Neutral hint grey | 9 | `#8a8a8f` 5, `#9a9a9e`, `#999999`, `#8d8e92` |
| Amber / gold | 8 + 7 | `#ffb347`, `#f3b24c`; `#ffd166`, `#f1c453`, `#ffcf70` |
| Red (bad) | 6 | `#a5402f`, `#a8392f`, `#b34a3f`, `#b5483a` (plus one-offs `#c0392b`, `#ff5a3c`, `#ff8a7a`) |
| Deep green (good text) | 6 | `#1d6a33`, `#2f6b3a`, `#25652f`, `#1f6b3e` |
| Sea blue (water) | 6 | `#96b6c5`, `#adc4ce`, `#8fb2c3`, `#a9c6d8` (plus `#4f7f95` ×9, `#5bb8ff` ×6, `#5fb6e3`, `#9ec5e8` used for water in other places) |
| Himalaya dark | 6 | `#3a3427`, `#3c3a2e` |

`rgba()` has the same problem: the Forest green `rgba(64,81,59,α)` alone appears with **25 different alpha values** (0.06, 0.07, 0.08, 0.09, 0.1, 0.10, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.25, 0.28, 0.3, 0.4, 0.5, …). These are really 3 roles: line (≈0.14), subtle fill (≈0.08) and pressed fill (≈0.2).

Water has at least 6 different blues across screens (`#96b6c5`, `#4f7f95`, `#5bb8ff`, `#5fb6e3`, `#9ec5e8`, `#8fb2c3`).

### One-offs (used exactly once, not close to any other colour)
64 values. Most are illustration colours (trees, sky at night, lava, AI mark gradient, leaderboard medals) and should stay as illustration paint, not UI tokens:
`#cdc7a2 #648e82 #437066 #44696f #233f46 #172d34 #78a7ad #8fb59b #3a2b00 #4a2f4f #ffb59e #5fb6e3 #a66f49 #7a3a1c #6f97b8 #d9893a #f0a9bd #f7d1dc #fff6c2 #ff6a1a #ff7a1a #9ec5e8 #6a9a55 #7a5a4a #e8541a #c0392b #8a948a #e2b856 #d9a441 #e0b08a #17211a #2b2a6b #d4572a #c48bff #ffb36b #2b5a70 #8a6a4a #f6e4bc #8a5c0b #1f6a4d #f7e2d8 #2f8f5b #b7a8ff #a99bff #5a4fcf #3d339a #8be3b0 #9cc4ff #ffc58f #d6b0ff #9d8cff #ff8a7a #4fd1a5 #1f5fa8 #e07a2c #5a2312 #ffb35c #ff5a3c #24443d #cfe3b8 #3a2418 #5a3a28 #c9d2bf #46544a`

## Type, radius, shadow

- **Font sizes:** 34 values. The top six (13, 14, 15, 12, 16, 22 px) cover 75% of uses. Half sizes (12.5, 13.5, 14.5, 15.5, 16.5, 11.5 px) appear 19 times and can go. Hero numbers use 40, 44, 56, 60, 64 and 72 px in different places. Proposed scale: 12 / 14 / 16 / 18 / 22 / 30 / 56.
- **Radii:** 37 values. Main ones: 50% (76), 14px (63), 16px (41), 999px (36), 12px (32), 18px (30), 22px (20), 20px (19), 28px (8). Proposed: 10 / 14 / 20 / 28 / pill.
- **Shadows:** 87 different shadows. Many are focus rings or inset outlines; the rest are 15+ variations of "soft drop". Proposed: two soft shadows (`--sh-1`, `--sh-2`) plus one focus ring.
- **Fonts:** display Bricolage Grotesque, body Instrument Sans, Caveat for handwritten notes. The new screens mostly fall back to the body font.

## Component types found today, and how many visual variants each has

Counted from distinct class families in the CSS (each family is a separately styled look).

| Component | Variants today | Examples |
|---|---|---|
| Buttons | about 42 classes; at least 9 distinct "primary" looks (`.btn-primary` cream on Forest, forest on backup, `#2e3c2a` in insights, orange gradient on Volcano, white pill on Home v2, `.act.primary`, `.go`, `.qa-ask .go`, `.wt-foot-btn`) | `.btn-primary .btn-secondary .btn-save .btn-delete .btn-cancel .act .quick-btn .card-add-btn .icon-btn .pill-btn .chip-add .chat-send .tab-add .empty-btn .wk-btn .p5-btn .lb-btn` |
| Cards | about 20 card looks | `.card .tank .hx-card .hx-hero .wp-card .wp2-card .wt-card .ck-card .lb-card .p5-card .todo-card .ts-card .bt-card .inv-card .onb-card .pl-card .sn-gcard .adm-card` |
| Chips / pills | about 20 looks (some dashed, some uppercase) | `.chip .cchip .achip .ai-chip .ck-chip .ck-pill .onb-chip .wp-chip .td-tag .td-timechip .qa-cat .qa-sugg button .v3-pill .wt-pill .hx-pill .cat-tag .auto-tag .rem-tag` |
| Sheets / modals | 7 sheet looks with different radius, background and handle | `.overlay .sheet .settings-sheet .todo-sheet .chat-sheet .lb-sheet .wt-sheet #qa-modal .sheet` |
| List rows | about 15 row looks | `.entry-item .history-item .hx-row .set-row .td-row .td-item .wp-row .wp2-row .lb-row .p5-row .bd-row .rem-item .ts-row .cat-row .mc-row` |
| Settings rows | 2 (old `.set-row` with border + white fill, new Settings tab rows) | `.set-row` |
| Tab bar / bottom nav | 2 (new floating `.tabbar` with centre `+`, older `.bottom-bar`) | `.tabbar .tab .tab-add .bottom-bar` |
| Segmented controls | 6 | `.seg .ai-seg .ck-seg .lb-seg .ts-seg .wk-seg .wp-seg .wp2-seg` |
| Switches | 5 | `.switch .ai-sw .ck-sw .ts-sw .wp2-sw .sn-toggle` |
| Inputs | 6 | `.text-input .set-input .chat-field .td-field .lb-field .p5-field .qa-ask` |
| Toasts / hints | 1 toast + 6 hint/nudge styles | `.toast .nudge .chat-hint .ck-hint .prop-hint .tv-hint` |
| Progress (rings / bars) | about 8 | `.ring .v3-ring .wp2-prog .h-bar .ins-bar .pl-bar .td-bar .ts-bar` |
| Count badges | 3 | `.ck-count .h-count .td-count` |
| Empty states | about 10 | `.empty .empty-state .hf-empty .p5-empty .pd-empty .pl-empty .sn-empty .td-empty .tr-empty .v3-empty` |
| Tile grids | about 6 | `.qa-t (+ sheet) .hx-t .mc-t .p5-t .wp-t .wt-t .sq-tile` |
| Week strip / calendar | 2 | `.p5-*` calendar, Home week strip |

## Other findings that the rules will fix

- **Cards inside cards:** e.g. `.qa-ai` box inside the + sheet, `.wp-zone` inside the water card, the hero inside `.hx-card`.
- **Several filled primary buttons on one screen:** Home v2 shows the tank quick buttons, `.act.primary` and the bottom-bar primary at once.
- **Emojis in the UI:** mood faces (😞😕🙂😊😄), category icons (💧🍽💊🚶🌙📝), trend arrows (📈📉), bell (🔔).
- **Ellipsis on labels:** 16 `text-overflow: ellipsis` rules, some on main titles (row titles, chips).
- **Lowercase / uppercase headings:** 15 uppercase eyebrow labels; some headings written in lowercase with a full stop.
- **Haptics:** no Capacitor Haptics plugin in `android-app/package.json`. The app wraps `navigator.vibrate` (line ~7474) so it respects the Vibration setting (`localStorage daily_log_haptics_v1 = 'off'`), and many places call `navigator.vibrate(8…20)` directly. In the Android WebView `navigator.vibrate` works, so it is the bridge to use.
- **Motion:** many decorative loops (forest sway, clouds, lava, AI ring spin, glow drift). Rule 6 says these should not be added to the kit; existing ones are out of scope for this task.

## Appendix A: every hex colour in `<style>` blocks (count of uses)


### Base / Forest (no theme selector): 254 values, 666 uses

`#ffffff` 115 · `#111111` 55 · `#fefae0` 30 · `#40513b` 23 · `#5b5c60` 16 · `#000000` 12 · `#609966` 11 · `#5f6f52` 9 · `#4f7f95` 9 · `#2c3828` 8 · `#b4532a` 8 · `#f4ebd8` 7 · `#f6f6f4` 7 · `#8a4519` 6 · `#e2763a` 6 · `#6b6c70` 6 · `#5bb8ff` 6 · `#f1f0e8` 5 · `#8a8a8f` 5 · `#ffd166` 5 · `#edf1d6` 4 · `#eee0c9` 4 · `#9fc7b5` 4 · `#3a3427` 4 · `#526247` 3 · `#a9b388` 3 · `#b99470` 3 · `#a5402f` 3 · `#c98a5e` 3 · `#fbf6ea` 3 · `#2f5446` 3 · `#7ee0c3` 3 · `#f0f0ee` 3 · `#f3f3f4` 3 · `#b4b6bd` 3 · `#1d2026` 3 · `#16181d` 3 · `#55565a` 3 · `#3a3b3f` 3 · `#9dc08b` 2 · `#96b6c5` 2 · `#adc4ce` 2 · `#34604a` 2 · `#16242e` 2 · `#32535a` 2 · `#a9c3b3` 2 · `#2e3c2a` 2 · `#4c5b46` 2 · `#2c6f93` 2 · `#5e3d1f` 2 · `#9a3412` 2 · `#2c2622` 2 · `#668a58` 2 · `#efce7a` 2 · `#e6d29a` 2 · `#8a8470` 2 · `#222222` 2 · `#2f4a38` 2 · `#5d6b55` 2 · `#6aa8ff` 2 · `#f4f4f2` 2 · `#eef0ef` 2 · `#f7f4e3` 2 · `#efe6a8` 2 · `#e3cc55` 2 · `#d2a91f` 2 · `#b9b9a8` 2 · `#6e8b63` 2 · `#f3b24c` 2 · `#ff8a5c` 2 · `#fff1dc` 2 · `#8e4b12` 2 · `#9a9a9e` 2 · `#3fb56f` 2 · `#0d0e10` 2 · `#1a1b1f` 2 · `#f1f1f2` 2 · `#2a2006` 2 · `#15171c` 2 · `#1d6a33` 2 · `#8fb2c3` 1 · `#6f9bb0` 1 · `#b6d3a6` 1 · `#7fa4b6` 1 · `#a8392f` 1 · `#f3dba6` 1 · `#e2bf8f` 1 · `#d9b48c` 1 · `#a9c19a` 1 · `#77a37c` 1 · `#4c7e5d` 1 · `#eef1d6` 1 · `#cdc7a2` 1 · `#98b48a` 1 · `#628b68` 1 · `#3b6651` 1 · `#f5e6cb` 1 · `#66996a` 1 · `#a6c492` 1 · `#93aaa2` 1 · `#648e82` 1 · `#437066` 1 · `#2c524d` 1 · `#e8d4b8` 1 · `#4f8268` 1 · `#8db38f` 1 · `#44696f` 1 · `#335359` 1 · `#233f46` 1 · `#172d34` 1 · `#78a7ad` 1 · `#27474a` 1 · `#3d6a5b` 1 · `#8fb59b` 1 · `#dfeee8` 1 · `#eef2dc` 1 · `#2c3a28` 1 · `#81a37e` 1 · `#b34a3f` 1 · `#f6f3df` 1 · `#e4ecd0` 1 · `#f1c453` 1 · `#3a2b00` 1 · `#b5483a` 1 · `#2f6b3a` 1 · `#8fd0f2` 1 · `#4a2f4f` 1 · `#ffb59e` 1 · `#7f929b` 1 · `#c3ccc6` 1 · `#55646d` 1 · `#8d9a9d` 1 · `#a3b4bb` 1 · `#e2e6d6` 1 · `#bfe6f7` 1 · `#5fb6e3` 1 · `#cfd8cc` 1 · `#6b4423` 1 · `#e7eedb` 1 · `#1f3a2d` 1 · `#e9ecd9` 1 · `#5d6b57` 1 · `#a66f49` 1 · `#5b4636` 1 · `#7a3a1c` 1 · `#1d2a3a` 1 · `#6f97b8` 1 · `#a7835d` 1 · `#fffbe8` 1 · `#2f3a2b` 1 · `#f3efd4` 1 · `#d9893a` 1 · `#b8542a` 1 · `#f0a9bd` 1 · `#f7d1dc` 1 · `#cfe0e6` 1 · `#fbf0d2` 1 · `#fff6c2` 1 · `#ff6a1a` 1 · `#ffb347` 1 · `#ff7a1a` 1 · `#e8641a` 1 · `#9ec5e8` 1 · `#6a9a55` 1 · `#8fc4ec` 1 · `#7a5a4a` 1 · `#e8541a` 1 · `#c0392b` 1 · `#2f5a45` 1 · `#8a948a` 1 · `#e2b856` 1 · `#d9a441` 1 · `#d4dbd7` 1 · `#a9b4af` 1 · `#e0b08a` 1 · `#b97d4d` 1 · `#e9e4d6` 1 · `#c9ddd2` 1 · `#7a735e` 1 · `#d8662b` 1 · `#2e4136` 1 · `#17211a` 1 · `#2b2a6b` 1 · `#25652f` 1 · `#e4f1dc` 1 · `#d4572a` 1 · `#c48bff` 1 · `#ffb36b` 1 · `#999999` 1 · `#ecedee` 1 · `#8e3d1c` 1 · `#f6e6dc` 1 · `#2b5a70` 1 · `#8a6a4a` 1 · `#44523d` 1 · `#cde5ec` 1 · `#dce8d2` 1 · `#3f5239` 1 · `#f6e4bc` 1 · `#8a5c0b` 1 · `#d3e7de` 1 · `#1f6a4d` 1 · `#b9c4aa` 1 · `#d99a2b` 1 · `#b9824f` 1 · `#ddeaf1` 1 · `#a9c6d8` 1 · `#f7e2d8` 1 · `#e2b09c` 1 · `#f7eac9` 1 · `#ffcf70` 1 · `#2f8f5b` 1 · `#e7e7e8` 1 · `#dcdcde` 1 · `#8d8e92` 1 · `#f3f3f1` 1 · `#eeeeec` 1 · `#f2f2f0` 1 · `#ffd27a` 1 · `#8fd3a8` 1 · `#9be0b4` 1 · `#e5f5ea` 1 · `#1f6b3e` 1 · `#b7a8ff` 1 · `#a99bff` 1 · `#5a4fcf` 1 · `#ecebff` 1 · `#3d339a` 1 · `#1c1d22` 1 · `#8be3b0` 1 · `#16261d` 1 · `#c9cbd1` 1 · `#e6e7ea` 1 · `#3b3c40` 1 · `#8ee8cc` 1 · `#9cc4ff` 1 · `#ffc58f` 1 · `#d6b0ff` 1 · `#9d8cff` 1 · `#ff8a7a` 1 · `#4fd1a5` 1 · `#1f5fa8` 1 · `#242833` 1 · `#e9a23b` 1 · `#e9e9e6` 1 · `#f1f1ef` 1 · `#e07a2c` 1 · `#e3e3df` 1 · `#fafaf8` 1 · `#d9d9d5` 1 · `#e6f4ea` 1 · `#fff4e8` 1 · `#f3ecff` 1 · `#16241f` 1


### `body.theme-volcano …` overrides: 51 values, 163 uses

`#ffe3c8` 27 · `#e8641a` 17 · `#1f120c` 12 · `#ffd9bd` 8 · `#b4400e` 6 · `#ff7a2f` 6 · `#ffb347` 5 · `#ff9a4d` 5 · `#ffffff` 4 · `#e4c9b6` 4 · `#1b120e` 4 · `#e8590c` 4 · `#7a2b06` 3 · `#f6ebe0` 3 · `#d2ae93` 3 · `#fff1e2` 3 · `#ff8f45` 3 · `#c98a5e` 3 · `#1b1210` 3 · `#f3dccb` 2 · `#e8c7b0` 2 · `#ffb38a` 2 · `#1c1411` 2 · `#1b322d` 2 · `#ffb07a` 2 · `#fff3e6` 2 · `#8a3410` 2 · `#f1dccb` 1 · `#0f0908` 1 · `#c49d84` 1 · `#5a2312` 1 · `#ffb35c` 1 · `#ff5a3c` 1 · `#6b4a38` 1 · `#24443d` 1 · `#e9efd9` 1 · `#cfe3b8` 1 · `#f1f0e8` 1 · `#2c2622` 1 · `#4d3f35` 1 · `#2a1a12` 1 · `#dcbda5` 1 · `#2a1d18` 1 · `#3a2418` 1 · `#1d6a33` 1 · `#e2f3e0` 1 · `#5a3a28` 1 · `#f0d2bb` 1 · `#241917` 1 · `#d9b8a0` 1 · `#1c1114` 1


### `body.theme-himalaya …` overrides: 8 values, 12 uses

`#3c3a2e` 2 · `#fefae0` 2 · `#f1eee3` 2 · `#2f4a3e` 2 · `#c9d2bf` 1 · `#25302a` 1 · `#46544a` 1 · `#1b2a3d` 1


## Appendix B: rgba() values


### base: 255 values, 520 uses

`rgba(64,81,59,0.14)` 20 · `rgba(64,81,59,0.25)` 19 · `rgba(64,81,59,0.12)` 14 · `rgba(64,81,59,0.3)` 12 · `rgba(64,81,59,0.1)` 12 · `rgba(64,81,59,0.08)` 11 · `rgba(64,81,59,0.06)` 9 · `rgba(64,81,59,0.07)` 8 · `rgba(64,81,59,0.28)` 8 · `rgba(64,81,59,0.16)` 7 · `rgba(0,0,0,.12)` 7 · `rgba(255,255,255,0.6)` 7 · `rgba(64,81,59,0.2)` 6 · `rgba(255,255,255,0.78)` 6 · `rgba(255,255,255,0.14)` 6 · `rgba(64,81,59,0.4)` 5 · `rgba(64,81,59,.14)` 5 · `rgba(64,81,59,.2)` 5 · `rgba(255,255,255,.5)` 5 · `rgba(0,0,0,0.25)` 5 · `rgba(64,81,59,0.09)` 5 · `rgba(254,250,224,0.97)` 4 · `rgba(44,56,40,0.14)` 4 · `rgba(64,81,59,0.5)` 4 · `rgba(64,81,59,0.22)` 4 · `rgba(255,255,255,.55)` 4 · `rgba(255,255,255,0.7)` 4 · `rgba(64,81,59,0.10)` 4 · `rgba(0,0,0,.08)` 4 · `rgba(26,38,24,0.35)` 3 · `rgba(185,148,112,0.28)` 3 · `rgba(64,81,59,0.15)` 3 · `rgba(143,208,242,0.5)` 3 · `rgba(64,81,59,.45)` 3 · `rgba(64,81,59,.18)` 3 · `rgba(0,0,0,.3)` 3 · `rgba(64,81,59,.12)` 3 · `rgba(128,128,128,.25)` 3 · `rgba(128,128,128,.3)` 3 · `rgba(143,208,242,0.28)` 3 · `rgba(0,0,0,0.45)` 3 · `rgba(255,255,255,0.55)` 3 · `rgba(26,38,24,0.3)` 3 · `rgba(255,255,255,0.3)` 3 · `rgba(255,225,140,0)` 3 · `rgba(17,17,17,.12)` 3 · `rgba(255,255,255,0.08)` 3 · `rgba(255,255,255,0.09)` 3 · `rgba(254,250,224,0.9)` 2 · `rgba(254,250,224,0.35)` 2 · `rgba(64,81,59,0.18)` 2 · `rgba(254,250,224,0.6)` 2 · `rgba(112,84,56,0)` 2 · `rgba(255,255,255,0.8)` 2 · `rgba(44,56,40,0.94)` 2 · `rgba(26,38,24,0.4)` 2 · `rgba(96,153,102,0.25)` 2 · `rgba(64,81,59,.15)` 2 · `rgba(255,255,255,.6)` 2 · `rgba(64,81,59,.08)` 2 · `rgba(96,153,102,.28)` 2 · `rgba(96,153,102,.55)` 2 · `rgba(255,255,255,.72)` 2 · `rgba(0,0,0,.22)` 2 · `rgba(128,128,128,.09)` 2 · `rgba(128,128,128,.35)` 2 · `rgba(224,112,96,0.2)` 2 · `rgba(224,112,96,0.38)` 2 · `rgba(0,0,0,0.3)` 2 · `rgba(255,255,255,0)` 2 · `rgba(64,81,59,0.38)` 2 · `rgba(150,182,197,0.6)` 2 · `rgba(96,153,102,0.16)` 2 · `rgba(150,182,197,0.55)` 2 · `rgba(255,255,255,0.35)` 2 · `rgba(255,255,255,0.12)` 2 · `rgba(254,250,224,0.62)` 2 · `rgba(64,81,59,0.45)` 2 · `rgba(64,81,59,0.35)` 2 · `rgba(164,86,42,0.12)` 2 · `rgba(255,255,255,.18)` 2 · `rgba(244,235,216,.14)` 2 · `rgba(17,17,17,0.04)` 2 · `rgba(254,250,224,0.82)` 2 · `rgba(79,127,149,0.35)` 2 · `rgba(255,255,255,.22)` 2 · `rgba(255,255,255,0.16)` 2 · `rgba(255,255,255,0.05)` 2 · `rgba(255,255,255,0.06)` 2 · `rgba(0,0,0,.04)` 2 · `rgba(26,38,24,0.25)` 1 · `rgba(112,84,56,0.36)` 1 · `rgba(112,84,56,0.44)` 1 · `rgba(255,255,255,0.95)` 1 · `rgba(112,84,56,0.55)` 1 · `rgba(173,196,206,0.9)` 1 · `rgba(241,240,232,0.9)` 1 · `rgba(34,46,32,0.6)` 1 · `rgba(168,57,47,0.5)` 1 · `rgba(96,153,102,0.3)` 1 · `rgba(254,250,224,0.7)` 1 · `rgba(96,153,102,0.45)` 1 · `rgba(185,148,112,0.25)` 1 · `rgba(241,240,232,0.96)` 1 · `rgba(254,250,224,0.95)` 1 · `rgba(238,224,201,0.92)` 1 · `rgba(255,255,226,0.20)` 1 · `rgba(255,236,200,0.26)` 1 · `rgba(255,214,160,0.22)` 1 · `rgba(176,226,240,0.22)` 1 · `rgba(254,250,224,0.1)` 1 · `rgba(254,250,224,0.3)` 1 · `rgba(173,196,206,0.16)` 1 · `rgba(254,250,224,.7)` 1 · `rgba(46,60,42,.62)` 1 · `rgba(46,60,42,.28)` 1 · `rgba(64,81,59,.16)` 1 · `rgba(64,81,59,.1)` 1 · `rgba(196,88,76,.12)` 1 · `rgba(64,81,59,.25)` 1 · `rgba(44,56,40,.2)` 1 · `rgba(96,153,102,.5)` 1 · `rgba(128,128,128,.2)` 1 · `rgba(128,128,128,.4)` 1 · `rgba(96,153,102,.18)` 1 · `rgba(164,86,42,.12)` 1 · `rgba(74,47,79,0.25)` 1 · `rgba(235,245,252,0.75)` 1 · `rgba(238,241,230,0.15)` 1 · `rgba(238,241,230,0.62)` 1 · `rgba(120,134,142,0.95)` 1 · `rgba(226,231,232,0.98)` 1 · `rgba(173,196,206,0.28)` 1 · `rgba(254,250,224,0.65)` 1 · `rgba(254,250,224,0.55)` 1 · `rgba(185,148,112,0.26)` 1 · `rgba(157,192,139,0.45)` 1 · `rgba(185,148,112,0.2)` 1 · `rgba(0,0,0,0.18)` 1 · `rgba(64,81,59,0.32)` 1 · `rgba(150,182,197,0.22)` 1 · `rgba(128,128,128,0.3)` 1 · `rgba(255,255,255,0.5)` 1 · `rgba(64,81,59,0.42)` 1 · `rgba(241,240,232,0.85)` 1 · `rgba(26,38,24,0.18)` 1 · `rgba(180,83,42,0.2)` 1 · `rgba(180,83,42,0.1)` 1 · `rgba(255,251,232,0.55)` 1 · `rgba(90,220,160,0.32)` 1 · `rgba(90,220,160,0)` 1 · `rgba(235,235,230,0.75)` 1 · `rgba(235,235,230,0)` 1 · `rgba(16,28,24,0.46)` 1 · `rgba(254,250,224,0.34)` 1 · `rgba(12,22,20,var(--scrim)` 1 · `rgba(12,22,20,calc(var(--scrim)` 1 · `rgba(10,20,18,0.55)` 1 · `rgba(10,20,18,0.35)` 1 · `rgba(8,18,16,0.28)` 1 · `rgba(255,196,120,0.95)` 1 · `rgba(255,150,90,0.35)` 1 · `rgba(254,250,224,0.5)` 1 · `rgba(185,148,112,0.35)` 1 · `rgba(255,230,120,0.75)` 1 · `rgba(34,46,32,0.45)` 1 · `rgba(180,83,42,0.5)` 1 · `rgba(255,225,140,.75)` 1 · `rgba(150,140,135,.5)` 1 · `rgba(150,140,135,0)` 1 · `rgba(255,235,150,.55)` 1 · `rgba(255,160,40,.2)` 1 · `rgba(255,200,90,.45)` 1 · `rgba(255,120,30,.15)` 1 · `rgba(192,57,43,0.18)` 1 · `rgba(255,255,255,0.9)` 1 · `rgba(26,38,24,0.22)` 1 · `rgba(164,86,42,0.14)` 1 · `rgba(255,255,255,0.72)` 1 · `rgba(226,184,86,0.38)` 1 · `rgba(226,184,86,0)` 1 · `rgba(254,250,224,0.85)` 1 · `rgba(254,250,224,0.18)` 1 · `rgba(44,56,40,0.85)` 1 · `rgba(40,34,20,.22)` 1 · `rgba(40,34,20,.18)` 1 · `rgba(255,255,255,.45)` 1 · `rgba(60,110,95,.35)` 1 · `rgba(0,0,0,.2)` 1 · `rgba(0,0,0,.45)` 1 · `rgba(60,110,95,.4)` 1 · `rgba(244,235,216,.82)` 1 · `rgba(244,235,216,.35)` 1 · `rgba(244,235,216,.2)` 1 · `rgba(8,14,10,.55)` 1 · `rgba(244,235,216,.12)` 1 · `rgba(244,235,216,.3)` 1 · `rgba(244,235,216,.1)` 1 · `rgba(244,235,216,.55)` 1 · `rgba(164,86,42,0.1)` 1 · `rgba(255,255,255,.75)` 1 · `rgba(17,17,17,.06)` 1 · `rgba(17,17,17,.04)` 1 · `rgba(17,17,17,.09)` 1 · `rgba(17,17,17,.18)` 1 · `rgba(126,224,195,.35)` 1 · `rgba(106,168,255,.18)` 1 · `rgba(255,255,255,.1)` 1 · `rgba(255,255,255,.14)` 1 · `rgba(255,255,255,.12)` 1 · `rgba(17,17,17,.07)` 1 · `rgba(17,17,17,.08)` 1 · `rgba(17,17,17,0.08)` 1 · `rgba(17,17,17,0.06)` 1 · `rgba(17,17,17,0.1)` 1 · `rgba(236,237,238,0.92)` 1 · `rgba(255,255,255,0.96)` 1 · `rgba(17,17,17,0.10)` 1 · `rgba(17,17,17,0.35)` 1 · `rgba(214,138,40,0.18)` 1 · `rgba(79,127,149,0.55)` 1 · `rgba(0,0,0,0.15)` 1 · `rgba(79,127,149,0.22)` 1 · `rgba(180,83,42,0.22)` 1 · `rgba(12,12,14,.38)` 1 · `rgba(255,255,255,.16)` 1 · `rgba(255,255,255,.92)` 1 · `rgba(17,17,17,.1)` 1 · `rgba(17,17,17,.14)` 1 · `rgba(106,168,255,0.20)` 1 · `rgba(126,224,195,0.16)` 1 · `rgba(196,139,255,0.12)` 1 · `rgba(255,255,255,0.1)` 1 · `rgba(255,255,255,0.22)` 1 · `rgba(126,224,195,0.35)` 1 · `rgba(106,168,255,0.18)` 1 · `rgba(126,224,195,0.18)` 1 · `rgba(106,168,255,0.2)` 1 · `rgba(255,179,107,0.2)` 1 · `rgba(196,139,255,0.2)` 1 · `rgba(0,0,0,0.14)` 1 · `rgba(0,0,0,.35)` 1 · `rgba(79,209,165,.18)` 1 · `rgba(255,209,102,.15)` 1 · `rgba(91,184,255,0.10)` 1 · `rgba(30,40,30,0.06)` 1 · `rgba(64,81,59,0)` 1 · `rgba(246,246,244,0)` 1 · `rgba(17,24,20,0.18)` 1 · `rgba(0,0,0,0.2)` 1 · `rgba(0,0,0,0.34)` 1 · `rgba(0,0,0,0)` 1 · `rgba(0,0,0,0.5)` 1 · `rgba(255,255,255,0.82)` 1 · `rgba(255,255,255,0.88)` 1


### volcano: 61 values, 83 uses

`rgba(255,255,255,0.06)` 6 · `rgba(255,255,255,0.08)` 5 · `rgba(255,255,255,0.1)` 4 · `rgba(255,160,100,0.38)` 3 · `rgba(232,100,26,.22)` 2 · `rgba(255,255,255,.06)` 2 · `rgba(255,255,255,0.07)` 2 · `rgba(255,160,100,0.5)` 2 · `rgba(255,227,200,0.45)` 2 · `rgba(255,122,47,0.5)` 2 · `rgba(26,16,12,0.92)` 2 · `rgba(0,0,0,0.5)` 2 · `rgba(232,100,26,0.28)` 1 · `rgba(232,100,26,0.45)` 1 · `rgba(232,100,26,0.2)` 1 · `rgba(180,64,14,.55)` 1 · `rgba(232,100,26,.5)` 1 · `rgba(18,10,7,.78)` 1 · `rgba(232,100,26,.2)` 1 · `rgba(232,100,26,.35)` 1 · `rgba(255,138,61,.5)` 1 · `rgba(255,138,61,.2)` 1 · `rgba(255,255,255,0.12)` 1 · `rgba(255,227,200,0.18)` 1 · `rgba(255,200,160,0.5)` 1 · `rgba(32,22,18,0.8)` 1 · `rgba(254,250,224,0.12)` 1 · `rgba(254,250,224,0.4)` 1 · `rgba(255,255,255,.55)` 1 · `rgba(44,38,34,.25)` 1 · `rgba(255,122,47,0.14)` 1 · `rgba(32,22,18,0.84)` 1 · `rgba(255,138,61,0.24)` 1 · `rgba(0,0,0,0.45)` 1 · `rgba(255,210,170,0.12)` 1 · `rgba(255,122,47,0.45)` 1 · `rgba(255,106,26,0.32)` 1 · `rgba(255,140,60,0.75)` 1 · `rgba(255,190,80,0.4)` 1 · `rgba(255,122,47,0.35)` 1 · `rgba(232,89,12,0.45)` 1 · `rgba(255,122,47,0.25)` 1 · `rgba(255,210,170,0.35)` 1 · `rgba(0,0,0,0.4)` 1 · `rgba(255,122,47,0.16)` 1 · `rgba(255,160,100,0.42)` 1 · `rgba(255,122,47,0.18)` 1 · `rgba(138,52,16,0.08)` 1 · `rgba(138,52,16,0.3)` 1 · `rgba(255,140,80,.25)` 1 · `rgba(246,235,224,0.6)` 1 · `rgba(255,122,47,0.4)` 1 · `rgba(255,160,100,0.35)` 1 · `rgba(255,255,255,0.14)` 1 · `rgba(255,160,100,0.12)` 1 · `rgba(255,227,200,0.22)` 1 · `rgba(255,122,47,0.22)` 1 · `rgba(255,227,200,.18)` 1 · `rgba(255,255,255,.07)` 1 · `rgba(255,255,255,.16)` 1 · `rgba(255,255,255,0.18)` 1


### himalaya: 9 values, 9 uses

`rgba(254,250,224,0.12)` 1 · `rgba(254,250,224,0.3)` 1 · `rgba(254,250,224,0.96)` 1 · `rgba(20,30,20,0.25)` 1 · `rgba(254,250,224,0.9)` 1 · `rgba(10,16,24,0.4)` 1 · `rgba(254,250,224,0.93)` 1 · `rgba(47,74,62,0.3)` 1 · `rgba(47,74,62,0.10)` 1


## Appendix C: font-size values

`13px` 90 · `14px` 79 · `15px` 77 · `12px` 46 · `16px` 38 · `22px` 18 · `18px` 13 · `17px` 12 · `20px` 10 · `11px` 10 · `24px` 9 · `19px` 7 · `26px` 7 · `14.5px` 6 · `28px` 5 · `13.5px` 5 · `30px` 4 · `12.5px` 3 · `21px` 3 · `10px` 2 · `40px` 2 · `11.5px` 2 · `16.5px` 2 · `0` 2 · `0 !important` 2 · `36px` 1 · `60px` 1 · `31px` 1 · `56px` 1 · `44px` 1 · `64px` 1 · `72px` 1 · `27px` 1 · `15.5px` 1


## Appendix D: border-radius values

`50%` 76 · `14px` 63 · `16px` 41 · `999px` 36 · `12px` 32 · `18px` 30 · `22px` 20 · `20px` 19 · `4px` 10 · `28px` 8 · `2px` 8 · `3px` 8 · `10px` 8 · `24px` 7 · `0` 7 · `6px` 5 · `8px` 5 · `5px` 4 · `var(--radius)` 3 · `9px` 3 · `7px` 3 · `1px` 3 · `26px` 3 · `11px` 3 · `17px` 2 · `28px 28px 0 0` 1 · `10px 10px 4px 4px` 1 · `6px 6px 2px 2px` 1 · `50% 50% 50% 50% / 62% 62% 38% 38%` 1 · `0 3px 3px 0` 1 · `0 0 28px 28px` 1 · `14px 14px 6px 6px` 1 · `13px` 1 · `28px !important` 1 · `0 4px 4px 0` 1 · `22px 22px 6px 22px` 1 · `30px` 1


## Appendix E: box-shadow values

- `none` ×15
- `0 4px 16px rgba(44,56,40,0.14)` ×4
- `0 6px 18px rgba(64,81,59,0.08)` ×3
- `0 10px 30px rgba(26,38,24,0.4)` ×2
- `inset 0 0 0 2px var(--forest)` ×2
- `0 2px 0 0 var(--moss)` ×2
- `0 8px 22px rgba(0,0,0,0.3)` ×2
- `0 0 0 3px rgba(150,182,197,0.6)` ×2
- `0 0 0 3px rgba(255,122,47,0.5)` ×2
- `0 10px 30px rgba(0,0,0,0.5)` ×2
- `0 0 0 3px rgba(64,81,59,0.14)` ×2
- `0 0 0 0 rgba(64,81,59,.45)` ×2
- `0 14px 34px rgba(26,38,24,0.35)` ×1
- `0 6px 18px rgba(26,38,24,0.25)` ×1
- `0 0 0 3px rgba(96,153,102,0.25)` ×1
- `0 0 0 1px rgba(254,250,224,0.7)` ×1
- `0 0 0 2px rgba(64,81,59,0.5)` ×1
- `inset 0 0 0 2px #b4400e` ×1
- `0 8px 22px rgba(26,38,24,0.35)` ×1
- `0 8px 20px rgba(46,60,42,.28)` ×1
- `0 3px 10px rgba(0,0,0,.3)` ×1
- `0 12px 28px rgba(0,0,0,.22)` ×1
- `0 8px 20px rgba(232,100,26,.35)` ×1
- `0 1px 4px rgba(0,0,0,.12)` ×1
- `0 0 0 2px #fff inset` ×1
- `0 10px 28px rgba(0,0,0,0.45)` ×1
- `0 0 40px 18px color-mix(in srgb, var(--sun-c) 55%, transparent)` ×1
- `0 0 34px 10px rgba(173,196,206,0.28)` ×1
- `0 0 10px 4px rgba(254,250,224,0.65)` ×1
- `inset 0 0 0 2px rgba(64,81,59,0.28)` ×1
- `inset 0 0 0 2px rgba(255,160,100,0.5)` ×1
- `0 0 0 3px var(--sea)` ×1
- `0 0 0 4px rgba(150,182,197,0.55)` ×1
- `0 12px 30px rgba(26,38,24,0.3)` ×1
- `0 6px 18px rgba(26,38,24,0.18)` ×1
- `0 10px 28px rgba(20,30,20,0.25)` ×1
- `0 14px 34px rgba(10,16,24,0.4)` ×1
- `0 0 6px 2px rgba(255,251,232,0.55)` ×1
- `0 4px 16px rgba(8,18,16,0.28)` ×1
- `0 0 0 3px var(--sea), 0 14px 34px rgba(26,38,24,0.35)` ×1
- `0 8px 20px rgba(26,38,24,0.3)` ×1
- `0 0 10px 4px rgba(254,250,224,0.6)` ×1
- `0 0 12px 5px rgba(255,230,120,0.75), 0 0 2px 1px #fff` ×1
- `0 18px 40px rgba(0,0,0,0.25)` ×1
- `0 0 7px 2px #ff7a1a` ×1
- `0 12px 30px rgba(0,0,0,0.45)` ×1
- `0 8px 22px rgba(232,89,12,0.45)` ×1
- `0 1px 0 rgba(64,81,59,0.06)` ×1
- `0 0 0 8px rgba(192,57,43,0.18)` ×1
- `0 12px 30px rgba(26,38,24,0.22)` ×1
- `0 12px 30px rgba(0,0,0,0.4)` ×1
- `0 12px 28px rgba(26,38,24,0.3)` ×1
- `0 0 0 3px #e2b856` ×1
- `0 2px 4px rgba(0,0,0,.12)` ×1
- `0 1px 1px rgba(0,0,0,.12), 0 6px 14px rgba(40,34,20,.18)` ×1
- `0 2px 4px rgba(0,0,0,.2)` ×1
- `0 1px 3px rgba(0,0,0,.3)` ×1
- `0 18px 40px rgba(0,0,0,.45)` ×1
- `0 6px 16px rgba(0,0,0,0.25)` ×1
- `0 1px 2px rgba(17,17,17,0.04) !important` ×1
- `0 8px 26px rgba(17,17,17,0.10) !important` ×1
- `0 1px 2px rgba(17,17,17,0.04)` ×1
- `0 0 0 3px rgba(150,182,197,0.55)` ×1
- `0 0 0 2px rgba(79,127,149,0.55)` ×1
- `0 2px 6px rgba(0,0,0,.3)` ×1
- `0 0 0 3px rgba(255,122,47,0.4)` ×1
- `0 0 0 2px var(--ember)` ×1
- `0 0 0 5px rgba(79,127,149,0.22)` ×1
- `0 0 0 5px rgba(180,83,42,0.22)` ×1
- `inset 0 0 0 1.5px #a9c6d8` ×1
- `inset 0 0 0 1.5px #e2b09c` ×1
- `0 18px 50px rgba(0,0,0,.22), 0 2px 6px rgba(0,0,0,.08)` ×1
- `inset 0 0 0 1px #111` ×1
- `0 1px 3px rgba(0,0,0,.12)` ×1
- `inset 0 0 0 1px #ff9a4d` ×1
- `0 6px 18px rgba(0,0,0,0.25)` ×1
- `0 1px 3px rgba(0,0,0,0.14)` ×1
- `0 1px 3px rgba(0,0,0,0.25)` ×1
- `0 20px 50px rgba(0,0,0,.35)` ×1
- `0 0 10px var(--c)` ×1
- `0 0 0 4px rgba(91,184,255,0.10)` ×1
- `0 8px 24px rgba(30,40,30,0.06)` ×1
- `0 0 0 14px rgba(64,81,59,0)` ×1
- `0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.04)` ×1
- `0 12px 30px rgba(17,24,20,0.18)` ×1
- `0 4px 14px rgba(0,0,0,0.2)` ×1
- `0 10px 30px rgba(0,0,0,0.25)` ×1


## Appendix F: font-family values

`var(--display)` 45 · `inherit` 10 · `'Caveat', 'Segoe Print', 'Bradley Hand', cursive` 3 · `var(--body)` 2 · `'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Neue', cursive` 1 · `ui-monospace, 'Courier New', monospace` 1 · `var(--display, Georgia, serif)` 1
