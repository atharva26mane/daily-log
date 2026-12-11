// Run: node scripts/home-tour.js [outDir]   (needs playwright)
// Home redesign safety check. Opens Home with sample data at a fixed time, then:
//  1. takes a picture of Home in every theme,
//  2. finds every control on Home that can be tapped,
//  3. taps each one on a fresh page and writes down what it opened (sheet, screen) with a picture,
//  4. writes everything to tour/controls.json and tour/report.md.
// Before the redesign this is the "working today" list. After each phase, scripts/home-tour-compare.js
// checks that every control from the list can still be reached and opens the same thing.
// Nothing is sent anywhere: the page runs from the file, the sign-in gate is hidden, the AI is not called.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../tour'));
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
const WHEN = new Date(2026, 11, 11, 10, 18, 0); // Fri 11 Dec 2026, 10:18
const DAY = '2026-12-11';
let seq = 0;
const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const DATA = {
  [DAY]: [ent('water', 'water 250ml', '07:10'), ent('water', 'water 300ml', '08:40'), ent('food', 'poha and tea', '08:15'), ent('notes', 'morning walk 20 min', '07:30')],
  '2026-12-10': [ent('water', 'water 500ml', '09:00'), ent('water', 'water 750ml', '13:00'), ent('notes', 'gym', '18:00')],
  '2026-12-09': [ent('water', 'water 1500ml', '12:00')]
};
const todo = (id, text, time, extra) => Object.assign({ id, text, when: 'today', due: DAY, time, done: false, doneAt: null, created: 1 }, extra || {});
const SETTINGS = {
  onboarded: 'done', waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
  todos: [todo('t1', 'call the bank', '11:00'), todo('t2', 'gym bag ready', '17:00'), todo('t3', 'pay electricity bill', '09:00')]
};

async function open(b, theme) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const pg = await ctx.newPage(); pg.errs = [];
  pg.on('pageerror', x => pg.errs.push(String(x)));
  pg.on('dialog', d => { pg.dialogs = (pg.dialogs || []).concat(d.message()); d.dismiss(); });
  await pg.clock.setFixedTime(WHEN);
  await pg.addInitScript(([d, s, th, day]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d));
    localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
    localStorage.setItem('daily_log_theme_v1', th);
    localStorage.setItem('dl_wp2_ci_skip', day);
    window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }) });
  }, [DATA, SETTINGS, theme, DAY]);
  await pg.goto(FILE);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForTimeout(1800);
  return pg;
}

// Everything on Home a person can tap: buttons, links, inputs, and anything with a pointer cursor or a tabindex.
const FIND = () => {
  const root = document.getElementById('main-screen');
  const isVis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && r.width > 2 && r.height > 2; };
  const sel = e => {
    if (e.id) return '#' + CSS.escape(e.id);
    const parts = []; let n = e;
    while (n && n !== document.body && !n.id) { const p = n.parentElement; const i = Array.from(p.children).filter(c => c.tagName === n.tagName).indexOf(n) + 1; parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')'); n = p; }
    if (n && n.id) parts.unshift('#' + CSS.escape(n.id));
    return parts.join(' > ');
  };
  const all = Array.from(root.querySelectorAll('button, a[href], input, select, textarea, [role=button], [tabindex], [onclick], *'));
  const hits = all.filter(e => {
    if (!isVis(e)) return false;
    const t = e.tagName;
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(t) || e.getAttribute('role') === 'button' || e.hasAttribute('tabindex') || e.hasAttribute('onclick')) return true;
    // pointer cursor only counts where the parent does not already have it (so one card counts once)
    return getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer');
  });
  const seen = new Set();
  return hits.map(e => ({ sel: sel(e), id: e.id || '', tag: e.tagName.toLowerCase(), label: (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 60) }))
    .filter(x => !seen.has(x.sel) && seen.add(x.sel));
};

