// Run: node tests/ai-ui-tests.js   (needs playwright; mocked AI, no network)
// Phase 4 look and feel: full-screen AI page, mascot, suggested replies, cards, Undo place, check-in, themes, reduced motion.
const { chromium } = require('playwright');
const path = require('path');
let bad = 0;
const ok = (c, n, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x || ''))); };
const URL = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];

async function open(b, theme, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, opts || {}));
  await ctx.addInitScript(t => { localStorage.setItem('daily_log_theme_v1', t); }, theme);
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message));
  await pg.goto(URL); await pg.waitForTimeout(1000);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.evaluate(() => { window.__aiOn = () => true; window.__calls = 0; window.__aiServer = async () => { window.__calls++; return { why: 'busy' }; }; });
  return pg;
}
const openChat = async pg => { await pg.evaluate(() => document.getElementById('open-chat-btn').click()); await pg.waitForTimeout(600); };
const send = async (pg, t) => { await pg.evaluate(x => { const i = document.getElementById('chat-input'); i.value = x; return sendChat(); }, t); await pg.waitForTimeout(200); };
const chips = pg => pg.$$eval('#ai-chips .ai-chip', a => a.map(x => x.textContent));
// WCAG contrast of an element's text colour over its own (or nearest opaque) background
const CONTRAST = `(sel) => { const el = document.querySelector(sel); if (!el) return null;
  const parse = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  let bg = { r: 255, g: 255, b: 255 }, n = el; const stack = [];
  while (n) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) stack.push(c); if (c.a >= 1) break; n = n.parentElement; }
  stack.reverse().forEach(c => { bg = { r: bg.r * (1 - c.a) + c.r * c.a, g: bg.g * (1 - c.a) + c.g * c.a, b: bg.b * (1 - c.a) + c.b * c.a }; });
  const fg = parse(getComputedStyle(el).color); const L1 = lum(fg), L2 = lum(bg); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); }`;

