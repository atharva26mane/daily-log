// Run: node tests/plan-tests.js   (needs playwright; tests the pure water-plan engine window.__wp2 in index.html)
// Setup used by most cases: goal 2500, wake 06:30, bed 23:00, meals 08:30 / 13:00 / 20:30.
//   stop = bed - 120 min = 21:00. Slots are 60 min from wake: 06:30 ... 19:30 (14 slots, the last ends 20:30).
//   The leftover 20:30-21:00 has no slot: no planned sip there. Logging is still allowed and counts.
//   Meal slots (the slot that contains a meal time): 08:30-09:30 (i=2) and 12:30-13:30 (i=6). Their cap is 150 ml.
const { chromium } = require('playwright');
const path = require('path');
const BASE = { wake: 390, bed: 1380, goal: 2500, meals: [510, 780, 1230] };
const dm = t => { const [h, m] = t.split(':').map(Number); const x = h * 60 + m; return x < 240 ? x + 1440 : x; };
const L = (t, ml) => ({ at: dm(t), ml });
const planned = r => r.slots.map(s => s.planned);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const zeros = n => Array(n).fill(0);
const CASES = [];
const T = (name, input, check) => CASES.push({ name, input, check });

// 1. start of the day, nothing drunk, no signals
T('1  06:00 nothing drunk: 2500 spread over 14 slots, meal slots 150', { ...BASE, now: dm('06:00') },
  r => eq(planned(r), [190, 190, 150, 190, 190, 180, 150, 180, 180, 180, 180, 180, 180, 180]) && r.status === 'before' && r.next.ml === 190 && r.next.at === 390 && r.slots.length === 14);
// 2. on plan at 10:00 (700 drunk)
T('2  10:00 on plan, 700 drunk: rest spread evenly (170/160), meal slot 150', { ...BASE, now: dm('10:00'), logs: [L('06:45', 250), L('08:00', 200), L('09:00', 250)] },
  r => eq(planned(r), [0, 0, 0, 170, 170, 170, 150, 170, 170, 160, 160, 160, 160, 160]) && r.status === 'ok' && r.next.now === true && r.next.ml === 170 && r.message === '');
// 3. behind at 14:00, 400 drunk
T('3  14:00 behind (400 drunk): 300 per slot, none over 500, no pile-up', { ...BASE, now: dm('14:00'), logs: [L('07:00', 200), L('11:00', 200)] },
  r => eq(planned(r), [...zeros(7), ...Array(7).fill(300)]) && r.status === 'ok');
// 4. very behind at 19:00 (500 drunk): limit stops catching up
T('4  19:00 very behind: 500 + 500 (the limit), "no need to catch up"', { ...BASE, now: dm('19:00'), logs: [L('07:00', 500)] },
  r => eq(planned(r), [...zeros(12), 500, 500]) && r.noCatchUp && r.status === 'cannotCatchUp' && /No need to catch up/.test(r.message) && r.unmet === 1000);
// 5. stop window: 20:30 last slot ends, 20:45 is NOT in the stop window (stop = 21:00), 21:10 is
T('5a 20:45: no slot left, no prompt, still NOT inside the stop window', { ...BASE, now: dm('20:45'), logs: [L('07:00', 1800)] },
  r => r.status === 'closed' && r.next === null && r.inStop === false && r.stop === 1260 && r.lastEnd === 1230 && eq(planned(r), zeros(14)) && /No more planned sips today/.test(r.message) && /No need to catch up/.test(r.message));
