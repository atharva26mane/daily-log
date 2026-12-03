// Run: node tests/history-tests.js   (needs playwright)
// Phase 5, part 1: History calendar, search, editing past days (30 days, counted in 4 AM days), best and worst day,
// the done-to-do log (no save on a plain redraw), the AI edit/delete limit, backup round trip, 390 px layout, reduced motion.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h || 0, mi || 0, 0);
const pad = n => String(n).padStart(2, '0');
let seq = 0;
const ent = (cat, text, time, extra) => Object.assign({ id: 'e' + (++seq), text, cat, time, createdAt: 1700000000000 + seq }, extra || {});
const water = (ml, time) => ent('water', 'water ' + ml + 'ml', time || '09:00');
// a day with total water `ml` and `n` entries in all (one water entry plus notes)
const day = (ml, n) => { const a = ml ? [water(ml)] : []; while (a.length < n) a.push(ent('notes', 'note ' + a.length, pad(10 + (a.length % 10)) + ':00')); return a; };
const BASE = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };

async function open(b, when, data, settings, opts) {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.accept());
  await pg.clock.setFixedTime(when);
  await pg.addInitScript(([d, s, th]) => {
    if (!localStorage.getItem('daily_log_data_v1') || window.__reseed) { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); }
    localStorage.setItem('daily_log_theme_v1', th || 'forest'); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10');
    // count every save of settings, and every request to sync
    window.__saves = 0; window.__dirty = 0;
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'daily_log_settings_v1') window.__saves++; return set.call(this, k, v); };
  }, [data || {}, settings || BASE, opts.theme]);
  await pg.goto(FILE);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForTimeout(1800);
  await pg.evaluate(() => { const c = window.__cloud, f = c.dirty; c.dirty = function () { window.__dirty++; return f.apply(this, arguments); }; });
  pg.ctx = ctx; return pg;
}
const goHistory = async pg => { await pg.evaluate(() => document.getElementById('open-history-btn').click()); await pg.waitForTimeout(250); };
const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
const small = (pg, sel) => pg.evaluate(s => Array.from(document.querySelectorAll(s)).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).length, sel);
const raw = (pg, k) => pg.evaluate(k => JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[k] || [], k);

