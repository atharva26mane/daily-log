# Design rules

Every screen and every later task follows these rules. If a design needs to break one, change the rule here first (with the owner's OK), not the screen.

1. **No card inside a card.** One surface level. Grouping inside a card uses spacing or a thin divider (`.ds-divider`), never another boxed card.
2. **One main action per screen.** Only one filled primary button (`.ds-btn--primary`) visible at a time. Everything else is secondary, outline or ghost.
3. **Spacing only from the scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48 px (`--sp-1` … `--sp-12`). No random values.
4. **Normal sentence capitals** for all headings and buttons ("Good morning", not "good morning." and not "GOOD MORNING").
5. **Rounded everywhere.** Radius comes from tokens only (`--r-sm`, `--r-md`, `--r-lg`, `--r-xl`, `--r-pill`).
6. **Animation with purpose.** Every user action (tap, log, tick, open sheet, change tab, swipe) gets a short animation **and** a haptic (`DS.haptic()`). Nothing animates on its own just for decoration. Respect `prefers-reduced-motion`: fade only, no movement.
7. **No emojis in the UI.** Icons come from the icon set (`design/icons.js`, Phosphor). Faces and illustrations are custom SVG.
8. **Everything themes.** No raw hex values inside components. Only `var(--token)`.
9. **Text never cut off** with "…" on main labels. Wrap or shorten the copy instead.
10. **Tap targets** at least 44 × 44 px (`--tap`).

## How to use the kit

- Load in this order: `design/tokens.css`, `design/components.css`, `design/icons.js`, `design/components.js`.
- Set the theme and mode on `<html>`: `data-theme="forest|volcano|himalaya"` and `data-mode="light|dark|device"`. `DS.setTheme()`, `DS.setMode()` do this and save the choice (`ds_theme_v1`, `ds_mode_v1`).
- All component classes start with `ds-` so they never clash with the old app CSS while screens are moved over one at a time.
- Icons: `DS.icon('drop')` returns an inline SVG string; `DS.icon('drop', {fill: true})` for the active/selected weight. Or write `<i data-icon="drop"></i>` and call `DS.mountIcons()`.
- Haptics: `DS.haptic('tap' | 'success' | 'warn' | 'tick')`. It uses the app's own `navigator.vibrate` (which already respects the Vibration setting) and does nothing where vibration is not supported.
- Changing a value: edit the token in `tokens.css`. Never copy a value into a component.

## Checklist before a screen is "done"

- [ ] Only `var(--…)` colours; no hex, no `rgba()` with raw numbers.
- [ ] Spacing, radius, type size and shadow all come from tokens.
- [ ] One filled primary button.
- [ ] No nested cards.
- [ ] Every tappable thing is 44 × 44 px or larger, has a pressed state, a focus ring and a haptic.
- [ ] Looks right in Forest, Volcano and Himalaya, light and dark, at 390 px wide.
- [ ] With reduced motion turned on, nothing moves (fades are fine).
- [ ] No emojis, no "…" on main labels, sentence case everywhere.
