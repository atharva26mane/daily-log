// Run: node tests/faces-tests.js   (needs playwright)
// Checks the mood shape: draws for every value, no raw colours, theme colours change, haptic tick per step, reduced motion.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const js = fs.readFileSync(path.resolve(__dirname, '../design/faces/mood-shape.js'), 'utf8');
const css = fs.readFileSync(path.resolve(__dirname, '../design/faces/mood-shape.css'), 'utf8');
ok(!/#[0-9a-f]{3,6}\b/i.test(js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\^#\(\[0-9a-f\][^)]*\)/g, '')), 'no raw hex colours in mood-shape.js');
ok(!/#[0-9a-f]{3,6}\b/i.test(css), 'no raw hex colours in mood-shape.css');
(async () => {
  const b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => { window.__ticks = 0; navigator.vibrate = () => { window.__ticks++; return true; }; });
  await pg.goto('file://' + path.resolve(__dirname, '../design/faces/demo.html'));
  await pg.waitForTimeout(400);
  ok(errs.length === 0, 'no page errors');
  const d = await pg.evaluate(() => [1, 2, 3, 4, 5].map(v => { const T = DS.moodShape._test; const p = T.outline((v - 1) / 4, 0); return p.every(q => isFinite(q[0]) && isFinite(q[1])) && p.length === 120; }));
  ok(d.every(Boolean), 'outline is valid for values 1 to 5');
  const paths = await pg.$$eval('.ds-mood-body', els => els.map(e => e.getAttribute('d')));
  ok(paths.length === 6 && paths.every(p => /^M.*Z$/.test(p)), 'six shapes drawn (picker + 5 samples)');
  const fill1 = await pg.$eval('#row .ds-mood-body', e => e.getAttribute('fill'));
  await pg.evaluate(() => document.documentElement.setAttribute('data-theme', 'volcano'));
  await pg.evaluate(() => document.documentElement.setAttribute('data-mode', 'dark'));
  await pg.waitForTimeout(200);
  const fill2 = await pg.$eval('#row .ds-mood-body', e => e.getAttribute('fill'));
  ok(fill1 !== fill2, 'colours follow theme and mode (' + fill1 + ' -> ' + fill2 + ')');
  await pg.evaluate(() => { const i = document.querySelector('#picker input'); [3.4, 3.6, 4.2, 4.6, 5].forEach(v => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }); });
  const st = await pg.evaluate(() => ({ t: window.__ticks, label: document.querySelector('.ds-mood-label').textContent }));
  ok(st.t === 2 && st.label === 'Great', 'one haptic tick per step and label follows (' + st.t + ' ticks, ' + st.label + ')');
  const pg2 = await (await b.newContext({ reducedMotion: 'reduce' })).newPage();
  await pg2.goto('file://' + path.resolve(__dirname, '../design/faces/demo.html'));
  const a = await pg2.$eval('#picker .ds-mood-body', e => e.getAttribute('d')); await pg2.waitForTimeout(400);
  const c = await pg2.$eval('#picker .ds-mood-body', e => e.getAttribute('d'));
  ok(a === c, 'reduced motion: shape stays still');
  await b.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASS'); process.exit(fails ? 1 : 0);
})();
