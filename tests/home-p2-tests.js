// Run: node tests/home-p2-tests.js   (needs playwright)
// Phase 2, Home restyle: Home is built from the design kit and shows only what is next or urgent, in this order:
// scene card, week strip, morning line, next up, check-in, today's to-dos, friends. What left Home is still reachable.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const DAY = '2026-12-11';
let seq = 0; const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const DATA = { [DAY]: [ent('water', 'water 250ml', '07:10'), ent('food', 'poha', '08:15')], '2026-12-09': [ent('water', 'water 2600ml', '12:00')] };
const todo = (id, text, time, due) => ({ id, text, when: 'today', due: due || DAY, time, done: false, doneAt: null, created: 1 });
const TODOS = [todo('t1', 'call the bank', '11:00'), todo('t2', 'gym bag ready', '17:00'), todo('t3', 'pay electricity bill', '09:00'), todo('t4', 'buy socks', '')];
const SET = o => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: TODOS }, o || {});

async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(o.when || new Date(2026, 11, 11, 10, 18));
  await pg.addInitScript(([d, s, th, mode, ls]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', th);
    if (mode) localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode }));
    Object.keys(ls).forEach(k => localStorage.setItem(k, ls[k]));
  }, [o.data || DATA, o.set || SET(), o.theme || 'forest', o.mode || '', Object.assign({ dl_wp2_ci_skip: DAY, daily_log_tip_pour: '1' }, o.ls || {})]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1800);
  return pg;
}
const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
const water = pg => pg.evaluate(k => (JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[k] || []).filter(e => e.cat === 'water').reduce((a, e) => a + (+(String(e.text).match(/(\d+)\s*ml/) || [0, 0])[1]), 0), DAY);
const todos = pg => pg.evaluate(() => (JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []).map(t => t.id));
const tab = (pg, n) => pg.evaluate(x => document.querySelector('#tabbar [data-tab="' + x + '"]').click(), n);

