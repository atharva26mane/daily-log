// Run: node tests/tone-tests.js   (needs playwright; mocked AI, no network)
// The personality (Calm / Coach / Short) may only change the tone line in the AI system prompt and the greeting.
// It must never change the local parser, the action checks, the answer check, the allowed actions, the schema or the cards.
const { chromium } = require('playwright');
const path = require('path');
let bad = 0;
const ok = (c, n, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x || ''))); };

(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../index.html')); await pg.waitForTimeout(1200);

  // 1. safe default
  const d = await pg.evaluate(() => {
    const out = {}; const keep = SETTINGS.aiTone;
    delete SETTINGS.aiTone; out.missing = toneOf();
    SETTINGS.aiTone = 'pirate'; out.bad = toneOf(); SETTINGS.aiTone = null; out.nul = toneOf(); SETTINGS.aiTone = '__proto__'; out.proto = toneOf();
    SETTINGS.aiTone = 'coach'; out.coach = toneOf(); if (keep === undefined) delete SETTINGS.aiTone; else SETTINGS.aiTone = keep;
    out.keys = Object.keys(AI_TONES);
    return out;
  });
  ok(d.missing === 'calm' && d.bad === 'calm' && d.nul === 'calm' && d.proto === 'calm', 'missing, unknown, null and __proto__ tone all fall back to Calm', JSON.stringify(d));
  ok(d.coach === 'coach' && d.keys.join() === 'calm,coach,short', 'three styles: Calm, Coach, Short');

  // 2. the same answers from the parser, the commands, the action checks and the answer check, in every tone
  const results = await pg.evaluate(async () => {
    const SENT = ['water 250', '2 glass water', 'idli 3 sambar', 'took vitamin', 'water', 'change my water goal to 3000', 'set wake time 6:30', 'turn on dynamic water plan', 'delete my last water entry', 'slept 7 hours', 'remind me to call mom at 6pm'];
    const ACTS = [[{ name: 'set_water_goal', args: { ml: 3000 } }], [{ name: 'set_water_goal', args: { ml: 99999 } }], [{ name: 'format_disk', args: {} }], [{ name: 'setting_set', args: { key: 'theme', value: 'volcano' } }], [{ name: 'log_delete', args: { id: 'nope' } }], [{ name: 'water_plan', args: { on: true } }]];
    const OUTS = [{ reply: 'ok', action: 'propose', entries: [{ text: 'water 250ml', category: 'water', time: '08:00', day: 'today' }], todos: [], reminders: [] }, { reply: 'ok', action: 'propose', entries: 'oops', todos: [], reminders: [] }, { reply: 'ok', action: 'propose', entries: [{ text: 'x', category: 'nonsense', time: '08:00', day: 'today' }], todos: [], reminders: [] }];
    const strip = o => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'function' ? 'fn' : v));
    const res = {};
    for (const t of ['calm', 'coach', 'short']) {
      SETTINGS.aiTone = t; const r = {};
      r.parse = SENT.map(s => strip(localParse(fixTypos(s))));
      r.cmd = SENT.map(s => strip(localCommand(s)));
      r.acts = ACTS.map(a => { const x = checkActions(JSON.parse(JSON.stringify(a))); return strip({ cards: x.cards, timeCards: x.timeCards, refused: x.refused, debug: x.debug }); });
      r.out = OUTS.map((o, i) => strip(checkChatOut(JSON.parse(JSON.stringify(o)), SENT[i] || 'water 250')));
      r.actionNames = Object.keys(AI_ACTIONS).join();
      r.needs = JSON.stringify(chatNeeds());
      res[t] = JSON.stringify(r);
    }
    return res;
  });
  ok(results.calm === results.coach && results.calm === results.short, 'parser, commands, action checks and answer check give identical results in all three tones');
  ok(JSON.parse(results.calm).acts.some(a => a.refused && a.refused.length) && JSON.parse(results.calm).parse.some(p => p.sure), 'sanity: the compared results contain both accepted and refused cases');

  // 3. the system prompt: only the tone line differs
  const prompts = await pg.evaluate(() => { const o = {}; for (const t of ['calm', 'coach', 'short']) { SETTINGS.aiTone = t; o[t] = buildChatSystem(chatNeeds()).split('\n'); } return o; });
  const lastOf = a => a[a.length - 1];
  const same = (a, b) => a.length === b.length && a.slice(0, -1).every((l, i) => l === b[i]);
  ok(same(prompts.calm, prompts.coach) && same(prompts.calm, prompts.short), 'system prompt: every line is identical except the last (tone) line');
  ok(['calm', 'coach', 'short'].every(t => /^TONE:/.test(lastOf(prompts[t]))) && new Set(['calm', 'coach', 'short'].map(t => lastOf(prompts[t]))).size === 3, 'the last line is a different TONE line per style');
  ok(['calm', 'coach', 'short'].every(t => /never changes which actions/.test(lastOf(prompts[t]))), 'each tone line says it never changes the allowed actions');

  // 4. the request sent to the server (schema, generation config, history) is identical; only the system text differs by the tone line
  const reqs = await pg.evaluate(async () => {
    const o = {}; window.__aiOn = () => true;
    for (const t of ['calm', 'coach', 'short']) {
      SETTINGS.aiTone = t; chatHistory.length = 0; let body = null;
      window.__aiServer = async b => { body = b; return { text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [{ text: 'poha', category: 'food', time: '08:00', day: 'today' }], todos: [], reminders: [] }) }; };
      document.getElementById('chat-input').value = 'had a long walk this morning and then felt great';
      await sendChat();
      const last = chatHistory[chatHistory.length - 1];
      o[t] = { gen: JSON.stringify(body.generationConfig), contents: JSON.stringify(body.contents), sys: body.systemInstruction.parts[0].text.split('\n'), cards: JSON.stringify((last.proposals || []).map(p => [p.cat, p.text, p.time, p.status])) };
    }
    return o;
  });
  ok(reqs.calm.gen === reqs.coach.gen && reqs.calm.gen === reqs.short.gen, 'server request: response schema and generation settings are identical in all tones');
  ok(reqs.calm.contents === reqs.coach.contents && reqs.calm.contents === reqs.short.contents, 'server request: the chat history sent is identical');
  ok(same(reqs.calm.sys, reqs.coach.sys) && same(reqs.calm.sys, reqs.short.sys), 'server request: system text differs only in the tone line');
  ok(reqs.calm.cards === reqs.coach.cards && reqs.calm.cards === reqs.short.cards && reqs.calm.cards !== '[]', 'the same AI answer gives the same cards in all tones');

  // 5. the greeting changes, and nothing else
  const g = await pg.evaluate(() => { const o = {}; for (const t of ['calm', 'coach', 'short']) { SETTINGS.aiTone = t; chatHistory.length = 0; renderChat(); o[t] = document.querySelector('#chat-log .chat-hint').textContent; } return o; });
  ok(new Set(Object.values(g)).size === 3 && /^Hi! Tell me what you did today/.test(g.calm), 'greeting differs per style; Calm keeps the original text', JSON.stringify(g));

  // 6. the choice is remembered in SETTINGS and the picker updates it
  const sv = await pg.evaluate(() => {
    delete SETTINGS.aiTone; aiToneDraw(); document.querySelector('#ai-tone-row [data-ai-tone="coach"]').click();
    const a = JSON.parse(localStorage.getItem(SETTINGS_KEY)).aiTone, pressed = document.querySelector('#ai-tone-row [aria-checked="true"]').dataset.aiTone;
    const both = [...document.querySelectorAll('[data-ai-tones]')].every(r => r.querySelector('[aria-checked="true"]').dataset.aiTone === 'coach');
    return { a, pressed, both };
  });
  ok(sv.a === 'coach' && sv.pressed === 'coach' && sv.both, 'picking a style saves SETTINGS.aiTone and updates the AI page and Settings > AI helper', JSON.stringify(sv));

  ok(errs.length === 0, 'no page errors', errs.join('|'));
  await b.close(); process.exit(bad ? 1 : 0);
})();