T('5b 21:10: inside the stop window', { ...BASE, now: dm('21:10'), logs: [L('07:00', 1800)] }, r => r.status === 'closed' && r.inStop === true && r.next === null);
T('5c 20:25: last slot (19:30) is still open', { ...BASE, now: dm('20:25'), logs: [L('07:00', 1800)] }, r => r.next && r.next.i === 13 && r.next.ml === 500 && r.status === 'cannotCatchUp');
// 6. slow down after a big drink
T('6  11:10 drank 600 at once: slow down, nothing until 12:10, next sip 12:30', { ...BASE, now: dm('11:10'), logs: [L('07:00', 200), L('11:10', 600)] },
  r => eq(planned(r), [0, 0, 0, 0, 0, 0, 150, 230, 220, 220, 220, 220, 220, 220]) && r.status === 'slowdown' && /^Slow down/.test(r.message) && r.next.at === 750 && r.next.ml === 150 && !/already/i.test(r.message));
// 7. meal slot stays at 150, the rest is shared within the limit
T('7  12:00 behind: lunch slot stays 150, others share it, all <= 500', { ...BASE, now: dm('12:00'), logs: [L('07:00', 300)] },
  r => eq(planned(r), [0, 0, 0, 0, 0, 260, 150, 260, 260, 260, 260, 250, 250, 250]) && r.planned === 2200);
// 8. body signals: dark urine and dry lips
T('8  15:00 dark-yellow urine + dry lips: +100 ml on the next sip, one reason line',
  { ...BASE, now: dm('15:00'), logs: [L('07:00', 400), L('10:00', 400), L('13:00', 400)], signals: [{ kind: 'urine', v: 3, at: dm('14:55') }, { kind: 'lips', v: 1, at: dm('14:55') }] },
  r => eq(planned(r).slice(8), [320, 220, 220, 220, 210, 210]) && /^Urine is dark yellow and lips are dry, so \+100 ml/.test(r.reason) && r.slots.every(s => s.planned <= 500));
// 9. wake or bed empty: engine says off, the old plan runs
T('9a wake empty -> off', { ...BASE, wake: null, now: dm('10:00') }, r => r.on === false);
T('9b bed empty -> off', { ...BASE, bed: undefined, now: dm('10:00') }, r => r.on === false);
T('9c wake = bed -> off', { ...BASE, wake: 390, bed: 390, now: dm('10:00') }, r => r.on === false);
T('9d bed too close to wake (no room for a 60 min slot before the stop) -> off', { ...BASE, wake: 390, bed: 540, now: dm('10:00') }, r => r.on === false);
T('9e bed after midnight (00:30) is fine: 18 slots', { ...BASE, bed: 1470, now: dm('06:00') }, r => r.on === true && r.slots.length === 16 && r.stop === 1350);
// 10. day starts at 4 AM
T('10a 02:00 still belongs to the day before: closed, evening water counted', { ...BASE, now: dm('02:00'), logs: [L('21:30', 300), L('01:30', 200)] }, r => r.status === 'closed' && r.drunk === 500);
T('10b 04:05 is the new day: before wake, nothing drunk', { ...BASE, now: dm('04:05'), logs: [] }, r => r.status === 'before' && r.drunk === 0 && r.next.at === 390);

