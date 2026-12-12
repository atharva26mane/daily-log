// Run: node scripts/feature-shots.js <out dir>   (needs playwright)
// Pictures of the new screens for review: Home in the morning, the + sheet, check-in cards,
// the AI page and its settings, the bottle plan and the Track signal page. Nothing is checked here;
// the tests do that. A picture that fails is skipped and the rest still run.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const DAY = '2026-12-11';
const ent = (id, cat, text, time) => ({ id, text, cat, time, createdAt: 1765400000000 });
const DATA = { [DAY]: [ent('a', 'water', 'water 250ml', '07:10'), ent('b', 'food', 'poha and tea', '08:15')] };
const TODOS = [
  { id: 't1', text: 'call the bank', when: 'today', due: DAY, time: '11:30', done: false, doneAt: null, created: 1 },
  { id: 't2', text: 'pack gym bag', when: 'today', due: DAY, time: '', done: false, doneAt: null, created: 2 },
  { id: 't3', text: 'read 5 pages', when: 'daily', due: DAY, time: '21:30', done: false, doneAt: null, created: 3, daily: 'd1' }
];
const SET = o => Object.assign({ onboarded: 'done', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true }, todos: TODOS, todoDaily: [{ id: 'd1', text: 'read 5 pages', time: '21:30' }], bottle: { size: 750 }, checkinCards: false }, o || {});

async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(o.when || new Date(2026, 11, 11, 10, 0));
  await pg.addInitScript(([d, s, th]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
    localStorage.setItem('daily_log_theme_v1', th); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11');
  }, [DATA, SET(o.set), o.theme || 'forest']);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important} .toast{display:none!important}' });
  await pg.waitForTimeout(2500);
  return pg;
}
async function shot(name, fn) {
  try { await fn(); console.log('ok   ' + name); } catch (e) { console.log('skip ' + name + ': ' + String(e).split('\n')[0]); }
}
const snap = (pg, name) => pg.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 82 });

