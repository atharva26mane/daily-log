// Run: node scripts/p2-shots.js before|after   (needs playwright)
// Phase 2 (Home restyle) screenshots: Home, Water, History and Settings at 390 x 844, in Forest / Volcano / Himalaya,
// light and dark, into docs/ui-shots/p2/<before|after>/. Same seeded day and a fixed clock (Fri 11 Dec 2026, 10:18),
// so before and after show the same data. Home is a full-page shot so every card shows. Nothing is sent anywhere.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const WHICH = process.argv[2] === 'before' ? 'before' : 'after';
const OUT = path.resolve(__dirname, '../docs/ui-shots/p2', WHICH); fs.mkdirSync(OUT, { recursive: true });
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'], MODES = ['light', 'dark'];
const DAY = '2026-12-11';
let seq = 0; const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const DATA = {
  [DAY]: [ent('water', 'water 250ml', '07:10'), ent('water', 'water 300ml', '08:40'), ent('food', 'poha', '08:15')],
  '2026-12-10': [ent('water', 'water 2600ml', '12:00')], '2026-12-09': [ent('water', 'water 1500ml', '12:00')],
  '2026-12-08': [ent('water', 'water 2000ml', '12:00')], '2026-12-07': [ent('water', 'water 2500ml', '12:00')]
};
const todo = (id, text, time, due) => ({ id, text, when: 'today', due: due || DAY, time, done: false, doneAt: null, created: 1 });
const SET = { onboarded: 'done', name: 'Badshah', waterTarget: 2500, profile: { wake: '06:30', bed: '23:00', goals: [] }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, wp2: { on: true },
  todos: [todo('t1', 'Call the bank', '11:00'), todo('t2', 'Gym bag ready', '17:00'), todo('t3', 'Pay electricity bill', '09:00'), todo('t4', 'Buy socks', '')] };

async function open(b, th, mode) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const pg = await ctx.newPage(); pg.on('dialog', d => d.dismiss());
  await pg.clock.setFixedTime(new Date(2026, 11, 11, 10, 18));
  await pg.addInitScript(([d, s, th, mode]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
    localStorage.setItem('daily_log_theme_v1', th); localStorage.setItem('dl_wp2_ci_skip', '2026-12-11');
    localStorage.setItem('daily_log_tip_pour', '1'); localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode }));
  }, [DATA, SET, th, mode]);
  await pg.goto(FILE); await pg.addStyleTag({ content: '#auth-gate{display:none!important} #offline-bar{display:none!important}' }); await pg.waitForTimeout(1800);
  return pg;
}
const tab = (pg, n) => pg.evaluate(x => { const t = document.querySelector('#tabbar [data-tab="' + x + '"]'); if (t) t.click(); }, n);
const shot = async (pg, name, full) => { await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 72, fullPage: !!full }); console.log(WHICH + '/' + name); };

(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) for (const mode of MODES) {
    const pg = await open(b, th, mode), s = th + '-' + mode;
    await shot(pg, 'home-' + s, true);
    await tab(pg, 'water'); await shot(pg, 'water-' + s);
    await tab(pg, 'history'); await shot(pg, 'history-' + s);
    await tab(pg, 'settings'); await shot(pg, 'settings-' + s);
    await pg.context().close();
  }
  await b.close();
})();
