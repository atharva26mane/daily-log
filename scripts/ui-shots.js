// Run: node scripts/ui-shots.js   (needs playwright; writes docs/ui-shots/*.jpg at 390 px wide, quality 80)
// The AI is mocked, nothing is sent anywhere. The sign-in gate is hidden because the page runs offline here.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.resolve(__dirname, '../docs/ui-shots'); fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
const shot = async (pg, name) => { await pg.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('shot ' + name); };
const J = o => JSON.stringify(Object.assign({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }, o));

async function open(b, theme, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }, opts || {}));
  await ctx.addInitScript(t => { localStorage.setItem('daily_log_theme_v1', t); }, theme);
  const pg = await ctx.newPage();
  await pg.goto(URL); await pg.waitForTimeout(1200);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.evaluate(() => { window.__aiOn = () => true; });
  return pg;
}
const openChat = async pg => { await pg.evaluate(() => document.getElementById('open-chat-btn').click()); await pg.waitForTimeout(700); };
const send = async (pg, text) => { await pg.evaluate(t => { const i = document.getElementById('chat-input'); i.value = t; return sendChat(); }, text); await pg.waitForTimeout(250); };

(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) {
    const pg = await open(b, th);
    if (th === 'forest') { await pg.evaluate(() => document.getElementById('open-chat-btn').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300); await shot(pg, 'home-forest'); }
    await openChat(pg); await shot(pg, 'ai-empty-' + th);
    await send(pg, 'water 250'); await pg.waitForTimeout(400); await shot(pg, 'ai-card-' + th);
    // thinking: a server answer that takes a while
    await pg.evaluate(() => { window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }) }), 4000)); });
    await pg.evaluate(() => { const i = document.getElementById('chat-input'); i.value = 'did my morning walk and felt good'; sendChat(); });
    await pg.waitForTimeout(500); await shot(pg, 'ai-thinking-' + th);
    await pg.waitForTimeout(4200);
    await pg.close();
  }
  // confirm card + Apply + Done + Undo + happy (forest)
  {
    const pg = await open(b, 'forest'); await openChat(pg);
    await pg.evaluate(() => { window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'I will change your water goal to 3000 ml. Okay?', action: 'propose', entries: [], todos: [], reminders: [], actions: [{ name: 'set_water_goal', args: { ml: 3000 } }] }) }); });
    await send(pg, 'change my water goal to 3000'); await pg.waitForTimeout(500);
    await shot(pg, 'ai-action-card-forest');
    await pg.click('#chat-log .prop-btn.add'); await pg.waitForTimeout(350);
    await shot(pg, 'ai-undo-and-happy-forest');
    await pg.waitForTimeout(1600); await shot(pg, 'ai-card-done-forest');
    await pg.close();
  }
  // check-in screens
  for (const th of THEMES) {
    const pg = await open(b, th);
    await pg.evaluate(() => { const w = SETTINGS.wp2 = SETTINGS.wp2 || {}; w.on = true; SETTINGS.profile = Object.assign({ wake: '06:30', bed: '22:30' }, SETTINGS.profile || {}); saveSettings(); window.__wp2ui.openCheckin(); });
    await pg.waitForTimeout(500);
    if (th === 'forest') {
      await shot(pg, 'checkin-q1-forest');
      await pg.click('#wp2-ci .wp2-cards button[data-v="0"]'); await pg.waitForTimeout(500); await shot(pg, 'checkin-q2-forest');
      await pg.click('#wp2-ci .wp2-cards button[data-v="1"]'); await pg.waitForTimeout(500); await shot(pg, 'checkin-q3-forest');
      await pg.click('#wp2-ci .wp2-cards button[data-v="0"]'); await pg.waitForTimeout(500); await shot(pg, 'checkin-q4-forest');
      await pg.click('#wp2-ci .wp2-cards button[data-v="1"]'); await pg.waitForTimeout(500); await shot(pg, 'checkin-summary-forest');
    } else {
      await pg.click('#wp2-ci .wp2-cards button[data-v="0"]'); await pg.waitForTimeout(500); await shot(pg, 'checkin-q2-' + th);
    }
    await pg.close();
  }
  // reduced motion: thinking, mascot still
  {
    const pg = await open(b, 'forest', { reducedMotion: 'reduce' }); await openChat(pg);
    await pg.evaluate(() => { window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: '{}' }), 4000)); const i = document.getElementById('chat-input'); i.value = 'did my morning walk and felt good'; sendChat(); });
    await pg.waitForTimeout(600); await shot(pg, 'ai-thinking-reduced-motion-forest');
    await pg.close();
  }
  await b.close();
})();
