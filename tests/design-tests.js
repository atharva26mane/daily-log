// Run: node tests/design-tests.js   (needs playwright)
// Design system (task 01): tokens, rules and the component kit in design/. Does not load index.html.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const DIR = path.resolve(__dirname, '../design');
const FILE = 'file://' + path.join(DIR, 'gallery.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const THEMES = ['forest', 'volcano', 'himalaya'], MODES = ['light', 'dark'];
const ROLES = ['bg', 'surface', 'surface-2', 'text', 'text-2', 'text-3', 'accent', 'on-accent', 'accent-soft', 'line', 'good', 'warn', 'bad', 'water', 'overlay'];

// ---------- static checks on the kit files ----------
const css = fs.readFileSync(path.join(DIR, 'components.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const js = fs.readFileSync(path.join(DIR, 'components.js'), 'utf8');
const tokens = fs.readFileSync(path.join(DIR, 'tokens.css'), 'utf8');
T('components.css has no raw hex or rgb colours', !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), (css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) || []).slice(0, 5));
const spc = (css.match(/(?:padding|margin|gap)[a-z-]*:[^;}]*/g) || []).filter(d => /\d+px/.test(d) && !/var\(/.test(d));
T('components.css spacing only from the --sp scale', spc.length === 0, spc);
T('components.css has no text-overflow ellipsis', !/text-overflow\s*:\s*ellipsis/.test(css));
T('components.css has no dashed borders', !/dashed/.test(css));
T('no emoji in the kit files', !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(css + js + fs.readFileSync(path.join(DIR, 'gallery.html'), 'utf8')));
T('every theme fills every colour role, light and dark', THEMES.every(t => {
  const blk = t === 'forest' ? tokens.split('[data-theme="forest"]')[1].split('}')[0] : tokens.split('[data-theme="' + t + '"]')[1].split('}')[0];
  return ROLES.every(r => blk.includes('--l-' + r + ':') && blk.includes('--d-' + r + ':'));
}));
T('motion tokens exist (120 / 220 / 380 ms, ease-out, ease-spring)', /--dur-fast:\s*120ms/.test(tokens) && /--dur-med:\s*220ms/.test(tokens) && /--dur-slow:\s*380ms/.test(tokens) && /--ease-out:/.test(tokens) && /--ease-spring:/.test(tokens));

// contrast helpers
function lum(c) { const m = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

async function open(b, opts) {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: { width: opts.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference', colorScheme: opts.scheme || 'light' });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x)));
  await pg.addInitScript(() => { window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; }; localStorage.clear(); });
  await pg.goto(FILE); await pg.waitForTimeout(400);
  return pg;
}
const set = (pg, t, m) => pg.evaluate(([t, m]) => { DS.setTheme(t); DS.setMode(m); }, [t, m]);
const role = (pg, r) => pg.evaluate(r => { const d = document.createElement('i'); d.style.color = 'var(--' + r + ')'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }, r);

(async () => {
  const b = await chromium.launch();
  const pg = await open(b);
  T('gallery loads with no errors', pg.errs.length === 0, pg.errs);
  T('gallery loads only the kit files', await pg.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet],script[src]')].map(e => e.getAttribute('href') || e.getAttribute('src')).join() === 'tokens.css,components.css,icons.js,components.js'));
  T('390 px: no sideways scroll', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // contrast in every theme x mode
  for (const t of THEMES) for (const m of MODES) {
    await set(pg, t, m);
    const c = {}; for (const r of ['bg', 'surface', 'surface-2', 'text', 'text-2', 'text-3', 'accent', 'on-accent', 'bad', 'good', 'warn', 'water']) c[r] = await role(pg, r);
    const rs = { text: ratio(c.text, c.surface), text2: ratio(c['text-2'], c.surface), text3: ratio(c['text-3'], c.surface), onAccent: ratio(c['on-accent'], c.accent), bad: ratio(c.bad, c.surface), water: ratio(c.water, c.surface) };
    T(`${t} ${m}: contrast text 7+, secondary 4.5+, hint 3+, on-accent 4.5+, status 3+`, rs.text >= 7 && rs.text2 >= 4.5 && rs.text3 >= 3 && rs.onAccent >= 4.5 && rs.bad >= 3 && rs.water >= 3, rs);
  }
  await set(pg, 'forest', 'light'); const lightBg = await role(pg, 'bg');
  await set(pg, 'forest', 'dark'); const darkBg = await role(pg, 'bg');
  await set(pg, 'volcano', 'light'); const volBg = await role(pg, 'bg');
  T('mode and theme change the colours', lightBg !== darkBg && lightBg !== volBg, [lightBg, darkBg, volBg]);

  // one token changes every component that uses it
  await set(pg, 'forest', 'light');
  await pg.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  const before = await pg.evaluate(() => [getComputedStyle(document.querySelector('.ds-btn--primary')).backgroundColor, getComputedStyle(document.querySelector('.ds-fab')).backgroundColor, getComputedStyle(document.querySelector('.ds-switch input:checked + .ds-switch-track')).backgroundColor]);
  const after = await pg.evaluate(() => { document.documentElement.style.setProperty('--l-accent', '#ff0000'); const r = [getComputedStyle(document.querySelector('.ds-btn--primary')).backgroundColor, getComputedStyle(document.querySelector('.ds-fab')).backgroundColor, getComputedStyle(document.querySelector('.ds-switch input:checked + .ds-switch-track')).backgroundColor]; document.documentElement.style.removeProperty('--l-accent'); return r; });
  await pg.evaluate(() => document.querySelectorAll('style').forEach((s, i, a) => { if (i === a.length - 1) s.remove(); }));
  T('changing --accent changes primary button, FAB and switch', after.every(x => x === 'rgb(255, 0, 0)') && before.every(x => x !== 'rgb(255, 0, 0)'), { before, after });

  // tap targets
  const small = await pg.evaluate(() => [...document.querySelectorAll('.ds-btn, .ds-icon-btn, .ds-fab, .ds-tab, .ds-tile, .ds-set-row, .ds-row-card, .ds-stepper button, .ds-switch, .ds-day, .ds-alert-close, .ds-toast-act')]
    .filter(e => e.offsetParent && !e.classList.contains('is-pressed')).map(e => { const r = e.getBoundingClientRect(); return { c: e.className, w: r.width, h: r.height }; }).filter(r => r.w < 44 || r.h < 44));
  T('every tappable kit part is at least 44 x 44 px', small.length === 0, small.slice(0, 5));
  const chipTap = await pg.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.ds-chip'), '::before').height));
  T('chips reach a 44 px tap area', chipTap >= 44, chipTap);

  // headings and buttons use sentence case
  const caps = await pg.evaluate(() => [...document.querySelectorAll('.ds-btn, .ds-h2, .ds-h3, .ds-title, .ds-group-title, .ds-row-title, .ds-tab')].map(e => e.textContent.trim()).filter(t => t && /^[a-z]/.test(t) && !/^ml$|^\+/.test(t)));
  T('headings and buttons start with a capital', caps.length === 0, caps);

  // icons
  T('icons are inline SVG using currentColor', await pg.evaluate(() => { const s = document.querySelector('.ds-btn svg.ds-icon'); return !!s && s.getAttribute('fill') === 'currentColor' && Object.keys(DS_ICONS).length > 40; }));

  // interactions: haptics, stepper, slider, segmented, tabs
  await pg.evaluate(() => { window.__vib = []; });
  await pg.click('.ds-stepper button[data-step="1"]');
  T('stepper steps by 50 and ticks', await pg.evaluate(() => document.querySelector('.ds-stepper').dataset.value === '300' && window.__vib.includes(4)));
  await pg.evaluate(() => { window.__vib = []; const i = document.querySelector('.ds-slider input'); i.value = 3000; i.dispatchEvent(new Event('input', { bubbles: true })); i.value = 3250; i.dispatchEvent(new Event('input', { bubbles: true })); });
  T('slider ticks once per step and shows the value', await pg.evaluate(() => window.__vib.filter(x => x === 4).length === 2 && document.querySelector('.ds-slider output').textContent === '3,250 ml'));
  await pg.click('#sw-theme button[value="himalaya"]');
  T('segmented control changes theme and moves its thumb', await pg.evaluate(() => document.documentElement.dataset.theme === 'himalaya' && document.getElementById('sw-theme').style.getPropertyValue('--i') === '2'));
  await pg.click('#layout .ds-tab[data-tab="history"]');
  T('tab bar: tapping a tab makes it current and fills its icon', await pg.evaluate(() => { const t = document.querySelector('#layout .ds-tab[data-tab="history"]'); const ref = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ref.innerHTML = DS_ICONS.history[1]; return t.getAttribute('aria-current') === 'page' && t.querySelector('svg').innerHTML === ref.innerHTML; }));
  T('gallery tab bars match the app: Home, Water, +, History, Settings', await pg.evaluate(() => [...document.querySelectorAll('.ds-tabbar-in')].every(b => [...b.children].map(t => t.dataset.tab).join() === 'home,water,add,history,settings')));
  await pg.evaluate(() => { window.__vib = []; }); await pg.click('#buttons .ds-btn--secondary');
  T('a button tap gives a tap haptic', await pg.evaluate(() => window.__vib.includes(8)));

  // sheet: open, Escape closes, drag closes
  await pg.click('[data-sheet-open="add-sheet"]'); await pg.waitForTimeout(450);
  T('+ sheet opens', await pg.evaluate(() => { const s = document.getElementById('add-sheet'); return !s.hidden && s.classList.contains('is-open'); }));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
  T('Escape closes the sheet', await pg.evaluate(() => document.getElementById('add-sheet').hidden));
  await pg.click('[data-sheet-open="add-sheet"]'); await pg.waitForTimeout(450);
  const g = await pg.evaluate(() => { const r = document.querySelector('#add-sheet .ds-sheet-grab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.move(g.x, g.y); await pg.mouse.down(); await pg.mouse.move(g.x, g.y + 150, { steps: 6 }); await pg.mouse.move(g.x, g.y + 320, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(550);
  T('dragging the handle down closes the sheet', await pg.evaluate(() => document.getElementById('add-sheet').hidden));

  // toast sits above the tab bar
  await pg.click('#toast-demo'); await pg.waitForTimeout(300);
  const tb = await pg.evaluate(() => { const t = document.querySelector('body > .ds-toasts .ds-toast').getBoundingClientRect(); return innerHeight - t.bottom; });
  T('toast sits above where the tab bar is', tb >= 64 + 12, tb);

  // swipe left deletes with undo; swipe right edits
  await pg.evaluate(() => document.getElementById('swipe').scrollIntoView());
  const row = async i => pg.evaluate(i => { const r = document.querySelectorAll('#swipe-demo .ds-swipe-front')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  let p = await row(0); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + 60, p.y, { steps: 4 }); await pg.mouse.move(p.x + 170, p.y, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(300);
  T('swipe right edits', await pg.evaluate(() => /Edit Water/.test(document.body.textContent)));
  await pg.evaluate(() => { window.__vib = []; });
  p = await row(1); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x - 60, p.y, { steps: 4 }); await pg.mouse.move(p.x - 170, p.y, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(900);
  T('swipe left deletes with a warn haptic and an undo toast', await pg.evaluate(() => document.querySelectorAll('#swipe-demo .ds-swipe').length === 2 && JSON.stringify(window.__vib).includes('[30,60,30]') && /Breakfast deleted/.test(document.querySelector('.ds-toasts').textContent)));
  await pg.click('.ds-toast-act'); await pg.waitForTimeout(400);
  T('undo puts the row back in place', await pg.evaluate(() => [...document.querySelectorAll('#swipe-demo .ds-row-title')].map(e => e.textContent).join('|') === 'Water 250 ml|Idli 3 with sambar|Vitamin D'));
  T('no errors after interactions', pg.errs.length === 0, pg.errs);
  await pg.context().close();

  // device mode follows the phone
  for (const sch of ['light', 'dark']) {
    const q = await open(b, { scheme: sch }); await set(q, 'forest', 'device');
    T(`device mode follows a ${sch} phone`, (await role(q, 'bg')) === (sch === 'dark' ? darkBg : lightBg));
    await q.context().close();
  }

  // reduced motion: nothing moves
  const r = await open(b, { reduce: true });
  T('reduced motion: --motion is 0 and press does not scale', await r.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion').trim() === '0' && getComputedStyle(document.documentElement).getPropertyValue('--press-scale').trim() === '1'));
  await r.click('[data-sheet-open="add-sheet"]'); await r.waitForTimeout(450);
  T('reduced motion: the sheet fades in without sliding', await r.evaluate(() => { const s = document.querySelector('#add-sheet .ds-sheet'); return getComputedStyle(s).transform === 'none' || getComputedStyle(s).transform === 'matrix(1, 0, 0, 1, 0, 0)'; }));
  await r.context().close();

  // wide screen does not break
  const w = await open(b, { w: 1280 });
  T('1280 px: no sideways scroll and the page stays centred', await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.g-wrap').getBoundingClientRect().width <= 760));
  await w.context().close();

  await b.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
  process.exit(bad ? 1 : 0);
})();
