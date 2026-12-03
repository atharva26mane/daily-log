// Run: node scripts/ai-ui-v2-shots.js   (needs playwright) Writes docs/ui-shots/ai2-*.jpg at 390 px wide, quality 80. AI is mocked.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.resolve(__dirname, '../docs/ui-shots'); fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const shot = async (pg, name) => { await pg.evaluate(() => document.activeElement && document.activeElement.blur()); await pg.waitForTimeout(250); await pg.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('shot ' + name); };
(async () => {
  const b = await chromium.launch();
  for (const th of ['forest', 'himalaya', 'volcano']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(t => { localStorage.setItem('daily_log_theme_v1', t); localStorage.setItem('daily_log_tip_pour', '1'); window.webkitSpeechRecognition = function () {}; }, th);
    const pg = await ctx.newPage();
    await pg.clock.install({ time: new Date('2026-09-02T10:00:00') });
    await pg.goto(URL); await pg.waitForTimeout(1200);
    await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
    await pg.evaluate(() => { window.__auth = { sb: () => null, me: () => ({ name: 'Max Payne' }) }; window.__aiOn = () => true; window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'Logged. Anything else?', action: 'propose', entries: [{ text: 'water 250 ml', category: 'water', time: '10:00', day: 'today' }], todos: [], reminders: [] }) }); });
    await pg.evaluate(() => document.getElementById('open-chat-btn').click()); await pg.clock.runFor(1000); await pg.waitForTimeout(400);
    await shot(pg, 'ai2-empty-' + th);
    await pg.evaluate(() => { const i = document.getElementById('chat-input'); i.value = 'water 250'; return sendChat(); }); await pg.clock.runFor(1500); await pg.waitForTimeout(500);
    await shot(pg, 'ai2-messages-' + th);
    await ctx.close();
  }
  await b.close();
})();
