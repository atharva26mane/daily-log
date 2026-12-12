// Run: node tests/welcome-ui-tests.js   (needs playwright)
// Morning welcome, Part B (the screen): full screen once per morning, skip, save (Home line + water plan wake),
// the after-noon Home card that opens at the sleep step, and reduced motion.
// The automatic pop-up is off under browser automation unless localStorage dl_welcome_test = '1' (set here).
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(extra === undefined ? '' : extra))); };
const SET = { onboarded: 'done', name: 'Badshah', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true } };

async function open(b, o) {
  o = o || {};
  const ctx = o.ctx || await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.install({ time: o.when || new Date(2026, 11, 12, 7, 40) });
  if (!o.ctx) await pg.addInitScript(([s]) => {
    if (!localStorage.getItem('__seeded')) {
      localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_data_v1', '{}');
      localStorage.setItem('dl_welcome_test', '1'); localStorage.setItem('dl_wp2_ci_skip', '2026-12-12'); localStorage.setItem('daily_log_tip_pour', '1'); localStorage.setItem('__seeded', '1');
    }
  }, [SET]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.clock.runFor(1500);
  return pg;
}
const shown = pg => pg.evaluate(() => { const e = document.getElementById('mw'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 600; });
const stepOn = pg => pg.evaluate(() => { const s = document.querySelector('#mw .mw-step.on'); return s ? +s.dataset.step : 0; });

(async () => {
  const b = await chromium.launch();
  // 1. Shows in the morning, full screen, step 1 with a message; one main button per step
  {
    const pg = await open(b);
    T('opens full screen in the morning', await shown(pg));
    T('starts at step 1 with a message', (await stepOn(pg)) === 1 && (await pg.$eval('#mw-msg', e => e.textContent.trim().length)) > 5);
    const prim = await pg.$$eval('#mw .mw-step', ss => ss.map(s => s.querySelectorAll('.ds-btn--primary').length));
    T('one main button per step', prim.every(n => n === 1), prim);
    T('no emojis on the screen', !(await pg.$eval('#mw', e => /\p{Extended_Pictographic}/u.test(e.textContent))));
    T('skip button is 44 px or more', (await pg.$eval('#mw-skip', e => e.getBoundingClientRect().height)) >= 44);
    // 2. Skip closes it and it does not come back today
    await pg.click('#mw-skip'); await pg.clock.runFor(500);
    T('skip closes it', !(await shown(pg)));
    await pg.evaluate(() => window.__welcomeUI.auto()); await pg.clock.runFor(300);
    T('does not show again after skip', !(await shown(pg)));
    T('no page errors (skip)', pg.errs.length === 0, pg.errs);
    await pg.close();
  }
  // 3. Save: quality from the shape, times, Home line, water plan uses the wake time
  {
    const pg = await open(b);
    await pg.click('.mw-step.on [data-mw-go="2"]'); await pg.clock.runFor(400);
    T('step 2 shows the sleep shape', (await stepOn(pg)) === 2 && (await pg.$$('#mw-mood .ds-mood-body')).length === 1);
    await pg.evaluate(() => { const i = document.querySelector('#mw-mood input'); [3.6, 4.4].forEach(v => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }); i.dispatchEvent(new Event('change', { bubbles: true })); });
    T('shape label follows the slider', (await pg.$eval('#mw-mood .ds-mood-label', e => e.textContent)) === 'Good');
    await pg.click('.mw-step.on [data-mw-go="3"]'); await pg.clock.runFor(400);
    const d = await pg.evaluate(() => ({ bed: document.getElementById('mw-bed').value, wake: document.getElementById('mw-wake').value }));
    T('times are pre-filled', /^\d\d:\d\d$/.test(d.bed) && /^\d\d:\d\d$/.test(d.wake), d);
    await pg.fill('#mw-bed', '23:30'); await pg.fill('#mw-wake', '07:00');
    T('hours update live', (await pg.$eval('#mw-hrs', e => e.textContent)) === '7h 30m');
    await pg.click('#mw-save'); await pg.clock.runFor(1600);
    T('closes after save', !(await shown(pg)));
    const r = await pg.evaluate(() => window.welcomeRecord(getTodayKey()));
    T('record saved with quality 4', r && r.quality === 4 && r.wake === '07:00' && r.bed === '23:30', r);
    const line = await pg.evaluate(() => { const e = document.getElementById('hx-morning'); return e && !e.hidden ? e.textContent : ''; });
    T('Home shows the sleep line', /Slept well/.test(line) && /up at 7:00/.test(line), line);
    T('water plan uses the logged wake time', (await pg.evaluate(() => window.__welcome.planWake(getTodayKey(), 23 * 60))) === 420);
    T('no page errors (save)', pg.errs.length === 0, pg.errs);
    await pg.close();
  }
  // 4. After noon: no full screen; Home card opens the welcome at step 2 (no Back to step 1)
  {
    const pg = await open(b, { when: new Date(2026, 11, 12, 14, 10) });
    T('no full screen after noon', !(await shown(pg)));
    await pg.evaluate(() => { try { renderMain(); } catch (e) {} }); await pg.clock.runFor(200);
    const card = await pg.$('#hx-welcome-card [data-wl="card"]');
    T('Home card "Log last night\'s sleep" is shown', !!card && (await pg.$eval('#hx-welcome-card', e => !e.hidden && /Log last night/.test(e.textContent))));
    if (card) { await card.click(); await pg.clock.runFor(400); }
    T('card opens the welcome at step 2', (await shown(pg)) && (await stepOn(pg)) === 2);
    T('no back to the morning message from the card', await pg.$eval('#mw-back2', e => e.hidden));
    await pg.click('.mw-step.on [data-mw-go="3"]'); await pg.click('#mw-save'); await pg.clock.runFor(1600);
    await pg.evaluate(() => { try { renderMain(); } catch (e) {} }); await pg.clock.runFor(200);
    T('card goes away once answered', await pg.$eval('#hx-welcome-card', e => e.hidden));
    await pg.close();
  }
  // 5. Not while the check-in cards are open; and reduced motion: steps fade, no slide
  {
    const pg = await open(b, { reduce: true });
    T('opens with reduced motion', await shown(pg));
    await pg.click('.mw-step.on [data-mw-go="2"]');
    const anim = await pg.$eval('#mw .mw-step.on', e => { const a = e.getAnimations()[0]; if (!a) return 'none'; const k = a.effect.getKeyframes(); return k.map(f => f.transform || '').join('|'); });
    T('reduced motion: no slide', anim === 'none' || !/translate/.test(anim), anim);
    await pg.close();
    const p2 = await open(b, { when: new Date(2026, 11, 12, 7, 40) });
    await p2.evaluate(() => { window.__welcomeUI.close(); document.body.classList.add('ck-open'); const s = window.__welcome; }); // simulate an open check-in
    await p2.evaluate(() => window.__welcomeUI.auto()); await p2.clock.runFor(200);
    T('waits while the check-in cards are open', !(await shown(p2)));
    await p2.close();
  }
  await b.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL PASS'); process.exit(bad ? 1 : 0);
})();