(async () => {
  const b = await chromium.launch();
  for (const [th, h] of [['forest', 7], ['himalaya', 11], ['volcano', 19]]) {
    await shot('home-' + th, async () => { const pg = await open(b, { theme: th, when: new Date(2026, 11, 11, h, 5) }); await snap(pg, 'home-' + th + '-' + h); await pg.context().close(); });
  }
  await shot('plus-sheet', async () => { const pg = await open(b); await pg.evaluate(() => window.__qa.open()); await pg.waitForTimeout(500); await snap(pg, 'plus-sheet'); await pg.context().close(); });
  await shot('checkin', async () => {
    const pg = await open(b, { when: new Date(2026, 11, 11, 7, 0), set: { checkinCards: true } });
    await pg.evaluate(() => { localStorage.removeItem('dl_wp2_ci_skip'); window.__checkin && window.__checkin.open && window.__checkin.open(true, 'wake'); }); await pg.waitForTimeout(700);
    await snap(pg, 'checkin-1');
    for (let i = 0; i < 3; i++) { await pg.evaluate(() => { const s = document.querySelector('#ck [data-ck="skip"]'); s && s.click(); }); await pg.waitForTimeout(450); }
    await snap(pg, 'checkin-2'); await pg.context().close();
  });
  await shot('ai', async () => {
    const pg = await open(b);
    await pg.evaluate(() => document.getElementById('open-chat-btn').click()); await pg.waitForTimeout(800); await snap(pg, 'ai-page');
    await pg.evaluate(() => { document.getElementById('chat-close-btn').click(); document.getElementById('ai-modal').classList.add('open'); window.__aiV2.drawSettings(); }); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const m = document.getElementById('ai-more'); m && m.scrollIntoView({ block: 'start' }); }); await pg.waitForTimeout(200);
    await snap(pg, 'ai-settings'); await pg.context().close();
  });
  await shot('bottle', async () => {
    const pg = await open(b);
    await pg.evaluate(() => { window.__bottle.start(); window.__hx.setMode('water'); window.__bottlePace.draw(); }); await pg.waitForTimeout(600);
    await pg.evaluate(() => { const e = document.getElementById('bt-pace'); e && e.scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(300);
    await snap(pg, 'bottle-plan');
    await pg.evaluate(() => { window.__hx.setMode('home'); window.__hx.draw(); window.scrollTo(0, 0); }); await pg.waitForTimeout(400);
    await snap(pg, 'bottle-home'); await pg.context().close();
  });
  await shot('signal', async () => {
    const pg = await open(b);
    await pg.evaluate(() => window.__signal.open()); await pg.waitForTimeout(500);
    for (const s of ['#ts-body .ts-drop[data-v="5"]', '#ts-body [data-ts="headache"][data-v="1"]', '#ts-body [data-ts="tired"][data-v="2"]', '#ts-body [data-ts="mood"][data-v="2"]', '#ts-body [data-ts="sweet"][data-v="2"]']) await pg.evaluate(q => { const e = document.querySelector(q); e && e.click(); }, s);
    await snap(pg, 'signal-page');
    await pg.evaluate(() => document.querySelector('#ts-bar .ts-save').click()); await pg.waitForTimeout(700);
    await snap(pg, 'signal-tips'); await pg.context().close();
  });
  // The new AI page in the real app (v3): empty screen, menu, typing, and each result card. AI answers are made up here.
  const J = o => JSON.stringify(Object.assign({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }, o));
  const AIV3 = [
    ['water', 'drank 500 ml water', J({ reply: 'Nice, 500 ml of water. Saved it for you.', entries: [{ text: 'water 500ml', category: 'water', time: '09:05', day: 'today' }] })],
    ['food', 'had poha and tea at 8:45', J({ reply: 'Breakfast at 8:45. Here is what I will save.', entries: [{ text: 'poha, tea', category: 'food', time: '08:45', day: 'today' }] })],
    ['todo', 'remind me to stretch at 6 pm, add to my to-do', J({ reply: 'Added to today. I will nudge you at 6 pm.', todos: [{ text: 'Stretch for 10 minutes', when: 'today', time: '18:00' }] })],
    ['rem', 'remind me to call mom at 7:30 pm', J({ reply: 'I will remind you at 7:30 in the evening.', reminders: [{ label: 'Call mom', time: '19:30', repeat: 'today', replaces: '' }] })],
    ['med', 'took vitamin d3 at 9', J({ reply: 'Got it, your Vitamin D3 at 9.', entries: [{ text: '1 Vitamin D3', category: 'medicines', time: '09:00', day: 'today' }] })],
    ['plan', 'I want to sleep before 11 pm', J({ reply: 'Here is a simple plan for better sleep.', plan: { title: 'Sleep before 11 pm', why: 'More energy in the morning', steps: [{ text: 'Phone away at 10:15 pm' }, { text: 'Dim lights and read 10 minutes' }, { text: 'Lights off by 10:50 pm' }, { text: 'Same wake time every day' }] } })],
    ['multi', 'had poha at 8:45, took vitamin d3 at 9, remind me to stretch', J({ reply: 'Three things. Check them and save.', entries: [{ text: 'poha, tea', category: 'food', time: '08:45', day: 'today' }, { text: '1 Vitamin D3', category: 'medicines', time: '09:00', day: 'today' }], todos: [{ text: 'Stretch for 10 minutes', when: 'today' }] })]
  ];
  const openV3 = async o => {
    const pg = await open(b, Object.assign({ when: new Date(2026, 11, 12, 9, 5), set: { name: 'Badshah' } }, o || {}));
    await pg.evaluate(() => document.getElementById('open-chat-btn').click()); await pg.waitForTimeout(900); return pg;
  };
  const askV3 = async (pg, text, out, plan) => {
    await pg.evaluate(([t, o, pl]) => { window.__aiOn = () => true; window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: o }), 700)); if (pl) window.__setPlanMode(true); const i = document.getElementById('chat-input'); i.value = t; sendChat(); }, [text, out, !!plan]);
  };
  await shot('v3-empty', async () => { const pg = await openV3(); await snap(pg, 'v3-0-empty'); await pg.click('#ai-menu-btn'); await pg.waitForTimeout(400); await snap(pg, 'v3-0-menu'); await pg.context().close(); });
  await shot('v3-typing', async () => { const pg = await openV3(); await pg.click('#chat-input'); await pg.keyboard.type('Drank 500 ml and had poha'); await pg.waitForTimeout(400); await snap(pg, 'v3-0-typing'); await pg.context().close(); });
  await shot('v3-thinking', async () => { const pg = await openV3(); await askV3(pg, AIV3[0][1], AIV3[0][2]); await pg.waitForTimeout(350); await snap(pg, 'v3-0-thinking'); await pg.context().close(); });
  for (const [i, [k, text, out]] of AIV3.entries()) {
    await shot('v3-' + k, async () => {
      const pg = await openV3(); await askV3(pg, text, out, k === 'plan'); await pg.waitForTimeout(3200);
      await snap(pg, 'v3-' + (i + 1) + '-' + k);
      if (k !== 'water') { await pg.evaluate(() => { const b = document.querySelector('#chat-log .prop-all') || document.querySelector('#chat-log .prop-btn.add'); b && b.click(); }); await pg.waitForTimeout(900); await snap(pg, 'v3-' + (i + 1) + '-' + k + '-saved'); }
      await pg.context().close();
    });
  }
  await shot('v3-light', async () => { const pg = await openV3({ set: { name: 'Badshah', aiLook: 'light' } }); await askV3(pg, AIV3[1][1], AIV3[1][2]); await pg.waitForTimeout(3000); await snap(pg, 'v3-9-light'); await pg.context().close(); });
  // The AI screen mockup (ai-mockup.html): empty screen, typing, and each result card.
  const MOCK = 'file://' + path.resolve(__dirname, '../ai-mockup.html');
  const openMock = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pg = await ctx.newPage(); await pg.clock.setFixedTime(new Date(2026, 11, 12, 9, 5));
    await pg.goto(MOCK); await pg.waitForTimeout(1800); return pg;
  };
  await shot('mock-empty', async () => { const pg = await openMock(); await snap(pg, 'mock-0-empty'); await pg.context().close(); });
  await shot('mock-typing', async () => { const pg = await openMock(); await pg.click('#ta'); await pg.keyboard.type('Drank 500 ml and had poha'); await pg.waitForTimeout(500); await snap(pg, 'mock-0-typing'); await pg.context().close(); });
  await shot('mock-menu', async () => { const pg = await openMock(); await pg.click('#more'); await pg.waitForTimeout(500); await snap(pg, 'mock-0-menu'); await pg.context().close(); });
  for (const [i, k] of ['water', 'food', 'todo', 'rem', 'med', 'plan', 'multi', 'chart'].entries()) {
    await shot('mock-' + k, async () => {
      const pg = await openMock(); await pg.evaluate(k => run(k), k); await pg.waitForTimeout(4200);
      await snap(pg, 'mock-' + (i + 1) + '-' + k);
      if (k === 'food' || k === 'multi') { await pg.evaluate(() => { const b = document.querySelector('[data-save],[data-multi]'); b && b.click(); }); await pg.waitForTimeout(1500); await snap(pg, 'mock-' + (i + 1) + '-' + k + '-saved'); }
      await pg.context().close();
    });
  }
  await b.close();
})();
