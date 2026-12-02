// Run: node tests/time-tests.js   (needs playwright; opens index.html in a headless browser)
const { chromium } = require('playwright');
const path = require('path');
// [sentence, expected time, expected due ('' = no date given, 'tomorrow' = tomorrow)]
const CASES = [
  ['call my mom at 3.45 pm, add it to the to-do list and add a reminder', '15:45', ''],
  ['call mom at 3.45 pm', '15:45', ''],
  ['call mom at 3:45 pm', '15:45', ''],
  ['call mom at 3:45', '15:45', ''],
  ['call mom at 15:45', '15:45', ''],
  ['call mom at 3 pm', '15:00', ''],
  ['call mom at quarter to 4', '15:45', ''],
  ['call mom at quarter past 4', '16:15', ''],
  ['call mom at half past 3', '15:30', ''],
  ['call mom at 20 to 4', '15:40', ''],
  ['call mom tomorrow 9 am', '09:00', 'tomorrow'],
  ['call mom tomorrow at 9:30 am', '09:30', 'tomorrow'],
  ['call mom at 12 am', '00:00', ''],
  ['call mom at 12 pm', '12:00', ''],
  ['call mom at noon', '12:00', ''],
  ['call mom tonight at 9', '21:00', ''],
  ['call mom at 7 in the morning', '07:00', ''],
  ['call mom at 5 o\'clock', '17:00', ''],
  ['take tablet at 08:30', '08:30', ''],
  ['buy 2.50 kg rice', '', ''],
];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(1500);
  let bad = 0;
  for (const [text, time, due] of CASES) {
    const r = await pg.evaluate(t => { const o = window.__nlpParse(t); return { time: o.time, due: o.due }; }, text);
    const tom = await pg.evaluate(() => { const d = new Date(); d.setHours(d.getHours() - 4); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    const okDue = due === '' ? true : r.due === tom;
    const ok = r.time === time && okDue;
    if (!ok) bad++;
    console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(text) + ' -> ' + r.time + ' (want ' + time + ')');
  }
  // the AI's sentence must match the cards
  const M = [
    ['I will add call mom at 3:45 PM to your to-do and set a reminder.', ['15:45', '15:45'], true],
    ['I will remind you at 15:45.', ['15:45'], true],
    ['I will remind you at 3:45.', ['15:45'], true],
    ['I will remind you at 3:45 PM.', ['21:00'], false],
    ['Okay, added.', ['21:00'], true],
  ];
  for (const [reply, times, want] of M) {
    const got = await pg.evaluate(([r, t]) => window.__timesMatch(r, t.map(x => ({ time: x }))), [reply, times]);
    if (got !== want) bad++;
    console.log((got === want ? 'PASS ' : 'FAIL ') + 'match check: ' + reply + ' vs ' + times);
  }
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
