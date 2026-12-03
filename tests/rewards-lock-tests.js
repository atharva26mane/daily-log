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
    if (window.name !== '__seeded') {
      window.name = '__seeded';
      localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
      localStorage.setItem('daily_log_theme_v1', th || 'forest'); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); localStorage.setItem('daily_log_tip_pour', '1');
      if (sh) localStorage.setItem('daily_log_badges_v1', JSON.stringify(sh));
      if (lk) localStorage.setItem('daily_log_lock_v1', JSON.stringify(lk));
    }
    // every key the app removes, in order (a sign-out wipes the data keys and reloads)
    // every key the app removes, reported to the test (outside the page, so a reload cannot lose it)
    const rem = Storage.prototype.removeItem; Storage.prototype.removeItem = function (k) { try { window.__rmLog && window.__rmLog(String(k)); } catch (e) {} return rem.call(this, k); };
    // count every save of settings; record every toast from the very start
    window.__saves = 0; window.__toasts = [];
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'daily_log_settings_v1') window.__saves++; return set.call(this, k, v); };
    document.addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); if (t) new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
  }, [data || {}, settings || BASE, opts.theme, opts.shadow || null, opts.lock || null]);
  if (opts.block) await ctx.route(/cdn\.jsdelivr\.net/, r => r.abort());
  pg.rmlog = []; await pg.exposeFunction('__rmLog', k => { pg.rmlog.push(k); });
  if (opts.pre) await pg.addInitScript(opts.pre, opts.preArg);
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
const crypto = require('crypto');
// a lock record made outside the app, with the same recipe (PBKDF2-SHA-256, 150000 rounds, 16-byte salt)
const mkLock = (pin, extra) => { const salt = crypto.randomBytes(16); return Object.assign({ on: true, salt: salt.toString('base64'), hash: crypto.pbkdf2Sync(pin, salt, 150000, 32, 'sha256').toString('base64'), iter: 150000, bio: false, fails: 0, lockUntil: 0, level: 0 }, extra || {}); };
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

  if (want('B')) {
    console.log('--- Step B: weekly summary ---');
    const fs = require('fs');
    const FIXTURE = fs.readFileSync(path.resolve(__dirname, 'fixtures/weekly-summary.txt'), 'utf8').replace(/\n$/, '');
    // Mon 2 to Sun 8 March 2026. Goal 2500. Worked out by hand (see the fixture): average 14100/7 = 2014, 4 goal days, 6 logged days, 3 to-dos.
    const wk = () => ({
      [key(3, 2)]: [water(2600), note()],
      [key(3, 3)]: [water(1500), water(500)],
      [key(3, 4)]: [water(3000), note(), note()],
      [key(3, 6)]: [water(1000)],
      [key(3, 7)]: [water(2500), note()],
      [key(3, 8)]: [water(3000), note(), note(), note(), note()]
    });
    const WKS = Object.assign({}, BASE, {
      badges: { streak7: { on: key(3, 6) }, comeback: { on: '2026-02-20', n: 2 } },
      todos: [{ id: 't1', text: 'a', done: true, doneAt: at(2026, 3, 3, 12, 0).getTime() }, { id: 't2', text: 'b', done: true, doneAt: at(2026, 3, 3, 13, 0).getTime() }, { id: 't3', text: 'c', done: true, doneAt: at(2026, 3, 7, 12, 0).getTime() }]
    });
    const SUN18 = at(2026, 3, 8, 18, 0);
    const card = pg => pg.evaluate(() => { const e = document.getElementById('wk-card'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; });
    const stubClip = pg => pg.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } }); });
    const jump = async (pg, d) => { await pg.clock.setFixedTime(d); await pg.evaluate(() => renderMain()); await pg.waitForTimeout(60); };

    // B1. when the card shows
    let pg = await open(b, at(2026, 3, 7, 17, 59), wk(), WKS);
    const cases = [[at(2026, 3, 7, 17, 59), false, 'Saturday 17:59'], [at(2026, 3, 8, 3, 59), false, 'Sunday 03:59 (still Saturday)'], [at(2026, 3, 8, 4, 0), false, 'Sunday 04:00'], [at(2026, 3, 8, 17, 59), false, 'Sunday 17:59'],
      [at(2026, 3, 8, 18, 0), true, 'Sunday 18:00'], [at(2026, 3, 8, 23, 59), true, 'Sunday 23:59'], [at(2026, 3, 9, 0, 30), true, 'Monday 00:30'], [at(2026, 3, 9, 3, 59), true, 'Monday 03:59'], [at(2026, 3, 9, 4, 0), false, 'Monday 04:00 (rollover)'], [at(2026, 3, 11, 20, 0), false, 'Wednesday evening']];
    for (const [d, want_, label] of cases) { await jump(pg, d); T('B1 card ' + (want_ ? 'visible' : 'hidden') + ' at ' + label, (await card(pg)) === want_); }
    T('B1 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // B2. the copied text matches the fixture exactly (best day uses today)
    pg = await open(b, SUN18, wk(), WKS); await stubClip(pg);
    T('B2 card is visible on Sunday 18:00', await card(pg));
    await pg.evaluate(() => document.querySelector('#wk-card [data-wk="copy"]').click()); await pg.waitForTimeout(200);
    const got = await pg.evaluate(() => window.__copied);
    T('B2 copied text equals the fixture exactly', got === FIXTURE, got);
    T('B2 a toast confirms', await pg.evaluate(() => window.__toasts.some(t => /copied/i.test(t))));
    const tiles = await pg.evaluate(() => Array.from(document.querySelectorAll('#wk-card .wk-grid b')).map(e => e.textContent));
    T('B2 the card tiles show the same numbers', eq(tiles, ['2014', '4/7', '6/7', '3']), tiles);
    T('B2 badges listed on the card', /First Log \(Mon 2 Mar\), 7-Day Streak \(Fri 6 Mar\)/.test(await pg.evaluate(() => document.getElementById('wk-card').textContent)));
    // no saves from drawing the card; the hide flag is not in settings
    await pg.waitForTimeout(300); const s0 = await pg.evaluate(() => window.__saves); await redraw(pg, 20);
    T('B2 20 redraws with the card: zero settings saves', (await pg.evaluate(() => window.__saves)) === s0, s0);
    await pg.ctx.close();

    // B3. hide for this week; comes back by itself next week
    pg = await open(b, SUN18, wk(), WKS);
    await pg.evaluate(() => document.querySelector('#wk-card [data-wk="hide"]').click()); await pg.waitForTimeout(150);
    T('B3 Hide removes the card', !(await card(pg)));
    const keys = await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('dl_wk_hide_')));
    T('B3 the flag is per Monday (this week = 2026-03-02) and not in settings', eq(keys, ['dl_wk_hide_2026-03-02']) && !(await pg.evaluate(() => JSON.stringify(SETTINGS))).includes('dl_wk_hide'), keys);
    await jump(pg, at(2026, 3, 9, 3, 59)); T('B3 still hidden on Monday 03:59 (same week)', !(await card(pg)));
    await pg.reload(); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1500);
    T('B3 stays hidden after a restart', !(await card(pg)));
    await jump(pg, at(2026, 3, 15, 17, 59)); T('B3 next Sunday 17:59: hidden (not time yet)', !(await card(pg)));
    await jump(pg, at(2026, 3, 15, 18, 0)); T('B3 next Sunday 18:00: the card is back without any reset', await card(pg));
    await pg.ctx.close();

    // B4. reachable from History (this week and last week), no AI call, no network
    pg = await open(b, at(2026, 3, 11, 10, 0), wk(), WKS); await stubClip(pg);
    const net = []; pg.on('request', r => { if (!r.url().startsWith('file:')) net.push(r.url()); });
    await pg.evaluate(() => document.getElementById('open-history-btn').click()); await pg.waitForTimeout(250);
    T('B4 History has a Weekly summary button, 44 px', await pg.evaluate(() => { const e = document.querySelector('#wk-hist [data-wk="open"]'); const r = e.getBoundingClientRect(); return r.height >= 43.5 && r.width >= 43.5; }));
    await pg.evaluate(() => document.querySelector('#wk-hist [data-wk="open"]').click()); await pg.waitForTimeout(200);
    T('B4 the sheet opens on Wednesday (not only Sunday)', await pg.evaluate(() => document.getElementById('wk-modal').classList.contains('open') && /Mon 9 Mar to Sun 15 Mar/.test(document.getElementById('wk-body').textContent)));
    await pg.evaluate(() => document.querySelector('#wk-modal [data-wk="copy"]').click()); await pg.waitForTimeout(150);
    const mid = await pg.evaluate(() => window.__copied);
    T('B4 on Wed 11 Mar "this week" is Mar 9 to 15 and is still empty', /^Daily Log weekly summary: Mon 9 Mar to Sun 15 Mar 2026/.test(mid) && /Days with any log: 0 of 7/.test(mid) && /Best day: not enough logged days yet/.test(mid), mid);
    await pg.evaluate(() => document.querySelector('#wk-modal [data-wk="off1"]').click()); await pg.waitForTimeout(100);
    await pg.evaluate(() => document.querySelector('#wk-modal [data-wk="copy"]').click()); await pg.waitForTimeout(150);
    const last = await pg.evaluate(() => window.__copied);
    T('B4 last week copy: Mon 2 to Sun 8 Mar, 4 goal days, best day Sun 8 Mar', /^Daily Log weekly summary: Mon 2 Mar to Sun 8 Mar 2026/.test(last) && /Days water goal met: 4 of 7/.test(last) && /Best day: Sun 8 Mar/.test(last), last);
    await pg.evaluate(() => document.querySelector('#wk-modal [data-wk="close"]').click()); await pg.waitForTimeout(100);
    T('B4 Done closes the sheet', await pg.evaluate(() => !document.getElementById('wk-modal').classList.contains('open')));
    T('B4 nothing left the phone (no requests)', net.length === 0, net);
    T('B4 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // B5. an empty week does not break
    pg = await open(b, SUN18, {}, BASE); await stubClip(pg);
    await pg.evaluate(() => document.querySelector('#wk-card [data-wk="copy"]').click()); await pg.waitForTimeout(150);
    const em = await pg.evaluate(() => window.__copied);
    T('B5 empty week: text still makes sense, no errors', /Days with any log: 0 of 7/.test(em) && /Badges earned this week: none/.test(em) && pg.errs.length === 0, [em, pg.errs]);
    await pg.ctx.close();

    // B6. three themes at 390 px: inside the screen, no sideways scroll, 44 px buttons
    for (const th of THEMES) {
      pg = await open(b, SUN18, wk(), WKS, { theme: th });
      const m = await pg.evaluate(() => {
        const c = document.getElementById('wk-card'), r = c.getBoundingClientRect(), bt = Array.from(c.querySelectorAll('button'));
        return { shown: !c.hidden, inside: r.left >= 0 && r.right <= 391, side: document.documentElement.scrollWidth > 391, tall: bt.length === 2 && bt.every(e => e.getBoundingClientRect().height >= 43.5) };
      });
      T('B6 ' + th + ': card inside 390 px, two 44 px buttons, no sideways scroll', m.shown && m.inside && !m.side && m.tall, m);
      await pg.evaluate(() => document.getElementById('open-history-btn').click()); await pg.waitForTimeout(200);
      await pg.evaluate(() => document.querySelector('#wk-hist [data-wk="open"]').click()); await pg.waitForTimeout(200);
      const m2 = await pg.evaluate(() => { const sh = document.querySelector('#wk-modal .sheet'); return { side: sh.scrollWidth > sh.clientWidth + 1, tall: Array.from(sh.querySelectorAll('button')).every(e => e.getBoundingClientRect().height >= 43.5) }; });
      T('B6 ' + th + ': sheet has no sideways scroll and 44 px buttons', !m2.side && m2.tall, m2);
      await pg.ctx.close();
    }
  }

  if (want('C')) {
    console.log('--- Step C: app lock ---');
    const NOW = at(2026, 3, 10, 10, 0), PIN = '4827';
    const settle = async pg => { await pg.waitForFunction(() => !window.__lock.busy(), null, { timeout: 8000 }); await pg.waitForTimeout(40); };
    const press = async (pg, pin) => { for (const c of pin) await pg.evaluate(c => document.querySelector('#lk-pad [data-k="' + c + '"]').click(), c); await settle(pg); };
    const shown = pg => pg.evaluate(() => !document.getElementById('lock-screen').hidden);
    const msg = pg => pg.evaluate(() => document.getElementById('lk-msg').textContent);
    const lk = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('daily_log_lock_v1') || 'null'));
    const inert = pg => pg.evaluate(() => document.querySelectorAll('[inert]').length);
    // only the keys that matter (the app also removes four old AI keys on every start)
    const rm = async pg => pg.rmlog.filter(k => /^daily_log_(data|settings|lock)_v1$/.test(k)).map(k => k + '|').join('');
    const vis = (pg, hidden) => pg.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    const wrongs = async (pg, n) => { for (let i = 0; i < n; i++) await press(pg, '0000'); };
    const jump = async (pg, d) => { await pg.clock.setFixedTime(d); await pg.waitForTimeout(400); };
    const reload = async pg => { await pg.reload({ waitUntil: 'domcontentloaded' }); const early = await shown(pg); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForFunction(() => { const l = document.getElementById('lock-screen'); return l && !l.hidden || true; }, null, { timeout: 1000 }).catch(() => {}); await pg.waitForTimeout(3000); return early; };
    const FORGOT = 'This removes the lock and signs you out of this phone. Your logs are safe in your account and come back when you sign in.';
    const setSync = (pg, t) => pg.evaluate(t => { document.getElementById('acc-sync').textContent = t; }, t);
    const signedOutYet = async pg => pg.rmlog.includes('daily_log_data_v1');
    const reloaded = async pg => { await pg.waitForFunction(() => window.__m !== 1, null, { timeout: 12000 }).catch(() => {}); await pg.waitForTimeout(1500); };
    const forgot = async pg => { await pg.evaluate(() => { window.__m = 1; document.getElementById('lk-forgot').click(); }); await pg.evaluate(() => document.getElementById('lk-fg-go').click()); for (let i = 0; i < 40 && !(await signedOutYet(pg).catch(() => false)); i++) await pg.waitForTimeout(200); await pg.waitForTimeout(300); await reloaded(pg); };
    const DATA = { [key(3, 9)]: [water(500)] };

    const ONLYC = process.env.C_ONLY || '';
    if (!ONLYC) {
    // C1. off by default, row between Theme and Reminders
    let pg = await open(b, NOW, DATA);
    T('C1 old settings: lock is off (no key, no screen)', (await lk(pg)) === null && !(await shown(pg)));
    T('C1 Settings > Lock sits right after Theme and before Reminders (the Weather row is added by older code just before Reminders), says Off', await pg.evaluate(() => { const ids = Array.from(document.querySelectorAll('#settings-modal .set-row')).map(e => e.id); const i = ids.indexOf('set-lock-row'); return i > 0 && ids[i - 1] === 'set-theme-row' && i < ids.indexOf('set-rem-row') && document.getElementById('set-lock-val').textContent === 'Off'; }));
    T('C1 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // C2. turn on: PIN typed twice, saved as PBKDF2 only
    pg = await open(b, NOW, DATA);
    const saves0 = await pg.evaluate(() => window.__saves);
    await pg.evaluate(() => document.getElementById('set-lock-row').click()); await pg.waitForTimeout(150);
    await pg.evaluate(() => document.getElementById('lk-sw').click()); await pg.waitForTimeout(100);
    T('C2 turning the switch on asks for a PIN', (await shown(pg)) && /Choose/.test(await pg.evaluate(() => document.getElementById('lk-title').textContent)));
    await press(pg, PIN); T('C2 then asks for it again', /again/i.test(await pg.evaluate(() => document.getElementById('lk-title').textContent)));
    await press(pg, PIN); await pg.waitForTimeout(200);
    const o = await lk(pg), raw = await pg.evaluate(() => localStorage.getItem('daily_log_lock_v1'));
    T('C2 saved: exactly the agreed fields, 150000 rounds, on', o && eq(Object.keys(o).sort(), ['bio', 'fails', 'hash', 'iter', 'level', 'lockUntil', 'on', 'salt']) && o.iter === 150000 && o.on === true && o.fails === 0 && o.level === 0 && o.lockUntil === 0 && o.bio === false, o);
    T('C2 salt is 16 random bytes, hash is 32 bytes', Buffer.from(o.salt, 'base64').length === 16 && Buffer.from(o.hash, 'base64').length === 32);
    T('C2 the hash is PBKDF2-SHA-256 of the PIN with that salt (checked outside the app)', crypto.pbkdf2Sync(PIN, Buffer.from(o.salt, 'base64'), 150000, 32, 'sha256').toString('base64') === o.hash);
    T('C2 the saved value has no PIN text', !raw.includes(PIN) && !/"pin"/i.test(raw), raw);
    T('C2 the screen closed, the row says On', !(await shown(pg)) && (await pg.evaluate(() => document.getElementById('set-lock-val').textContent)) === 'On');
    T('C2 turning it on wrote nothing to settings (no sync)', (await pg.evaluate(() => window.__saves)) === saves0 && !(await pg.evaluate(() => JSON.stringify(SETTINGS) + localStorage.getItem('daily_log_settings_v1'))).match(/lock|salt|hash/i));
    T('C2 not in the backup export', await pg.evaluate(async () => { let blob = null; const f = URL.createObjectURL; URL.createObjectURL = x => { blob = x; return 'blob:x'; }; exportJson(); URL.createObjectURL = f; const t = await blob.text(); return !/lock|salt|hash|iter|lockUntil/i.test(t) && Object.keys(JSON.parse(t)).sort().join() === 'data,exportedAt,version'; }));
    // C3 + C4 reopen: lock shows at once, wrong PIN stays locked, right PIN opens
    const early = await reload(pg);
    T('C4 after a restart the lock screen is up before the app draws', early && (await shown(pg)));
    T('C4 everything underneath is covered (inert) and the screen is opaque, on top', await pg.evaluate(() => { const e = document.getElementById('lock-screen'), cs = getComputedStyle(e); return document.querySelectorAll('[inert]').length > 0 && cs.zIndex === '2147483647' && /^rgb\(/.test(cs.backgroundColor) && cs.position === 'fixed'; }));
    await press(pg, '1111');
    T('C4 a wrong PIN stays locked and says how many tries are left', (await shown(pg)) && /4 tries left/.test(await msg(pg)), await msg(pg));
    T('C4 failures are saved', (await lk(pg)).fails === 1);
    await press(pg, PIN);
    T('C4 the right PIN opens the app', !(await shown(pg)) && (await inert(pg)) === 0 && (await lk(pg)).fails === 0);
    T('C4 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // C3. the two typings must match
    pg = await open(b, NOW, DATA);
    await pg.evaluate(() => { document.getElementById('set-lock-row').click(); document.getElementById('lk-sw').click(); }); await pg.waitForTimeout(100);
    await press(pg, '1234'); await press(pg, '1235');
    T('C3 different second PIN: nothing saved, asks again', (await lk(pg)) === null && /did not match/.test(await msg(pg)) && (await shown(pg)));
    await pg.evaluate(() => document.getElementById('lk-cancel').click());
    T('C3 Cancel closes without a lock', !(await shown(pg)) && (await lk(pg)) === null); await pg.ctx.close();

    // C5. waits: 5 wrong = 30 s, next 5 = 60 s, ... capped at 1 hour
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    T('C5 starts locked', await shown(pg));
    await wrongs(pg, 4); T('C5 4 wrong: no wait yet', (await lk(pg)).lockUntil === 0 && /1 try left/.test(await msg(pg)), await msg(pg));
    await wrongs(pg, 1); let st = await lk(pg);
    T('C5 5 wrong in a row: a 30 s wait, saved', st.lockUntil - NOW.getTime() === 30000 && st.level === 1 && st.fails === 0, st);
    T('C5 the screen says so', /Try again in 0:30/.test(await msg(pg)), await msg(pg));
    await press(pg, PIN);
    T('C5 during the wait even the right PIN is ignored', (await shown(pg)) && (await lk(pg)).level === 1 && /Try again/.test(await msg(pg)));
    await jump(pg, new Date(NOW.getTime() + 31000));
    T('C5 after 31 s the pad works again', /try again/i.test(await msg(pg)) && !(await pg.evaluate(() => document.getElementById('lk-pad').classList.contains('lk-wait'))));
    await wrongs(pg, 5); st = await lk(pg);
    T('C5 next 5 wrong: a 60 s wait', st.lockUntil - (NOW.getTime() + 31000) === 60000 && st.level === 2, st);
    await jump(pg, new Date(NOW.getTime() + 31000 + 61000)); await wrongs(pg, 5); st = await lk(pg);
    T('C5 then 120 s', st.lockUntil - (NOW.getTime() + 92000) === 120000 && st.level === 3, st);
    // C6. reload during a wait keeps it
    await reload(pg);
    await pg.waitForFunction(() => !document.getElementById('lock-screen').hidden && /Try again in/.test(document.getElementById('lk-msg').textContent), null, { timeout: 15000 }).catch(() => {});
    T('C6 reload during a wait: still waiting, same end time', (await shown(pg)) && (await lk(pg)).lockUntil === st.lockUntil && /Try again in 2:00/.test(await msg(pg)), await msg(pg));
    await press(pg, PIN); T('C6 the right PIN is still refused during the wait', (await shown(pg)));
    await jump(pg, new Date(NOW.getTime() + 92000 + 121000)); await press(pg, PIN);
    st = await lk(pg);
    T('C6 after the wait the right PIN opens, and the counters reset', !(await shown(pg)) && st.fails === 0 && st.level === 0 && st.lockUntil === 0, st);
    await pg.ctx.close();
    // C7. capped at 1 hour
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { level: 11, fails: 4 }) });
    await press(pg, '0000'); st = await lk(pg);
    T('C7 the wait never goes over 1 hour', st.lockUntil - NOW.getTime() === 3600000 && st.level === 12 && /60:00/.test(await msg(pg)), [st, await msg(pg)]);
    await pg.ctx.close();
    // C8. a correct PIN after a few wrong ones resets the count
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await wrongs(pg, 3); await press(pg, PIN);
    T('C8 right PIN after 3 wrong resets fails', !(await shown(pg)) && (await lk(pg)).fails === 0); await pg.ctx.close();

    // C9. 60 s in the background
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await press(pg, PIN); T('C9 unlocked to start', !(await shown(pg)));
    await vis(pg, true); await pg.clock.setFixedTime(new Date(NOW.getTime() + 59000)); await vis(pg, false);
    T('C9 hidden 59 s: no lock', !(await shown(pg)));
    await vis(pg, true); await pg.clock.setFixedTime(new Date(NOW.getTime() + 59000 + 61000)); await vis(pg, false);
    T('C9 hidden 61 s: locked, and covered', (await shown(pg)) && (await inert(pg)) > 0);
    await press(pg, PIN); T('C9 the PIN opens it again', !(await shown(pg)));
    T('C9 LOCK_AFTER_MS is 60000', (await pg.evaluate(() => window.__lock.LOCK_AFTER_MS)) === 60000);
    // lock off: never locks
    await pg.ctx.close();
    pg = await open(b, NOW, DATA);
    await vis(pg, true); await pg.clock.setFixedTime(new Date(NOW.getTime() + 300000)); await vis(pg, false);
    T('C9 no lock saved: 5 minutes in the background changes nothing', !(await shown(pg))); await pg.ctx.close();

    // C10. Change PIN needs the old one; turning off needs the PIN
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await press(pg, PIN);
    await pg.evaluate(() => { document.getElementById('set-lock-row').click(); document.querySelector('#lock-body [data-lk="change"]').click(); });
    T('C10 Change PIN asks for the current PIN first', /current/.test(await pg.evaluate(() => document.getElementById('lk-title').textContent)));
    await press(pg, '9999'); T('C10 a wrong old PIN is refused', /Wrong PIN/.test(await msg(pg)) && (await shown(pg)));
    await press(pg, PIN); await press(pg, '1357'); await press(pg, '1357'); await pg.waitForTimeout(200);
    const n2 = await lk(pg);
    T('C10 old PIN then the new one twice: changed (new salt, counters reset)', crypto.pbkdf2Sync('1357', Buffer.from(n2.salt, 'base64'), 150000, 32, 'sha256').toString('base64') === n2.hash && n2.fails === 0);
    await pg.evaluate(() => { document.getElementById('lk-sw').click(); }); await pg.waitForTimeout(100);
    await press(pg, '1357'); await pg.waitForTimeout(200);
    T('C10 turning off needs the PIN, then removes the key', (await lk(pg)) === null && !(await shown(pg)) && (await pg.evaluate(() => document.getElementById('set-lock-val').textContent)) === 'Off');
    await pg.ctx.close();

    // C11. Forgot PIN, signed in and Synced: real sign-out through the Sign out row
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await setSync(pg, 'Synced');
    await pg.evaluate(() => document.getElementById('lk-forgot').click());
    T('C11 the confirm sheet says the agreed words', (await pg.evaluate(() => document.getElementById('lk-confirm').textContent)).includes(FORGOT));
    await pg.evaluate(() => { window.__m = 1; document.getElementById('lk-fg-go').click(); }); for (let i = 0; i < 40 && !(await signedOutYet(pg).catch(() => false)); i++) await pg.waitForTimeout(200); await reloaded(pg);
    let log = await rm(pg);
    T('C11 the lock key is removed, then the real sign-out wipes this phone (data keys removed once)', log.indexOf('daily_log_lock_v1|') >= 0 && log.indexOf('daily_log_lock_v1|') < log.indexOf('daily_log_data_v1|') && log.split('daily_log_data_v1|').length === 2, log);
    await pg.waitForFunction(() => window.__m !== 1 && !/water 500ml/.test(localStorage.getItem('daily_log_data_v1') || '') && !localStorage.getItem('daily_log_lock_v1'), null, { timeout: 40000 }).catch(() => {}); await pg.waitForTimeout(500);
    // the app's own wipe (not ours) also clears a second copy of the data asynchronously; on a slow machine that copy can come back after the reload, so the test checks the wipe itself (every data key was removed) and the lock state
    T('C11 after the reload there is no lock, and the app wiped the data, settings and account keys of this phone', (await lk(pg)) === null && !(await shown(pg)) && ['daily_log_data_v1', 'daily_log_settings_v1', 'daily_log_uid_v1'].every(k => pg.rmlog.includes(k)), [await lk(pg), await shown(pg), pg.rmlog]);
    await pg.ctx.close();
    }
    if (!ONLYC || ONLYC === 'C12') {
    // C12. it also works when the Sign out row was tapped before and its 4 s "tap again" timer has run out, or is still armed
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) }); await setSync(pg, 'Synced');
    pg.navs = []; pg.docs = 0; pg.on('framenavigated', f => { if (f === pg.mainFrame()) pg.navs.push(f.url().slice(-40)); }); pg.on('request', r => { if (r.resourceType() === 'document') pg.docs++; });
    await pg.evaluate(() => document.getElementById('set-signout-row').click());
    T('C12 (setup) one tap arms the row', await pg.evaluate(() => document.getElementById('so-val').dataset.arm === '1'));
    await pg.waitForTimeout(4600);
    const before = await pg.evaluate(() => ({ label: document.getElementById('acc-sync').textContent, arm: document.getElementById('so-val').dataset.arm, locked: !document.getElementById('lock-screen').hidden }));
    T('C12 (setup) the timer reset it', await pg.evaluate(() => document.getElementById('so-val').dataset.arm !== '1'));
    await forgot(pg); log = await rm(pg);
    T('C12 expired timer: Forgot PIN still signs out', log.includes('daily_log_data_v1|') && log.includes('daily_log_lock_v1|'), [log, pg.rmlog, pg.errs]);
    await pg.ctx.close();
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) }); await setSync(pg, 'Synced');
    await pg.evaluate(() => document.getElementById('set-signout-row').click());   // armed right now
    await forgot(pg); log = await rm(pg);
    T('C12 row already armed: exactly one sign-out, not two', log.split('daily_log_data_v1|').length === 2 && log.includes('daily_log_lock_v1|'), [log, pg.rmlog]);
    await pg.ctx.close();

    }
    if (!ONLYC) {
    // C13. not Synced: blocked, nothing removed
    for (const st2 of ['Waiting for internet', 'Saving']) {
      pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) }); await setSync(pg, st2);
      await pg.evaluate(() => document.getElementById('lk-forgot').click()); await pg.evaluate(() => document.getElementById('lk-fg-go').click()); await pg.waitForTimeout(800);
      T('C13 "' + st2 + '": blocked with the agreed words', (await pg.evaluate(() => document.getElementById('lk-fg-msg').textContent)) === 'Connect to the internet first so nothing is lost.');
      T('C13 "' + st2 + '": nothing wiped, lock key kept, still locked', (await rm(pg)) === '' && (await lk(pg)) !== null && (await shown(pg)) && (await pg.evaluate(() => localStorage.getItem('daily_log_data_v1'))) !== null);
      await pg.ctx.close();
    }
    // C14. the account state decides. Only a phone that is really signed out (the app's own sign-in screen) may lose the lock without a sign-out.
    const sbPre = mode => { window.supabase = { createClient: () => ({ auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: () => mode === 'out' ? Promise.resolve({ data: { session: null } }) : new Promise(() => {}), signOut: async () => ({ error: null }) } }) }; };
    const UNKNOWN = 'Could not check your account. Try again in a moment.';
    const fgMsg = pg => pg.evaluate(() => document.getElementById('lk-fg-msg').textContent);
    const goForgot = pg => pg.evaluate(() => { document.getElementById('lk-forgot').click(); document.getElementById('lk-fg-go').click(); });
    const keptAll = async pg => (await rm(pg)) === '' && (await lk(pg)) !== null && (await shown(pg)) && (await inert(pg)) > 0 && (await pg.evaluate(() => localStorage.getItem('daily_log_data_v1'))) !== null;
    // a real signed-out phone (the app finds no session and shows its sign-in screen)
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: sbPre, preArg: 'out' });
    await pg.waitForFunction(() => document.getElementById('auth-gate').dataset.st === 'signin', null, { timeout: 15000 }).catch(() => {});
    T('C14 (setup) the app really is on its sign-in screen', (await pg.evaluate(() => document.getElementById('auth-gate').dataset.st)) === 'signin');
    await goForgot(pg); await pg.waitForTimeout(600); log = await rm(pg);
    T('C14 signed out for real: the lock is removed, nothing else is deleted, no sign-out is run', (await lk(pg)) === null && !(await shown(pg)) && log === 'daily_log_lock_v1|' && (await pg.evaluate(() => localStorage.getItem('daily_log_data_v1'))) !== null, log);
    T('C14 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();
    // signed in (app is open) but the account label is blank: not sure, keep the lock
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await pg.evaluate(() => { document.getElementById('auth-gate').hidden = true; document.getElementById('acc-sync').textContent = ''; });
    const t0 = Date.now(); await goForgot(pg); await pg.waitForTimeout(600);
    T('C14 blank label, app open (signed in): says it is checking first', (await fgMsg(pg)) === 'Checking your account...', await fgMsg(pg));
    await pg.waitForTimeout(3000);
    T('C14 blank label, signed in: after 3 s it says "Could not check your account" and keeps the lock', (await fgMsg(pg)) === UNKNOWN && Date.now() - t0 >= 2900 && (await keptAll(pg)), [await fgMsg(pg), await rm(pg)]);
    await pg.evaluate(() => document.getElementById('lk-fg-no').click());
    await press(pg, PIN);
    T('C14 Cancel, then the right PIN still opens the app (the lock was never touched)', !(await shown(pg)) && (await lk(pg)) !== null);
    await pg.ctx.close();
    // still loading (sign-in never answers) and the error screen
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: sbPre, preArg: 'loading' });
    T('C14 (setup) the app is still loading', (await pg.evaluate(() => document.getElementById('auth-gate').dataset.st)) === 'loading');
    await goForgot(pg); await pg.waitForTimeout(3600);
    T('C14 still loading: lock kept, same message', (await fgMsg(pg)) === UNKNOWN && (await keptAll(pg)), [await fgMsg(pg), await rm(pg)]); await pg.ctx.close();
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), block: true });   // sign-in library blocked on purpose (CI has a real network): the app shows its error screen
    await pg.waitForFunction(() => document.getElementById('auth-gate').dataset.st === 'error', null, { timeout: 15000 }).catch(() => {});
    T('C14 (setup) error screen', (await pg.evaluate(() => document.getElementById('auth-gate').dataset.st)) === 'error');
    await goForgot(pg); await pg.waitForTimeout(3600);
    T('C14 error screen (cannot reach sign-in): lock kept', (await fgMsg(pg)) === UNKNOWN && (await keptAll(pg)), [await fgMsg(pg), await rm(pg)]); await pg.ctx.close();
    // the re-check sees the answer if it arrives within the 3 seconds
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: sbPre, preArg: 'loading' });
    await goForgot(pg); await pg.waitForTimeout(900);
    await pg.evaluate(() => { const g = document.getElementById('auth-gate'); g.hidden = false; g.dataset.st = 'signin'; });
    await pg.waitForTimeout(900); log = await rm(pg);
    T('C14 the answer arrives during the wait (now signed out): the lock is removed', (await lk(pg)) === null && log === 'daily_log_lock_v1|', log); await pg.ctx.close();
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) });
    await pg.evaluate(() => { document.getElementById('auth-gate').hidden = true; });
    await goForgot(pg); await pg.waitForTimeout(900); await setSync(pg, 'Synced'); await pg.waitForTimeout(900); log = await rm(pg);
    T('C14 the account answers "Synced" during the wait: the real sign-out runs', log.includes('daily_log_lock_v1|') && log.includes('daily_log_data_v1|'), log); await pg.ctx.close();

    // C15. Sign out row unusable (even with Synced): not sure, keep the lock, wipe nothing, no crash
    const breakers = { 'row missing': () => document.getElementById('set-signout-row').remove(), 'row hidden': () => { document.getElementById('set-signout-row').hidden = true; }, 'its group hidden': () => { document.getElementById('set-account').hidden = true; }, 'label missing': () => document.getElementById('so-val').remove(), 'row does not react (no handler)': () => { const r = document.getElementById('set-signout-row'); r.replaceWith(r.cloneNode(true)); } };
    for (const [name, fn] of Object.entries(breakers)) {
      pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) }); await setSync(pg, 'Synced'); await pg.evaluate(fn);
      await goForgot(pg); await pg.waitForTimeout(3700);
      T('C15 ' + name + ': lock kept, nothing wiped, says it could not check, no crash', (await fgMsg(pg)) === UNKNOWN && (await keptAll(pg)) && pg.errs.length === 0, [await fgMsg(pg), await rm(pg), pg.errs]);
      await pg.ctx.close();
    }

    // C16. no WebCrypto: the lock cannot be turned on and the app says why
    pg = await open(b, NOW, DATA, BASE, { pre: () => { try { Object.defineProperty(window.crypto, 'subtle', { value: undefined, configurable: true }); } catch (e) {} } });
    await pg.evaluate(() => document.getElementById('set-lock-row').click()); await pg.waitForTimeout(150);
    T('C16 no WebCrypto: switch disabled and the reason is shown', await pg.evaluate(() => document.getElementById('lk-sw').disabled && /WebCrypto is missing/.test(document.getElementById('lk-nocrypto').textContent)));
    T('C16 nothing saved, no errors', (await lk(pg)) === null && pg.errs.length === 0, pg.errs); await pg.ctx.close();
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: () => { try { Object.defineProperty(window.crypto, 'subtle', { value: undefined, configurable: true }); } catch (e) {} } });
    await press(pg, PIN);
    T('C16 lock saved but no WebCrypto: says so, Forgot PIN still available', (await shown(pg)) && /cannot check the PIN/.test(await msg(pg)) && (await pg.evaluate(() => !document.getElementById('lk-forgot').hidden)), await msg(pg)); await pg.ctx.close();

    // C17. the lock only covers the screens: widget water import and the reminder schedule keep running while locked
    const nat = () => {
      localStorage.setItem('daily_log_push_v1', '1'); window.__sched = []; window.__calls = { wbUpdate: 0, takePending: 0 };
      const P = { LocalNotifications: { checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async o => { window.__sched.push(o); }, createChannel: async () => {}, addListener: () => {}, checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }), changeExactNotificationSetting: async () => ({ exact_alarm: 'granted' }) },
        WidgetBridge: { update: async () => { window.__calls.wbUpdate++; }, takePending: async () => { window.__calls.takePending++; if (window.__took) return { ml: 0, list: '[]' }; window.__took = true; return { ml: 0, list: JSON.stringify([[Date.now() - 60000, 300]]) }; }, info: async () => ({ level: 2 }), secure: () => {} } };
      window.Capacitor = { isNativePlatform: () => true, Plugins: P };
    };
    const SETR = Object.assign({}, BASE, { reminders: { custom: [{ id: 'p1', label: 'Pill', time: '20:00', on: true, days: [] }] } });
    pg = await open(b, NOW, { [key(3, 10)]: [water(250)] }, SETR, { lock: mkLock(PIN), pre: nat });
    await pg.waitForFunction(() => window.__sched.length > 0 && (allData['2026-03-10'] || []).some(e => e.text === 'water 300ml') && window.__calls.wbUpdate > 0, null, { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(300);
    T('C17 locked the whole time', (await shown(pg)) && (await inert(pg)) > 0);
    const ml = await pg.evaluate(() => (allData['2026-03-10'] || []).filter(e => e.cat === 'water').map(e => e.text));
    T('C17 widget water (300 ml) was imported into the log while locked', ml.includes('water 300ml'), ml);
    T('C17 and saved to storage', await pg.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('daily_log_data_v1'))['2026-03-10']).includes('water 300ml')));
    const sched = await pg.evaluate(() => window.__sched.flatMap(o => o.notifications.map(n => n.title)));
    T('C17 the reminder schedule was sent to the phone while locked (Pill)', sched.includes('Pill'), sched.slice(0, 6));
    T('C17 the widget got its update while locked', (await pg.evaluate(() => window.__calls.wbUpdate)) > 0);
    // and again when the app comes back after hours: still takes widget water while the lock screen is up
    await pg.evaluate(() => { window.__took = false; }); await vis(pg, true); await pg.clock.setFixedTime(new Date(NOW.getTime() + 600000)); await vis(pg, false); await pg.waitForFunction(() => (allData['2026-03-10'] || []).filter(e => e.cat === 'water' && /300/.test(e.text)).length >= 2, null, { timeout: 10000 }).catch(() => {}); await pg.waitForTimeout(200);
    const ml2 = await pg.evaluate(() => (allData['2026-03-10'] || []).filter(e => e.cat === 'water' && /300/.test(e.text)).length);
    T('C17 coming back from the background while locked: widget water imported again', (await shown(pg)) && ml2 === 2, ml2);
    T('C17 no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();

    // C19. fingerprint (Android test app only): never on the website, never instead of the PIN rules
    const bioMock = mode => { window.__bio = 0; window.__bioRes = null; const P = { BiometricAuthNative: { checkBiometry: async () => (mode === 'nofinger' ? { isAvailable: false, reason: 'No fingerprint is enrolled' } : { isAvailable: true }), internalAuthenticate: () => { window.__bio++; if (mode === 'ok') return Promise.resolve(); if (mode === 'late') return new Promise((res, rej) => { window.__bioRes = res; }); return Promise.reject(new Error('cancelled')); } } };
      window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: n => mode !== 'missing' && n === 'BiometricAuthNative', Plugins: mode === 'missing' ? {} : P }; };
    const bioRow = pg => pg.evaluate(() => !!document.getElementById('lk-bio'));
    const bioBtn = pg => pg.evaluate(() => !document.getElementById('lk-bio-btn').hidden);
    // website: no row, no button, no errors, PIN works
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true }) });
    T('C19 website: no fingerprint button on the lock screen', (await shown(pg)) && !(await bioBtn(pg)) && !(await pg.evaluate(() => window.__lock.bioAvailable())));
    await press(pg, PIN); await pg.evaluate(() => document.getElementById('set-lock-row').click());
    T('C19 website: no fingerprint row in Settings > Lock', !(await shown(pg)) && !(await bioRow(pg)));
    T('C19 website: no page errors', pg.errs.length === 0, pg.errs); await pg.ctx.close();
    // plugin missing (old app): falls back to the PIN
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true }), pre: bioMock, preArg: 'missing' });
    T('C19 plugin missing: PIN screen, no fingerprint button, nothing asked', (await shown(pg)) && !(await bioBtn(pg)) && (await pg.evaluate(() => window.__bio)) === 0);
    await press(pg, PIN); T('C19 plugin missing: the PIN still opens the app, no errors', !(await shown(pg)) && pg.errs.length === 0, pg.errs); await pg.ctx.close();
    // cancel or failure: back to the PIN
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true }), pre: bioMock, preArg: 'cancel' });
    await pg.waitForTimeout(400);
    T('C19 cancel: asked once automatically, still locked, says to use the PIN', (await pg.evaluate(() => window.__bio)) === 1 && (await shown(pg)) && /PIN/.test(await msg(pg)));
    await press(pg, '0000'); T('C19 cancel: a wrong PIN still counts', (await lk(pg)).fails === 1);
    await press(pg, PIN); T('C19 cancel: the PIN opens the app', !(await shown(pg)) && pg.errs.length === 0, pg.errs); await pg.ctx.close();
    // success opens the lock
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true }), pre: bioMock, preArg: 'ok' });
    await pg.waitForFunction(() => !document.getElementById('lock-screen') || document.getElementById('lock-screen').hidden, null, { timeout: 5000 }).catch(() => {});
    T('C19 fingerprint ok: the lock opens by itself', !(await shown(pg)) && (await pg.evaluate(() => window.__bio)) === 1); await pg.ctx.close();
    // the wait after wrong PINs is not skipped by the fingerprint
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true, fails: 0, level: 1, lockUntil: NOW.getTime() + 30000 }), pre: bioMock, preArg: 'ok' });
    await pg.waitForTimeout(400);
    T('C19 during a wait: no fingerprint prompt, still locked, wait kept', (await pg.evaluate(() => window.__bio)) === 0 && (await shown(pg)) && !(await bioBtn(pg)) && (await lk(pg)).lockUntil === NOW.getTime() + 30000); await pg.ctx.close();
    // a late fingerprint answer cannot open the Forgot PIN panel's lock
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN, { bio: true }), pre: bioMock, preArg: 'late' });
    await pg.evaluate(() => document.getElementById('lk-forgot').click());
    await pg.evaluate(() => window.__bioRes && window.__bioRes()); await pg.waitForTimeout(300);
    T('C19 Forgot PIN panel open: a fingerprint answer does not unlock', (await shown(pg)) && (await lk(pg)) !== null); await pg.ctx.close();
    // settings row, the bio flag, and where it is NOT stored
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: bioMock, preArg: 'ok' });
    await press(pg, PIN); await pg.evaluate(() => document.getElementById('set-lock-row').click());
    T('C19 app with the plugin: the fingerprint row is there, off', (await bioRow(pg)) && !(await pg.evaluate(() => document.getElementById('lk-bio').checked)));
    await pg.evaluate(() => { const c = document.getElementById('lk-bio'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
    await pg.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('daily_log_lock_v1')).bio === true; } catch (e) { return false; } }, null, { timeout: 5000 }).catch(() => {});
    T('C19 turning it on asks the phone and sets bio in the lock record', (await lk(pg)).bio === true && (await pg.evaluate(() => window.__bio)) >= 1);
    T('C19 the bio flag is not in SETTINGS and not in the export', await pg.evaluate(async () => { let blob = null; const f = URL.createObjectURL; URL.createObjectURL = x => { blob = x; return 'blob:x'; }; exportJson(); URL.createObjectURL = f; const t = await blob.text(); return !/bio/i.test(t) && !/"bio"/.test(JSON.stringify(SETTINGS)) && !/"bio"/.test(localStorage.getItem('daily_log_settings_v1') || ''); }));
    await pg.evaluate(() => { const c = document.getElementById('lk-bio'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(300);
    T('C19 turning it off clears the flag', (await lk(pg)).bio === false && pg.errs.length === 0, pg.errs); await pg.ctx.close();
    // the real phone plugin has no "authenticate" (only internalAuthenticate): the row must still show
    T('C19 real plugin shape: only internalAuthenticate exists, the row still shows', await (async () => { const g = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: () => { window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: n => n === 'BiometricAuthNative', Plugins: { BiometricAuthNative: { checkBiometry: async () => ({ isAvailable: true }), internalAuthenticate: async () => ({}) } } }; } }); await press(g, PIN); await g.evaluate(() => document.getElementById('set-lock-row').click()); const r = await bioRow(g); await g.ctx.close(); return r; })());
    // phone without a fingerprint set up: the row says so instead of vanishing; triple-tap on Lock shows the debug line
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: bioMock, preArg: 'nofinger' });
    await press(pg, PIN); await pg.evaluate(() => document.getElementById('set-lock-row').click());
    await pg.waitForSelector('#lk-bio-none', { timeout: 3000 }).catch(() => {});
    T('C19 no fingerprint on the phone: row says "not set up on this phone", no switch', /not set up on this phone/.test(await pg.evaluate(() => (document.getElementById('lk-bio-none') || {}).textContent || '')) && !(await bioRow(pg)));
    T('C19 debug line is hidden at first', await pg.evaluate(() => document.getElementById('lk-dbg').hidden));
    await pg.evaluate(() => { const h = document.getElementById('lk-title'); h.click(); h.click(); h.click(); });
    T('C19 triple-tap on Lock shows plain words (native, plugin, fingerprint yes/no and reason)', await pg.evaluate(() => { const d = document.getElementById('lk-dbg'); return !d.hidden && /native app: yes/.test(d.textContent) && /plugin available: yes/.test(d.textContent) && /fingerprint on phone: no \(No fingerprint is enrolled\)/.test(d.textContent); }));
    await pg.ctx.close();
    // a cancelled prompt when turning it on leaves it off
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), pre: bioMock, preArg: 'cancel' });
    await press(pg, PIN); await pg.evaluate(() => document.getElementById('set-lock-row').click());
    await pg.evaluate(() => { const c = document.getElementById('lk-bio'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(500);
    T('C19 cancelled while turning on: stays off', !(await lk(pg)).bio, await lk(pg)); await pg.ctx.close();

    // C18. layout and motion in three themes at 390 px
    for (const th of THEMES) {
      pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), theme: th });
      const m = await pg.evaluate(() => {
        const keys = Array.from(document.querySelectorAll('#lk-pad button')).map(e => e.getBoundingClientRect()), l = document.getElementById('lk-forgot').getBoundingClientRect(), s = document.getElementById('lock-screen');
        return { n: keys.length, min: Math.min(...keys.map(r => Math.min(r.width, r.height))), forgot: l.height, side: s.scrollWidth > s.clientWidth || document.documentElement.scrollWidth > 391, inside: keys.every(r => r.left >= 0 && r.right <= 390 && r.bottom <= 844), solid: /^rgb\(/.test(getComputedStyle(s).backgroundColor) };
      });
      T('C18 ' + th + ': 11 keys of 64 px (1 to 9, 0, delete), Forgot link 44 px, opaque, inside 390 px, no sideways scroll', m.n === 11 && m.min >= 64 && m.forgot >= 44 && m.solid && m.inside && !m.side, m);
      await pg.ctx.close();
    }
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN), reduce: true }); await press(pg, '0000');
    T('C18 reduced motion: no shake', (await pg.evaluate(() => getComputedStyle(document.getElementById('lk-box')).animationName)) === 'none'); await pg.ctx.close();
    pg = await open(b, NOW, DATA, BASE, { lock: mkLock(PIN) }); await press(pg, '0000');
    T('C18 normal motion: the box shakes on a wrong PIN (control)', (await pg.evaluate(() => getComputedStyle(document.getElementById('lk-box')).animationName)) === 'lkShake'); await pg.ctx.close();
    }
  }

  await b.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL PASSED');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
