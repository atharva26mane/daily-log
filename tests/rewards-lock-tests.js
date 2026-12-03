// Run: node tests/rewards-lock-tests.js [A|B|C]   (needs playwright)
// Phase 5, part 2: badges (step A), weekly summary (step B), app lock (step C). The clock is fixed, nothing is sent anywhere.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
const ONLY = (process.argv[2] || '').toUpperCase();
const want = s => !ONLY || ONLY.includes(s);
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h || 0, mi || 0, 0);
const pad = n => String(n).padStart(2, '0');
let seq = 0;
const ent = (cat, text, time, extra) => Object.assign({ id: 'e' + (++seq), text, cat, time, createdAt: 1700000000000 + seq }, extra || {});
const water = (ml, time) => ent('water', 'water ' + ml + 'ml', time || '09:00');
const note = () => ent('notes', 'note', '10:00');
const key = (m, d) => '2026-' + pad(m) + '-' + pad(d);
const BASE = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };

// opts: reduce, theme, shadow (seed daily_log_badges_v1), lock (seed daily_log_lock_v1), mobile width fixed at 390
async function open(b, when, data, settings, opts) {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.accept());
  await pg.clock.setFixedTime(when);
  await pg.addInitScript(([d, s, th, sh, lk]) => {
    if (!localStorage.getItem('daily_log_data_v1')) {
      localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
      localStorage.setItem('daily_log_theme_v1', th || 'forest'); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); localStorage.setItem('daily_log_tip_pour', '1');
      if (sh) localStorage.setItem('daily_log_badges_v1', JSON.stringify(sh));
      if (lk) localStorage.setItem('daily_log_lock_v1', JSON.stringify(lk));
    }
    // count every save of settings; record every toast from the very start
    window.__saves = 0; window.__toasts = [];
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'daily_log_settings_v1') window.__saves++; return set.call(this, k, v); };
    document.addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); if (t) new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  }, [data || {}, settings || BASE, opts.theme, opts.shadow || null, opts.lock || null]);
  await pg.goto(FILE);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForTimeout(1800);
  pg.ctx = ctx; return pg;
}
const badges = pg => pg.evaluate(() => (JSON.parse(localStorage.getItem('daily_log_settings_v1') || '{}')).badges);
const shadow = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('daily_log_badges_v1') || 'null'));
const toasts = pg => pg.evaluate(() => window.__toasts.filter(t => /Badge earned/.test(t)));
const palClass = pg => pg.evaluate(() => document.getElementById('pal').className);
// add an entry to a day the way the app stores it, then redraw
const addEntry = (pg, k, e) => pg.evaluate(([k, e]) => { (allData[k] = allData[k] || []).push(e); saveData(); renderMain(); }, [k, e]);
const redraw = (pg, n) => pg.evaluate(n => { for (let i = 0; i < n; i++) renderMain(); }, n || 1);
const goalDays = (from, to) => { const d = {}; for (let i = from; i <= to; i++) d[key(3, i)] = [water(2600)]; return d; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const b = await chromium.launch();

  if (want('A')) {
    console.log('--- Step A: badges ---');
    const TODAY = key(3, 10), NOW = at(2026, 3, 10, 10, 0);
    // 1. fresh first entry
    let pg = await open(b, NOW, {});
    T('A1 fresh start: no badges saved yet', (await badges(pg)) === undefined);
    await addEntry(pg, TODAY, note()); await pg.waitForTimeout(150);
    let bd = await badges(pg);
    T('A1 first entry today earns First Log (date = today)', eq(bd, { first: { on: TODAY } }), bd);
    T('A1 toast says it', (await toasts(pg)).some(t => /First Log/.test(t)), await toasts(pg));
    const pc = await palClass(pg);
    T('A1 mascot is happy and hops', /m-happy/.test(pc) && /bounce/.test(pc), pc);
    T('A1 a copy is kept in localStorage', eq(await shadow(pg), { first: { on: TODAY } }));
    // 8. no saves on redraw
    await pg.waitForTimeout(300);
    const s0 = await pg.evaluate(() => window.__saves); await redraw(pg, 20); await pg.waitForTimeout(100);
    T('A8 20 redraws cause zero saves', (await pg.evaluate(() => window.__saves)) === s0, s0);
    // 5. delete everything, badges stay
    await pg.evaluate(() => { allData = {}; saveData(); renderMain(); }); await pg.waitForTimeout(100);
    T('A5 delete all entries: badges stay', eq(await badges(pg), { first: { on: TODAY } }));
    await pg.evaluate(() => window.__forest.open()); await pg.waitForTimeout(150);
    const row = await pg.evaluate(() => (document.querySelector('.bd-row') || {}).textContent || '');
    T('A5 Forest sheet shows the badge with its date', /First Log/.test(row) && /Earned Tue 10 Mar/.test(row) && /7-Day Streak/.test(row) && /Comeback/.test(row), row);
    T('A no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // 2. seven goal days ending today: earned today, celebrated; first is older and quiet
    pg = await open(b, NOW, goalDays(4, 9));
    T('A2 six goal days: no 7-Day Streak yet', !(await badges(pg)).streak7, await badges(pg));
    await addEntry(pg, TODAY, water(2600)); await pg.waitForTimeout(150);
    bd = await badges(pg);
    T('A2 7th goal day today earns 7-Day Streak', bd.streak7 && bd.streak7.on === TODAY, bd);
    T('A2 First Log (older day) was saved without a toast', bd.first.on === key(3, 4) && !(await toasts(pg)).some(t => /First Log/.test(t)), await toasts(pg));
    T('A2 toast for the streak', (await toasts(pg)).some(t => /7-Day Streak/.test(t)));
    await pg.ctx.close();
    // 2b. a run of 8 earlier days: earned on the 7th, quiet
    pg = await open(b, NOW, goalDays(1, 8));
    bd = await badges(pg);
    T('A2b 8 earlier goal days: streak date is the 7th day, saved quietly', bd.streak7.on === key(3, 7) && (await toasts(pg)).length === 0, [bd, await toasts(pg)]);
    await pg.ctx.close();
    // 2c. a missed day inside the run breaks it
    const brk = goalDays(1, 9); brk[key(3, 4)] = [water(500)];
    pg = await open(b, NOW, brk);
    T('A2c a short day breaks the run (only 5 days after it)', !(await badges(pg)).streak7, await badges(pg)); await pg.ctx.close();

    // 3. comeback after 3 empty days, today
    pg = await open(b, NOW, { [key(3, 1)]: [note()], [key(3, 5)]: [note()] }); // 2,3,4 empty (3 days), back on the 5th: old, quiet
    bd = await badges(pg);
    T('A3 3 empty days then a log: Comeback on that day (old: quiet)', eq(bd.comeback, { on: key(3, 5), n: 1 }) && (await toasts(pg)).length === 0, [bd, await toasts(pg)]);
    await pg.ctx.close();
    pg = await open(b, NOW, { [key(3, 5)]: [note()] }); // 6,7,8,9 empty, today empty so far
    T('A3b no Comeback yet while today is still empty', !(await badges(pg)).comeback, await badges(pg));
    await addEntry(pg, TODAY, note()); await pg.waitForTimeout(150);
    bd = await badges(pg);
    T('A3b logging today after 4 empty days earns Comeback, celebrated', eq(bd.comeback, { on: TODAY, n: 1 }) && (await toasts(pg)).some(t => /Comeback/.test(t)), [bd, await toasts(pg)]);
    await pg.ctx.close();
    // 3c. a second comeback keeps the first date and counts in n
    pg = await open(b, NOW, { [key(3, 1)]: [note()], [key(3, 5)]: [note()], [key(3, 9)]: [note()] }); // gaps 2-4 and 6-8
    bd = await badges(pg);
    T('A3c second comeback: first date kept, n = 2', eq(bd.comeback, { on: key(3, 5), n: 2 }), bd.comeback); await pg.ctx.close();

    // 4. no Comeback after 2 empty days; and none without a logged day before the gap
    pg = await open(b, NOW, { [key(3, 1)]: [note()], [key(3, 4)]: [note()], [key(3, 7)]: [note()] });
    T('A4 only 2 empty days: no Comeback', !(await badges(pg)).comeback, await badges(pg)); await pg.ctx.close();
    pg = await open(b, NOW, { [key(3, 10)]: [note()] });
    T('A4b a first log after quiet days before it is not a Comeback', !(await badges(pg)).comeback, await badges(pg)); await pg.ctx.close();

    // 6. old settings without a badges field backfill quietly
    pg = await open(b, NOW, Object.assign({ [key(3, 9)]: [note()] }, goalDays(1, 8)));
    bd = await badges(pg);
    T('A6 old data, no badges field: backfilled (First Log, 7-Day Streak)', bd && bd.first.on === key(3, 1) && bd.streak7.on === key(3, 7), bd);
    T('A6 backfill is quiet (no toast, no hop)', (await toasts(pg)).length === 0 && !/bounce/.test(await palClass(pg)), [await toasts(pg), await palClass(pg)]);
    T('A6 other settings untouched', await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('daily_log_settings_v1')); return s.waterTarget === 2500 && s.onboarded === 'done'; }));
    await pg.ctx.close();

    // 7. reduced motion: happy face and toast, no hop
    pg = await open(b, NOW, {}, BASE, { reduce: true });
    await addEntry(pg, TODAY, note()); await pg.waitForTimeout(150);
    const rc = await palClass(pg);
    T('A7 reduced motion: happy face, no hop', /m-happy/.test(rc) && !/bounce/.test(rc), rc);
    T('A7 reduced motion: the toast still shows', (await toasts(pg)).some(t => /First Log/.test(t)));
    await pg.ctx.close();

    // 9. remote merge cannot remove or delay badges (shadow copy, earliest date wins)
    pg = await open(b, NOW, goalDays(1, 8));
    const mine = await badges(pg);
    await pg.evaluate(() => { SETTINGS = Object.assign({}, SETTINGS, { badges: {} }); renderMain(); }); await pg.waitForTimeout(100);
    T('A9 a remote merge that clears badges does not remove them', eq(await badges(pg), mine), [await badges(pg), mine]);
    await pg.evaluate(() => { delete SETTINGS.badges; SETTINGS = Object.assign({}, SETTINGS); renderMain(); }); await pg.waitForTimeout(100);
    T('A9 a remote merge with no badges field: still there', eq(await badges(pg), mine));
    await pg.evaluate(() => { SETTINGS = Object.assign({}, SETTINGS, { badges: { first: { on: '2026-02-20' }, comeback: { on: '2026-03-02', n: 3 } } }); renderMain(); }); await pg.waitForTimeout(100);
    bd = await badges(pg);
    T('A9 earliest date wins (remote is earlier)', bd.first.on === '2026-02-20' && bd.streak7.on === key(3, 7), bd);
    T('A9 comeback from the remote kept with its n', eq(bd.comeback, { on: '2026-03-02', n: 3 }), bd.comeback);
    await pg.evaluate(() => { SETTINGS = Object.assign({}, SETTINGS, { badges: { first: { on: '2026-03-08' } } }); renderMain(); }); await pg.waitForTimeout(100);
    T('A9 earliest date wins (remote is later: ours stays)', (await badges(pg)).first.on === '2026-02-20');
    T('A9 the copy is not in the backup export', await pg.evaluate(async () => {
      let blob = null; const f = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return 'blob:x'; }; exportJson(); URL.createObjectURL = f;
      const t = await blob.text(); return !/badges|first|streak7|comeback/.test(t) && JSON.parse(t).version === 1;
    }));
    T('A9 and not inside SETTINGS only: the copy has its own key', (await shadow(pg)).first.on === '2026-02-20');
    await pg.ctx.close();
    // 9b. the copy alone restores a lost badges field after a restart
    pg = await open(b, NOW, goalDays(1, 8), BASE, { shadow: { first: { on: '2026-02-01' } } });
    T('A9b the saved copy is applied (earliest wins) on start', (await badges(pg)).first.on === '2026-02-01', await badges(pg)); await pg.ctx.close();
    // 9c. junk in the settings is ignored
    pg = await open(b, NOW, {}, Object.assign({}, BASE, { badges: { first: { on: 'nope' }, streak7: 5, comeback: { on: '2026-03-01', n: -4 } } }));
    T('A9c junk badges are ignored or repaired, no crash', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // 10. a night-time log still belongs to the day before (4 AM day)
    pg = await open(b, at(2026, 3, 11, 2, 30), {});
    await addEntry(pg, key(3, 10), note()); await pg.waitForTimeout(100);
    T('A10 at 02:30 the day is still the 10th: First Log dated the 10th and celebrated', (await badges(pg)).first.on === key(3, 10) && (await toasts(pg)).length === 1, [await badges(pg), await toasts(pg)]);
    await pg.ctx.close();

    // 11. Forest sheet in all three themes at 390 px
    for (const th of THEMES) {
      pg = await open(b, NOW, goalDays(1, 8), BASE, { theme: th });
      await pg.evaluate(() => window.__forest.open()); await pg.waitForTimeout(250);
      const m = await pg.evaluate(() => {
        const sh = document.querySelector('#fr-modal .sheet'), li = Array.from(document.querySelectorAll('.bd')), r = sh.getBoundingClientRect();
        return { n: li.length, side: sh.scrollWidth > sh.clientWidth + 1 || document.documentElement.scrollWidth > 391, inside: li.every(e => { const q = e.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1; }), tall: li.every(e => e.getBoundingClientRect().height >= 44) };
      });
      T('A11 ' + th + ': 3 badges, inside the sheet, no sideways scroll, 44 px', m.n === 3 && m.inside && !m.side && m.tall, m);
      await pg.ctx.close();
    }
  }

  await b.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL PASSED');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
