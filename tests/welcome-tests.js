// Run: node tests/welcome-tests.js   (needs playwright)
// Morning welcome, Part A (logic only): sleep record, pre-fill, hours across midnight, water plan shift, skip,
// show-once across the 4 AM boundary, and morning lines that do not repeat within 30 days.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const ent = (id, cat, text, time, extra) => Object.assign({ id, text, cat, time, createdAt: 1765400000000 }, extra || {});
const SET = o => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '22:30', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: [], checkinCards: false }, o || {});
async function open(b, o) {
  o = o || {};
  const ctx = o.ctx || await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.install({ time: o.when || new Date(2026, 11, 12, 7, 10) });
  if (!o.keep) await pg.addInitScript(([d, s]) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', 'forest'); }, [o.data || {}, o.set || SET()]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForFunction(() => !!window.__welcome);
  return pg;
}
const ev = (pg, f, a) => pg.evaluate(f, a);

(async () => {
  const b = await chromium.launch();
  const pg = await open(b);

  // ---------- hours across midnight ----------
  const H = await ev(pg, () => { const c = window.__welcome.core; return [c.hoursBetween('22:30', '06:30'), c.hoursBetween('23:45', '07:15'), c.hoursBetween('01:00', '08:00'), c.hoursBetween('07:00', '07:00'), c.hoursBetween('13:00', '15:30'), c.hoursBetween('bad', '07:00'), c.fmtHours(7.5), c.fmtHours(8), c.fmtHours(6.92)]; });
  T('hours: 22:30 to 06:30 is 8 h (across midnight)', H[0] === 8, H);
  T('hours: 23:45 to 07:15 is 7.5 h', H[1] === 7.5, H);
  T('hours: 01:00 to 08:00 (after midnight) is 7 h', H[2] === 7, H);
  T('hours: the same time is not a night (null)', H[3] === null, H);
  T('hours: a nap 13:00 to 15:30 is 2.5 h', H[4] === 2.5, H);
  T('hours: a bad time gives null', H[5] === null, H);
  T('hours text: 7h 30m, 8h, 6h 55m', H[6] === '7h 30m' && H[7] === '8h' && H[8] === '6h 55m', H.slice(6));

  // ---------- pre-fill choice ----------
  const dm = t => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m; return x < 240 ? x + 1440 : x; };
  const P = (o) => ev(pg, o => window.__welcome.core.pickDefaults(o), o);
  const U = { wake: '06:30', bed: '22:30' };
  let d = await P({ usual: U, yesterday: null, now: dm('07:10') });
  T('pre-fill: nothing logged yesterday -> usual times', d.wake === '06:30' && d.bed === '22:30' && d.src.wake === 'usual' && d.src.bed === 'usual' && d.hours === 8, d);
  d = await P({ usual: U, yesterday: { wake: '07:00', bed: '23:00' }, now: dm('07:10') });
  T('pre-fill: yesterday 07:00, opened 07:10 -> yesterday is the closer guess', d.wake === '07:00' && d.src.wake === 'yesterday', d);
  T('pre-fill: yesterday bedtime 23:00 (30 min from usual) is used', d.bed === '23:00' && d.src.bed === 'yesterday' && d.hours === 8, d);
  d = await P({ usual: U, yesterday: { wake: '07:00', bed: '23:00' }, now: dm('06:40') });
  T('pre-fill: opened 06:40, 07:00 has not happened yet -> usual 06:30', d.wake === '06:30' && d.src.wake === 'usual', d);
  d = await P({ usual: U, yesterday: { wake: '05:50', bed: '22:00' }, now: dm('09:00') });
  T('pre-fill: both passed -> the one closest to now (usual 06:30 over yesterday 05:50)', d.wake === '06:30' && d.src.wake === 'usual', d);
  d = await P({ usual: U, yesterday: null, now: dm('05:12') });
  T('pre-fill: opened before any guess -> now, rounded down to 5 min', d.wake === '05:10' && d.src.wake === 'now', d);
  d = await P({ usual: U, yesterday: { wake: '09:30', bed: '02:00' }, now: dm('10:00') });
  T('pre-fill: yesterday bedtime 02:00 is a one-off (3.5 h off) -> usual 22:30', d.bed === '22:30' && d.src.bed === 'usual' && d.wake === '09:30', d);
  d = await P({ usual: U, yesterday: { wake: '07:00', bed: '00:15' }, now: dm('07:30') });
  T('pre-fill: yesterday bedtime 00:15 is 1 h 45 m off, across midnight -> used', d.bed === '00:15' && d.hours === 6.75, d);

  // ---------- no-repeat lines ----------
  const L = await ev(pg, () => {
    const c = window.__welcome.core, n = c.LINES.length, hist = [], out = [];
    const key = i => { const d = new Date(2026, 0, 1 + i); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    for (let i = 0; i < 400; i++) { const k = key(i), p = c.pickLine(k, hist); hist.push({ k, i: p }); out.push(p); }
    let rep = 0; for (let i = 0; i < out.length; i++) for (let j = Math.max(0, i - 29); j < i; j++) if (out[i] === out[j]) rep++;
    const again = c.pickLine(key(10), hist) === out[10];
    const emoji = c.LINES.filter(l => /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(l)).length;
    const uniq = new Set(c.LINES).size;
    const caps = c.LINES.filter(l => !/^[A-Z]/.test(l)).length;
    return { n, rep, again, emoji, uniq, caps, distinct: new Set(out).size };
  });
  T('at least 60 fixed morning lines, all different', L.n >= 60 && L.uniq === L.n, L);
  T('no emojis, sentence capitals', L.emoji === 0 && L.caps === 0, L);
  T('400 days in a row: no line repeats within 30 days', L.rep === 0, L);
  T('the same day always gets the same line', L.again, L);
  T('the lines are spread over the whole list', L.distinct === L.n, L);
  const A = await ev(pg, () => { const f = window.__welcome.core.cleanAiLine; return [f('Good morning. Yesterday you hit your water goal, nice.'), f('"Morning, keep going."'), f('Good morning \u{1F600}'), f('See a doctor if you feel tired.'), f('x'.repeat(200)), f(null), f('Line one\nline two')]; });
  T('AI line check: a plain line passes, quotes are removed', A[0] && A[1] === 'Morning, keep going.', A);
  T('AI line check: emoji, medical advice, too long, empty and two lines are refused', A.slice(2).every(x => x === null), A);

  // ---------- show-once, save, skip in the app (12 Dec 2026, 07:10) ----------
  T('first open after 4 AM: the welcome should show', await ev(pg, () => welcomeShouldShow()));
  const msg1 = await ev(pg, () => welcomeMessage()), msg2 = await ev(pg, () => welcomeMessage());
  T('the daily message is one of the fixed lines and stays the same', msg1 === msg2 && await ev(pg, m => window.__welcome.core.LINES.includes(m), msg1), msg1);
  T('AI off: the async message is the fixed line', await ev(pg, () => welcomeMessageAsync()) === msg1);
  T('defaults with nothing logged: usual 22:30 and 06:30', JSON.stringify(await ev(pg, () => { const d = welcomeDefaults(); return [d.bed, d.wake, d.hours]; })) === '["22:30","06:30",8]');
  T('save refuses a bad time', (await ev(pg, () => welcomeSave({ bed: '25:00', wake: '07:00' }))).ok === false);
  T('save refuses the same bed and wake time', (await ev(pg, () => welcomeSave({ bed: '07:00', wake: '07:00', quality: 3 }))).ok === false);
  T('save refuses quality 6', (await ev(pg, () => welcomeSave({ bed: '23:00', wake: '07:00', quality: 6 }))).ok === false);
  T('nothing was stored by the refused saves', await ev(pg, () => welcomeShouldShow() && getDayEntries('2026-12-12').length === 0));
  let r = await ev(pg, () => welcomeSave({ bed: '23:00', wake: '07:00', quality: 4 }));
  T('save works and returns the record', r.ok && r.record.hours === 8 && r.record.quality === 4 && r.record.skipped === false, r);
  let es = await ev(pg, () => getDayEntries('2026-12-12'));
  T('the record is a Sleep entry in today\'s diary with the new fields', es.length === 1 && es[0].cat === 'sleep' && es[0].time === '07:00' && es[0].sleep.bed === '23:00' && es[0].sleep.wake === '07:00' && es[0].sleep.hours === 8 && es[0].sleep.quality === 4 && es[0].sleep.skipped === false, es);
  T('the entry text reads like a sleep log', es[0] && es[0].text === 'slept 23:00, woke 07:00 (8h, quality 4/5)', es[0] && es[0].text);
  T('it is in the saved data (so in sync and backups)', await ev(pg, () => JSON.parse(localStorage.getItem('daily_log_data_v1'))['2026-12-12'].some(e => e.sleep && e.sleep.wake === '07:00')));
  T('summary line', await ev(pg, () => welcomeSummaryLine()) === 'Slept well · 8h · up at 7:00');
  T('answered: it does not show again today', !(await ev(pg, () => welcomeShouldShow())));
  r = await ev(pg, () => welcomeSave({ bed: '23:30', wake: '07:00', quality: 5 }));
  es = await ev(pg, () => getDayEntries('2026-12-12'));
  T('saving again changes the same entry, no second entry', r.ok && es.length === 1 && es[0].sleep.hours === 7.5 && es[0].sleep.quality === 5, es);
  T('summary after the change', await ev(pg, () => welcomeSummaryLine()) === 'Slept great · 7h 30m · up at 7:00');
  T('defaults show today\'s answer when opened again', JSON.stringify(await ev(pg, () => { const d = welcomeDefaults(); return [d.bed, d.wake, d.quality]; })) === '["23:30","07:00",5]');

  // ---------- water plan shift ----------
  const plan = p => ev(p, () => { const P = window.__wp2ui.plan(); return P && { wake: P.wake, first: P.slots[0].start }; });
  let pl = await plan(pg);
  T('water plan: logged wake 07:00 moves the whole plan (first slot 07:00)', pl && pl.wake === 420 && pl.first === 420, pl);
  T('water plan: tomorrow still starts at the usual wake (06:30)', await ev(pg, () => { const E = window.__wp2, T2 = E.plan(window.__wp2ui.input('2026-12-13', 300, true)); return T2.on && T2.wake === 390; }));
  T('water plan: a wake time that leaves no room before bed falls back to the usual time', await ev(pg, () => welcomeSave({ bed: '04:30', wake: '20:30', quality: 2 }).ok) && (await plan(pg)).wake === 390);
  await ev(pg, () => welcomeSave({ bed: '23:00', wake: '07:00', quality: 4 }));
  T('no page errors', !pg.errs.length, pg.errs);

  // ---------- skip, and the next day ----------
  {
    const p2 = await open(b, { when: new Date(2026, 11, 13, 6, 50), data: { '2026-12-12': [ent('s', 'sleep', 'slept 23:00, woke 07:00 (8h, quality 4/5)', '07:00', { sleep: { bed: '23:00', wake: '07:00', hours: 8, quality: 4, skipped: false, src: 'welcome' } })] } });
    T('next day: shows again', await ev(p2, () => welcomeShouldShow()));
    const dd = await ev(p2, () => welcomeDefaults());
    T('next day: opened 06:50, yesterday 07:00 not passed -> usual wake 06:30; yesterday bed 23:00 used', dd.wake === '06:30' && dd.bed === '23:00' && dd.src.bed === 'yesterday', dd);
    T('skip works', (await ev(p2, () => welcomeSkip())).ok);
    T('skipped: it does not show again today', !(await ev(p2, () => welcomeShouldShow())));
    T('skipped: the day record says skipped, no diary entry, no summary', await ev(p2, () => { const r = welcomeRecord('2026-12-13'); return r && r.skipped === true && getDayEntries('2026-12-13').length === 0 && welcomeSummaryLine() === ''; }));
    const q = await plan(p2);
    T('skipped: the water plan uses the usual wake time (06:30)', q && q.wake === 390, q);
    // the same app open across the night: 03:30 is still the 13th, 04:05 is the 14th
    await p2.clock.setSystemTime(new Date(2026, 11, 14, 3, 30));
    T('03:30 next night is still the same day: does not show', !(await ev(p2, () => welcomeShouldShow())));
    await p2.clock.setSystemTime(new Date(2026, 11, 14, 4, 5));
    T('04:05: a new day, the welcome shows again', await ev(p2, () => welcomeShouldShow()));
    await ev(p2, () => welcomeMessage());
    const h = await ev(p2, () => SETTINGS.welcome.hist);
    T('each day keeps its line in the history (for no-repeat)', h.length >= 1 && h.every(x => typeof x.k === 'string' && x.i >= 0), h);
    T('no page errors (skip page)', !p2.errs.length, p2.errs);
    await p2.close();
  }

  // ---------- the same day again after answering (data read back from storage) ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p3 = await open(b, { ctx, when: new Date(2026, 11, 12, 7, 10) });
    await ev(p3, () => welcomeSave({ bed: '22:45', wake: '06:40', quality: 3 }));
    // a browser reload of a file:// page in headless Chromium sometimes starts with empty storage (a plain water log is lost
    // the same way), so the reload is done by reading the saved data and settings back, as the app does when it starts
    await ev(p3, () => { allData = loadData(); SETTINGS = loadSettings(); });
    const rl = await ev(p3, () => ({ show: welcomeShouldShow(), line: welcomeSummaryLine(), days: SETTINGS.welcome && SETTINGS.welcome.days, n: getDayEntries('2026-12-12').length }));
    T('read back from storage the same day: does not show, the answer is kept', !rl.show && rl.line === 'Slept okay \u00b7 7h 55m \u00b7 up at 6:40', rl);
    await ctx.close();
  }

  // ---------- AI message ----------
  {
    const p4 = await open(b, { when: new Date(2026, 11, 12, 7, 10), data: { '2026-12-11': [ent('w', 'water', 'water 2000ml', '10:00')] }, set: SET({ todos: [{ id: 't', text: 'buy milk', done: true, doneAt: new Date(2026, 11, 11, 18, 0).getTime(), due: '2026-12-11' }] }) });
    const got = await ev(p4, async () => { let asked = ''; window.__aiOn = () => true; aiGenerate = async (body) => { asked = body.contents[0].parts[0].text; return '"Good morning. Two litres yesterday and your list done, nice."'; }; const m = await welcomeMessageAsync(); return { m, asked, again: welcomeMessage() }; });
    T('AI on: the AI writes the line', got.m === 'Good morning. Two litres yesterday and your list done, nice.', got);
    T('AI is given yesterday\'s water and to-dos', /Water: 2000 of 2500 ml/.test(got.asked) && /1 done yesterday/.test(got.asked), got.asked);
    T('the AI line is kept for the day', got.again === got.m);
    await p4.close();
    const p5 = await open(b, { when: new Date(2026, 11, 12, 7, 10) });
    const bad1 = await ev(p5, async () => { window.__aiOn = () => true; aiGenerate = async () => 'Take a medicine dose before breakfast \u{1F600}'; return { m: await welcomeMessageAsync(), L: window.__welcome.core.LINES }; });
    T('AI gives a bad line: the fixed list is used', bad1.L.includes(bad1.m), bad1.m);
    await p5.close();
    const p6 = await open(b, { when: new Date(2026, 11, 12, 7, 10) });
    const bad2 = await ev(p6, async () => { window.__aiOn = () => true; aiGenerate = async () => { throw new Error('down'); }; return { m: await welcomeMessageAsync(), L: window.__welcome.core.LINES }; });
    T('AI fails: the fixed list is used', bad2.L.includes(bad2.m), bad2.m);
    await p6.close();
  }

  // ---------- noon rule: full screen until 12:00, then the small Home card ----------
  {
    const p7 = await open(b, { when: new Date(2026, 11, 12, 11, 59) });
    T('11:59 not answered: full screen yes, Home card no', await ev(p7, () => welcomeShouldShow() && !welcomeCardShouldShow()));
    await p7.clock.setSystemTime(new Date(2026, 11, 12, 12, 0));
    T('12:00 not answered: full screen no, Home card yes', await ev(p7, () => !welcomeShouldShow() && welcomeCardShouldShow()));
    await p7.clock.setSystemTime(new Date(2026, 11, 13, 2, 30));
    T('02:30 (still the same day): Home card yes', await ev(p7, () => !welcomeShouldShow() && welcomeCardShouldShow()));
    await ev(p7, () => welcomeSave({ bed: '23:00', wake: '07:00', quality: 3 }));
    T('answered from the card: both no', await ev(p7, () => !welcomeShouldShow() && !welcomeCardShouldShow()));
    await p7.clock.setSystemTime(new Date(2026, 11, 13, 4, 5));
    T('04:05 the next day: full screen yes again, card no', await ev(p7, () => welcomeShouldShow() && !welcomeCardShouldShow()));
    await ev(p7, () => welcomeSkip());
    await p7.clock.setSystemTime(new Date(2026, 11, 13, 15, 0));
    T('skipped in the morning: no Home card in the afternoon', await ev(p7, () => !welcomeCardShouldShow()));
    T('no page errors (noon page)', !p7.errs.length, p7.errs);
    await p7.close();
  }

  // ---------- morning check-in: no second sleep question when the welcome was answered ----------
  {
    const p8 = await open(b, { when: new Date(2026, 11, 12, 7, 10) });
    const ids = () => ev(p8, () => window.__checkin.cards('wake').map(c => c.id));
    T('not answered: the check-in still asks about sleep', (await ids()).includes('sleep'));
    await ev(p8, () => welcomeSkip());
    T('welcome skipped: the check-in still asks about sleep', (await ids()).includes('sleep'));
    await ev(p8, () => welcomeSave({ bed: '23:00', wake: '07:00', quality: 2 }));
    const after = await ids();
    T('welcome answered: no sleep card, the other morning cards stay', !after.includes('sleep') && after[0] === 'recovery' && after.length === 7, after);
    // go through the morning cards (skipping each), then the plan should still hear "slept poorly" from the welcome (quality 2)
    await ev(p8, () => window.__checkin.open(true, 'wake'));
    for (let i = 0; i < 12; i++) {
      if (await ev(p8, () => !!document.querySelector('#ck .ck-done') || !window.__checkin.state())) break;
      const sk = await p8.$('#ck [data-ck="skip"]'), nx = await p8.$('#ck .ck-next');
      if (sk) await sk.click(); else if (nx) await nx.click(); else break;
      await p8.waitForTimeout(450);
    }
    const ci = await ev(p8, () => ({ done: !!document.querySelector('#ck .ck-done'), ci: SETTINGS.wp2 && SETTINGS.wp2.ci && SETTINGS.wp2.ci['2026-12-12'] }));
    T('check-in done without the sleep card: the welcome quality 2 reaches the water plan as poor sleep', ci.done && ci.ci && ci.ci.sleep === 2, ci);
    T('no page errors (check-in page)', !p8.errs.length, p8.errs);
    await p8.close();
  }

  await b.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL PASS');
  process.exit(bad ? 1 : 0);
})();
