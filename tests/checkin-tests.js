// Run: node tests/checkin-tests.js   (needs playwright)
// Check-in cards: a swipeable stack after waking, before meals and before sleep. Morning answers reach the water plan.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const DAY = '2026-12-11';
const ent = (id, cat, text, time) => ({ id, text, cat, time, createdAt: 1765400000000 });
const DATA = { [DAY]: [ent('a', 'water', 'water 250ml', '06:50')], '2026-12-10': [ent('b', 'food', 'poha, tea', '08:30'), ent('c', 'medicines', 'vitamin d', '09:00')] };
const SET = o => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: [] }, o || {});
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(o.when || new Date(2026, 11, 11, 7, 0));
  await pg.addInitScript(([d, s, skip]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', 'forest'); if (skip) localStorage.setItem('dl_wp2_ci_skip', '2026-12-11'); }, [o.data || DATA, o.set || SET(), !!o.skip]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(o.wait || 3400);
  return pg;
}
const st = pg => pg.evaluate(() => { const s = window.__checkin.state(); return s && { slot: s.slot, i: s.i, n: s.cards.length, id: s.cards[s.i] && s.cards[s.i].id }; });
const shown = pg => pg.evaluate(() => { const e = document.getElementById('ck'); return !!e && !e.hidden; });

(async () => {
  const b = await chromium.launch();
  {
    const pg = await open(b);
    T('morning: the check-in cards open by themselves after waking', await shown(pg));
    let s = await st(pg);
    T('it is the morning set with 8 cards, starting with sleep', s && s.slot === 'wake' && s.n === 8 && s.id === 'sleep', s);
    T('the old full-screen check-in does not open', await pg.evaluate(() => { const o = document.getElementById('wp2-ci'); return !o || o.hidden; }));
    T('cards are stacked (cards peek behind)', await pg.evaluate(() => document.querySelectorAll('#ck .ck-card.back').length === 2));
    await pg.click('#ck .ck-face[data-v="1"]'); await pg.waitForTimeout(700);
    s = await st(pg); T('tapping a face moves on to the next card', s.id === 'recovery', s);
    await pg.click('#ck .ck-cell[data-v="3"]'); await pg.waitForTimeout(150);
    T('battery fills up to the tapped level', await pg.evaluate(() => document.querySelectorAll('#ck .ck-cell.on').length === 4 && /Good/.test(document.querySelector('#ck .ck-batt-l b').textContent)));
    await pg.waitForTimeout(1100);
    s = await st(pg); T('then moves on to wake-ups', s.id === 'wakeups', s);
    await pg.click('#ck [data-step="1"]'); await pg.click('#ck [data-step="1"]');
    T('the stepper counts', await pg.evaluate(() => document.querySelector('#ck .ck-step output').textContent) === '2');
    await pg.click('#ck .ck-next'); await pg.waitForTimeout(500);
    await pg.click('#ck .ck-drop[data-v="4"]'); await pg.waitForTimeout(120);
    T('a dark urine colour says to drink now', /Dark yellow/.test(await pg.textContent('#ck .ck-note')) && /Drink a glass now/.test(await pg.textContent('#ck .ck-note')));
    await pg.waitForTimeout(1200);
    await pg.click('#ck .ck-opt[data-v="1"]'); await pg.waitForTimeout(700);
    await pg.click('#ck .ck-opt[data-v="2"]'); await pg.waitForTimeout(700);
    s = await st(pg); T('meal times card comes next', s.id === 'meals', s);
    await pg.click('#ck [data-nudge="lunch"][data-d="15"]');
    T('meal time nudges by 15 minutes', await pg.evaluate(() => document.querySelector('#ck input[data-meal="lunch"]').value) === '13:15');
    await pg.click('#ck .ck-next'); await pg.waitForTimeout(500);
    T('medicines card lists what you took before', await pg.evaluate(() => [...document.querySelectorAll('#ck [data-med]')].some(b => b.dataset.med === 'vitamin d')));
    await pg.click('#ck [data-med="vitamin d"]');
    await pg.fill('#ck form[data-form="rem"] input[type=text]', 'Iron tablet'); await pg.fill('#ck form[data-form="rem"] input[type=time]', '21:00');
    await pg.click('#ck form[data-form="rem"] button'); await pg.waitForTimeout(200);
    T('a medicine reminder can be added from the card', await pg.evaluate(() => (SETTINGS.reminders.custom || []).some(r => r.label === 'Iron tablet' && r.time === '21:00')));
    await pg.click('#ck .ck-next'); await pg.waitForTimeout(600);
    const r = await pg.evaluate(() => ({ done: !!document.querySelector('#ck .ck-done'), txt: document.querySelector('#ck .ck-done').innerText, ci: SETTINGS.wp2.ci && SETTINGS.wp2.ci['2026-12-11'], lunch: SETTINGS.mealTimes.lunch, saved: !!(SETTINGS.checkins['2026-12-11'] || {}).wake, med: (allData['2026-12-11'] || []).some(e => e.cat === 'medicines' && e.text === 'vitamin d') }));
    T('a summary shows at the end with the water goal', r.done && /Water today/.test(r.txt), r.txt);
    T('morning answers reach the water plan', r.ci && r.ci.sleep === 0 && r.ci.urine === 2 && r.ci.thirst === 1 && r.ci.activity === 2, r.ci);
    T('meal times are saved and the medicine is logged', r.lunch === '13:15' && r.saved && r.med, r);
    await pg.click('#ck [data-ck="close"]'); await pg.waitForTimeout(400);
    T('Done closes the cards', !(await shown(pg)));
    await pg.evaluate(() => window.__checkin.auto()); await pg.waitForTimeout(300);
    T('a finished check-in does not open again', !(await shown(pg)));
    T('no page errors (morning)', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }
  {
    // before lunch: swipe to skip, log breakfast, signals
    const pg = await open(b, { when: new Date(2026, 11, 11, 12, 30) });
    let s = await st(pg);
    T('before lunch the lunch set opens, asking about breakfast first', s && s.slot === 'lunch' && s.id === 'food_breakfast', s);
    T('food chips come from what you ate before', await pg.evaluate(() => [...document.querySelectorAll('#ck [data-food]')].some(b => b.dataset.food === 'poha')));
    await pg.click('#ck [data-food="poha"]'); await pg.click('#ck [data-qty="light"]'); await pg.click('#ck .ck-next'); await pg.waitForTimeout(500);
    s = await st(pg); T('then the lunch time card', s.id === 'time_lunch', s);
    const box = await pg.locator('#ck .ck-card[data-card]').boundingBox();
    await pg.mouse.move(box.x + box.width / 2, box.y + 60); await pg.mouse.down(); await pg.mouse.move(box.x + box.width / 2 - 80, box.y + 62, { steps: 4 }); await pg.mouse.move(box.x + box.width / 2 - 190, box.y + 64, { steps: 4 }); await pg.mouse.up();
    await pg.waitForTimeout(600);
    s = await st(pg); T('swiping a card left skips it', s.id === 'signals', s);
    await pg.click('#ck [data-sig="headache"]'); await pg.click('#ck .ck-next'); await pg.waitForTimeout(600);
    const r = await pg.evaluate(() => ({ food: (allData['2026-12-11'] || []).filter(e => e.cat === 'food').map(e => e.text + '@' + e.time), sig: (SETTINGS.wp2.sig || []).map(x => x.kind + x.v), lunch: SETTINGS.mealTimes.lunch }));
    T('breakfast is logged at breakfast time with the amount', r.food.includes('poha (light)@08:30'), r.food);
    T('the headache reaches the water plan as a signal', r.sig.includes('headache1'), r.sig);
    T('a skipped card changes nothing', r.lunch === '13:00', r.lunch);
    T('no page errors (lunch)', pg.errs.length === 0, pg.errs);
    await pg.context().close();
  }
  {
    // Later snoozes; the skip flag keeps cards away; the + sheet tile opens them on demand
    const pg = await open(b, { when: new Date(2026, 11, 11, 20, 0) });
    T('before dinner the dinner set opens', (await st(pg) || {}).slot === 'dinner');
    await pg.click('#ck .ck-later'); await pg.waitForTimeout(400);
    await pg.evaluate(() => window.__checkin.auto()); await pg.waitForTimeout(200);
    T('Later keeps it away for a while', !(await shown(pg)));
    await pg.context().close();
    const pg2 = await open(b, { when: new Date(2026, 11, 11, 22, 0), skip: true });
    T('the skip flag keeps cards from opening by themselves', !(await shown(pg2)));
    await pg2.evaluate(() => window.__qa.open()); await pg2.waitForTimeout(400);
    await pg2.click('#qa-modal [data-qa="checkin"]'); await pg2.waitForTimeout(700);
    const s = await st(pg2);
    T('the Check-in tile on the + sheet opens the cards', await shown(pg2) && s && s.slot === 'sleep', s);
    T('before sleep: dinner, day and tomorrow cards', await pg2.evaluate(() => window.__checkin.state().cards.map(c => c.id).join()) === 'food_dinner,dayface,tomorrow');
    await pg2.click('#ck .ck-skip'); await pg2.waitForTimeout(500); await pg2.click('#ck .ck-face[data-v="0"]'); await pg2.waitForTimeout(700);
    await pg2.fill('#ck form[data-form="todo"] input', 'call the plumber'); await pg2.click('#ck form[data-form="todo"] button'); await pg2.waitForTimeout(200);
    T('a to-do for tomorrow is added from the card', await pg2.evaluate(() => (SETTINGS.todos || []).some(t => t.text === 'call the plumber' && t.due === '2026-12-12')));
    T('320 px wide: the card fits', await pg2.evaluate(() => { const c = document.querySelector('#ck .ck-card[data-card]').getBoundingClientRect(); return c.right <= innerWidth && c.left >= 0; }));
    T('no page errors (evening)', pg2.errs.length === 0, pg2.errs);
    await pg2.context().close();
  }
  {
    const pg = await open(b, { w: 320 });
    T('320 px wide: no sideways scroll with the cards open', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    T('320 px wide: the faces fit on one row', await pg.evaluate(() => { const f = [...document.querySelectorAll('#ck .ck-face')].map(x => x.getBoundingClientRect().top); return f.length === 5 && Math.max(...f) - Math.min(...f) < 2; }));
    await pg.context().close();
  }
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'All check-in tests passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