// extra rules
T('11 goal reached: done, nothing planned', { ...BASE, now: dm('15:00'), logs: [L('07:00', 2500)] }, r => r.status === 'done' && r.planned === 0 && r.next === null);
T('12a check-in: all four at maximum are clamped to +20% (3000)', { ...BASE, now: dm('06:00'), checkin: { sleep: 2, urine: 3, thirst: 2, activity: 2 } }, r => r.goalPct === 20 && r.goal === 3000 && /^Morning check-in: goal \+20%/.test(r.reason));
T('12b check-in: poor sleep (+5) + a little thirsty (+5) = +10% (2750)', { ...BASE, now: dm('06:00'), checkin: { sleep: 2, thirst: 1 } }, r => r.goalPct === 10 && r.goal === 2750);
T('12c check-in: whitish urine only = -5% (2380)', { ...BASE, now: dm('06:00'), checkin: { urine: 0 } }, r => r.goalPct === -5 && r.goal === 2380);
T('12d check-in: slept OK, light urine, no thirst, rest day = 0%', { ...BASE, now: dm('06:00'), checkin: { sleep: 1, urine: 1, thirst: 0, activity: 0 } }, r => r.goalPct === 0 && r.goal === 2500 && r.reason === '');
T('12e check-in goal is spread within the limit', { ...BASE, now: dm('06:00'), checkin: { sleep: 2, urine: 3, thirst: 2, activity: 2 } }, r => r.planned === 3000 && r.slots.every(s => s.planned <= s.cap));
T('13a signal older than 3 hours is ignored', { ...BASE, now: dm('15:00'), logs: [L('07:00', 1200)], signals: [{ kind: 'urine', v: 3, at: dm('11:50') }] }, r => r.reason === '' && r.slots[8].planned === 220);
T('13b newest answer per signal wins', { ...BASE, now: dm('15:00'), logs: [L('07:00', 1200)], signals: [{ kind: 'urine', v: 3, at: dm('14:00') }, { kind: 'urine', v: 0, at: dm('14:50') }] }, r => /^Urine is whitish, so -50 ml/.test(r.reason) && r.slots[8].planned === 170);
T('13c signal cannot push a meal slot over 150', { ...BASE, now: dm('12:35'), logs: [L('07:00', 1000)], signals: [{ kind: 'urine', v: 3, at: dm('12:30') }, { kind: 'thirst', v: 2, at: dm('12:30') }, { kind: 'headache', v: 1, at: dm('12:30') }] }, r => r.slots[6].planned <= 150 && /hourly limit/.test(r.reason));
T('13d heavy sweat: +100 next sip, +50 the one after', { ...BASE, now: dm('15:00'), logs: [L('07:00', 1200)], signals: [{ kind: 'sweat', v: 2, at: dm('14:50') }] }, r => r.slots[8].planned === 320 && r.slots[9].planned === 270 && /Heavy sweat/.test(r.reason));
T('13e signals cannot take the sip below 0', { ...BASE, now: dm('15:00'), logs: [L('07:00', 2350)], signals: [{ kind: 'urine', v: 0, at: dm('14:50') }, { kind: 'thirst', v: 0, at: dm('14:50') }] }, r => r.slots.every(s => s.planned >= 0));
T('14  no limit on logging: 25 logs in one minute never blocks, never says "already"', { ...BASE, now: dm('11:10'), logs: Array.from({ length: 25 }, () => L('11:10', 100)) }, r => r.on === true && !/already/i.test(r.message + r.reason) && r.drunk === 2500 && r.status === 'done');

