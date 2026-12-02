// Run: node tests/signal-tests.js   (needs playwright)
// Body signals and check-in answers live in SETTINGS.wp2, never in the diary. These tests prove that
// signals change nothing in: Home timeline, History, Copy Today, Copy Last 3 days, AI chat context,
// Backup export/import, the widget summary, and streaks/insights. Same data, with and without signals.
const { chromium } = require('playwright');
const path = require('path');
const NOW = new Date(2026, 2, 10, 15, 0, 0);
const DAY = '2026-03-10', Y = '2026-03-09', Y2 = '2026-03-08';
const e = (id, text, cat, time) => ({ id, text, cat, time, createdAt: 1 });
const DATA = {
  [DAY]: [e('a1', 'water 400ml', 'water', '07:00'), e('a2', 'water 300ml', 'water', '10:00'), e('a3', 'idli 3', 'food', '08:40'), e('a4', 'headache mild', 'symptoms', '11:00')],
  [Y]: [e('b1', 'water 2600ml', 'water', '09:00'), e('b2', 'dosa', 'food', '09:30')],
  [Y2]: [e('c1', 'water 2600ml', 'water', '09:00')]
};
const NOSIG = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500 };
const WITHSIG = JSON.parse(JSON.stringify(NOSIG));
WITHSIG.wp2 = { sig: [{ kind: 'urine', v: 3, at: NOW.getTime() - 600000 }, { kind: 'lips', v: 1, at: NOW.getTime() - 300000 }, { kind: 'sweat', v: 2, at: NOW.getTime() - 100000 }, { kind: 'headache', v: 1, at: NOW.getTime() - 100000 }], ci: { [DAY]: { sleep: 2, urine: 3, thirst: 2, activity: 2, at: NOW.getTime() - 7000000 }, [Y]: { sleep: 0, urine: 0, thirst: 0, activity: 0, at: 1 } } };
// the same settings, but WP2 switched off: the plan must not touch the diary either
const stub = () => {
  window.__bridge = [];
  window.Capacitor = { isNativePlatform: () => true, Plugins: { WidgetBridge: { update: o => { window.__bridge.push(o.json); return Promise.resolve(); }, takePending: async () => ({ ml: 0, list: '[]' }), info: async () => ({ level: 3 }), secure: () => {} } } };
  URL.createObjectURL = b => { window.__blob = b; return 'blob:x'; };
  HTMLAnchorElement.prototype.click = function () {};
};
async function snap(b, settings) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', x => errs.push(String(x)));
  await pg.clock.setFixedTime(NOW);
  await pg.addInitScript(([d, s]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); }, [DATA, settings]);
  await pg.addInitScript(stub);
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(2500);
  const out = await pg.evaluate(async () => {
    const o = {}; renderMain();
    o.home = document.getElementById('cards-container').innerText + '|' + document.getElementById('tank-ml').textContent;
    o.homeHtml = document.getElementById('cards-container').innerHTML;
    o.today = formatDayForCopy(getTodayKey());
    const tk = getTodayKey(); o.three = [-2, -1, 0].map(i => shiftDateKey(tk, i)).map(formatDayForCopy).join('\n');
    o.chat = buildChatSystem();
    renderHistory(); o.history = document.getElementById('history-list').innerText;
    document.getElementById('open-insights-btn').click(); o.streaks = document.getElementById('ins-stats').innerText + document.getElementById('ins-chart').innerHTML;
    document.getElementById('open-insights-btn').click();
    exportJson(); o.export = await window.__blob.text(); o.exportData = JSON.parse(o.export).data;
    const before = JSON.stringify(allData); await new Promise(r => { importJsonFile(new File([o.export], 'b.json')); setTimeout(r, 300); }); o.importSame = JSON.stringify(allData) === before; o.afterImport = Object.keys(allData).sort().join(',');
    await new Promise(r => setTimeout(r, 1200)); renderMain(); await new Promise(r => setTimeout(r, 1200));
    const w = window.__bridge.length ? JSON.parse(window.__bridge[window.__bridge.length - 1]) : null;
    o.widget = w ? { day: w.day, waterMl: w.waterMl, goal: w.goal, done: w.done, total: w.total, todos: w.todos } : null;
    o.water = getWaterTotal(getDayEntries(getTodayKey())); o.entries = getDayEntries(getTodayKey()).length; o.allKeys = Object.keys(allData).sort().join(',');
    o.hasSignalCat = JSON.stringify(allData).indexOf('"signal"') >= 0;
    return o;
  });
  out.errs = errs; await ctx.close(); return out;
}
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const A = await snap(b, NOSIG), B = await snap(b, WITHSIG);
  const W2off = JSON.parse(JSON.stringify(WITHSIG)); W2off.wp2.on = false; const C = await snap(b, W2off);
  const same = (k) => JSON.stringify(A[k]) === JSON.stringify(B[k]) && JSON.stringify(A[k]) === JSON.stringify(C[k]);
  const T = (name, ok) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name); };
  T('1 Home timeline: same lines, no signal line, water total unchanged (' + B.home.split('|')[1] + ' ml)', same('home') && same('homeHtml') && !/signal|urine colour|Body signals/i.test(B.homeHtml));
  T('2 History: same list', same('history') && A.history.length > 10);
  T('3 Copy Today: same text, no signal words', same('today') && !/signal|sweat|lips/i.test(B.today));
  T('4 Copy Last 3 days: same text', same('three'));
  T('5 AI chat context: same', same('chat') && !/"signal"|body signal/i.test(B.chat));
  T('6a Backup export: same data, no signal entries', same('exportData') && !B.hasSignalCat);
  T('6b Backup import: round trip leaves the diary unchanged, no new days', B.importSame && A.afterImport === B.afterImport && B.afterImport === Object.keys(DATA).sort().join(','));
  T('7 Widget summary: same water, goal, done, todos', A.widget !== null && same('widget') && B.widget.waterMl === 700);
  T('8 Streaks / insights: same numbers and bars', same('streaks') && A.streaks.length > 20);
  T('9 water total and entry count unchanged', same('water') && same('entries') && B.water === 700 && B.entries === 4 && same('allKeys'));
  T('10 no page errors', !A.errs.length && !B.errs.length && !C.errs.length);
  await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
