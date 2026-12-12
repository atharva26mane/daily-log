// Run: node tests/track-signal-tests.js   (needs playwright)
// Track signal: a full page from the + sheet. Water signals reach the plan, one Symptoms entry is saved, tips show at once.
const { chromium } = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra === undefined ? '' : (typeof extra === 'string' ? extra : JSON.stringify(extra))))); };
const SET = { onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: [], checkinCards: false };
async function open(b, w) {
  const ctx = await b.newContext({ viewport: { width: w || 390, height: 844 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x))); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(new Date(2026, 11, 11, 15, 0));
  await pg.addInitScript(s => { localStorage.setItem('daily_log_data_v1', '{}'); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', 'forest'); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11'); }, SET);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { window.__aiOn = () => true; window.__aiServer = async () => ({ why: 'busy' }); });
  return pg;
}
(async () => {
  const b = await chromium.launch();
  {
    const pg = await open(b);
    await pg.evaluate(() => window.__qa.open()); await pg.waitForTimeout(300);
    const card = await pg.evaluate(() => { const c = document.getElementById('qa-sig'), ai = document.querySelector('#qa-modal .qa-ai'); return c && { after: ai.nextElementSibling === c, h: c.getBoundingClientRect().height }; });
    T('the + sheet has a Track signal card right under Ask AI', card && card.after && card.h >= 44, card);
    await pg.click('#qa-sig'); await pg.waitForTimeout(500);
    const pageOpen = await pg.evaluate(() => { const o = document.getElementById('ts-modal'), r = o.querySelector('.ts-page').getBoundingClientRect(); return { open: o.classList.contains('open'), qa: document.getElementById('qa-modal').classList.contains('open'), w: Math.round(r.width), h: Math.round(r.height) }; });
    T('it opens a full page and closes the + sheet', pageOpen.open && !pageOpen.qa && pageOpen.w === 390 && pageOpen.h === 844, pageOpen);
    T('Save is off until something is tapped', await pg.evaluate(() => document.querySelector('#ts-bar .ts-save').disabled));
    await pg.click('#ts-body .ts-drop[data-v="5"]');
    await pg.click('#ts-body [data-ts="headache"][data-v="1"]');
    await pg.click('#ts-body [data-ts="sweet"][data-v="2"]');
    await pg.click('#ts-body [data-ts="mood"][data-v="2"]');
    await pg.click('#ts-body [data-ts="thirst"][data-v="2"]'); await pg.click('#ts-body [data-ts="thirst"][data-v="2"]');
    const s1 = await pg.evaluate(() => ({ btn: document.querySelector('#ts-bar .ts-save').textContent, thirst: window.__signal.state().A.thirst, on: document.querySelectorAll('#ts-body .on').length }));
    T('tapping a level picks it, tapping it again clears it', s1.thirst === null && s1.on === 4, s1);
    T('the Save button counts what is picked', s1.btn === 'Save 4 signals', s1.btn);
    const small = await pg.evaluate(() => [...document.querySelectorAll('#ts-modal button')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.height < 44 || (r.width < 44 && !x.classList.contains('ts-drop'))); }).map(x => x.textContent || x.className));
    T('every button on the page is at least 44 px', small.length === 0, small);
    await pg.click('#ts-bar .ts-save'); await pg.waitForTimeout(400);
    const res = await pg.evaluate(() => ({ view: window.__signal.state().view, sig: (SETTINGS.wp2.sig || []).map(x => x.kind + x.v).sort().join(','), entry: (allData['2026-12-11'] || []).filter(e => e.cat === 'symptoms').map(e => e.text), tips: document.querySelectorAll('#ts-body .ts-tips li').length, plan: !!document.querySelector('#ts-body .ts-plan') }));
    T('dark urine and the headache reach the water plan', res.sig === 'headache1,urine3', res.sig);
    T('one Symptoms entry is saved with everything in words', res.entry.length === 1 && /amber/.test(res.entry[0]) && /mild headache/.test(res.entry[0]) && /strong sweet craving/.test(res.entry[0]) && /mood okay/.test(res.entry[0]), res.entry);
    T('tips show at once (urine, headache, sweet craving) and the next water step', res.view === 'done' && res.tips === 3 && res.plan, res);
    await pg.click('#ts-bar [data-tsa="ai"]'); await pg.waitForTimeout(900);
    const ai = await pg.evaluate(() => ({ chat: document.getElementById('chat-modal').classList.contains('open'), ts: document.getElementById('ts-modal').classList.contains('open'), msg: (chatHistory.filter(m => m.role === 'user').pop() || {}).text }));
    T('Ask AI opens the AI page with a message about the signal', ai.chat && !ai.ts && /^Track signal right now: urine amber, mild headache/.test(ai.msg || ''), ai);
    T('no page errors', pg.errs.length === 0, pg.errs.join(' | '));
    await pg.context().close();
  }
  {
    const pg = await open(b, 320);
    await pg.evaluate(() => window.__signal.open()); await pg.waitForTimeout(300);
    T('320 px: the page has no side scroll', await pg.evaluate(() => { const b = document.getElementById('ts-body'); return b.scrollWidth <= b.clientWidth && document.documentElement.scrollWidth <= 320; }));
    await pg.evaluate(() => window.__signal.close());
    T('clear urine alone gives the "well hydrated" tip', await pg.evaluate(() => { window.__signal.open(); document.querySelector('#ts-body .ts-drop[data-v="0"]').click(); return /well hydrated/.test(window.__signal.tips()[0][1]); }));
    T('320 px: no page errors', pg.errs.length === 0, pg.errs.join(' | '));
    await pg.context().close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