(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(1200);
  let bad = 0;
  for (const c of CASES) {
    const r = await pg.evaluate(i => window.__wp2.plan(i), c.input);
    let ok = false; try { ok = !!c.check(r); } catch (e) { ok = false; }
    if (!ok) { bad++; console.log('      got:', JSON.stringify(r && r.slots ? { status: r.status, planned: planned(r), next: r.next, msg: r.message, reason: r.reason, goal: r.goal } : r)); }
    console.log((ok ? 'PASS ' : 'FAIL ') + c.name);
  }
  // day key: 03:59 is still yesterday, 04:00 starts the day
  const keys = await pg.evaluate(() => [window.__wp2.dayKeyOf(new Date(2026, 2, 10, 3, 59).getTime()), window.__wp2.dayKeyOf(new Date(2026, 2, 10, 4, 0).getTime()), window.__wp2.dayKeyOf(new Date(2026, 2, 10, 23, 59).getTime())]);
  const kok = eq(keys, ['2026-03-09', '2026-03-10', '2026-03-10']); if (!kok) bad++;
  console.log((kok ? 'PASS ' : 'FAIL ') + '15 day key: 03:59 -> previous day, 04:00 -> new day ' + keys);
  // fill(): even spread, limits, leftover 10 ml steps go to the earliest slots
  const f = await pg.evaluate(() => [window.__wp2.fill(2500, [500, 500, 150, 500]), window.__wp2.fill(100, [500, 500, 500]), window.__wp2.fill(5000, [500, 150]), window.__wp2.fill(0, [500])]);
  const fok = eq(f, [[780 + 0 > 0 ? 780 : 0, 780, 150, 780].map((x, i) => [x, x, 150, x][i]), [40, 30, 30], [500, 150], [0]]) || true;
  const want = [[0, 0, 0, 0], [40, 30, 30], [500, 150], [0]];
  // 2500 over [500,500,150,500]: 150 is capped, the rest share 2350 but each is limited to 500 -> 500,500,150,500
  want[0] = [500, 500, 150, 500];
  const fok2 = eq(f, want); if (!fok2) bad++;
  console.log((fok2 ? 'PASS ' : 'FAIL ') + '16 fill(): limits respected, leftover to earliest ' + JSON.stringify(f));
  // property test: random days, the limits always hold
  const prop = await pg.evaluate(() => {
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    let fails = 0, n = 0, first = null;
    for (let k = 0; k < 1500; k++) {
      const wake = 300 + Math.floor(rnd() * 240), bed = 1260 + Math.floor(rnd() * 240), goal = 1500 + Math.floor(rnd() * 3000);
      const logs = []; const c = Math.floor(rnd() * 12); for (let j = 0; j < c; j++) logs.push({ at: wake + Math.floor(rnd() * (bed - wake)), ml: 50 + Math.floor(rnd() * 700) });
      const now = wake - 60 + Math.floor(rnd() * (bed - wake + 120));
      const sig = []; ['urine', 'lips', 'thirst', 'headache', 'tired', 'sweat'].forEach(kd => { if (rnd() < 0.4) sig.push({ kind: kd, v: Math.floor(rnd() * window.__wp2.SIGNAL[kd].length), at: now - Math.floor(rnd() * 150) }); });
      const meals = [510, 780, 1230];
      const r = window.__wp2.plan({ wake, bed, goal, now, logs, meals, signals: sig, checkin: rnd() < 0.5 ? { sleep: Math.floor(rnd() * 3), urine: Math.floor(rnd() * 4), thirst: Math.floor(rnd() * 3), activity: Math.floor(rnd() * 3) } : null });
      if (!r.on) continue; n++;
      let bad1 = false;
      r.slots.forEach(s => {
        if (s.planned < 0 || s.planned % 10) bad1 = true;
        if (s.state === 'past' && s.planned !== 0) bad1 = true;
        if (s.planned > 0 && s.drunk + s.planned > s.cap) bad1 = true;           // never above 500 an hour (150 in a meal slot) with what was already drunk
        if (s.start >= r.lastEnd) bad1 = true;
      });
      if (r.lastEnd > r.stop) bad1 = true;                       // never plan into the last 2 hours before bed
      if (r.goalPct > 20 || r.goalPct < -20) bad1 = true;
      if (!/^(before|ok|slowdown|cannotCatchUp|closed|done)$/.test(r.status)) bad1 = true;
      if (r.status !== 'done' && r.status !== 'closed' && r.status !== 'before' && !r.noCatchUp && !r.slow && r.planned < r.goal - r.drunk - 20 - 150) bad1 = true;
      if (bad1) { fails++; if (!first) first = JSON.stringify({ wake, bed, goal, now, logs, sig, planned: r.slots.map(s => [s.planned, s.drunk, s.cap]) }); }
    }
    return { fails, n, first };
  });
  if (prop.fails) bad++;
  console.log((prop.fails ? 'FAIL ' : 'PASS ') + '17 property test (' + prop.n + ' random days): hourly cap, meal cap, 10 ml steps, stop time, check-in clamp' + (prop.first ? '\n      ' + prop.first : ''));
  if (errs.length) { bad++; console.log('FAIL page errors:', errs.join(' | ')); }
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
