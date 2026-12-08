// Run: node tests/native-js-tests.js   (needs playwright)
// The website side of the phone features, with a fake phone: level 3 (old app) vs level 4 (new app), and constants shared with the Java code.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const DAY = '2026-03-10';
const at = (h, m) => new Date(2026, 2, 10, h, m, 0);
const w = (id, ml, time) => ({ id, text: 'water ' + ml + 'ml', cat: 'water', time, createdAt: 1 });
const SET = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, reminders: { custom: [{ id: 'p1', label: 'Pill', time: '20:00', on: true, days: [] }] } };
let bad = 0; const T = (n, ok, extra) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + (extra || ''))); };

// mode: 'none' = no Wp2Bridge (old app), 'l3' = plugin there but reports level 3, 'l4' = new app
async function run(b, mode, when, logs, sigPending) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', x => pg.errs.push(String(x)));
  await pg.clock.setFixedTime(when);
  await pg.addInitScript(([d, s, mode, sp]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_push_v1', '1');
    window.__sched = []; window.__calls = { set: [], update: [], take: 0, wbUpdate: 0 }; let first = true;
    const P = { LocalNotifications: { checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }), getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async o => { window.__sched.push(o); }, createChannel: async () => {}, addListener: () => {}, checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }), changeExactNotificationSetting: async () => {} },
      WidgetBridge: { update: async () => { window.__calls.wbUpdate++; }, takePending: async () => ({ ml: 0, list: '[]' }), info: async () => ({ level: mode === 'l4' ? 4 : 3 }), secure: () => {} } };
    if (mode !== 'none') P.Wp2Bridge = { info: async () => ({ level: mode === 'l4' ? 4 : 3, snoozeMin: 15 }), setReminders: async o => { window.__calls.set.push(JSON.parse(o.json)); }, update: async o => { window.__calls.update.push(JSON.parse(o.json)); }, takeSignals: async () => { window.__calls.take++; if (first && sp.length) { first = false; return { list: JSON.stringify(sp) }; } return { list: '[]' }; } };
    window.Capacitor = { isNativePlatform: () => true, Plugins: P };
  }, [{ [DAY]: logs }, SET, mode, sigPending || []]);
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForTimeout(7500);
  pg.ctx = ctx; return pg;
}
const titles = pg => pg.evaluate(() => window.__sched.flatMap(o => o.notifications.map(n => n.title)));
(async () => {
  const b = await chromium.launch();
  const LOGS = [w('1', 250, '06:45'), w('2', 200, '08:00')];

  // ---- old app: no Wp2Bridge at all (level 3)
  let pg = await run(b, 'none', at(10, 0), LOGS);
  let t = await titles(pg);
  T('1a old app (no Wp2Bridge): nothing breaks, no page errors', !pg.errs.length, pg.errs.join('|'));
  T('1b old app: not ready, plan reminders still go through the old notification path ("Water: N ml")', (await pg.evaluate(() => window.__wp2native.ready())) === false && t.some(x => /^Water: \d+ ml$/.test(x)) && t.includes('Pill'), JSON.stringify(t.slice(0, 5)));
  T('1c old app shows the "App update ready" banner (website needs level 4)', await pg.evaluate(() => !!document.getElementById('apk-up')));
  T('1d old app: signals, check-in and plan card still work', await pg.evaluate(() => { window.__wp2ui.setSignal('lips', 1); return !!window.__wp2ui.plan() && window.__wp2ui.freshSig().lips.v === 1; }));
  await pg.ctx.close();

  // ---- plugin present but reports level 3: still not used
  pg = await run(b, 'l3', at(10, 0), LOGS);
  t = await titles(pg);
  const c3 = await pg.evaluate(() => window.__calls);
  T('2  Wp2Bridge reporting level 3: never called (no setReminders, update, takeSignals)', c3.set.length === 0 && c3.update.length === 0 && c3.take === 0 && t.some(x => /^Water:/.test(x)) && !pg.errs.length, JSON.stringify(c3).slice(0, 200));
  await pg.ctx.close();

  // ---- new app (level 4)
  const sig = [[at(9, 55).getTime(), 'urine', 3]];
  pg = await run(b, 'l4', at(10, 0), LOGS, sig);
  t = await titles(pg);
  const c4 = await pg.evaluate(() => window.__calls), last = c4.set[c4.set.length - 1] || [];
  T('3a level 4: plan reminders go to the phone (setReminders), one per slot, with id/at/end/ml', last.length > 8 && last.every(x => x.id > 0 && x.at > 0 && x.end - x.at === 3600000 && x.ml > 0 && /^Water: \d+ ml$/.test(x.title)), JSON.stringify(last.slice(0, 2)));
  T('3b level 4: the notification plugin gets only the other reminders (Pill, to-dos), no "Water:" titles', t.includes('Pill') && !t.some(x => /^Water:/.test(x)), JSON.stringify(t));
  const up = c4.update[c4.update.length - 1] || {};
  T('3c level 4: plan summary sent to the phone (slots, logs, signals, goal)', up.slots && up.slots.length > 8 && up.logs.length === 2 && up.goal === 2500 && up.sig && up.sig.urine && up.sig.urine[0] === 3 && up.pushedAt > 0, JSON.stringify(up).slice(0, 200));
  T('3d level 4: a body-signal answer tapped on the widget (while closed) shows in the app, with its real time', await pg.evaluate(t0 => { const s = window.__wp2ui.freshSig().urine; return !!s && s.v === 3 && s.at === t0; }, sig[0][0]));
  T('3e level 4: no page errors', !pg.errs.length, pg.errs.join('|'));
  // slot already drunk before the reminder time -> no reminder for it
  const slot1030 = new Date(2026, 2, 10, 10, 30).getTime();
  T('3f without a log, the 10:30 reminder exists', last.some(x => x.at === slot1030));
  await pg.ctx.close();
  pg = await run(b, 'l4', at(10, 20), [...LOGS, w('3', 200, '10:15')]);
  const c5 = await pg.evaluate(() => window.__calls), l5 = c5.set[c5.set.length - 1] || [];
  T('3g 200 ml logged at 10:15 (15 min before the 10:30 slot): the 10:30 reminder is skipped, the 11:30 one stays', l5.length > 5 && !l5.some(x => x.at === slot1030) && l5.some(x => x.at === slot1030 + 3600000), JSON.stringify(l5.slice(0, 3)));
  await pg.ctx.close();

  // ---- constants shared with the Java code
  const java = fs.readFileSync(path.resolve(__dirname, '../android-app/native/java/ReminderCore.java'), 'utf8');
  const wj = fs.readFileSync(path.resolve(__dirname, '../android-app/native/java/Wp2Widgets.java'), 'utf8');
  const num = (src, name) => +(src.match(new RegExp(name + '\\s*=\\s*(\\d+)')) || [])[1];
  pg = await run(b, 'none', at(10, 0), LOGS);
  const web = await pg.evaluate(() => ({ C: window.__wp2.C, N: window.__wp2.NAMES, chips: [...document.querySelectorAll('.wp2-chips')].map(g => [g.getAttribute('aria-labelledby'), [...g.querySelectorAll('button')].map(x => x.textContent)]), steps: [...document.querySelectorAll('.wp2-steps span')].map(x => x.textContent), sig: Object.keys(window.__wp2.SIGNAL) }));
  T('4a snooze length: Java SNOOZE_MIN = website SNOOZE_MIN = 15', num(java, 'SNOOZE_MIN') === web.C.SNOOZE_MIN && web.C.SNOOZE_MIN === 15);
  T('4b cover window and percent equal on both sides', num(java, 'COVER_MIN') === web.C.REMINDER_COVER_MIN && num(java, 'COVER_PCT') === web.C.REMINDER_COVER_PCT);
  T('4c signal lifetime equal (180 min)', /SIGNAL_TTL_MS = 180 \* 60000L/.test(wj) && web.C.SIGNAL_TTL_MIN === 180);
  const javaOpts = JSON.parse('[' + (wj.match(/OPTS = \{(.*?)\};/s)[1].replace(/\{/g, '[').replace(/\}/g, ']')) + ']');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const urineWeb = web.N.urine.map(cap), lipsWeb = ['Fine', 'Dry'], sweatWeb = ['Little', 'Some', 'Heavy']; // words the Home card used to show; the widgets keep them
  T('4d widget urine steps = app urine steps: ' + javaOpts[0].join(' / '), JSON.stringify(javaOpts[0]) === JSON.stringify(urineWeb), JSON.stringify([javaOpts[0], urineWeb]));
  T('4e widget lips and sweat words = app words', JSON.stringify(javaOpts[1]) === JSON.stringify(lipsWeb) && JSON.stringify(javaOpts[2]) === JSON.stringify(sweatWeb), JSON.stringify([javaOpts[1], lipsWeb, javaOpts[2], sweatWeb]));
  T('4f widget kinds = app signal kinds', JSON.stringify(wj.match(/KINDS = \{(.*?)\}/)[1].replace(/"/g, '').split(', ')) === JSON.stringify(['urine', 'lips', 'sweat']) && ['urine', 'lips', 'sweat'].every(k => web.sig.includes(k)));
  await pg.ctx.close();
  await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