(async () => {
  const b = await chromium.launch();

  // ---- mascot drawing ----
  {
    const pg = await open(b, 'forest');
    const m = await pg.evaluate(() => ({ svg: window.__ai4.mascot, len: new Blob([window.__ai4.mascot]).size, home: !!document.querySelector('#open-chat-btn .mini-mascot svg'), old: !!document.querySelector('#open-chat-btn svg path[d^="M4.5 5.5"]') }));
    ok(m.len < 3000, 'mascot SVG is under 3 KB (' + m.len + ' bytes)', String(m.len));
    ['#4F9DB8', '#A9D4E3', '#2F3E2F', '#EF9F27'].forEach(c => ok(m.svg.indexOf(c) >= 0, 'mascot uses colour ' + c));
    const cx = [...m.svg.matchAll(/class="ms-eye" cx="(\d+)"/g)].map(x => +x[1]);
    ok(cx.length === 2 && cx[0] + cx[1] === 100, 'eyes are symmetric around the centre line', cx.join());
    ok(m.svg.indexOf('M50 8C50 8 22 40 22 62a28 28 0 0 0 56 0C78 40 50 8 50 8z') >= 0 && !/<(image|use)\b/.test(m.svg) && !/href=/.test(m.svg), 'body is a symmetric drawn path, no image files');
    ok(m.home && !m.old, 'Home "Talk to AI" button has the mascot icon');
    const sz = await pg.$eval('#home-mascot', e => e.getBoundingClientRect().width);
    ok(sz <= 28, 'the Home mascot icon is small (' + sz + ' px)');
    ok(await pg.evaluate(() => !document.querySelector('#open-chat-btn .mascot').parentElement.classList.contains('m-happy') && getComputedStyle(document.querySelector('#open-chat-btn .ms-breath')).animationName === 'none'), 'the Home mascot is still');
    await pg.context().close();
  }

  // ---- per theme: layout, tap targets, contrast ----
  for (const th of THEMES) {
    const pg = await open(b, th); await openChat(pg);
    await send(pg, 'water 250');
    const L = await pg.evaluate(() => {
      const page = document.querySelector('.ai-page').getBoundingClientRect();
      const small = []; document.querySelectorAll('.ai-page button, .ai-page input').forEach(el => { const r = el.getBoundingClientRect(); if (r.width && r.height && (r.width < 44 || r.height < 44)) small.push((el.id || el.className || el.textContent).toString().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
      const order = ['.ai-page .chat-head', '#ai-mascot-wrap', '#ai-status-line', '#ai-tone-row', '#chat-log', '#ai-chips', '.chat-input-row'].map(s => document.querySelector(s).getBoundingClientRect().top);
      return { sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, pw: Math.round(page.width), ph: Math.round(page.height), pageSw: document.querySelector('.ai-page').scrollWidth, small, order, mic: !!document.getElementById('chat-mic-btn') };
    });
    ok(L.sw <= 390 && L.bw <= 390 && L.pageSw <= 390, th + ': no horizontal scroll at 390 px', JSON.stringify(L));
    ok(L.pw === 390 && L.ph === 844, th + ': the AI page fills the screen', L.pw + 'x' + L.ph);
    ok(L.small.length === 0, th + ': every button and the input is at least 44 px', L.small.join(' | '));
    ok(L.order.every((t, i) => i === 0 || t >= L.order[i - 1]), th + ': order is header, mascot, status, personality, conversation, chips, input', L.order.join());
    for (const [sel, name] of [['.bubble.ai', 'assistant bubble'], ['.bubble.user', 'user bubble'], ['.prop-btn.add', 'Add button'], ['.prop-btn.skip', 'Skip button'], ['.ai-chip', 'suggested chip'], ['#ai-tone-row button small', 'tone caption'], ['.ai-statusline', 'status line'], ['.prop-text', 'card text'], ['.prop-cat', 'card label'], ['.chat-head #chat-close-btn', 'Close button'], ['.chat-field', 'input text']]) {
      const c = await pg.evaluate('(' + CONTRAST + ')(' + JSON.stringify(sel) + ')');
      ok(c !== null && c >= 4.5, th + ': contrast of ' + name + ' is ' + (c && c.toFixed(1)) + ' (need 4.5)', String(c));
    }
    const bubbleBg = await pg.evaluate(() => [getComputedStyle(document.querySelector('.bubble.ai')).backgroundColor, getComputedStyle(document.querySelector('.bubble.user')).backgroundColor]);
    if (th === 'forest') ok(bubbleBg[0] === 'rgb(255, 255, 255)' && bubbleBg[1] === 'rgb(64, 81, 59)', 'forest: assistant bubbles white, user bubbles dark green', bubbleBg.join(' / '));
    ok(pg.errs.length === 0, th + ': no page errors', pg.errs.join('|'));
    await pg.context().close();
  }

  // ---- suggested replies ----
  {
    const pg = await open(b, 'forest'); await openChat(pg);
    await pg.evaluate(() => { window.__ai4.hour = null; });
    let c = await chips(pg);
    ok(c.length >= 1 && c.length <= 3, 'empty chat: 1 to 3 chips (' + c.join(' / ') + ')');
    // water plan on, a sip is due -> "Log 180 ml"
    await pg.evaluate(() => { window.__wp2ui = Object.assign({}, window.__wp2ui, { plan: () => ({ next: { now: true, ml: 180, at: Date.now(), i: 1 } }) }); renderChat(); });
    c = await chips(pg); ok(c[0] === 'Log 180 ml', 'sip due: first chip is "Log 180 ml"', c.join(' / '));
    await pg.evaluate(() => { window.__wp2ui = Object.assign({}, window.__wp2ui, { plan: () => null }); renderChat(); });
    // never more than 3, never duplicates
    const many = await pg.evaluate(() => { const r = window.__ai4.suggest(); return { n: r.length, u: new Set(r.map(x => x.label)).size }; });
    ok(many.n <= 3 && many.n === many.u, 'at most 3 chips and no duplicates');
    // a chip sends the same way as typing (no extra AI call to make the chips)
    await pg.evaluate(() => { window.__calls = 0; renderChat(); });
    ok(await pg.evaluate(() => window.__calls) === 0, 'drawing chips makes no AI call');
    await send(pg, 'water 250');
    c = await chips(pg); ok(c.length === 2 && /^Yes, /.test(c[0]) && c[1] === 'Skip', 'cards waiting: chips are "Yes, add it" and "Skip"', c.join(' / '));
    await pg.click('.ai-chip[data-ai-skip]'); await pg.waitForTimeout(200);
    ok(await pg.evaluate(() => chatHistory[chatHistory.length - 1].proposals[0].status) === 'skipped', 'the Skip chip skips the waiting card (same as the card\'s Skip button)');
    c = await chips(pg); ok(c.length >= 1 && !c.includes('Skip'), 'after skipping the chips go back to normal');
    await pg.evaluate(() => { chatHistory.length = 0; renderChat(); });
    // "yes" chip adds like typing yes
    await send(pg, 'water 300'); await pg.click('.ai-chip:first-child'); await pg.waitForTimeout(300);
    const added = await pg.evaluate(() => chatHistory.some(m => (m.proposals || []).some(p => p.status === 'added')));
    ok(added, 'the "Yes" chip adds the card (same path as typing yes)');
    // AI asks for a time / an amount
    await pg.evaluate(() => { chatHistory.length = 0; chatHistory.push({ role: 'model', local: true, text: 'What time should I use?' }); renderChat(); });
    c = await chips(pg); ok(/^Now \(/.test(c[0]), 'time question: first chip is "Now (time)"', c.join(' / '));
    await pg.evaluate(() => { chatHistory.length = 0; chatHistory.push({ role: 'model', local: true, text: 'How much water was it?' }); renderChat(); });
    c = await chips(pg); ok(c[0] === '250 ml' && c[1] === '500 ml', 'amount question: "250 ml" and "500 ml"', c.join(' / '));
    // plan mode
    await pg.evaluate(() => { chatHistory.length = 0; window.__setPlanMode(true); renderChat(); });
    c = await chips(pg); ok(c.length === 3 && /kg|Sleep|Water goal/.test(c.join()), 'plan mode: plan suggestions', c.join(' / '));
    await pg.evaluate(() => window.__setPlanMode(false));
    // water chip hides while waiting for the server
    await pg.evaluate(() => { chatHistory.length = 0; window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: '{}' }), 1500)); const i = document.getElementById('chat-input'); i.value = 'did my morning walk and felt good'; sendChat(); });
    await pg.waitForTimeout(300);
    ok((await chips(pg)).length === 0, 'chips are hidden while the AI is thinking');
    await pg.waitForTimeout(1600);
    await pg.context().close();
  }

  // ---- mascot moods ----
  {
    const pg = await open(b, 'forest'); await openChat(pg);
    const cls = () => pg.$eval('#ai-mascot-wrap', e => e.className);
    ok(/m-idle/.test(await cls()), 'mascot starts idle');
    ok(await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-breath')).animationName) === 'msBreath', 'idle: breathing animation runs');
    ok(await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-eye')).animationName) === 'msBlink', 'idle: blink animation runs');
    await pg.evaluate(() => { window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [{ text: 'poha', category: 'food', time: '08:00', day: 'today' }], todos: [], reminders: [] }) }), 1200)); const i = document.getElementById('chat-input'); i.value = 'had a long walk this morning and then felt great'; sendChat(); });
    await pg.waitForTimeout(300);
    ok(/m-think/.test(await cls()), 'thinking: mascot shows the thinking mood while waiting for the server');
    ok(await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-sway')).animationName) === 'msSway' && await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-dots circle')).animationName) === 'msDot', 'thinking: sway and dot pulse run');
    ok(await pg.$eval('#ai-status-line', e => e.textContent) === 'Thinking...', 'thinking: status line says so');
    await pg.waitForTimeout(1500);
    ok(/m-idle/.test(await cls()), 'back to idle when the answer arrives');
    await pg.click('#chat-log .prop-btn.add'); await pg.waitForTimeout(250);
    ok(/m-happy/.test(await cls()), 'happy: after Add');
    ok(await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-jump')).animationName) === 'msJump' && await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .spk')).animationName) === 'msSpark', 'happy: one jump and the sparkles run');
    ok(await pg.evaluate(() => document.querySelectorAll('#ai-mascot-wrap .spk').length) === 3, 'happy: three sparkles');
    await pg.waitForTimeout(1800);
    ok(/m-idle/.test(await cls()), 'happy goes back to idle by itself');
    // re-opening the page must not replay the happy mood for old cards
    await pg.evaluate(() => { document.getElementById('chat-close-btn').click(); document.getElementById('open-chat-btn').click(); });
    await pg.waitForTimeout(300); ok(/m-idle/.test(await cls()), 'reopening does not replay happy');
    await pg.context().close();
  }

  // ---- cards: old -> new, Done state, Undo above the input bar ----
  {
    const pg = await open(b, 'forest'); await openChat(pg);
    await pg.evaluate(() => { window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'I will change your water goal to 3000 ml. Okay?', action: 'propose', entries: [], todos: [], reminders: [], actions: [{ name: 'set_water_goal', args: { ml: 3000 } }] }) }); });
    await send(pg, 'change my water goal to 3000'); await pg.waitForTimeout(300);
    const t = await pg.evaluate(() => ({ old: document.querySelector('.prop-old') && document.querySelector('.prop-old').textContent, nw: document.querySelector('.prop-new') && document.querySelector('.prop-new').textContent, raw: document.querySelector('.prop-text').textContent }));
    ok(t.old === '2500 ml' && t.nw === '3000 ml' && t.raw === '2500 ml → 3000 ml', 'action card shows "old → new" (text unchanged)', JSON.stringify(t));
    const bh = await pg.$$eval('.prop-btn', a => a.map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    ok(bh.length === 2 && bh.every(x => x[0] >= 120 && x[1] >= 48), 'Apply and Skip are big', JSON.stringify(bh));
    await pg.click('.prop-btn.add'); await pg.waitForTimeout(300);
    ok(await pg.$eval('.prop.is-done .prop-state', e => e.textContent) === '✓ Done', 'applied card shows a clear Done state');
    const u = await pg.evaluate(() => { const b = document.getElementById('ai-undo').getBoundingClientRect(), i = document.querySelector('.chat-input-row').getBoundingClientRect(), bb = document.querySelector('#ai-undo button').getBoundingClientRect(); return { shown: document.getElementById('ai-undo').classList.contains('show'), ubot: Math.round(b.bottom), itop: Math.round(i.top), w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right), bh: Math.round(bb.height), bw: Math.round(bb.width) }; });
    ok(u.shown && u.ubot <= u.itop, 'the Undo bar sits above the input bar', JSON.stringify(u));
    ok(u.left >= 0 && u.right <= 390 && u.bh >= 44 && u.bw >= 44, 'the Undo bar fits 390 px and its button is at least 44 px', JSON.stringify(u));
    await pg.click('#ai-undo button'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => WATER_TARGET_ML) === 2500 && await pg.$eval('.prop-state', e => e.textContent) === 'Undone', 'Undo still works and the card says Undone');
    // 5 second timer still closes the bar
    await pg.evaluate(() => { window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], actions: [{ name: 'set_water_goal', args: { ml: 2800 } }] }) }); });
    await send(pg, 'make my water goal 2800'); await pg.evaluate(() => { const a = document.querySelectorAll('#chat-log .prop-btn.add'); a[a.length - 1].click(); }); await pg.waitForTimeout(200);
    await pg.waitForTimeout(5300);
    ok(!(await pg.$eval('#ai-undo', e => e.classList.contains('show'))), 'the Undo bar closes after 5 seconds');
    await pg.context().close();
  }

  // ---- check-in ----
  for (const th of THEMES) {
    const pg = await open(b, th);
    await pg.evaluate(() => { const w = SETTINGS.wp2 = SETTINGS.wp2 || {}; w.on = true; SETTINGS.profile = Object.assign({ wake: '06:30', bed: '22:30' }, SETTINGS.profile || {}); saveSettings(); window.__wp2ui.openCheckin(); });
    await pg.waitForTimeout(400);
    const q = await pg.evaluate(() => ({ h2: document.querySelector('#wp2-ci h2').textContent, why: !!document.querySelector('#wp2-ci .why'), prog: !!document.querySelector('#wp2-ci .wp2-prog'), step: document.querySelector('#wp2-ci .wp2-step').textContent, cards: document.querySelectorAll('#wp2-ci .wp2-cards button').length, bg: getComputedStyle(document.getElementById('wp2-ci')).backgroundColor, sw: document.documentElement.scrollWidth, small: [...document.querySelectorAll('#wp2-ci button')].filter(x => { const r = x.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length, mh: Math.min(...[...document.querySelectorAll('#wp2-ci .wp2-cards button')].map(x => x.getBoundingClientRect().height)) }));
    ok(q.h2 === 'How did you sleep?' && q.why && q.prog && q.step === '1 of 4' && q.cards === 3, th + ' check-in: one question, why line, progress bar, 1 of 4, 3 cards', JSON.stringify(q));
    ok(q.sw <= 390 && q.small === 0 && q.mh >= 64, th + ' check-in: no side scroll, buttons at least 44 px, answer cards at least 64 px', JSON.stringify(q));
    if (th === 'forest') ok(q.bg === 'rgb(254, 250, 224)', 'forest check-in has the cream background', q.bg);
    for (const sel of ['#wp2-ci h2', '#wp2-ci .why', '#wp2-ci .wp2-cards button', '#wp2-ci .wp2-step', '#wp2-ci [data-ci="skip"]']) {
      const c = await pg.evaluate('(' + CONTRAST + ')(' + JSON.stringify(sel) + ')'); ok(c >= 4.5, th + ' check-in contrast ' + sel + ' ' + (c && c.toFixed(1)), String(c));
    }
    if (th === 'forest') {
      await pg.click('#wp2-ci .wp2-cards button[data-v="1"]'); await pg.waitForTimeout(250);
      const sl = await pg.evaluate(() => { const s = document.querySelector('#wp2-ci .wp2-slide'); return { cls: s.className, dur: getComputedStyle(s).animationDuration, back: !!document.querySelector('#wp2-ci [data-ci="back"]'), h2: document.querySelector('#wp2-ci h2').textContent }; });
      ok(/go-f/.test(sl.cls) && parseFloat(sl.dur) * 1000 < 250 && parseFloat(sl.dur) > 0, 'check-in slide is short (' + sl.dur + ')', JSON.stringify(sl));
      ok(sl.back && /colour/.test(sl.h2), 'check-in has a Back button from question 2');
      await pg.click('#wp2-ci [data-ci="back"]'); await pg.waitForTimeout(250);
      ok(await pg.evaluate(() => document.querySelector('#wp2-ci h2').textContent) === 'How did you sleep?' && /go-b/.test(await pg.$eval('#wp2-ci .wp2-slide', e => e.className)), 'Back returns to question 1 and slides the other way');
      // the answers still set the plan as before
      for (const v of [0, 1, 0, 1]) { await pg.click('#wp2-ci .wp2-cards button[data-v="' + v + '"]'); await pg.waitForTimeout(260); }
      const saved = await pg.evaluate(() => SETTINGS.wp2.ci[getTodayKey()]);
      ok(saved && saved.sleep === 0 && saved.urine === 1 && saved.thirst === 0 && saved.activity === 1, 'check-in answers are saved exactly as before', JSON.stringify(saved));
    }
    ok(pg.errs.length === 0, th + ' check-in: no page errors', pg.errs.join('|'));
    await pg.context().close();
  }

  // ---- reduced motion ----
  {
    const pg = await open(b, 'forest', { reducedMotion: 'reduce' }); await openChat(pg);
    await pg.evaluate(() => { window.__aiServer = () => new Promise(r => setTimeout(() => r({ text: '{}' }), 1500)); const i = document.getElementById('chat-input'); i.value = 'did my morning walk and felt good'; sendChat(); });
    await pg.waitForTimeout(300);
    const an = await pg.evaluate(() => [...document.querySelectorAll('#ai-mascot-wrap *')].map(e => getComputedStyle(e).animationName).filter(n => n !== 'none'));
    ok(an.length === 0, 'reduced motion: no mascot animation while thinking', an.join());
    ok(/m-think/.test(await pg.$eval('#ai-mascot-wrap', e => e.className)) && await pg.evaluate(() => getComputedStyle(document.querySelector('#ai-mascot-wrap .ms-dots circle')).opacity) === '1', 'reduced motion: thinking is shown with still dots');
    await pg.waitForTimeout(1700);
    await pg.evaluate(() => { const w = SETTINGS.wp2 = SETTINGS.wp2 || {}; w.on = true; SETTINGS.profile = Object.assign({ wake: '06:30', bed: '22:30' }, SETTINGS.profile || {}); saveSettings(); window.__wp2ui.openCheckin(); });
    await pg.waitForTimeout(300); await pg.click('#wp2-ci .wp2-cards button[data-v="1"]'); await pg.waitForTimeout(260);
    ok(await pg.evaluate(() => getComputedStyle(document.querySelector('#wp2-ci .wp2-slide')).animationName) === 'none', 'reduced motion: no slide between check-in questions');
    await pg.context().close();
  }

  await b.close(); process.exit(bad ? 1 : 0);
})();