(async () => {
  const b = await chromium.launch();

  // Order and contents of Home
  {
    const pg = await open(b);
    const o = await pg.evaluate(() => {
      const shown = e => { if (!e) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0; };
      const ids = ['.hx-hero', '.hx-week-card', '#hx-next', '#hx-todos', '#hx-friends'].map(s => document.querySelector(s));
      const tops = ids.map(e => e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1);
      const gone = ['#morning', '#main-screen .actions', '#cards-container', '#todo-strip', '#plan-strip', '#sn-strip', '#fr-strip', '#today-bottom-bar', '#todo-today', '#wk-card'].filter(s => shown(document.querySelector(s)));
      const prim = [...document.querySelectorAll('#main-screen .ds-btn--primary, #main-screen .btn-primary')].filter(shown).length;
      const text = document.getElementById('main-screen').innerText;
      const ell = [...document.querySelectorAll('#hx *, #hx-friends *, #tabbar *')].filter(e => shown(e) && getComputedStyle(e).textOverflow === 'ellipsis').length;
      return { tops, all: ids.every(shown), gone, prim, chips: /Add to another category/.test(text), fresh: /A fresh day/.test(text), talk: /Talk to AI/.test(text), ell };
    });
    T('Home shows scene card, week, next up, to-dos and friends, in that order', o.all && o.tops.every((t, i) => i === 0 || t > o.tops[i - 1]), o);
    T('the morning card, Talk to AI / Add, entry cards, chips, strips and copy buttons are off Home', !o.gone.length && !o.chips && !o.fresh && !o.talk, o);
    T('Home has exactly one filled button', o.prim === 1, o.prim);
    T('no label on Home or the tab bar is cut off with an ellipsis', o.ell === 0, o.ell);
    const k = await pg.evaluate(() => ({ tick: document.querySelectorAll('#hx-todos .ds-swipe .ds-tick').length, week: document.querySelectorAll('#hx-week .ds-day').length, today: (document.querySelector('#hx-week .ds-day.is-today') || {}).getAttribute && document.querySelector('#hx-week .ds-day.is-today').getAttribute('aria-pressed'), next: !!document.querySelector('#hx-next.ds-card'), fr: document.getElementById('hx-friends').classList.contains('ds-card') }));
    T('Home is built from kit parts (week strip of 7 with today picked, swipe rows with ticks, cards)', k.week === 7 && k.today === 'true' && k.tick === 4 && k.next && k.fr, k);
    T('no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Next up never says All set while a sip or a to-do is due
  {
    const pg = await open(b, { set: SET({ wp2: { on: false }, todos: [todo('a', 'call the bank', '15:00')] }), data: { [DAY]: [] }, when: new Date(2026, 11, 11, 8, 5) });
    const n = await pg.evaluate(() => ({ what: document.querySelector('#hx-next .hx-what').textContent, sub: document.querySelector('#hx-next .ds-row-sub').textContent, btn: (document.querySelector('#hx-next .ds-btn--primary') || {}).textContent }));
    T('no water plan and nothing drunk yet: next up is the first glass, with Drank it', /^Drink \d+ ml$/.test(n.what) && /first glass/i.test(n.sub) && /Drank it/.test(n.btn), n);
    const before = await water(pg); await pg.evaluate(() => document.querySelector('#hx-next [data-hx="log"]').click()); await pg.waitForTimeout(600);
    T('Drank it logs that water', await water(pg) > before);
    const n2 = await pg.evaluate(() => document.querySelector('#hx-next .hx-what').textContent);
    T('after the glass, next up moves to the to-do (not All set)', n2 === 'call the bank', n2);
    await pg.context().close();
  }
  {
    const pg = await open(b, { set: SET({ wp2: { on: false }, todos: [] }), data: { [DAY]: [ent('water', 'water 500ml', '08:00')] }, when: new Date(2026, 11, 11, 15, 0) });
    const n = await pg.evaluate(() => document.querySelector('#hx-next .hx-what').textContent);
    T('nothing planned but today\'s goal not met: next up is a glass of water, not All set', /^Drink \d+ ml$/.test(n), n);
    await pg.context().close();
  }

  // Copy buttons: hidden unless Settings > Data > Show copy buttons is on (same key as before)
  {
    const pg = await open(b);
    T('copy buttons are hidden by default', !(await vis(pg, '#copy-today-btn')));
    const grp = await pg.evaluate(() => { const sw = document.getElementById('set-copy-sw'), g = sw.closest('.set-group'); return { label: g.querySelector('.set-label').textContent, name: sw.closest('.set-row').querySelector('.set-name').textContent, on: sw.checked }; });
    T('the switch is in Settings > Data, named "Show copy buttons", off', grp.label === 'Data' && grp.name === 'Show copy buttons' && !grp.on, grp);
    await pg.evaluate(() => { const sw = document.getElementById('set-copy-sw'); sw.checked = true; sw.dispatchEvent(new Event('change')); });
    T('turning it on shows Copy today and Last 3 days on Home', await vis(pg, '#copy-today-btn') && await vis(pg, '#copy-3days-btn'));
    T('it is saved in daily_log_copybtn_v1', await pg.evaluate(() => localStorage.getItem('daily_log_copybtn_v1')) === 'on');
    await pg.context().close();
  }

  // Week strip opens a day in History
  {
    const pg = await open(b);
    await pg.evaluate(() => document.querySelector('#hx-week .ds-day[data-key="2026-12-09"]').click()); await pg.waitForTimeout(500);
    const h = await pg.evaluate(() => ({ hist: document.getElementById('history-screen').classList.contains('active'), day: (document.getElementById('p5-day') || {}).textContent || '', lit: (document.querySelector('#tabbar .tab.on') || {}).dataset.tab }));
    T('tapping Wed 9 opens History on that day', h.hist && /9 Dec|Dec 9|9/.test(h.day) && /2600 ml/.test(h.day) && h.lit === 'history', h);
    await pg.context().close();
  }

  // Swipe rows: delete with undo, edit opens the to-do sheet (keyboard path of the same kit swipe)
  {
    const pg = await open(b);
    await pg.evaluate(() => { const f = document.querySelector('#hx-todos .ds-swipe[data-id="t4"] .ds-swipe-front'); f.focus(); f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); });
    await pg.waitForTimeout(900);
    const d = await pg.evaluate(() => ({ toast: [...document.querySelectorAll('.ds-toast')].map(t => t.textContent).join('|'), row: !!document.querySelector('#hx-todos .ds-swipe[data-id="t4"]') }));
    T('delete removes the to-do and shows "To-do deleted" with Undo', !(await todos(pg)).includes('t4') && /To-do deleted/.test(d.toast) && /Undo/.test(d.toast) && !d.row, d);
    await pg.evaluate(() => document.querySelector('.ds-toast .ds-toast-act').click()); await pg.waitForTimeout(600);
    const ub = { ids: await todos(pg), shown: await vis(pg, '#hx-todos .ds-swipe[data-id="t4"]') };
    T('Undo brings it back', ub.ids.includes('t4') && ub.shown, ub);
    await pg.evaluate(() => { const f = document.querySelector('#hx-todos .ds-swipe[data-id="t1"] .ds-swipe-front'); f.focus(); f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    await pg.waitForTimeout(400);
    T('edit opens the to-do sheet on that to-do', await pg.evaluate(() => document.getElementById('todo-modal').classList.contains('open')));
    T('swipe rows: no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }
  // a real finger swipe to the left
  {
    const pg = await open(b);
    const r = await pg.evaluate(() => { const e = document.querySelector('#hx-todos .ds-swipe[data-id="t2"] .ds-swipe-front'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width * 0.7, y: b.top + b.height / 2 }; });
    await pg.mouse.move(r.x, r.y); await pg.mouse.down();
    for (let i = 1; i <= 10; i++) await pg.mouse.move(r.x - i * 22, r.y);
    await pg.mouse.up(); await pg.waitForTimeout(900);
    T('swiping a to-do row to the left deletes it', !(await todos(pg)).includes('t2'));
    await pg.context().close();
  }

  // Morning line: the welcome's one-line summary, once answered; the welcome card slot is there for Phase 3 Part B
  {
    const pg = await open(b, { set: SET({ welcome: {} }) });
    const a = await pg.evaluate(() => ({ hidden: document.getElementById('hx-morning').hidden, slot: !!document.getElementById('hx-welcome-card') }));
    T('no welcome answer yet: the morning line is hidden, the welcome card slot exists', a.hidden && a.slot, a);
    const b2 = await pg.evaluate(() => { window.welcomeSave({ bed: '23:10', wake: '06:40', quality: 4 }); window.__hx.draw(); const el = document.getElementById('hx-morning'); return { hidden: el.hidden, text: el.textContent, want: window.welcomeSummaryLine() }; });
    T('after the welcome is answered, the morning line shows welcomeSummaryLine()', !b2.hidden && b2.want && b2.text === b2.want, b2);
    const order = await pg.evaluate(() => { const t = s => document.querySelector(s).getBoundingClientRect().top; return t('#hx-morning') > t('.hx-week-card') && t('#hx-morning') < t('#hx-next'); });
    T('the morning line sits between the week strip and next up', order);
    await pg.context().close();
  }

  // Check-in: when one is open now, a card on Home opens the swipe stack
  {
    const pg = await open(b, { ls: { dl_wp2_ci_skip: '' }, when: new Date(2026, 11, 11, 12, 20) });
    await pg.evaluate(() => { if (window.__checkin) window.__checkin.close(); window.__hx.draw(); });
    const c = await pg.evaluate(() => { const e = document.querySelector('#hx-checkin [data-hx="checkin"]'); return e ? e.textContent : ''; });
    T('an open check-in shows as a card on Home', /Before lunch/.test(c), c);
    await pg.evaluate(() => document.querySelector('#hx-checkin [data-hx="checkin"]').click()); await pg.waitForTimeout(500);
    T('the card opens the check-in swipe cards', await vis(pg, '#ck .ck-card'));
    await pg.context().close();
  }

  // The pour hint: a toast above the tab bar, once, never over a card
  {
    const pg = await open(b, { ls: { daily_log_tip_pour: '' } });
    await pg.clock.runFor(4000); await pg.waitForTimeout(400);
    const t = await pg.evaluate(() => { const t = document.querySelector('.ds-toasts .ds-toast'), bar = document.querySelector('#tabbar .ds-tabbar-in'); if (!t) return null; return { text: t.textContent, above: t.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top, old: document.getElementById('toast').classList.contains('show') }; });
    T('the pour hint is a kit toast above the tab bar', t && /drag up to pour/.test(t.text) && t.above && !t.old, t);
    T('it is shown only once', await pg.evaluate(() => localStorage.getItem('daily_log_tip_pour')) === '1');
    await pg.context().close();
  }

  // One tab bar, the same on every tab
  {
    const pg = await open(b);
    const look = async () => pg.evaluate(() => { const i = document.querySelector('#tabbar .ds-tabbar-in'), c = getComputedStyle(i), r = i.getBoundingClientRect(); return { bg: c.backgroundColor, h: Math.round(r.height), w: Math.round(r.width), lit: (document.querySelector('#tabbar .tab.on') || {}).dataset.tab, shown: r.height > 0 && getComputedStyle(document.getElementById('tabbar')).display !== 'none' }; });
    const L = { home: await look() };
    for (const n of ['water', 'history', 'settings']) { await tab(pg, n); await pg.waitForTimeout(400); L[n] = await look(); }
    const same = ['water', 'history', 'settings'].every(n => L[n].bg === L.home.bg && L[n].h === L.home.h && L[n].w === L.home.w && L[n].shown);
    T('the tab bar looks the same on Home, Water, History and Settings', same, L);
    T('the right tab is lit on each', L.home.lit === 'home' && L.water.lit === 'water' && L.history.lit === 'history' && L.settings.lit === 'settings', L);
    await pg.context().close();
  }

  // Themes and light / dark
  for (const th of ['forest', 'volcano', 'himalaya']) for (const mode of ['light', 'dark']) {
    const pg = await open(b, { theme: th, mode });
    const r = await pg.evaluate(() => {
      const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
      const card = getComputedStyle(document.getElementById('hx-next'));
      return { theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode, page: lum(getComputedStyle(document.body).backgroundColor), card: lum(card.backgroundColor), text: lum(card.color), hs: document.documentElement.scrollWidth > innerWidth };
    });
    const ok = r.theme === th && r.mode === mode && (mode === 'dark' ? r.page < 0.25 && r.text > 0.7 : r.page > 0.75 && r.text < 0.35) && !r.hs;
    T(th + ' ' + mode + ': Home follows the theme and mode, readable, no sideways scroll', ok, r);
    T(th + ' ' + mode + ': no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }
  {
    const pg = await open(b, {});
    T('light is the default mode until someone picks dark', await pg.evaluate(() => document.documentElement.dataset.mode) === 'light');
    await pg.evaluate(() => { document.body.classList.add('theme-volcano'); }); await pg.waitForTimeout(100);
    T('changing the app theme changes the kit theme', await pg.evaluate(() => document.documentElement.dataset.theme) === 'volcano');
    await pg.context().close();
  }

  // Small phone and reduced motion
  {
    const pg = await open(b, { w: 320 });
    T('320 px: no sideways scroll on Home', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    T('320 px: every week day is still 44 px wide', await pg.evaluate(() => [...document.querySelectorAll('#hx-week .ds-day')].every(d => d.getBoundingClientRect().width >= 44)));
    await pg.context().close();
  }
  {
    const pg = await open(b, { reduce: true });
    await pg.evaluate(() => document.querySelector('#hx-todos .ds-swipe[data-id="t1"] .ds-tick').click()); await pg.waitForTimeout(80);
    const m = await pg.evaluate(() => [...document.querySelectorAll('#hx-todos .ds-tick')].map(t => t.getAnimations().map(a => (a.effect.getKeyframes() || []).some(k => k.transform && k.transform !== 'none')).some(Boolean)).some(Boolean));
    T('reduced motion: ticking a to-do fades, nothing moves', !m);
    T('reduced motion: no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  await b.close();
  console.log(bad ? bad + ' FAILED' : 'All Home restyle tests passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
