// Run: node tests/home-tabs-tests.js   (needs playwright)
// Home redesign, phase 1: the bottom tab bar. Each tab must open what the old button opens, nothing else changes.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const DAY = '2026-12-11', OLD = '2026-12-09';
let seq = 0; const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const DATA = { [DAY]: [ent('water', 'water 250ml', '07:10'), ent('food', 'poha', '08:15')], [OLD]: [ent('water', 'water 1500ml', '12:00'), ent('notes', 'old note', '15:00')] };
const SET = { onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true } };

async function open(b, theme, opts) {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: { width: opts.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference', permissions: ['clipboard-read', 'clipboard-write'] });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(new Date(2026, 11, 11, 10, 18));
  await pg.addInitScript(([d, s, th]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', th); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11'); }, [DATA, SET, theme]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1600);
  return pg;
}
const tap = (pg, name) => pg.evaluate(n => document.querySelector('#tabbar .tab[data-tab="' + n + '"]').click(), name);
const on = pg => pg.evaluate(() => (document.querySelector('#tabbar .tab.on') || {}).dataset ? document.querySelector('#tabbar .tab.on').dataset.tab : '');
const openSheets = pg => pg.evaluate(() => Array.from(document.querySelectorAll('.overlay.open')).map(e => e.id));
const closeAll = pg => pg.evaluate(() => document.querySelectorAll('.overlay.open').forEach(o => o.classList.remove('open')));
const active = pg => pg.evaluate(() => Array.from(document.querySelectorAll('.screen.active')).map(e => e.id).join(','));