// What is showing right now: open sheets, which screen, the Home scroll position, any toast.
const STATE = () => {
  const vis = e => { if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const overlays = Array.from(document.querySelectorAll('.overlay.open, [role=dialog][open], dialog[open]')).map(e => e.id || e.className).sort();
  const screens = Array.from(document.querySelectorAll('[id$="-screen"]')).filter(vis).map(e => e.id).sort();
  const extra = Array.from(document.querySelectorAll('body > *')).filter(e => e.id && !/screen|auth-gate/.test(e.id) && !e.classList.contains('overlay') && vis(e) && getComputedStyle(e).position === 'fixed').map(e => e.id).sort();
  const toast = Array.from(document.querySelectorAll('[class*=toast], #toast')).filter(vis).map(e => e.textContent.trim().slice(0, 80)).filter(Boolean);
  // ids inside Home that are showing (to see what a menu button reveals in place)
  const shown = Array.from(document.querySelectorAll('#main-screen [id]')).filter(vis).map(e => e.id).sort();
  return { overlays, screens, fixed: extra, toast, shown, hash: location.hash };
};

(async () => {
  const b = await chromium.launch();
  const report = { when: WHEN.toString(), themes: {}, controls: [], loadErrors: [] };

  // 1. Home in every theme: the top of the page and the whole page
  for (const th of THEMES) {
    const pg = await open(b, th);
    await pg.screenshot({ path: path.join(OUT, 'shots', 'home-' + th + '-top.jpg'), type: 'jpeg', quality: 80 });
    await pg.screenshot({ path: path.join(OUT, 'shots', 'home-' + th + '-full.jpg'), type: 'jpeg', quality: 70, fullPage: true });
    report.themes[th] = { errors: pg.errs.slice(), height: await pg.evaluate(() => document.documentElement.scrollHeight) };
    report.loadErrors.push(...pg.errs.map(e => th + ': ' + e));
    await pg.context().close();
  }

  // 2. Every control on Home (and, once it exists, on the Water tab, which is the same page in another view)
  const MODES = ['home', 'water'];
  const controls = [];
  let pg;
  for (const md of MODES) {
    pg = await open(b, 'forest');
    const hasModes = await pg.evaluate(() => !!(window.__tabs && window.__tabs.go && window.__hx));
    if (md === 'water' && !hasModes) { await pg.context().close(); continue; }
    if (hasModes) { await pg.evaluate(m => window.__tabs.go(m), md); await pg.waitForTimeout(600); }
    if (hasModes) {
      await pg.screenshot({ path: path.join(OUT, 'shots', 'view-' + md + '-top.jpg'), type: 'jpeg', quality: 80 });
      await pg.screenshot({ path: path.join(OUT, 'shots', 'view-' + md + '-full.jpg'), type: 'jpeg', quality: 70, fullPage: true });
      // What makes the page as tall as it is: the tallest things near the bottom, so empty space can be traced
      const lay = await pg.evaluate(() => {
        const H = document.documentElement.scrollHeight, out = [];
        document.querySelectorAll('body *').forEach(e => {
          const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
          if (cs.display === 'none' || r.height < 40) return;
          const bot = r.bottom + scrollY;
          if (bot > H - 400) out.push({ el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : ''), top: Math.round(r.top + scrollY), h: Math.round(r.height), minH: cs.minHeight, pb: cs.paddingBottom, mb: cs.marginBottom });
        });
        return { scrollHeight: H, inner: innerHeight, near: out.slice(-40) };
      });
      fs.writeFileSync(path.join(OUT, 'layout-' + md + '.json'), JSON.stringify(lay, null, 1));
    }
    const found = await pg.evaluate(FIND);
    found.forEach(c => { if (!controls.some(x => x.sel === c.sel)) controls.push(Object.assign(c, { mode: hasModes ? md : '' })); });
    await pg.context().close();
  }
  console.log('controls found: ' + controls.length);

  // 3. Tap each one on a fresh page and see what it opens
  let i = 0;
  for (const c of controls) {
    i++;
    pg = await open(b, 'forest');
    if (c.mode) { await pg.evaluate(m => window.__tabs.go(m), c.mode); await pg.waitForTimeout(400); }
    const before = await pg.evaluate(STATE);
    let ok = true, err = '';
    try {
      const found = await pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; }, c.sel);
      if (!found) { ok = false; err = 'not found on a fresh page'; }
    } catch (e) { ok = false; err = String(e).slice(0, 200); }
    await pg.waitForTimeout(700);
    const after = await pg.evaluate(STATE);
    const shot = 'tap-' + String(i).padStart(2, '0') + '-' + (c.mode ? c.mode + '-' : '') + (c.id || c.tag).replace(/[^a-z0-9-]/gi, '_') + '.jpg';
    await pg.screenshot({ path: path.join(OUT, 'shots', shot), type: 'jpeg', quality: 70 });
    const opened = {
      overlays: after.overlays.filter(x => !before.overlays.includes(x)),
      screens: after.screens.filter(x => !before.screens.includes(x)),
      fixed: after.fixed.filter(x => !before.fixed.includes(x) && x !== 'scroll-water'),
      revealed: after.shown.filter(x => !before.shown.includes(x)),
      hidden: before.shown.filter(x => !after.shown.includes(x)),
      toast: after.toast, hash: after.hash !== before.hash ? after.hash : ''
    };
    report.controls.push(Object.assign({}, c, { ok, err, opened, dialogs: pg.dialogs || [], errors: pg.errs.slice(), shot }));
    await pg.context().close();
  }
  await b.close();

  fs.writeFileSync(path.join(OUT, 'controls.json'), JSON.stringify(report, null, 1));
  const md = ['# Home safety check', '', 'Time on the page: ' + report.when, '', '## Errors when Home loads', '', report.loadErrors.length ? report.loadErrors.map(e => '- ' + e).join('\n') : 'None.', '',
    '## Every control on Home and what it opens', '', '| # | Control | Label | Opens | Problems |', '|---|---|---|---|---|'];
  report.controls.forEach((c, k) => {
    const o = c.opened; const what = [].concat(o.overlays, o.screens, o.fixed, o.revealed.length ? ['shows ' + o.revealed.join(' ')] : [], o.toast.map(t => 'toast: ' + t), o.hash ? ['hash ' + o.hash] : [], c.dialogs.map(d => 'dialog: ' + d)).join(', ') || '(nothing new showed)';
    md.push('| ' + (k + 1) + ' | `' + c.sel + '` | ' + c.label.replace(/\|/g, '/') + ' | ' + what.replace(/\|/g, '/') + ' | ' + ([c.err].concat(c.errors).filter(Boolean).join('; ').replace(/\|/g, '/').slice(0, 160) || '') + ' |');
  });
  fs.writeFileSync(path.join(OUT, 'report.md'), md.join('\n') + '\n');
  console.log(md.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
