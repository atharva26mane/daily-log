// Run: node tests/home-next-tests.js   (needs playwright)
// Home redesign, phase 2: Home shows the proverb, a greeting, what's urgent, what's next and the rest of today.
// The water things show under the Water tab. Past days look as before. Buttons use the app's own paths.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const DAY = '2026-12-11', OLD = '2026-12-09';
let seq = 0; const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const DATA = { [DAY]: [ent('water', 'water 250ml', '07:10'), ent('water', 'water 300ml', '08:40'), ent('food', 'poha', '08:15')], [OLD]: [ent('water', 'water 1500ml', '12:00')] };
const todo = (id, text, time, due) => ({ id, text, when: 'today', due: due || DAY, time, done: false, doneAt: null, created: 1 });
const TODOS = [todo('t1', 'call the bank', '11:00'), todo('t2', 'gym bag ready', '17:00'), todo('t3', 'pay electricity bill', '09:00'), todo('t4', 'buy socks', '')];
const SET = (o) => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: TODOS }, o || {});

async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(o.when || new Date(2026, 11, 11, 10, 18));
  await pg.addInitScript(([d, s, th]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', th); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11'); }, [o.data || DATA, o.set || SET(), o.theme || 'forest']);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1800);
  return pg;
}
const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
const water = pg => pg.evaluate(k => (JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[k] || []).filter(e => e.cat === 'water').reduce((a, e) => a + (+(String(e.text).match(/(\d+)\s*ml/) || [0, 0])[1]), 0), DAY);
const todoDone = (pg, id) => pg.evaluate(i => ((JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}').todos || []).filter(t => t.id === i)[0] || {}).done === true, id);
const tab = (pg, n) => pg.evaluate(x => document.querySelector('#tabbar .tab[data-tab="' + x + '"]').click(), n);

(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) {
    const pg = await open(b, { theme: th });
    const h = await pg.evaluate(() => {
      const hx = document.getElementById('hx');
      return {
        mode: document.body.classList.contains('hx-home'),
        prov: (document.getElementById('hx-proverb') || {}).textContent, real: document.getElementById('proverb-text').textContent,
        hi: (hx.querySelector('.hx-hi') || {}).textContent,
        date: getComputedStyle(document.getElementById('header-date')).display,
        urg: Array.from(hx.querySelectorAll('#hx-todos .ds-swipe.is-late')).map(e => e.textContent),
        next: (hx.querySelector('.hx-next .hx-what') || {}).textContent || '',
        later: Array.from(hx.querySelectorAll('#hx-todos .ds-swipe')).map(e => e.textContent),
        tank: getComputedStyle(document.getElementById('tank')).display, shore: getComputedStyle(document.getElementById('shore')).display,
        hs: document.documentElement.scrollWidth > innerWidth
      };
    });
    T(th + ': Home shows the proverb of the day in place of the date', h.mode && h.prov && h.prov === h.real && h.date === 'none', h);
    // Phase 2 (Home restyle): sentence capitals, and "Later today" became the Today's to-dos list (overdue ones marked there)
    T(th + ': greeting for 10:18 is "Good morning"', h.hi === 'Good morning', h.hi);
    T(th + ': an overdue to-do shows as overdue with its time', h.urg.length === 1 && /pay electricity bill/.test(h.urg[0]) && /Overdue/.test(h.urg[0]) && /9:00 am/.test(h.urg[0]), h.urg);
    T(th + ': next up comes from the water plan or the next to-do', /^Drink \d+ ml$/.test(h.next) || h.next === 'call the bank', h.next);
    T(th + ': today\'s to-dos list the to-dos still to come, and the one with no time', h.later.some(x => /call the bank/.test(x)) && h.later.some(x => /gym bag ready/.test(x)) && h.later.some(x => /buy socks/.test(x)), h.later);
    T(th + ': the water card and the shore are not on Home', h.tank === 'none' && h.shore === 'none', h);
    T(th + ': no sideways scroll', !h.hs);
    T(th + ': no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Log the next sip from Home: the same path as the water card
  {
    const pg = await open(b);
    const btn = await pg.evaluate(() => { const b = document.querySelector('#hx [data-hx="log"]'); return b ? +b.dataset.ml : 0; });
    const before = await water(pg);
    if (btn) { await pg.evaluate(() => document.querySelector('#hx [data-hx="log"]').click()); await pg.waitForTimeout(500); }
    const after = await water(pg), toast = await pg.evaluate(() => document.getElementById('toast').textContent);
    T('Log on next up adds that water to today, like the water card', btn > 0 && after === before + btn && new RegExp('Added ' + btn + ' ml').test(toast), { btn, before, after, toast });
    // Phase 2: overdue to-dos are ticked in Today's to-dos (the urgent strip is gone)
    await pg.evaluate(() => document.querySelector('#hx-todos .ds-swipe.is-late[data-id="t3"] .ds-tick').click()); await pg.waitForTimeout(900);
    T('the tick on an overdue to-do ticks it in the to-do list', await todoDone(pg, 't3'));
    T('the overdue row then shows as done, not overdue', await pg.evaluate(() => { const r = document.querySelector('#hx-todos .ds-swipe[data-id="t3"]'); return !!r && r.classList.contains('is-done') && !r.classList.contains('is-late'); }));
    // tick from Today's to-dos
    const ok = await pg.evaluate(() => { const r = Array.from(document.querySelectorAll('#hx-todos .ds-swipe[data-id]')).filter(r => /gym bag/.test(r.textContent))[0]; if (!r) return false; r.querySelector('.td-check').click(); return true; });
    await pg.waitForTimeout(900);
    T('ticking a to-do in today\'s to-dos marks it done', ok && await todoDone(pg, 't2'));
    T('no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // A to-do as next up (water plan off)
  {
    // today's water goal already met, so with the to-do done nothing is left (with the goal not met, a next glass shows instead)
    const pg = await open(b, { set: SET({ wp2: { on: false }, todos: [todo('a', 'call the bank', '11:00')] }), data: { [DAY]: [ent('water', 'water 2500ml', '08:00')] } });
    const n = await pg.evaluate(() => ({ what: (document.querySelector('#hx .hx-next .hx-what') || {}).textContent, when: (document.querySelector('#hx .hx-next .hx-when') || {}).textContent }));
    T('a to-do shows as next up with its time and how long until it', n.what === 'call the bank' && n.when === '11:00 am, in 42 min', n);
    await pg.evaluate(() => document.querySelector('#hx .hx-next [data-hx="done"]').click()); await pg.waitForTimeout(900);
    T('Mark done on next up ticks the to-do', await todoDone(pg, 'a'));
    T('with nothing left, Home says All set', await pg.evaluate(() => /All set/.test(document.querySelector('#hx .hx-next').textContent)));
    await pg.context().close();
  }

  // Water tab and back
  {
    const pg = await open(b);
    await tab(pg, 'water'); await pg.waitForTimeout(600);
    const w = { hx: await vis(pg, '#hx'), tank: await vis(pg, '#tank'), shore: await vis(pg, '#shore'), todo: await vis(pg, '#todo-today'), title: await vis(pg, '#hx-wtitle'), plan: await vis(pg, '#wp2-plan') };
    T('Water tab shows the water card, plan and shore, and not the Home top or to-dos', !w.hx && w.tank && w.shore && !w.todo && w.title && w.plan, w);
    const before = await water(pg);
    await pg.evaluate(() => document.querySelector('#tank-quick button[data-ml="250"]').click()); await pg.waitForTimeout(400);
    T('+250 on the Water tab still adds 250 ml', await water(pg) === before + 250);
    const cv = await pg.evaluate(() => { const c = document.getElementById('tank-sim'); return c ? c.width : -1; });
    T('the water drawing has a size on the Water tab', cv !== 0, cv);
    await tab(pg, 'home'); await pg.waitForTimeout(500);
    T('Home tab brings back the Home top and hides the water card', await vis(pg, '#hx') && !(await vis(pg, '#tank')));
    T('no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Past day looks as before
  {
    const pg = await open(b);
    await tab(pg, 'history'); await pg.waitForTimeout(400);
    await pg.evaluate(d => document.querySelector('#history-list .history-item[data-date="' + d + '"]').click(), OLD); await pg.waitForTimeout(600);
    const p = { past: await pg.evaluate(() => document.body.classList.contains('hx-past')), hx: await vis(pg, '#hx'), tank: await vis(pg, '#tank'), date: await vis(pg, '#header-date') };
    T('a past day shows the day as before (date on top, water card), without the new Home top', p.past && !p.hx && p.tank && p.date, p);
    await tab(pg, 'home'); await pg.waitForTimeout(500);
    T('Home tab from a past day goes back to the new Home', await vis(pg, '#hx') && await pg.evaluate(() => document.body.classList.contains('hx-home')));
    await pg.context().close();
  }

  // The ... menu is gone; the bell opens Updates; Settings has the old menu items
  {
    const pg = await open(b);
    const g = await pg.evaluate(() => { const t = document.getElementById('tray-btn'), bl = document.getElementById('hx-bell'), r = bl.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { menuGone: getComputedStyle(t).display === 'none', bell: r.width >= 40 && !!(e && (e === bl || bl.contains(e))) }; });
    T('the ... menu is gone and the bell can be tapped', g.menuGone && g.bell, g);
    await pg.evaluate(() => document.getElementById('hx-bell').click()); await pg.waitForTimeout(400);
    T('the bell opens Updates', await pg.evaluate(() => document.getElementById('sn-up').classList.contains('open')));
    await pg.evaluate(() => document.getElementById('sn-up').classList.remove('open'));
    await pg.evaluate(() => document.getElementById('open-settings-btn').click()); await pg.waitForTimeout(400);
    T('Settings still opens', await pg.evaluate(() => document.getElementById('settings-modal').classList.contains('open')));
    const tiles = await pg.evaluate(() => Array.from(document.querySelectorAll('#set-quick .sq-tile')).map(t => t.dataset.go).join());
    T('Settings has Insights, Friends, Updates, Theme, AI and Backup', tiles === 'open-insights-btn,open-lb-btn,open-bell-btn,open-theme-btn,open-ai-btn,open-backup-btn', tiles);
    await pg.context().close();
  }

  // Friends card near the end of Home opens the leaderboard
  {
    const pg = await open(b);
    const f = await pg.evaluate(() => { const e = document.getElementById('hx-friends'); return { shows: !!e && e.offsetHeight > 40, text: e ? e.textContent : '' }; });
    T('Home has a Friends card', f.shows && /Friends/.test(f.text), f);
    await pg.evaluate(() => document.getElementById('hx-friends').click()); await pg.waitForTimeout(400);
    T('the Friends card opens the leaderboard', await pg.evaluate(() => document.getElementById('lb-modal').classList.contains('open')));
    await pg.context().close();
  }

  // Evening: greeting changes and late sips are not shown as urgent
  {
    const pg = await open(b, { when: new Date(2026, 11, 11, 19, 5) });
    T('greeting at 19:05 is "Good evening"', await pg.evaluate(() => document.querySelector('#hx .hx-hi').textContent) === 'Good evening');
    await pg.context().close();
  }

  // Motion: cards rise in when a tab opens, then settle; nothing is left hidden
  {
    const pg = await open(b);
    await tab(pg, 'water'); await pg.waitForTimeout(60);
    T('opening Water plays the rise-in once', await pg.evaluate(() => document.body.classList.contains('hx-anim')));
    await pg.waitForTimeout(1000);
    const r = await pg.evaluate(() => ({ on: document.body.classList.contains('hx-anim'), op: getComputedStyle(document.getElementById('tank')).opacity }));
    T('after it the cards are fully shown', !r.on && +r.op === 1, r);
    await tab(pg, 'home'); await pg.waitForTimeout(1000);
    T('Home cards fully shown after the rise-in', await pg.evaluate(() => [...document.querySelectorAll('#hx > *')].every(e => +getComputedStyle(e).opacity === 1)));
    await pg.context().close();
  }
  {
    const pg = await open(b);
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    await tab(pg, 'water'); await pg.waitForTimeout(60);
    T('reduced motion: no rise-in animation', await pg.evaluate(() => getComputedStyle(document.getElementById('tank')).animationName === 'none'));
    await pg.context().close();
  }

  // Every-day to-dos: made by words, come back the next day, stop when deleted
  {
    const pg = await open(b);
    const r = await pg.evaluate(() => {
      const t = window.__todoAdd('stretch 10 minutes every day', 'today', '07:30');
      const s1 = JSON.parse(localStorage.getItem('daily_log_settings_v1'));
      return { daily: !!(t && t.daily), text: t && t.text, tpl: (s1.todoDaily || []).length, tplTime: (s1.todoDaily || [])[0] && s1.todoDaily[0].time };
    });
    T('"every day" in the words makes a daily to-do', r.daily && r.text === 'stretch 10 minutes' && r.tpl === 1 && r.tplTime === '07:30', r);
    const dup = await pg.evaluate(() => { window.__todoAdd('stretch 10 minutes', 'daily'); return (JSON.parse(localStorage.getItem('daily_log_settings_v1')).todoDaily || []).length; });
    T('adding the same daily to-do twice keeps one', dup === 1, dup);
    const lab = await pg.evaluate(() => window.__propLabel({ cat: 'todo', text: 'drink lemon water every morning', when: 'today', time: '' }));
    T('an AI to-do card for an every-day task says Every day', /Every day/.test(lab), lab);
    await pg.context().close();
  }
  {
    // next day: yesterday's undone copy goes, today's copy is made; deleting it stops it
    const set = SET({ todos: TODOS.concat([{ id: 'dx', text: 'read 5 pages', when: 'daily', due: '2026-12-10', time: '', done: false, doneAt: null, created: 1, daily: 'd1' }]), todoDaily: [{ id: 'd1', text: 'read 5 pages', time: '' }] });
    const pg = await open(b, { set });
    const r = await pg.evaluate(() => (JSON.parse(localStorage.getItem('daily_log_settings_v1')).todos || []).filter(t => t.daily === 'd1').map(t => t.due));
    T('a daily to-do comes back on the new day, once', r.length === 1 && r[0] === '2026-12-11', r);
    T('it shows on Home', await pg.evaluate(() => /read 5 pages/.test(((document.getElementById('hx') || {}).textContent || '') + ((document.getElementById('todo-today') || {}).textContent || ''))));
    const left = await pg.evaluate(() => {
      window.__todoOpen && window.__todoOpen();
      const row = [...document.querySelectorAll('.td-row')].find(x => /read 5 pages/.test(x.textContent));
      if (!row) return 'no row'; row.querySelector('[data-del]').click();
      const s = JSON.parse(localStorage.getItem('daily_log_settings_v1')); return (s.todoDaily || []).length + '/' + (s.todos || []).filter(t => t.daily).length;
    });
    T('deleting a daily to-do stops it coming back', left === '0/0', left);
    T('no page errors (daily to-dos)', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  // Small phone
  {
    const pg = await open(b, { w: 320 });
    T('320 px wide: no sideways scroll on Home', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await tab(pg, 'water'); await pg.waitForTimeout(400);
    T('320 px wide: no sideways scroll on Water', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await pg.context().close();
  }

  // The hero: proverb and greeting on a scene that follows the theme and the time of day
  for (const th of THEMES) {
    const pg = await open(b, { theme: th });
    const h = await pg.evaluate(() => {
      const hero = document.querySelector('#hx .hx-hero'); if (!hero) return null;
      const r = hero.getBoundingClientRect(), bell = document.getElementById('hx-bell');
      const pr = hero.querySelector('#hx-proverb').getBoundingClientRect();
      const br = bell && bell.getBoundingClientRect();
      return { first: document.getElementById('hx').firstElementChild === hero, prov: !!hero.querySelector('#hx-proverb'), hi: (hero.querySelector('.hx-hi') || {}).textContent, svg: !!hero.querySelector('.hx-scene svg'), date: hero.querySelector('.hx-date').textContent,
        w: Math.round(r.width), h: Math.round(r.height), hi_c: getComputedStyle(hero.querySelector('.hx-hi')).color, overlap: !!(br && br.width && pr.right > br.left && pr.top < br.bottom && pr.bottom > br.top) };
    });
    T(th + ': Home starts with the scene card holding the proverb, the greeting and the date', h && h.first && h.prov && h.hi === 'Good morning' && h.svg && /Dec/.test(h.date), h);
    T(th + ': the scene card is full width and not too tall', h && h.w >= 340 && h.h >= 220 && h.h <= 320, h);
    T(th + ': the greeting on the scene is white', h && h.hi_c === 'rgb(255, 255, 255)', h);
    T(th + ': the proverb does not run under the bell', h && !h.overlap, h);
    await pg.evaluate(() => window.__hx.draw());
    T(th + ': the scene card survives a Home redraw', await pg.evaluate(() => document.querySelectorAll('#hx .hx-hero').length === 1 && !!document.querySelector('#hx .hx-hero #hx-proverb')));
    T(th + ': hero, no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }
  {
    const pg = await open(b, { when: new Date(2026, 11, 11, 22, 30) });
    T('at night the forest scene has stars and fireflies', await pg.evaluate(() => document.querySelectorAll('#hx .hx-scene .hs-tw').length > 20 && document.querySelectorAll('#hx .hx-scene .hs-ff').length > 0));
    await pg.context().close();
  }
  // Ticking a to-do: sparkles; the last one of the day also shows a cheer
  {
    const pg = await open(b, { set: SET({ todos: [todo('t1', 'call the bank', '11:00')] }) });
    await pg.evaluate(() => { window.__gl = 0; const g = window.__glimmer; window.__glimmer = function () { window.__gl++; return g.apply(this, arguments); }; });
    await pg.click('#hx-todos .ds-swipe[data-id="t1"] .td-check'); await pg.waitForTimeout(600);
    const c = await pg.evaluate(() => ({ gl: window.__gl, cheer: (document.getElementById('hx-cheer') || {}).textContent || '', show: !!document.querySelector('#hx-cheer.show') }));
    T('ticking the last to-do of the day sparkles and shows "All done for today"', c.gl >= 1 && /All done for today/.test(c.cheer) && c.show, c);
    T('to-do cheer: no page errors', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }

  await b.close();
  console.log(bad ? bad + ' FAILED' : 'All new Home tests passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