(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) {
    const pg = await open(b, th);
    const g = await pg.evaluate(() => {
      const bar = document.getElementById('tabbar'), r = bar.querySelector('.tabbar-in').getBoundingClientRect();
      const tabs = Array.from(bar.querySelectorAll('.tab')).map(t => { const q = t.getBoundingClientRect(); return { n: t.dataset.tab, w: q.width, h: q.height, label: t.getAttribute('aria-label') || t.textContent.trim() }; });
      const mid = bar.querySelector('.tab[data-tab="home"]').getBoundingClientRect();
      const hit = document.elementFromPoint(mid.left + mid.width / 2, mid.top + mid.height / 2);
      return { tabs, bottom: innerHeight - r.bottom, top: r.top, hit: !!(hit && hit.closest('#tabbar')), hscroll: document.documentElement.scrollWidth > innerWidth };
    });
    T(th + ': 5 tabs show at the bottom (Home, Water, Add, History, Settings)', g.tabs.map(t => t.n).join() === 'home,water,add,history,settings' && g.hit && g.bottom >= 0 && g.bottom < 30, g);
    T(th + ': every tab is at least 44 px to tap', g.tabs.every(t => t.w >= 44 && t.h >= 44), g.tabs);
    T(th + ': no sideways scroll', !g.hscroll);
    T(th + ': Home is the lit tab when the app opens', await on(pg) === 'home');

    await tap(pg, 'water'); await pg.waitForTimeout(700);
    const w = await pg.evaluate(() => { const r = document.getElementById('tank').getBoundingClientRect(); return { top: r.top, y: scrollY, water: document.body.classList.contains('hx-water') }; });
    T(th + ': Water shows the water card at the top and lights Water', w.water && w.top > -5 && w.top < 260 && await on(pg) === 'water', w);

    await pg.evaluate(() => window.scrollTo(0, 400));
    await tap(pg, 'home'); await pg.waitForTimeout(700);
    T(th + ': Home goes back to the top of Home', await pg.evaluate(() => scrollY) < 5 && await on(pg) === 'home' && await pg.evaluate(() => document.body.classList.contains('hx-home')));

    await tap(pg, 'add'); await pg.waitForTimeout(500);
    T(th + ': + opens the quick sheet with Ask AI on top', (await openSheets(pg)).includes('qa-modal') && await pg.evaluate(() => !!document.querySelector('#qa-modal .qa-ai .ai-mark')), await openSheets(pg));
    const qcats = await pg.evaluate(() => document.querySelectorAll('#qa-cats .qa-cat').length);
    T(th + ': the quick sheet lists the categories', qcats >= 3, qcats);
    await pg.evaluate(() => document.querySelector('#qa-modal [data-qa="entry"]').click()); await pg.waitForTimeout(500);
    T(th + ': Entry in the quick sheet opens the Add entry sheet', (await openSheets(pg)).includes('entry-modal') && !(await openSheets(pg)).includes('qa-modal'), await openSheets(pg));
    const cover = await pg.evaluate(() => { const r = document.querySelector('#tabbar .tab[data-tab="home"]').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e && e.closest('#tabbar')); });
    T(th + ': an open sheet covers the tab bar', cover);
    await closeAll(pg); await pg.waitForTimeout(300);

    await tap(pg, 'history'); await pg.waitForTimeout(500);
    T(th + ': History opens the History screen and lights History', /history-screen/.test(await active(pg)) && await on(pg) === 'history', await active(pg));
    await tap(pg, 'home'); await pg.waitForTimeout(600);
    T(th + ': Home from History goes back to today', /main-screen/.test(await active(pg)) && await on(pg) === 'home', await active(pg));

    await tap(pg, 'settings'); await pg.waitForTimeout(500);
    const sp = await pg.evaluate(() => { const m = document.getElementById('settings-modal'), r = m.getBoundingClientRect(), bar = document.querySelector('#tabbar .tabbar-in').getBoundingClientRect(); const e = document.elementFromPoint(bar.left + bar.width / 2, bar.top + bar.height / 2); return { open: m.classList.contains('open'), page: document.body.classList.contains('set-page'), barShows: !!(e && e.closest('#tabbar')), above: r.bottom <= bar.top + 2, tiles: document.querySelectorAll('#set-quick .sq-tile').length }; });
    T(th + ': Settings tab opens Settings as a full page with the tab bar still showing', sp.open && sp.page && sp.barShows && sp.above && sp.tiles === 6, sp);
    T(th + ': Settings is the lit tab', await on(pg) === 'settings');
    await pg.evaluate(() => document.querySelector('#set-quick .sq-tile[data-go="open-lb-btn"]').click()); await pg.waitForTimeout(500);
    T(th + ': Friends in Settings opens the Leaderboard over the page', (await openSheets(pg)).includes('lb-modal') && (await openSheets(pg)).includes('settings-modal'), await openSheets(pg));
    await pg.evaluate(() => { const o = document.querySelector('#lb-modal'); o.classList.remove('open'); }); await pg.waitForTimeout(200);
    await tap(pg, 'home'); await pg.waitForTimeout(500);
    T(th + ': Home tab closes the Settings page', !(await openSheets(pg)).includes('settings-modal') && await on(pg) === 'home' && !(await pg.evaluate(() => document.body.classList.contains('set-page'))), await openSheets(pg));
    await closeAll(pg); await pg.waitForTimeout(200);

    // Copy buttons now sit under Talk to AI and Add, and still copy
    const c = await pg.evaluate(() => { const a = document.querySelector('#main-screen .actions'), t = document.getElementById('today-bottom-bar'); return { after: a.nextElementSibling && (a.nextElementSibling.id === 'past-bottom-bar' || a.nextElementSibling.id === 'today-bottom-bar') && a.parentNode.contains(t), pos: getComputedStyle(t).position }; });
    T(th + ': Copy today and Last 3 days sit under Talk to AI and Add', c.after && c.pos === 'relative', c);
    await pg.evaluate(() => { const b = document.getElementById('copy-today-btn'); b.scrollIntoView({ block: 'center' }); b.click(); }); await pg.waitForTimeout(400);
    const toast = await pg.evaluate(() => { const t = document.getElementById('toast'), r = t.getBoundingClientRect(), bar = document.querySelector('#tabbar .tabbar-in').getBoundingClientRect(); return { text: t.textContent, above: r.bottom <= bar.top + 1 }; });
    T(th + ': Copy today still copies, and its message shows above the tab bar', /Copied today/.test(toast.text) && toast.above, toast);

    // The end of Home is not hidden under the tab bar
    await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await pg.waitForTimeout(400);
    const end = await pg.evaluate(() => { const bar = document.querySelector('#tabbar .tabbar-in').getBoundingClientRect(); const s = document.getElementById('shore') || document.querySelector('#main-screen'); const kids = Array.from(document.querySelectorAll('#main-screen .ground .container > *')).filter(e => e.offsetHeight); const last = kids[kids.length - 1]; return { lastBottom: last ? last.getBoundingClientRect().bottom : 0, barTop: bar.top }; });
    T(th + ': the last thing on Home can scroll clear of the tab bar', end.lastBottom <= end.barTop + 2, end);
    T(th + ': no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Past day: open an old day from History, then Home brings back today
  {
    const pg = await open(b, 'forest');
    await tap(pg, 'history'); await pg.waitForTimeout(400);
    const opened = await pg.evaluate(d => { const it = document.querySelector('#history-list .history-item[data-date="' + d + '"]'); if (!it) return false; it.click(); return true; }, OLD);
    await pg.waitForTimeout(500);
    const p = await pg.evaluate(() => ({ past: document.getElementById('past-bottom-bar').style.display, scr: Array.from(document.querySelectorAll('.screen.active')).map(e => e.id).join() }));
    T('past day: opening an old day from History shows that day with Copy this day', opened && p.past === 'block' && /main-screen/.test(p.scr), p);
    T('past day: Home tab is lit, not History', await on(pg) === 'home');
    await tap(pg, 'home'); await pg.waitForTimeout(500);
    const back = await pg.evaluate(() => ({ past: document.getElementById('past-bottom-bar').style.display, today: document.getElementById('today-bottom-bar').style.display }));
    T('past day: Home tab goes back to today', back.past === 'none' && back.today === 'block', back);
    T('past day: no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Small phone and reduced motion
  {
    const pg = await open(b, 'forest', { w: 320, reduce: true });
    const g = await pg.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, tabs: Array.from(document.querySelectorAll('#tabbar .tab')).every(t => t.getBoundingClientRect().width >= 44) }));
    T('320 px wide: no sideways scroll, tabs still 44 px', !g.hs && g.tabs, g);
    await tap(pg, 'water'); await pg.waitForTimeout(150);
    T('reduced motion: Water shows the water card straight away', await pg.evaluate(() => { const r = document.getElementById('tank').getBoundingClientRect(); return r.top > -5 && r.top < 260; }));
    await pg.context().close();
  }

  // Keyboard: the bar steps aside while typing in History search
  {
    const pg = await open(b, 'forest');
    await tap(pg, 'history'); await pg.waitForTimeout(300);
    await pg.focus('#p5-q');
    T('typing in History search hides the tab bar', await pg.evaluate(() => getComputedStyle(document.getElementById('tabbar')).display === 'none'));
    await pg.evaluate(() => document.activeElement.blur());
    T('it comes back after typing', await pg.evaluate(() => getComputedStyle(document.getElementById('tabbar')).display !== 'none'));
    await pg.context().close();
  }

  await b.close();
  console.log(bad ? bad + ' FAILED' : 'All home tab tests passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
