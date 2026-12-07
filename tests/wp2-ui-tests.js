// Run: node tests/wp2-ui-tests.js [shots-dir]   (needs playwright)
// Phone-size (390 px) checks of the Dynamic water plan screens, and screenshots.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const SHOTS = process.argv[2] || path.resolve(__dirname, '../shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DAY = '2026-03-10';
const at = (h, m) => new Date(2026, 2, 10, h, m, 0);
const w = (id, ml, time) => ({ id, text: 'water ' + ml + 'ml', cat: 'water', time, createdAt: 1 });
const BASE = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };
const OLDPLAN = { waterPlan: { on: true, gap: 20, remind: 'all', acts: [] } };
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra || ''))); };
async function open(b, when, settings, logs, file) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x)));
  await pg.clock.setFixedTime(when);
  await pg.addInitScript(([d, s]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); }, [{ [DAY]: logs }, settings]);
  await pg.goto('file://' + (file || path.resolve(__dirname, '../index.html')));
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); // the sign-in screen cannot reach the network here
  await pg.waitForTimeout(2200);
  pg.ctx = ctx; return pg;
}
const shot = (pg, name, sel, view) => sel ? pg.locator(sel).first().screenshot({ path: path.join(SHOTS, name + '.png') }) : pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !view });
const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return !e.hidden && cs.display !== 'none' && r.width > 0 && r.height > 0; }, sel);
(async () => {
  const b = await chromium.launch();

  // ---- 1. Home with the plan (10:00, 700 drunk)
  let pg = await open(b, at(10, 0), BASE, [w('1', 250, '06:45'), w('2', 200, '08:00'), w('3', 250, '09:00')]);
  T('1a plan card visible and sits outside the water card; old plan card, timeline and old water nudge hidden', await vis(pg, '#wp2-plan') && await pg.evaluate(() => !document.getElementById('tank').contains(document.getElementById('wp2-plan'))) && !(await vis(pg, '#wp-card')) && !(await vis(pg, '#wp-tl')) && !(await vis(pg, '#nudge')));
  T('1b card says Due now · 170 ml and offers Log 170', /Due now\s+170\s*ml/i.test(await pg.innerText('#wp2-plan')) && await vis(pg, '[data-w2=log]'));
  T('1c timeline shows 14 hour segments, 3 labelled meals and the next 3 sips', await pg.locator('#wp2-plan .wp2-seg').count() === 14 && await pg.locator('#wp2-plan .wp2-meal').count() === 3 && /Breakfast[\s\S]*Lunch[\s\S]*Dinner/.test(await pg.innerText('#wp2-plan')) && await pg.locator('#wp2-plan .wp2-up li').count() === 3);
  T('1d Body signals card is on Home', await vis(pg, '#wp2-sig'));
  T('1e no horizontal scroll at 390 px', await pg.evaluate(() => document.documentElement.scrollWidth <= 390));
  await shot(pg, '01-home-plan');
  await shot(pg, '01b-plan-card', '#wp2-plan');
  // log the planned amount three times: never blocked, never "already"
  const before = await pg.evaluate(() => getWaterTotal(getDayEntries(getTodayKey())));
  for (let i = 0; i < 3; i++) { await pg.click('[data-w2=log]'); await pg.waitForTimeout(150); }
  const after = await pg.evaluate(() => ({ t: getWaterTotal(getDayEntries(getTodayKey())), toast: document.getElementById('toast').textContent }));
  T('1f three taps log three times (no limit, no "already")', after.t > before + 300 && !/already/i.test(after.toast), JSON.stringify(after));
  // body signals
  await pg.click('[data-w2=sig][data-k=lips][data-v="1"]'); await pg.waitForTimeout(200);
  await pg.evaluate(() => { const r = document.querySelector('.wp2-range'); r.value = 3; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await pg.waitForTimeout(300);
  const sg = await pg.evaluate(() => ({ sig: SETTINGS.wp2.sig.map(s => s.kind + ':' + s.v).sort(), why: document.getElementById('wp2-sig-why').textContent, plan: document.getElementById('wp2-plan').innerText }));
  T('2a signals saved in settings (lips:1, urine:3)', JSON.stringify(sg.sig) === JSON.stringify(['lips:1', 'urine:3']), JSON.stringify(sg));
  T('2b one reason line says why the plan changed', /^Urine is dark yellow and lips are dry, so \+100 ml/.test(sg.why), sg.why);
  T('2c reason also on the plan card', /\+100 ml/.test(sg.plan));
  await pg.click('[data-w2=sig][data-k=lips][data-v="1"]'); await pg.waitForTimeout(200);
  T('2d tapping the same answer again clears it', !(await pg.evaluate(() => SETTINGS.wp2.sig.some(s => s.kind === 'lips'))));
  await pg.click('[data-w2=sig][data-k=lips][data-v="1"]'); await pg.click('[data-w2=sig][data-k=thirst][data-v="2"]'); await pg.waitForTimeout(200);
  await shot(pg, '02-body-signals', '#wp2-sig');
  T('2e signal chips are 44 px tall (tap size)', await pg.evaluate(() => document.querySelector('.wp2-chips button').getBoundingClientRect().height >= 44));
  // reminders follow the plan
  const rem = await pg.evaluate(() => window.__buildSchedule().filter(x => x.tag === 'water').map(x => [x.title, new Date(x.at).getHours() * 60 + new Date(x.at).getMinutes(), x.at]));
  T('3a reminders come from the plan: "Water: N ml", one per slot, no old "Time for water"', rem.length > 5 && rem.every(r => /^Water: \d+ ml$/.test(r[0])) && new Set(rem.map(r => r[2])).size === rem.length, JSON.stringify(rem.slice(0, 4)));
  T('3b every reminder is on a plan slot time (06:30 + n hours)', rem.every(r => (r[1] - 390) % 60 === 0), JSON.stringify(rem));
  await pg.ctx.close();

  // ---- 2. check-in screens (fresh morning, 07:00)
  pg = await open(b, at(7, 0), BASE, []);
  await pg.evaluate(() => window.__wp2ui.openCheckin()); await pg.waitForTimeout(250);
  T('4a check-in opens full screen, progress bar at 0 of 4', await vis(pg, '#wp2-ci') && (await pg.getAttribute('.wp2-prog', 'aria-valuenow')) === '0');
  const picks = [1, 3, 1, 2], seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await pg.evaluate(() => ({ q: document.querySelector('#wp2-ci h2').textContent, why: document.querySelector('#wp2-ci .why').textContent, n: document.querySelectorAll('#wp2-ci .wp2-cards button').length, prog: document.querySelector('.wp2-prog').getAttribute('aria-valuenow') })));
    await shot(pg, '03-checkin-' + (i + 1), null, true);
    await pg.click('#wp2-ci .wp2-cards button[data-v="' + picks[i] + '"]'); await pg.waitForTimeout(400);
  }
  T('4b four screens, one question each, "Why we ask" under each, progress 0..3', seen.length === 4 && seen.every((s, i) => s.q && /^Why we ask:/.test(s.why) && s.prog === String(i)) && seen.map(s => s.n).join() === '3,4,3,3', JSON.stringify(seen));
  await shot(pg, '03-checkin-5-summary', null, true);
  const sm = await pg.evaluate(() => ({ txt: document.querySelector('#wp2-ci .wp2-sum').innerText, ci: SETTINGS.wp2.ci['2026-03-10'] }));
  T('4c answers saved and goal set: slept OK(0) + dark urine(+10) + a little thirsty(+5) + hard(+10) = +20% clamp', sm.ci.sleep === 1 && sm.ci.urine === 3 && sm.ci.thirst === 1 && sm.ci.activity === 2 && /3,000 ml/.test(sm.txt) && /\+20%/.test(sm.txt), JSON.stringify(sm));
  await pg.click('[data-ci=done]'); await pg.waitForTimeout(300);
  T('4d plan card now shows the check-in reason', /Morning check-in: goal \+20%/.test(await pg.innerText('#wp2-plan')));
  await pg.ctx.close();

  // ---- 3. slow down (11:10 after 600 ml)
  pg = await open(b, at(11, 10), BASE, [w('1', 200, '07:00'), w('2', 600, '11:10')]);
  const sl = await pg.innerText('#wp2-plan');
  T('5 slow-down message and next sip at 12:30', /Slow down\. You drank 600 ml in the last hour/.test(sl) && /Next sip at 12:30\s+150\s*ml/i.test(sl) && !/already/i.test(sl), sl);
  await shot(pg, '04-slow-down', '#wp2-plan'); await shot(pg, '04b-slow-down-home');
  await pg.ctx.close();

  // ---- 4. cannot catch up (19:00, 500 ml)
  pg = await open(b, at(19, 0), BASE, [w('1', 500, '07:00')]);
  const nc = await pg.innerText('#wp2-plan');
  T('6 "No need to catch up" and the hourly limit holds (500 ml)', /No need to catch up/.test(nc) && /500 ml/.test(nc), nc);
  await shot(pg, '05-no-need-to-catch-up', '#wp2-plan'); await shot(pg, '05b-no-catch-up-home');
  await pg.ctx.close();

  // ---- 5. WP2 off: the old card comes back
  pg = await open(b, at(10, 0), { ...BASE, ...OLDPLAN, wp2: { on: false } }, [w('1', 700, '08:00')]);
  T('7a WP2 off: old #wp-card shown, new plan card hidden, signals still there', await vis(pg, '#wp-card') && !(await vis(pg, '#wp2-plan')) && await vis(pg, '#wp2-sig'));
  T('7b WP2 reports off, so buildSchedule uses the old plan (see test 9)', await pg.evaluate(() => window.__wp2ui.on() === false));
  await shot(pg, '06-wp2-off-old-card');
  await pg.ctx.close();

  pg = await open(b, at(10, 0), { ...BASE, wp2: { on: false } }, [w('1', 700, '08:00')]);
  T('7c WP2 off and no old plan: the old water nudge shows as today', await vis(pg, '#nudge'));
  await pg.ctx.close();

  // ---- 6. Settings switch
  pg = await open(b, at(10, 0), BASE, []);
  await pg.evaluate(() => document.getElementById('open-settings-btn').click()); await pg.waitForTimeout(500);
  T('8a Settings has the Dynamic water plan switch, ON by default (wake and bed are set)', await pg.evaluate(() => document.getElementById('wp2-sw').checked && !document.getElementById('wp2-sw').disabled));
  await pg.locator('#wp2-set').scrollIntoViewIfNeeded(); await shot(pg, '07-settings-switch', '#wp2-set');
  await pg.evaluate(() => { const s = document.getElementById('wp2-sw'); s.checked = false; s.dispatchEvent(new Event('change', { bubbles: true })); });
  T('8b turning it off stores SETTINGS.wp2.on = false', await pg.evaluate(() => SETTINGS.wp2.on === false));
  await pg.evaluate(() => { document.getElementById('settings-modal').classList.remove('open'); });
  await pg.ctx.close();
  pg = await open(b, at(10, 0), { onboarded: 'done', waterTarget: 2500 }, []);
  T('8c no wake/bed set: WP2 is off, switch disabled, old behaviour', await pg.evaluate(() => { document.getElementById('open-settings-btn').click(); window.__wp2ui.drawSettings(); return window.__wp2ui.on() === false && document.getElementById('wp2-sw').disabled; }) && !(await vis(pg, '#wp2-plan')));
  await pg.ctx.close();

  // ---- 7. WP2 off = exactly today's behaviour: reminders identical to e8760bf (before WP2)
  const tmp = path.join(process.env.TMPDIR || '/tmp', 'main-index.html'); fs.writeFileSync(tmp, cp.execSync('git show e8760bf:index.html', { cwd: path.resolve(__dirname, '..'), maxBuffer: 1 << 28 }));
  for (const [label, set] of [['old smart reminders', { ...BASE }], ['old water plan reminders', { ...BASE, ...OLDPLAN }]]) {
    const off = { ...set, wp2: { on: false } };
    const a = await open(b, at(10, 0), off, [w('1', 700, '08:00')]), m = await open(b, at(10, 0), set, [w('1', 700, '08:00')], tmp);
    const sa = await a.evaluate(() => JSON.stringify(window.__buildSchedule().map(x => [x.at, x.title, x.body, x.tag, x.channel])));
    const sm2 = await m.evaluate(() => JSON.stringify(window.__buildSchedule().map(x => [x.at, x.title, x.body, x.tag, x.channel])));
    T('9 WP2 off: ' + label + ' are identical to e8760bf (before WP2) (' + JSON.parse(sa).length + ' reminders)', sa === sm2 && JSON.parse(sa).length > 0);
    await a.ctx.close(); await m.ctx.close();
  }
  // ---- 8. one set only: old plan ON and WP2 ON -> only WP2 reminders, no old plan cards
  pg = await open(b, at(10, 0), { ...BASE, ...OLDPLAN }, [w('1', 700, '08:00')]);
  const both = await pg.evaluate(() => ({ titles: window.__buildSchedule().filter(x => x.tag === 'water').map(x => x.title), cards: [...document.querySelectorAll('#wp-card,#wp-tl')].map(e => getComputedStyle(e).display) }));
  T('10 old plan on + WP2 on: one set of reminders (all "Water: N ml"), old cards hidden', both.titles.length > 0 && both.titles.every(t => /^Water: \d+ ml$/.test(t)) && both.cards.every(d => d === 'none'), JSON.stringify(both));
  T('11 no page errors', !pg.errs.length, pg.errs.join('|'));
  await pg.ctx.close();
  await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