(async () => {
  const b = await chromium.launch();

  // ================= 1. Scoring: exact rules and 7 test cases =================
  {
    const when = at(2026, 3, 10, 10, 0);
    const D = { '2026-03-02': day(2600, 8), '2026-03-03': day(1250, 3), '2026-03-04': day(2000, 15), '2026-02-25': day(2500, 40), '2026-03-05': day(1500, 4), '2026-03-06': day(2500, 5), '2026-03-07': day(2500, 5), '2026-03-08': [], '2026-03-10': day(3000, 3) };
    const todo = (id, done, doneAt) => ({ id, text: id, when: 'today', due: '2026-03-01', time: '', done, doneAt, created: 1 });
    const S = Object.assign({}, BASE, {
      todos: [todo('a1', true, at(2026, 3, 2, 12).getTime()), todo('c1', true, at(2026, 3, 4, 9).getTime()), todo('c2', true, at(2026, 3, 4, 10).getTime()), todo('c3', true, at(2026, 3, 4, 11).getTime()), todo('c4', true, at(2026, 3, 4, 12).getTime()), todo('n1', true, at(2026, 3, 6, 2, 30).getTime()), todo('u1', false, null)],
      doneLog: { '2026-03-03': [] , '2026-03-01': ['pruned1', 'pruned2'] }
    });
    const pg = await open(b, when, D, S);
    const r = await pg.evaluate(() => {
      const P = window.__p5, o = {};
      o.A = P.scoreDay('2026-03-02'); o.B = P.scoreDay('2026-03-03'); o.C = P.scoreDay('2026-03-04'); o.F = P.scoreDay('2026-03-05');
      o.d5 = P.scoreDay('2026-02-25'); o.d6 = P.scoreDay('2026-03-06'); o.d7 = P.scoreDay('2026-03-07'); o.pruned = P.scoreDay('2026-03-01'); o.nightDone = P.doneCount('2026-03-05');
      o.t1 = P.bestWorst(['2026-03-02', '2026-03-03']);
      o.t2 = P.bestWorst(['2026-03-02', '2026-03-04']);
      o.t4 = P.bestWorst(['2026-03-06', '2026-03-07']);
      o.t5 = P.bestWorst(['2026-03-08', '2026-03-10']);
      o.week = P.bestWorst(P.rangeKeys('lastweek'));
      return o;
    });
    T('score 1: A 2600 ml, 8 logs, 1 to-do = 71 (50+16+5)', r.A.score === 71, r.A);
    T('score 1: B 1250 ml, 3 logs = 26 (20+6)', r.B.score === 26, r.B);
    T('best/worst 1: best A, worst B', r.t1.best.k === '2026-03-02' && r.t1.worst.k === '2026-03-03', r.t1);
    T('score 2: C 2000 ml, 15 logs, 4 to-dos = 82 (32+30+20)', r.C.score === 82, r.C);
    T('best/worst 2: best C, worst A', r.t2.best.k === '2026-03-04' && r.t2.worst.k === '2026-03-02');
    T('score 3: 40 logs, goal met, no to-dos = 80 (logs capped at 30)', r.d5.score === 80, r.d5);
    T('best/worst 4: tie 60/60 and same water: best is the LATER day, worst the EARLIER', r.d6.score === 60 && r.d7.score === 60 && r.t4.best.k === '2026-03-07' && r.t4.worst.k === '2026-03-06', r.t4);
    T('best/worst 5: today and an empty day are ignored, so "not enough days"', r.t5.enough === false && r.t5.best === null, r.t5);
    T('score 6: a to-do done at 02:30 on 6 Mar counts for 5 Mar (4 AM day)', r.nightDone === 1, r.nightDone);
    T('score 7: to-dos that were removed from the list but kept in the log still count', r.pruned.todos === 2, r.pruned);
    T('best/worst on a real range (last week) gives a best and a worst', r.week.enough && r.week.best && r.week.worst && r.week.best.k !== r.week.worst.k, r.week);
    T('no page errors (scoring)', pg.errs.length === 0, pg.errs);
    await pg.ctx.close();
  }

  // ================= 1b. Weekly summary rule: today counts in the summary only =================
  {
    const when = at(2026, 3, 15, 19, 0); // Sunday evening
    const D = { '2026-03-09': day(1500, 3), '2026-03-10': day(1250, 3), '2026-03-14': day(1000, 2), '2026-03-15': day(2900, 12) };
    const pg = await open(b, when, D, BASE);
    const r = await pg.evaluate(() => { const P = window.__p5, k = P.weekKeys(0); return { keys: k, normal: P.bestWorst(k), summary: P.bestWorst(k, { includeToday: true }) }; });
    T('week keys run Monday to Sunday', r.keys[0] === '2026-03-09' && r.keys[6] === '2026-03-15', r.keys);
    T('summary rule: Sunday evening, today is NOT counted by the normal rule (best is not Sunday)', r.normal.days.every(d => d.k !== '2026-03-15') && r.normal.best.k !== '2026-03-15', r.normal.best);
    T('summary rule: with includeToday, Sunday is counted and is the best day', r.summary.days.some(d => d.k === '2026-03-15') && r.summary.best.k === '2026-03-15', r.summary.best);
    await pg.ctx.close();
  }

  // ================= 2. The 30-day limit counted in 4 AM days =================
  for (const [label, when, okKey, noKey] of [
    ['10 Mar 10:00', at(2026, 3, 10, 10, 0), '2026-02-08', '2026-02-07'],
    ['10 Mar 03:30 (still the 9th)', at(2026, 3, 10, 3, 30), '2026-02-07', '2026-02-06'],
    ['10 Mar 04:00 (new day)', at(2026, 3, 10, 4, 0), '2026-02-08', '2026-02-07']
  ]) {
    const pg = await open(b, when, {}, BASE);
    const r = await pg.evaluate(([a, c]) => ({ ok: window.__p5.canEdit(a), no: window.__p5.canEdit(c), today: window.__p5.canEdit(getTodayKey()), future: window.__p5.canEdit('2999-01-01') }), [okKey, noKey]);
    T('30-day limit at ' + label + ': ' + okKey + ' editable, ' + noKey + ' view only', r.ok === true && r.no === false && r.today === true && r.future === false, r);
    await pg.ctx.close();
  }

  // ================= 3. Calendar, search, editing past days (UI) =================
  const CUSTOM = { catCustom: [{ id: 'c1', name: 'Yoga', keywords: ['yoga'], color: '#e07a5f' }] };
  const mk = () => ({
    '2026-03-09': [water(3000, '08:00'), ent('food', 'idli 3 sambar', '08:30'), ent('c1', 'yoga 20 min', '07:00')],
    '2026-03-08': [water(2500, '09:00')],
    '2026-03-07': [water(2500, '09:00'), ent('notes', 'old note', '10:00')],
    '2026-03-05': [ent('symptoms', 'headache after lunch', '14:00'), ent('water', 'water 200ml', '15:00')],
    '2026-02-20': [ent('food', 'dosa', '08:00')],
    '2026-02-08': [ent('food', 'edge dosa', '08:15')],
    '2026-02-07': [ent('food', 'old idli', '08:00')]
  });
  const S3 = Object.assign({}, BASE, CUSTOM);
  for (const th of THEMES) {
    const pg = await open(b, at(2026, 3, 10, 10, 0), mk(), S3, { theme: th });
    await goHistory(pg);
    const c = await pg.evaluate(() => ({
      title: document.querySelector('#p5-cal .p5-cal-head b').textContent,
      dots: document.querySelectorAll('#p5-cal .p5-d:not(.pad) .p5-dots i').length,
      withEntries: document.querySelectorAll('#p5-cal .p5-d[data-k] .p5-dots i').length > 0,
      met: Array.from(document.querySelectorAll('#p5-cal .p5-d.met')).map(e => e.dataset.k),
      today: (document.querySelector('#p5-cal .p5-d.today') || {}).dataset && document.querySelector('#p5-cal .p5-d.today').dataset.k,
      nextDisabled: document.querySelector('#p5-cal [data-nav="1"]').disabled,
      hscroll: document.scrollingElement.scrollWidth - innerWidth
    }));
    if (th === 'forest') {
      T('calendar shows the current month', c.title === 'March 2026', c.title);
      T('calendar: dots on days with entries', c.withEntries && c.dots >= 6, c.dots);
      T('calendar: goal-met days are tinted (7, 8, 9 Mar)', JSON.stringify(c.met) === JSON.stringify(['2026-03-07', '2026-03-08', '2026-03-09']), c.met);
      T('calendar: today has a ring, and next month is disabled', c.today === '2026-03-10' && c.nextDisabled === true, c);
    }
    T(th + ': no sideways scroll on History at 390 px', c.hscroll <= 0, c.hscroll);
    for (const sel of ['#p5-cal .p5-d:not(.pad):not(.fut)', '#p5-cal .p5-nav', '#p5-bwcard .p5-chips button', '#p5-search .p5-field'])
      T(th + ': 44 px tap targets ' + sel, (await small(pg, sel)) === 0, await pg.evaluate(s => Array.from(document.querySelectorAll(s)).slice(0, 2).map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }), sel));
    T(th + ': no page errors', pg.errs.length === 0, pg.errs);
    if (th !== 'forest') { await pg.ctx.close(); continue; }

    // month buttons and swipe
    await pg.click('#p5-cal [data-nav="-1"]'); await pg.waitForTimeout(150);
    T('previous month button works', (await pg.textContent('#p5-cal .p5-cal-head b')) === 'February 2026');
    await pg.click('#p5-cal [data-nav="1"]'); await pg.waitForTimeout(150);
    const swipe = async dx => pg.evaluate(dx => {
      const el = document.querySelector('#p5-cal'), mkT = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [mkT(200, 300)], changedTouches: [mkT(200, 300)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mkT(200 + dx, 305)], bubbles: true }));
    }, dx);
    await swipe(120); await pg.waitForTimeout(150);
    T('swipe right goes to the previous month', (await pg.textContent('#p5-cal .p5-cal-head b')) === 'February 2026');
    await swipe(-120); await pg.waitForTimeout(150);
    T('swipe left goes to the next month', (await pg.textContent('#p5-cal .p5-cal-head b')) === 'March 2026');
    await swipe(-120); await pg.waitForTimeout(150);
    T('swipe left on the current month stays (no future months)', (await pg.textContent('#p5-cal .p5-cal-head b')) === 'March 2026');

    // tap a day
    await pg.click('#p5-cal .p5-d[data-k="2026-03-09"]'); await pg.waitForTimeout(150);
    const dp = await pg.evaluate(() => ({ shown: !document.getElementById('p5-day').hidden, text: document.getElementById('p5-day').innerText }));
    T('tap a day: its entries show (time, category, text, water total)', dp.shown && /idli 3 sambar/.test(dp.text) && /yoga 20 min/.test(dp.text) && /Yoga/.test(dp.text) && /3000 ml/.test(dp.text), dp.text);

    // search
    await pg.fill('#p5-q', 'idli'); await pg.waitForTimeout(400);
    let res = await pg.evaluate(() => Array.from(document.querySelectorAll('#p5-results .p5-res')).map(e => e.innerText.replace(/\s+/g, ' ')));
    T('search "idli" finds both days, newest first, with date, time and category', res.length === 2 && /Mon 9 Mar 2026.*08:30.*Food.*idli 3 sambar/.test(res[0]) && /old idli/.test(res[1]), res);
    await pg.fill('#p5-q', ''); await pg.selectOption('#p5-cat', 'c1'); await pg.waitForTimeout(400);
    res = await pg.evaluate(() => Array.from(document.querySelectorAll('#p5-results .p5-res')).map(e => e.innerText.replace(/\s+/g, ' ')));
    T('search by my own category (Yoga)', res.length === 1 && /yoga 20 min/.test(res[0]), res);
    await pg.selectOption('#p5-cat', ''); await pg.fill('#p5-from', '2026-03-01'); await pg.fill('#p5-to', '2026-03-07'); await pg.waitForTimeout(400);
    res = await pg.evaluate(() => Array.from(document.querySelectorAll('#p5-results .p5-res')).map(e => e.innerText.replace(/\s+/g, ' ')));
    T('search by date range (1 to 7 Mar) leaves out 8 and 9 Mar', res.length === 4 && res.every(x => !/ 9 Mar| 8 Mar/.test(x)), res);
    await pg.fill('#p5-from', ''); await pg.fill('#p5-to', ''); await pg.fill('#p5-q', 'headache'); await pg.waitForTimeout(400);
    await pg.click('#p5-results .p5-res'); await pg.waitForTimeout(500);
    const op = await pg.evaluate(() => ({ main: document.getElementById('main-screen').classList.contains('active'), key: activeDateKey, past: viewingPastDay, hit: !!document.querySelector('.entry-item.p5-hit') }));
    T('tap a result opens that day and marks the entry', op.main && op.key === '2026-03-05' && op.past === true && op.hit === true, op);
    T('a search with no match says so', await (async () => { await goHistory(pg); await pg.fill('#p5-q', 'zzzzqq'); await pg.waitForTimeout(400); return /Nothing found/.test(await pg.textContent('#p5-count')); })());
    await pg.fill('#p5-q', ''); await pg.waitForTimeout(300);

    // ---- edit a past day: text, time, category ----
    const dirty0 = await pg.evaluate(() => window.__dirty);
    await pg.evaluate(() => window.__p5.openDay('2026-03-09')); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const li = Array.from(document.querySelectorAll('.entry-item')).find(x => /idli/.test(x.textContent)); li.click(); });
    await pg.waitForTimeout(300);
    T('past day: tapping an entry opens the edit sheet', await vis(pg, '#entry-modal.open'));
    await pg.fill('#entry-text-input', 'idli 4 sambar'); await pg.fill('#entry-time-input', '09:10'); await pg.click('#entry-modal .cchip[data-v="notes"]');
    await pg.click('#save-entry-btn'); await pg.waitForTimeout(300);
    const ed = (await raw(pg, '2026-03-09')).find(e => /idli/.test(e.text));
    T('past day edit saved (text, time, category)', ed && ed.text === 'idli 4 sambar' && ed.time === '09:10' && ed.cat === 'notes' && Object.keys(ed).sort().join() === 'cat,createdAt,id,text,time', ed);
    T('past day edit asks sync to push (same save path as today)', (await pg.evaluate(() => window.__dirty)) > dirty0);

    // ---- water totals, streak and Forest recalculate after an edit ----
    await pg.evaluate(() => { document.getElementById('back-to-today-btn').click(); }); await pg.waitForTimeout(300);
    const strip0 = await pg.textContent('#fr-strip');
    T('before the edit: 3-day streak (7, 8, 9 Mar)', /3-day streak/.test(strip0), strip0);
    await pg.evaluate(() => window.__p5.openDay('2026-03-08')); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.querySelector('.entry-item').click()); await pg.waitForTimeout(300);
    await pg.fill('#entry-text-input', 'water 1000ml'); await pg.click('#save-entry-btn'); await pg.waitForTimeout(300);
    const tank = await pg.textContent('#tank-ml');
    T('past day water total recalculates on screen (1000 ml)', tank.trim() === '1000', tank);
    await goHistory(pg);
    T('History list shows the new total for that day', await pg.evaluate(() => /1000\s*ml/.test(document.querySelector('.history-item[data-date="2026-03-08"]').innerText)));
    await pg.evaluate(() => { document.getElementById('close-history-btn').click(); }); await pg.waitForTimeout(300);
    const strip1 = await pg.textContent('#fr-strip');
    T('after the edit the streak is broken and the Forest count dropped', !/3-day streak/.test(strip1) && /2 trees/.test(strip1) && !/3 trees/.test(strip1), strip1);

    // ---- delete from the edit sheet shows the 5-second Undo ----
    await pg.evaluate(() => window.__p5.openDay('2026-03-07')); await pg.waitForTimeout(300);
    const before = (await raw(pg, '2026-03-07')).map(e => e.id);
    await pg.evaluate(() => Array.from(document.querySelectorAll('.entry-item')).find(x => /old note/.test(x.textContent)).click()); await pg.waitForTimeout(250);
    const d1 = await pg.evaluate(() => window.__dirty);
    await pg.click('#delete-entry-btn'); await pg.waitForTimeout(350);
    T('delete from the sheet: entry gone and the Undo bar shows', (await raw(pg, '2026-03-07')).length === before.length - 1 && await vis(pg, '#undo-bar.show'));
    T('delete asks sync to push', (await pg.evaluate(() => window.__dirty)) > d1);
    T('Undo button is a 44 px target', (await small(pg, '#undo-bar.show button')) === 0);
    if (th === 'forest') await pg.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'p5-undo.jpg'), type: 'jpeg', quality: 80 });
    await pg.click('#undo-bar button'); await pg.waitForTimeout(300);
    T('Undo puts the entry back in the same place', JSON.stringify((await raw(pg, '2026-03-07')).map(e => e.id)) === JSON.stringify(before));
    await pg.evaluate(() => Array.from(document.querySelectorAll('.entry-item')).find(x => /old note/.test(x.textContent)).click()); await pg.waitForTimeout(250);
    await pg.click('#delete-entry-btn'); await pg.waitForTimeout(5600);
    T('after 5 seconds the Undo bar is gone and the delete stays', !(await vis(pg, '#undo-bar.show')) && (await raw(pg, '2026-03-07')).length === before.length - 1);
    // deleting the last entry of a day removes the day, and Undo brings it back
    await pg.evaluate(() => window.__p5.openDay('2026-02-20')); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.querySelector('.entry-item').click()); await pg.waitForTimeout(250);
    await pg.click('#delete-entry-btn'); await pg.waitForTimeout(300);
    T('last entry deleted: the day key is removed (as before)', (await pg.evaluate(() => '2026-02-20' in allData)) === false);
    await pg.click('#undo-bar button'); await pg.waitForTimeout(300);
    T('Undo restores that day', (await raw(pg, '2026-02-20')).length === 1);

    // ---- the ghost race notices an edited past water entry ----
    await pg.evaluate(() => { document.getElementById('back-to-today-btn').click(); }); await pg.waitForTimeout(300);
    await pg.evaluate(() => { allData['2026-03-09'] = [{ id: 'g1', text: 'water 3000ml', cat: 'water', time: '08:00', createdAt: 1 }]; saveData(); renderMain(); });
    await pg.waitForTimeout(300);
    const g1 = await pg.evaluate(() => document.getElementById('tank-ghost').textContent);
    await pg.evaluate(() => { allData['2026-03-09'][0].time = '09:45'; saveData(); renderMain(); }); await pg.waitForTimeout(300);
    const g2 = await pg.evaluate(() => document.getElementById('tank-ghost').textContent);
    T('"Best you" line follows an edit of a past water time (the edited day is no longer the best)', g1 !== g2, [g1, g2]);

    // ---- 31 days back is view only; 30 days back is editable; nothing is deleted ----
    await pg.evaluate(() => window.__p5.openDay('2026-02-07')); await pg.waitForTimeout(300);
    const ro = await pg.evaluate(() => ({ banner: !!document.querySelector('.p5-ro'), body: document.body.classList.contains('day-ro'), addVis: Array.from(document.querySelectorAll('.card-add-btn,.chip-add,#big-add-btn')).some(e => e.offsetParent !== null) }));
    T('31 days back: view-only banner shown, add buttons hidden', ro.banner && ro.body && !ro.addVis, ro);
    await pg.evaluate(() => document.querySelector('.entry-item').click()); await pg.waitForTimeout(250);
    T('31 days back: tapping an entry does not open the edit sheet, and says why', !(await vis(pg, '#entry-modal.open')) && /view only/i.test(await pg.textContent('#toast')));
    await pg.evaluate(() => { window.__delUndo(allData['2026-02-07'][0].id); });
    T('31 days back: delete is refused, the data is still there', (await raw(pg, '2026-02-07')).length === 1);
    await pg.evaluate(() => { document.getElementById('back-to-history-btn').click(); }); await pg.waitForTimeout(250);
    await pg.click('#p5-cal [data-nav="-1"]'); await pg.waitForTimeout(150); await pg.click('#p5-cal .p5-d[data-k="2026-02-07"]'); await pg.waitForTimeout(150);
    T('31 days back: still viewable from the calendar ("View day")', /view only/i.test(await pg.textContent('#p5-day')) && /View day/.test(await pg.textContent('#p5-day')));
    await pg.evaluate(() => window.__p5.openDay('2026-02-08')); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.querySelector('.entry-item').click()); await pg.waitForTimeout(250);
    T('30 days back: still editable', await vis(pg, '#entry-modal.open'));
    await pg.click('#save-entry-btn'); await pg.waitForTimeout(200);

    // ---- the AI edit and delete actions respect the limit with a plain message ----
    const ai = await pg.evaluate(() => {
      const id = allData['2026-02-07'][0].id, id2 = allData['2026-02-08'][0].id, o = {};
      o.oldEdit = AI_ACTIONS.log_edit.plan({ ref: { t: 'log', key: '2026-02-07', id }, text: 'x' });
      o.oldDel = AI_ACTIONS.log_delete.plan({ ref: { t: 'log', key: '2026-02-07', id } });
      o.okEdit = AI_ACTIONS.log_edit.plan({ ref: { t: 'log', key: '2026-02-08', id: id2 }, text: 'edge dosa 2' });
      o.okDel = AI_ACTIONS.log_delete.plan({ ref: { t: 'log', key: '2026-02-08', id: id2 } });
      ['oldEdit', 'oldDel', 'okEdit', 'okDel'].forEach(k => { o[k] = { err: o[k].err, run: typeof o[k].run === 'function' }; });
      return o;
    });
    T('AI log_edit on a day older than 30 days: plain refusal, no error', typeof ai.oldEdit.err === 'string' && /could not find/i.test(ai.oldEdit.err) && !ai.oldEdit.run, ai.oldEdit);
    T('AI log_delete on a day older than 30 days: plain refusal, no error', typeof ai.oldDel.err === 'string' && /could not find/i.test(ai.oldDel.err) && !ai.oldDel.run, ai.oldDel);
    T('AI log_edit / log_delete inside 30 days still make a confirm card', !ai.okEdit.err && ai.okEdit.run === true && !ai.okDel.err && ai.okDel.run === true, ai);
    const aiToday = await pg.evaluate(async () => { const r = await localCommand('delete my last idli entry'); return r; });
    T('AI local command on today/yesterday still works (no throw)', aiToday === null || typeof aiToday === 'object');

    // ---- best and worst card in the UI ----
    await goHistory(pg);
    await pg.click('#p5-bwcard [data-kind="lastweek"]'); await pg.waitForTimeout(150);
    const bw = await pg.evaluate(() => ({ rows: document.querySelectorAll('#p5-bwcard .p5-bw').length, txt: document.getElementById('p5-bwcard').innerText }));
    T('best and worst card for last week shows 2 rows, a score, and the rule', bw.rows === 2 && /best/i.test(bw.txt) && /worst/i.test(bw.txt) && /Today is not counted/.test(bw.txt), bw.txt);
    await pg.click('#p5-bwcard [data-kind="month"]'); await pg.waitForTimeout(150);
    T('this month: a tap on a row opens that day', await (async () => { await pg.click('#p5-bwcard .p5-bw.best'); await pg.waitForTimeout(300); return await pg.evaluate(() => document.getElementById('main-screen').classList.contains('active') && /^\d{4}-/.test(activeDateKey)); })());
    T('no page errors (history UI, forest)', pg.errs.length === 0, pg.errs);
    await pg.ctx.close();
  }

  // ================= 4. Done-to-do log: no save and no sync on a plain redraw =================
  {
    const todo = (id, done, doneAt) => ({ id, text: id, when: 'today', due: '2026-03-10', time: '', done, doneAt, created: 1 });
    const S = Object.assign({}, BASE, { todos: [todo('t1', true, at(2026, 3, 9, 12).getTime()), todo('t2', true, at(2026, 3, 10, 9).getTime()), todo('t3', false, null)], doneLog: { '2026-03-01': ['gone1'] } });
    const pg = await open(b, at(2026, 3, 10, 10, 0), { '2026-03-10': [water(500)] }, S);
    await pg.evaluate(() => { renderMain(); }); await pg.waitForTimeout(300);
    const log = await pg.evaluate(() => SETTINGS.doneLog);
    T('doneLog is filled from done to-dos and keeps ids that are no longer in the list', JSON.stringify(log['2026-03-09']) === '["t1"]' && JSON.stringify(log['2026-03-10']) === '["t2"]' && JSON.stringify(log['2026-03-01']) === '["gone1"]', log);
    await pg.evaluate(() => { window.__saves = 0; window.__dirty = 0; });
    await pg.evaluate(() => { for (let i = 0; i < 20; i++) { renderMain(); window.__p5.syncDoneLog(); } }); await pg.waitForTimeout(400);
    const z = await pg.evaluate(() => ({ saves: window.__saves, dirty: window.__dirty }));
    T('20 redraws with no change: zero settings saves and zero sync requests', z.saves === 0 && z.dirty === 0, z);
    await pg.evaluate(() => { SETTINGS.todos[1].done = false; SETTINGS.todos[1].doneAt = null; renderMain(); }); await pg.waitForTimeout(200);
    const z2 = await pg.evaluate(() => ({ saves: window.__saves, log: SETTINGS.doneLog['2026-03-10'] }));
    T('un-ticking a to-do removes it from the log, with exactly one save', z2.saves === 1 && !z2.log, z2);
    T('no page errors (doneLog)', pg.errs.length === 0, pg.errs);
    await pg.ctx.close();
    // old settings without any new field: no write at all
    const pg2 = await open(b, at(2026, 3, 10, 10, 0), { '2026-03-10': [water(500)] }, BASE);
    await pg2.evaluate(() => { for (let i = 0; i < 20; i++) renderMain(); }); await pg2.waitForTimeout(300);
    // Part 2: the first entry of the day earns the First Log badge, so exactly one save is allowed, and only the new badges field may be added
    const z3 = await pg2.evaluate(() => ({ saves: window.__saves, has: 'doneLog' in SETTINGS }));
    T('old settings with no done to-dos: nothing is written but the badges field, no doneLog field appears', z3.saves <= 1 && !z3.has, z3);
    await pg2.ctx.close();
  }

  // ================= 5. Backup round trip stays identical for old data =================
  {
    const fx = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'fixtures/sample-backup.json'), 'utf8'));
    const exportOf = async pg => { const [dl] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => exportJson())]); return JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); };
    const pgA = await open(b, at(2026, 11, 26, 10, 0), fx.data, BASE);
    await pgA.evaluate(() => { for (let i = 0; i < 5; i++) renderMain(); });
    const e1 = await exportOf(pgA);
    const pgB = await open(b, at(2026, 11, 26, 10, 0), {}, BASE);
    await pgB.evaluate(t => { importJsonFile(new File([t], 'b.json', { type: 'application/json' })); }, JSON.stringify(e1));
    await pgB.waitForTimeout(600);
    const e2 = await exportOf(pgB);
    T('backup: export, import into an empty app, export again is identical', JSON.stringify(e1.data) === JSON.stringify(e2.data), 'differs');
    T('backup: old data comes out exactly as it went in (no new fields on entries)', JSON.stringify(fx.data) === JSON.stringify(e1.data), 'differs');
    T('backup: the export has only version, exportedAt, data (no lock, no badges)', Object.keys(e1).sort().join() === 'data,exportedAt,version', Object.keys(e1));
    T('no page errors (backup)', pgA.errs.length === 0 && pgB.errs.length === 0, pgA.errs.concat(pgB.errs));
    await pgA.ctx.close(); await pgB.ctx.close();
  }

  // ================= 6. Reduced motion =================
  {
    const pg = await open(b, at(2026, 3, 10, 10, 0), { '2026-02-10': day(500, 2), '2026-03-09': day(2600, 3) }, BASE, { reduce: true });
    await goHistory(pg); await pg.click('#p5-cal [data-nav="-1"]'); await pg.waitForTimeout(100);
    const an = await pg.evaluate(() => getComputedStyle(document.querySelector('#p5-cal .p5-grid')).animationName);
    T('reduced motion: the month does not slide', an === 'none', an);
    await pg.ctx.close();
    const pg2 = await open(b, at(2026, 3, 10, 10, 0), { '2026-02-10': day(500, 2), '2026-03-09': day(2600, 3) }, BASE);
    await goHistory(pg2); await pg2.click('#p5-cal [data-nav="-1"]'); await pg2.waitForTimeout(60);
    const an2 = await pg2.evaluate(() => getComputedStyle(document.querySelector('#p5-cal .p5-grid')).animationName);
    T('normal motion: the month slides (control)', an2 !== 'none', an2);
    await pg2.ctx.close();
  }

  await b.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL PASSED');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
