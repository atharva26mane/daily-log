// Run: node scripts/p5-shots.js [part]   (needs playwright; writes docs/ui-shots/*.jpg at 390 px wide, quality 80)
// Phase 5 screenshots. Part 1 = History. The clock is fixed (10 Mar 2026, 10:00), nothing is sent anywhere.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.resolve(__dirname, '../docs/ui-shots'); fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
const pad = n => String(n).padStart(2, '0');
let seq = 0;
const ent = (cat, text, time) => ({ id: 's' + (++seq), text, cat, time, createdAt: 1700000000000 + seq });
const water = (ml, time) => ent('water', 'water ' + ml + 'ml', time || '09:00');
const NOTES = [['food', 'idli 3 sambar', '08:30'], ['food', 'rice dal curd', '13:10'], ['c1', 'yoga 20 min', '07:00'], ['medicines', 'vitamin D', '09:30'], ['symptoms', 'mild headache', '16:00'], ['fibre', 'chia seeds', '10:00']];
function data() {
  const d = {}; let r = 7;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const key = (m, day) => '2026-' + pad(m) + '-' + pad(day);
  for (let day = 1; day <= 28; day++) { if (rnd() < 0.12) continue; const k = key(2, day), a = [water(Math.round((1200 + rnd() * 1800) / 50) * 50, '09:00')]; for (let i = 0, n = Math.floor(rnd() * 4); i < n; i++) { const x = NOTES[Math.floor(rnd() * NOTES.length)]; a.push(ent(x[0], x[1], x[2])); } d[k] = a; }
  for (let day = 1; day <= 9; day++) { if (day === 6) continue; const k = key(3, day), a = [water(day % 3 === 0 ? 1400 : 2600, '09:00'), water(300, '15:00')]; for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) { const x = NOTES[Math.floor(rnd() * NOTES.length)]; a.push(ent(x[0], x[1], x[2])); } d[k] = a; }
  d['2026-03-07'].push(ent('food', 'idli with chutney', '08:45'));
  d['2026-03-05'].push(ent('c1', 'yoga 30 min', '06:45'));
  d['2026-02-04'] = [ent('food', 'old idli', '08:00')];
  return d;
}
const SETTINGS = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, catCustom: [{ id: 'c1', name: 'Yoga', keywords: ['yoga'], color: '#e07a5f' }] };
const shot = async (pg, name) => { await pg.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('shot ' + name); };
async function open(b, theme, reduce) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.on('dialog', d => d.accept());
  await pg.clock.setFixedTime(new Date(2026, 2, 10, 10, 0, 0));
  await pg.addInitScript(([d, s, t]) => { localStorage.setItem('daily_log_data_v1', JSON.stringify(d)); localStorage.setItem('daily_log_settings_v1', JSON.stringify(s)); localStorage.setItem('daily_log_theme_v1', t); localStorage.setItem('dl_wp2_ci_skip', '2026-03-10'); localStorage.setItem('daily_log_tip_pour', '1'); }, [data(), SETTINGS, theme]);
  await pg.goto(URL); await pg.addStyleTag({ content: '#auth-gate{display:none!important}' }); await pg.waitForTimeout(1600);
  return pg;
}
const history = async pg => { await pg.evaluate(() => document.getElementById('open-history-btn').click()); await pg.waitForTimeout(300); };
const scrollTo = async (pg, sel, off) => { await pg.evaluate(([s, o]) => { const e = document.querySelector(s); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - (o || 12)); }, [sel, off]); await pg.waitForTimeout(250); };

(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) {
    const pg = await open(b, th); await history(pg);
    await pg.click('#p5-cal .p5-d[data-k="2026-03-09"]'); await pg.waitForTimeout(200);
    await scrollTo(pg, '#p5-cal', 150); await shot(pg, 'history-calendar-' + th);
    await pg.fill('#p5-q', 'idli'); await pg.waitForTimeout(400);
    await scrollTo(pg, '#p5-search', 70); await shot(pg, 'history-search-' + th);
    if (th === 'forest') {
      await pg.fill('#p5-q', ''); await pg.selectOption('#p5-cat', 'c1'); await pg.waitForTimeout(300);
      await scrollTo(pg, '#p5-search', 70); await shot(pg, 'history-search-filter-forest');
      await scrollTo(pg, '#p5-bwcard', 70); await shot(pg, 'history-bestworst-forest');
      // edit a past day, then delete with the Undo bar showing
      await pg.evaluate(() => window.__p5.openDay('2026-03-07')); await pg.waitForTimeout(400);
      await pg.evaluate(() => Array.from(document.querySelectorAll('.entry-item')).find(x => /chutney/.test(x.textContent)).click()); await pg.waitForTimeout(500);
      await shot(pg, 'past-edit-sheet-forest');
      await pg.click('#delete-entry-btn'); await pg.waitForTimeout(450);
      await scrollTo(pg, '#cards-container', 360); await shot(pg, 'past-delete-undo-forest');
      await pg.click('#undo-bar button'); await pg.waitForTimeout(300);
      // a day older than 30 days: view only
      await pg.evaluate(() => window.__p5.openDay('2026-02-04')); await pg.waitForTimeout(400);
      await pg.evaluate(() => document.querySelector('.entry-item').click()); await pg.waitForTimeout(350);
      await scrollTo(pg, '#cards-container', 360); await shot(pg, 'past-readonly-toast-forest');
    }
    await pg.context().close();
  }
  { // reduced motion: month change with no slide (same look, no animation)
    const pg = await open(b, 'forest', true); await history(pg);
    await pg.click('#p5-cal [data-nav="-1"]'); await pg.waitForTimeout(100);
    await scrollTo(pg, '#p5-cal', 150); await shot(pg, 'history-calendar-reduced-motion-forest');
    await pg.context().close();
  }
  await b.close();
  const total = fs.readdirSync(OUT).filter(f => f.endsWith('.jpg')).reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
  console.log('docs/ui-shots total ' + (total / 1048576).toFixed(2) + ' MB');
})().catch(e => { console.error(e); process.exit(1); });
