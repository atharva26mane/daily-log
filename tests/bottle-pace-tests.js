// Run: node tests/bottle-pace-tests.js   (needs playwright)
// Bottle plan: start a bottle, the app spreads it into "2 to 3 sips / 60 ml" steps up to a finish-by time.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const DAY = '2026-12-11';
const SET = o => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: [], bottle: { size: 750 }, checkinCards: false }, o || {});
async function open(b, w) {
  const ctx = await b.newContext({ viewport: { width: w || 390, height: 844 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.install({ time: new Date(2026, 11, 11, 10, 0) });
  await pg.addInitScript(s => { localStorage.setItem('daily_log_data_v1', JSON.stringify({})); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', 'forest'); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11'); }, SET());
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.clock.runFor(1500);
  return pg;
}
(async () => {
  const b = await chromium.launch();
  {
    const pg = await open(b);
    T('no bottle plan before a bottle is started', await pg.evaluate(() => !window.__bottlePace.state() && !(document.querySelector('#bt-pace') || {}).innerHTML));
    await pg.evaluate(() => { window.__bottle.start(); });
    const s = await pg.evaluate(() => { const x = window.__bottlePace.state(); return { n: x.st.length, sum: x.st.reduce((a, y) => a + y.ml, 0), first: x.st[0].at, by: x.o.by, start: x.o.start, auto: x.o.byAuto, last: x.st[x.st.length - 1].at }; });
    T('starting a bottle makes a plan that adds up to the bottle (750 ml)', s.sum === 750 && s.n >= 2, s);
    T('the first step is at the start and the last at the finish-by time', s.first === Math.round(s.start / 60000) * 60000 && s.last === Math.round(s.by / 60000) * 60000, s);
    const mins = (s.by - s.start) / 60000;
    T('finish-by comes from the water plan, between 45 min and 4 h', s.auto && mins >= 45 && mins <= 240 && mins % 15 === 0, mins);
    const card = await pg.evaluate(() => { const e = document.querySelector('#bt-pace .bp'); return e && { now: e.querySelector('.bp-now').textContent, lab: e.querySelector('.bp-lab').textContent, dots: e.querySelectorAll('.bp-dots i').length, by: e.querySelectorAll('[data-bp-by]').length }; });
    T('the Water tab shows the plan card with "sips / ml"', card && /^\d+ to \d+ sips \/ \d+ ml$/.test(card.now) && card.lab === 'now', card);
    T('one dot per step and 5 finish-in choices', card && card.dots === s.n && card.by === 5, card);
    await pg.evaluate(() => window.__hx && window.__hx.setMode && window.__hx.setMode('home')); await pg.evaluate(() => window.__hx.draw());
    const home = await pg.evaluate(() => { const n = document.querySelector('#hx .hx-next'); return n && { what: n.querySelector('.hx-what').textContent, btn: !!n.querySelector('[data-hx="bstep"]'), log: !!n.querySelector('[data-hx="log"]') }; });
    T('Home "next up" shows the bottle step with a Done button (no extra water logging)', home && /sips \/ \d+ ml/.test(home.what) && home.btn && !home.log, home);
    const sch = await pg.evaluate(() => window.__buildSchedule().filter(x => /^bp/.test(x.tag)).length);
    T('each step still to come gets its own alert', sch === s.n - 1, sch);
    T('water plan alerts pause while the bottle is open', await pg.evaluate(() => window.__buildSchedule().every(x => !/^water|^wp/.test(x.tag))));
    await pg.click('#hx [data-hx="bstep"]'); // Done on Home's next-up card

    const d1 = await pg.evaluate(() => window.__bottlePace.state().o.done);
    T('Done ticks the step off', d1 === 1, d1);
    T('Done does not log water by itself', await pg.evaluate(() => (allData['2026-12-11'] || []).filter(e => e.cat === 'water').length === 0));
    // fall behind: 50 minutes later several steps are due, Done covers them
    await pg.clock.fastForward(50 * 60000); await pg.clock.runFor(500);
    const due = await pg.evaluate(() => window.__bottlePace.state().dueN);
    T('after 50 minutes more than one step is due', due >= 2, due);
    await pg.evaluate(() => window.__bottlePace.tick());
    T('one Done catches up all the due steps', await pg.evaluate(() => window.__bottlePace.state().dueN === 0));
    // pick a finish-in time
    await pg.evaluate(() => window.__bottlePace.draw());
    await pg.evaluate(() => window.__hx.setMode('water'));
    await pg.click('#bt-pace [data-bp-by="180"]');
    const s3 = await pg.evaluate(() => { const x = window.__bottlePace.state(); return { mins: (x.o.by - x.o.start) / 60000, auto: x.o.byAuto, on: document.querySelector('#bt-pace [data-bp-by].on').dataset.bpBy, sum: x.st.reduce((a, y) => a + y.ml, 0) }; });
    T('Finish in 3 h moves the finish-by time and still adds up to 750 ml', s3.mins === 180 && !s3.auto && s3.on === '180' && s3.sum === 750, s3);
    const w = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, small: [...document.querySelectorAll('#bt-pace button')].filter(x => { const r = x.getBoundingClientRect(); return r.width && r.height < 44; }).length }));
    T('no side scroll and every plan button is at least 44 px tall', w.sw <= 390 && w.small === 0, w);
    // finish: the bottle is logged once, the plan goes away
    await pg.evaluate(() => window.__bottle.finish());
    T('Finish logs the bottle and the plan card goes away', await pg.evaluate(() => (allData['2026-12-11'] || []).filter(e => e.cat === 'water').length > 0 && !window.__bottlePace.state() && !document.querySelector('#bt-pace .bp')));
    T('no page errors', pg.errs.length === 0, pg.errs.join(' | '));
    await pg.context().close();
  }
  {
    const pg = await open(b, 320);
    await pg.evaluate(() => { window.__bottle.start(); window.__bottlePace.draw(); });
    T('320 px: the plan card fits', await pg.evaluate(() => document.documentElement.scrollWidth <= 320));
    T('320 px: no page errors', pg.errs.length === 0, pg.errs.join(' | '));
    await pg.context().close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
