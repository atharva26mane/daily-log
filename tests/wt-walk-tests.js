// Run: node tests/wt-walk-tests.js [shots-dir]   (needs playwright)
// The Water walk card: where it sits, the poses, drinking, eating, the full-day sheet, and that the other cards are untouched.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const SHOTS = process.argv[2] || path.resolve(__dirname, '../shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DAY = '2026-03-10';
const at = (h, m) => new Date(2026, 2, 10, h, m, 0);
const w = (id, ml, time) => ({ id, text: 'water ' + ml + 'ml', cat: 'water', time, createdAt: 1 });
const BASE = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra || ''))); };
async function open(b, when, settings, logs) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x)));
  await pg.clock.setFixedTime(when);
  await pg.addInitScript(([d, s]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); }, [{ [DAY]: logs }, settings]);
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  // Home redesign: the water plan, water walk and water nudge now show under the Water tab of the same page
  await pg.evaluate(() => { if (window.__tabs && window.__tabs.go) window.__tabs.go('water'); });
  await pg.waitForTimeout(1800);
  pg.ctx = ctx; return pg;
}
const vis = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return !e.hidden && cs.display !== 'none' && r.width > 0 && r.height > 0; }, sel);
const model = pg => pg.evaluate(() => window.__wt.model());
const shot = (pg, name) => pg.locator('#wt-card').screenshot({ path: path.join(SHOTS, name + '.png') });
(async () => {
  const b = await chromium.launch();
  const L700 = [w('1', 250, '06:45'), w('2', 200, '08:00'), w('3', 250, '09:00')];

  // ---- 1. on plan at 10:00
  let pg = await open(b, at(10, 0), BASE, L700);
  T('1a card is visible, directly under the Water plan card, outside the water card',
    await vis(pg, '#wt-card') && await pg.evaluate(() => document.getElementById('wp2-plan').nextElementSibling === document.getElementById('wt-card') && !document.getElementById('tank').contains(document.getElementById('wt-card'))));
  T('1b the plan card and is still unchanged (14 segments, 3 meals, 3 sips) and body signals are gone', await pg.locator('#wp2-plan .wp2-seg').count() === 14 && await pg.locator('#wp2-plan .wp2-meal').count() === 3 && await pg.locator('#wp2-plan .wp2-up li').count() === 3 && !(await pg.evaluate(() => !!document.getElementById('wp2-sig'))));
  let m = await model(pg);
  T('1c on plan: walking, no gap', m.k === 'walk' && Math.abs(m.gap) < 150, JSON.stringify(m));
  T('1d status line and detail line are filled in', /Walking steady/.test(await pg.innerText('#wt-stt')) && /700 of 2,500 ml/.test(await pg.innerText('#wt-sub')), await pg.innerText('#wt-sub'));
  T('1e no horizontal scroll at 390 px', await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  T('1f the card has one button with a full label', /Water walk\. Walking steady/.test(await pg.getAttribute('#wt-open', 'aria-label')));
  await shot(pg, 'wt-walk');
  // ---- 2. tap opens the sheet
  await pg.click('#wt-open'); await pg.waitForTimeout(500);
  T('2a tapping the card opens the full-day sheet with the next sip and a Log button', await vis(pg, '#wt-modal.open') && await vis(pg, '#wt-modal .wt-r.due .wt-log, #wt-modal .wt-r.next .wt-log'));
  T('2b sheet lists wake, 3 meals and sleep', await pg.locator('#wt-modal .wt-r.mark').count() === 5, String(await pg.locator('#wt-modal .wt-r.mark').count()));
  await pg.locator('#wt-modal .sheet').screenshot({ path: path.join(SHOTS, 'wt-sheet.png') });
  const before = await pg.evaluate(() => window.__wp2ui.plan().drunk);
  await pg.click('#wt-modal .wt-foot-btn'); await pg.waitForTimeout(500);
  const after = await pg.evaluate(() => window.__wp2ui.plan().drunk);
  T('2c Log in the sheet adds water', after > before, before + ' -> ' + after);
  T('2d the person drinks after a log (and says so)', (await pg.evaluate(() => window.__wt.state().drinking)) && /Drinking water/.test(await pg.innerText('#wt-stt')));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  T('2e Escape closes the sheet and focus goes back to the card button', !(await vis(pg, '#wt-modal.open')) && await pg.evaluate(() => document.activeElement && document.activeElement.id === 'wt-open'));
  await pg.waitForTimeout(2500);
  T('2f drinking ends by itself', !(await pg.evaluate(() => window.__wt.state().drinking)));
  // logging from the plan card (another place) also makes the person drink
  await pg.click('#wp2-plan [data-w2=log]'); await pg.waitForTimeout(500);
  T('2g a log from the plan card also makes the person drink', await pg.evaluate(() => window.__wt.state().drinking));
  T('2h no page errors', pg.errs.length === 0, pg.errs.join('|'));
  await pg.ctx.close();

  // ---- 3. poses
  pg = await open(b, at(14, 0), BASE, L700); m = await model(pg);
  T('3a way behind (14:00, 700 ml): tired, hands on knees', m.k === 'tired' && m.gap > 500, JSON.stringify(m)); await shot(pg, 'wt-tired');
  T('3a2 status says out of breath and how far behind', /Out of breath/.test(await pg.innerText('#wt-stt')) && /ml behind/.test(await pg.innerText('#wt-sub')));
  await pg.ctx.close();
  pg = await open(b, at(11, 30), BASE, L700); m = await model(pg);
  T('3b a little behind (11:30, 700 ml): slowing down', m.k === 'slow' || m.k === 'tired', JSON.stringify(m)); await pg.ctx.close();
  pg = await open(b, at(10, 0), BASE, [w('1', 400, '06:45'), w('2', 400, '08:00'), w('3', 400, '09:00'), w('4', 300, '09:30')]); m = await model(pg);
  T('3c ahead (10:00, 1500 ml): jogging', m.k === 'run' || m.k === 'walk' && false, JSON.stringify(m)); await shot(pg, 'wt-run'); await pg.ctx.close();
  pg = await open(b, at(13, 10), BASE, L700.concat([w('4', 400, '10:30'), w('5', 300, '12:00')])); m = await model(pg);
  T('3d meal time (lunch 13:00): the person sits and eats for 25 min', m.meal === 'Lunch' && /Having lunch/.test(await pg.innerText('#wt-stt')) && (await pg.evaluate(() => window.__wt.state().weat)) > .5, JSON.stringify(m)); await shot(pg, 'wt-lunch'); await pg.ctx.close();
  pg = await open(b, at(13, 40), BASE, L700.concat([w('4', 400, '10:30'), w('5', 300, '12:00')])); m = await model(pg);
  T('3e after 25 min they get up again', !m.meal, JSON.stringify(m)); await pg.ctx.close();
  pg = await open(b, at(21, 0), BASE, L700); m = await model(pg);
  T('3f evening with the goal not met: never scolds (walks home, no tired pose)', m.k === 'walk' || m.k === 'slow' || m.k === 'run', JSON.stringify(m)); await shot(pg, 'wt-night'); await pg.ctx.close();
  pg = await open(b, at(12, 0), BASE, [w('1', 1500, '07:00'), w('2', 1100, '09:00')]); m = await model(pg);
  T('3g goal reached: strolling home', m.k === 'done' && /Goal reached/.test(await pg.innerText('#wt-stt')), JSON.stringify(m)); await pg.ctx.close();

  // ---- 4. off / past day
  pg = await open(b, at(10, 0), Object.assign({}, BASE, { wp2: { on: false } }), L700);
  T('4a Dynamic water plan off: the walk card is hidden', !(await vis(pg, '#wt-card'))); await pg.ctx.close();
  pg = await open(b, at(10, 0), Object.assign({}, BASE, { profile: { goals: [] } }), L700);
  T('4b no wake/sleep set: the walk card is hidden', !(await vis(pg, '#wt-card'))); await pg.ctx.close();

  // ---- 5. reduced motion: nothing runs on its own
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x)));
  await pg.clock.setFixedTime(at(10, 0));
  await pg.addInitScript(([d, s]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); }, [{ [DAY]: L700 }, BASE]);
  await pg.goto('file://' + path.resolve(__dirname, '../index.html')); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { if (window.__tabs && window.__tabs.go) window.__tabs.go('water'); }); await pg.waitForTimeout(300);
  const h1 = await pg.innerHTML('#wt-scene'); await pg.waitForTimeout(700); const h2 = await pg.innerHTML('#wt-scene');
  T('5 reduced motion: the picture stays still', await vis(pg, '#wt-card') && h1 === h2 && pg.errs.length === 0);
  await ctx.close();
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
