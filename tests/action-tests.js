// Run: node tests/action-tests.js   (needs playwright; headless browser, mocked AI, no network)
// Part 2: the AI proposes changes as confirm cards. For EVERY action:
//   1. a correct request  -> a card, Apply changes the app, Undo puts it back exactly
//   2. a bad value        -> no card, nothing changes, a plain reason
//   3. a cancelled card   -> Skip changes nothing
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

let bad = 0;
const ok = (c, n, x) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x || ''))); };

// Page-side helpers. A = alias lookup, a() builds the AI's answer at call time (aliases are known by then).
const HELPERS = () => {
  window.act = (name, args) => ({ name, args });
  window.__T = {
    seed() {
      localStorage.clear();
      const k = getTodayKey(), y = shiftDateKey(k, -1);
      allData = {};
      allData[k] = [
        { id: 'e1', text: 'water 250ml', cat: 'water', time: '07:00', createdAt: 1 },
        { id: 'e2', text: 'idli 3 sambar', cat: 'food', time: '08:10', createdAt: 2 },
        { id: 'e3', text: 'iron tablet', cat: 'medicines', time: '08:30', createdAt: 3 }
      ];
      allData[y] = [{ id: 'e4', text: 'dal rice', cat: 'food', time: '13:00', createdAt: 4 }];
      SETTINGS = { name: 'Asha', profile: { wake: '06:30', bed: '22:30' }, mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' }, waterTarget: 2500,
        todos: [{ id: 't1', text: 'buy bananas', when: 'today', due: k, time: '', done: false, created: 1 }, { id: 't2', text: 'pay bill', when: 'week', due: k, time: '18:00', done: false, created: 2 }],
        reminders: { water: { on: true, mode: 'smart' }, custom: [{ id: 'r1', label: 'Vitamin C', time: '08:30', days: [], on: true }, { id: 'r2', label: 'Stretch', time: '18:00', days: [1, 2, 3, 4, 5], on: true }] } };
      WATER_TARGET_ML = 2500; applyCategorySettings(); populateCategorySelect(); renderMain();
      aiUndoClose && aiUndoClose();
    },
    snap() { const s = JSON.parse(JSON.stringify(SETTINGS)); if (Array.isArray(s.aiNotes) && !s.aiNotes.length) delete s.aiNotes; return JSON.stringify({ d: allData, s: s, w: WATER_TARGET_ML, ui: Object.keys(UI_SET).map(k => UI_SET[k].get()) }); },
    A(kind, needle) {
      return Object.keys(aiIdMap).find(a => {
        const r = aiIdMap[a]; if (r.t !== kind) return false;
        const f = kind === 'log' ? findLog(r) : kind === 'todo' ? findTodo(r) : findRem(r);
        const text = kind === 'log' ? f.e.text : kind === 'todo' ? f.t.text : f.r.label;
        return f && text.indexOf(needle) >= 0;
      });
    },
    async ask(user, make) {
      chatHistory.length = 0; window.__aiOn = () => true; window.__calls = 0;
      window.__aiServer = async () => { window.__calls++; const o = Object.assign({ reply: 'I will change it. Okay?', action: 'propose', entries: [], todos: [], reminders: [] }, make(window.__T)); return { text: JSON.stringify(o), provider: 'groq', model: 'mock' }; };
      document.getElementById('chat-input').value = user; await sendChat();
      const m = chatHistory[chatHistory.length - 1] || {};
      return { calls: window.__calls, text: m.text || '', cards: (m.proposals || []).map(p => ({ cat: p.cat, title: p.title, text: p.text, status: p.status })) };
    },
    click(which) { const b = document.querySelector('#chat-log .prop-btn.' + which); if (b) b.click(); return !!b; },
    status() { const m = chatHistory[chatHistory.length - 1] || {}; return (m.proposals || []).map(p => p.status).join(); }
  };
};

// [name, user sentence, answer-maker (T = helpers), title regex, did-it-change check, and bad requests]
const act = (name, args) => ({ name, args });
const CASES = [
  { n: 'log_edit', user: 'change my idli entry to 2 idli with sambar', make: T => ({ actions: [act('log_edit', { id: T.A('log', 'idli'), text: '2 idli with sambar' })] }), title: /Change entry/, check: () => getDayEntries(getTodayKey()).some(e => e.text === '2 idli with sambar'),
    bads: [['change my idli entry to category fitness', T => ({ actions: [act('log_edit', { id: T.A('log', 'idli'), category: 'fitness' })] })],
           ['change my water entry to 9000 ml', T => ({ actions: [act('log_edit', { id: T.A('log', 'water'), text: 'water 9000ml' })] })],
           ['change my idli entry time to 25:99', T => ({ actions: [act('log_edit', { id: T.A('log', 'idli'), time: '25:99' })] })],
           ['change entry L99', () => ({ actions: [act('log_edit', { id: 'L99', text: 'x' })] })]] },
  { n: 'log_edit (time and category)', user: 'change the iron tablet to 9:15 am under food', make: T => ({ actions: [act('log_edit', { id: T.A('log', 'iron'), time: '09:15', category: 'food' })] }), title: /Change entry/, check: () => { const e = getDayEntries(getTodayKey()).find(x => x.id === 'e3'); return e.time === '09:15' && e.cat === 'food'; }, bads: [] },
  { n: 'log_delete (yesterday)', user: 'delete yesterday dal rice entry', make: T => ({ actions: [act('log_delete', { id: T.A('log', 'dal rice') })] }), title: /Delete entry \(yesterday\)/, check: () => getDayEntries(shiftDateKey(getTodayKey(), -1)).length === 0,
    bads: [['delete entry L77', () => ({ actions: [act('log_delete', { id: 'L77' })] })], ['delete my to-do T1 as a log', T => ({ actions: [act('log_delete', { id: T.A('todo', 'banana') })] })]] },
  { n: 'todo_edit', user: 'move buy bananas to tomorrow', make: T => ({ actions: [act('todo_edit', { id: T.A('todo', 'banana'), when: 'tomorrow' })] }), title: /Change to-do/, check: () => SETTINGS.todos.find(t => t.id === 't1').when === 'tomorrow',
    bads: [['move buy bananas to someday', T => ({ actions: [act('todo_edit', { id: T.A('todo', 'banana'), when: 'someday' })] })], ['change pay bill time to 99:00', T => ({ actions: [act('todo_edit', { id: T.A('todo', 'pay'), time: '99:00' })] })]] },
  { n: 'todo_delete', user: 'delete the pay bill to-do', make: T => ({ actions: [act('todo_delete', { id: T.A('todo', 'pay') })] }), title: /Delete to-do/, check: () => !SETTINGS.todos.some(t => t.id === 't2'),
    bads: [['delete to-do T9', () => ({ actions: [act('todo_delete', { id: 'T9' })] })], ['delete the to-do for my reminder', T => ({ actions: [act('todo_delete', { id: T.A('rem', 'Vitamin') })] })]] },
  { n: 'reminder_edit', user: 'change my vitamin reminder to 9:15 am', make: T => ({ actions: [act('reminder_edit', { id: T.A('rem', 'Vitamin'), time: '09:15' })] }), title: /Change reminder/, check: () => SETTINGS.reminders.custom.find(r => r.id === 'r1').time === '09:15',
    bads: [['change my vitamin reminder to 31:00', T => ({ actions: [act('reminder_edit', { id: T.A('rem', 'Vitamin'), time: '31:00' })] })], ['change my vitamin reminder to every full moon', T => ({ actions: [act('reminder_edit', { id: T.A('rem', 'Vitamin'), repeat: 'fullmoon' })] })]] },
  { n: 'reminder_edit (turn off)', user: 'turn off my stretch reminder', make: T => ({ actions: [act('reminder_edit', { id: T.A('rem', 'Stretch'), on: false })] }), title: /Change reminder/, check: () => SETTINGS.reminders.custom.find(r => r.id === 'r2').on === false, bads: [] },
  { n: 'reminder_delete', user: 'delete my stretch reminder', make: T => ({ actions: [act('reminder_delete', { id: T.A('rem', 'Stretch') })] }), title: /Delete reminder/, check: () => !SETTINGS.reminders.custom.some(r => r.id === 'r2'),
    bads: [['delete reminder R9', () => ({ actions: [act('reminder_delete', { id: 'R9' })] })]] },
  { n: 'set_times', user: 'change my wake time to 6:45 am and sleep at 11 pm', make: () => ({ reply: 'I will set wake to 6:45 AM and sleep to 11:00 PM. Okay?', actions: [act('set_times', { wake: '06:45', bed: '23:00' })] }), title: /Change times/, check: () => SETTINGS.profile.wake === '06:45' && SETTINGS.profile.bed === '23:00',
    bads: [['set my wake time to 10:30 pm', () => ({ reply: 'I will set wake to 10:30 PM. Okay?', actions: [act('set_times', { wake: '22:30' })] })], ['set breakfast to 3 pm', () => ({ reply: 'I will set breakfast to 3 PM. Okay?', actions: [act('set_times', { breakfast: '15:00' })] })], ['set my lunch time to 99:99', () => ({ actions: [act('set_times', { lunch: '99:99' })] })]] },
  { n: 'set_water_goal', user: 'set my water goal to 3000', make: () => ({ actions: [act('set_water_goal', { ml: 3000 })] }), title: /Change water goal/, check: () => WATER_TARGET_ML === 3000 && SETTINGS.waterTarget === 3000,
    bads: [['set my water goal to 9000', () => ({ actions: [act('set_water_goal', { ml: 9000 })] })], ['set my water goal to 100', () => ({ actions: [act('set_water_goal', { ml: 100 })] })], ['set my water goal to lots', () => ({ actions: [act('set_water_goal', { ml: 'lots' })] })]] },
  { n: 'water_plan (off)', user: 'turn off the dynamic water plan', make: () => ({ actions: [act('water_plan', { on: false })] }), title: /Dynamic water plan/, check: () => SETTINGS.wp2 && SETTINGS.wp2.on === false,
    bads: [['turn on the dynamic water plan', () => ({ actions: [act('water_plan', { on: true })] })]] },
  { n: 'signal_save', user: 'save my thirst as a little thirsty', make: () => ({ actions: [act('signal_save', { kind: 'thirst', level: 1 })] }), title: /Save body signal/, check: () => (SETTINGS.wp2.sig || []).some(s => s.kind === 'thirst' && s.v === 1),
    bads: [['save thirst as extremely thirsty', () => ({ actions: [act('signal_save', { kind: 'thirst', level: 9 })] })], ['save my mood as happy', () => ({ actions: [act('signal_save', { kind: 'mood', level: 1 })] })]] },
  { n: 'setting_set copy_button', user: 'turn off the Copy button', make: () => ({ actions: [act('setting_set', { key: 'copy_button', value: 'off' })] }), title: /Show Copy button/, check: () => document.body.classList.contains('no-copy'), bads: [['turn the copy button purple', () => ({ actions: [act('setting_set', { key: 'copy_button', value: 'purple' })] })]] },
  { n: 'setting_set theme', user: 'change the theme to volcano', make: () => ({ actions: [act('setting_set', { key: 'theme', value: 'volcano' })] }), title: /Theme/, check: () => document.body.classList.contains('theme-volcano'), bads: [['change the theme to neon', () => ({ actions: [act('setting_set', { key: 'theme', value: 'neon' })] })]] },
  { n: 'setting_set text_size', user: 'change the text size to large', make: () => ({ actions: [act('setting_set', { key: 'text_size', value: 'large' })] }), title: /Text size/, check: () => document.body.dataset.ts === 'l', bads: [['change the text size to huge', () => ({ actions: [act('setting_set', { key: 'text_size', value: 'huge' })] })]] },
  { n: 'setting_set vibration', user: 'turn off vibration', make: () => ({ actions: [act('setting_set', { key: 'vibration', value: 'off' })] }), title: /Vibration/, check: () => localStorage.getItem('daily_log_haptics_v1') === 'off', bads: [] },
  { n: 'setting_set water_sound', user: 'turn on the water sound', make: () => ({ actions: [act('setting_set', { key: 'water_sound', value: 'on' })] }), title: /Water sound/, check: () => localStorage.getItem('daily_log_sound_v1') === 'on', bads: [] },
  { n: 'setting_set your_name', user: 'change my name to Meera', make: () => ({ actions: [act('setting_set', { key: 'your_name', value: 'Meera' })] }), title: /Your name/, check: () => SETTINGS.name === 'Meera', bads: [['change my name to ' + 'x'.repeat(40), () => ({ actions: [act('setting_set', { key: 'your_name', value: 'x'.repeat(40) })] })]] },
  { n: 'setting_set bottle_size', user: 'set my bottle to 650 ml', make: () => ({ actions: [act('setting_set', { key: 'bottle_size', value: '650' })] }), title: /My water bottle/, check: () => SETTINGS.bottle && SETTINGS.bottle.size === 650, bads: [['set my bottle to 90000 ml', () => ({ actions: [act('setting_set', { key: 'bottle_size', value: '90000' })] })]] },
  { n: 'setting_set water_size_glass', user: 'set my glass to 220 ml', make: () => ({ actions: [act('setting_set', { key: 'water_size_glass', value: '220' })] }), title: /Water size: glass/, check: () => SETTINGS.waterSizes && SETTINGS.waterSizes.glass === 220, bads: [['set my glass to 5 ml', () => ({ actions: [act('setting_set', { key: 'water_size_glass', value: '5' })] })]] },
  { n: 'category_rename', user: 'rename the food category to Meals', make: () => ({ actions: [act('category_rename', { id: 'food', name: 'Meals' })] }), title: /Rename category/, check: () => CATEGORIES.find(c => c.id === 'food').name === 'Meals', bads: [['rename the food category to Water', () => ({ actions: [act('category_rename', { id: 'food', name: 'Water' })] })], ['rename the category zzz to Meals', () => ({ actions: [act('category_rename', { id: 'zzz', name: 'Meals' })] })]] },
  { n: 'category_hide', user: 'hide the fibre category', make: () => ({ actions: [act('category_hide', { id: 'fibre', hide: true })] }), title: /Hide category/, check: () => CATEGORIES.find(c => c.id === 'fibre').hidden === true, bads: [['hide the water category', () => ({ actions: [act('category_hide', { id: 'water', hide: true })] })]] },
  { n: 'category_add', user: 'add a new category Coffee for coffee and espresso', make: () => ({ actions: [act('category_add', { name: 'Coffee', keywords: ['coffee', 'espresso'] })] }), title: /New category/, check: () => CATEGORIES.some(c => c.name === 'Coffee' && c.custom), bads: [['add a new category Food', () => ({ actions: [act('category_add', { name: 'Food' })] })]] }
];

// things the AI must never be able to do
const BLOCKED = ['sign_out', 'delete_account', 'delete_data', 'backup_import', 'groq_key', 'gemini_key', 'ai_keys', 'sync', 'push', 'leaderboard', 'alerts'];

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => { SETTINGS.aiAutoWater = false; }); // these tests check the cards themselves
  await pg.evaluate(HELPERS);
  // The helpers use `make(T)` with functions; send them as source text each time.
  // The "Hey assistant," start keeps the local command parser out, so these tests exercise the AI route (mocked).
  const run = (user, make) => pg.evaluate(([u, m]) => window.__T.ask('Hey assistant, ' + u, eval('(' + m + ')')), [user, make.toString()]);

  for (const c of CASES) {
    await pg.evaluate(() => window.__T.seed());
    const before = await pg.evaluate(() => window.__T.snap());
    // 1. correct request
    const r = await run(c.user, c.make);
    ok(r.calls === 1 && r.cards.length === 1 && r.cards[0].cat === 'action' && c.title.test(r.cards[0].title), c.n + ': a correct request shows one card', JSON.stringify(r));
    ok(await pg.evaluate(() => window.__T.snap()) === before, c.n + ': the card alone changes nothing');
    await pg.evaluate(() => window.__T.click('add'));
    const changed = await pg.evaluate(ch => { try { return { did: !!eval('(' + ch + ')')(), st: window.__T.status() }; } catch (e) { return { did: false, st: String(e) }; } }, c.check.toString());
    ok(changed.did && changed.st === 'added', c.n + ': Apply changes the app', JSON.stringify(changed));
    ok(await pg.evaluate(() => window.__T.snap()) !== before, c.n + ': the state is different after Apply');
    const bar = await pg.evaluate(() => document.getElementById('ai-undo') && document.getElementById('ai-undo').classList.contains('show'));
    await pg.evaluate(() => window.__aiUndoNow());
    const after = await pg.evaluate(() => window.__T.snap());
    ok(bar && after === before, c.n + ': Undo (within 5 s) puts everything back exactly', bar ? 'state differs after undo' : 'no undo bar');
    // 3. cancelled card
    await pg.evaluate(() => window.__T.seed());
    await run(c.user, c.make);
    await pg.evaluate(() => window.__T.click('skip'));
    ok(await pg.evaluate(() => window.__T.snap()) === before && await pg.evaluate(() => window.__T.status()) === 'skipped', c.n + ': a cancelled (Skip) card changes nothing');
    // 2. bad values
    for (const [user, make] of c.bads) {
      await pg.evaluate(() => window.__T.seed());
      const r2 = await run(user, make);
      const same = await pg.evaluate(() => window.__T.snap()) === before;
      ok(r2.cards.length === 0 && same && /did not change anything|Not possible/.test(r2.text) && r2.text.indexOf('undefined') < 0, c.n + ': refused "' + user.slice(0, 40) + '"', JSON.stringify(r2));
    }
  }

  // blocked things: the AI names an action or setting key that does not exist
  for (const k of BLOCKED) {
    await pg.evaluate(() => window.__T.seed());
    const before = await pg.evaluate(() => window.__T.snap());
    const r1 = await run('change my ' + k, '() => ({ actions: [{ name: ' + JSON.stringify(k) + ', args: {} }] })');
    const r2 = await run('change the setting ' + k, '() => ({ actions: [{ name: "setting_set", args: { key: ' + JSON.stringify(k) + ', value: "on" } }] })');
    ok(r1.cards.length === 0 && r2.cards.length === 0 && await pg.evaluate(() => window.__T.snap()) === before && /cannot/.test(r1.text + r2.text), 'blocked: "' + k + '" is refused and nothing changes', JSON.stringify([r1, r2]));
  }

  // the AI cannot smuggle in its own target
  await pg.evaluate(() => window.__T.seed());
  const inj = await run('delete entry L99', () => ({ actions: [{ name: 'log_delete', args: { id: 'L99', ref: { t: 'log', key: getTodayKey(), id: 'e1' } } }] }));
  ok(inj.cards.length === 0 && (await pg.evaluate(() => getDayEntries(getTodayKey()).length)) === 3, 'an invented id with a made-up target is refused');

  // water plan can only be turned on when wake and sleep are set
  await pg.evaluate(() => { window.__T.seed(); SETTINGS.wp2 = { on: false }; delete SETTINGS.profile; });
  const w = await run('turn on the dynamic water plan', () => ({ actions: [{ name: 'water_plan', args: { on: true } }] }));
  ok(w.cards.length === 0 && /wake-up and sleep times first/.test(w.text), 'water plan: refuses to turn on without wake and sleep times', w.text);

  // undo only lasts 5 seconds
  await pg.evaluate(() => window.__T.seed());
  await run('set my water goal to 3000', () => ({ actions: [{ name: 'set_water_goal', args: { ml: 3000 } }] }));
  await pg.evaluate(() => window.__T.click('add'));
  await pg.waitForTimeout(5400);
  const late = await pg.evaluate(() => { const shown = document.getElementById('ai-undo').classList.contains('show'); window.__aiUndoNow(); return { shown, goal: WATER_TARGET_ML }; });
  ok(!late.shown && late.goal === 3000, 'undo: the bar is gone after 5 seconds and the change stays', JSON.stringify(late));

  // Apply twice does nothing the second time; Apply all works for several cards
  await pg.evaluate(() => window.__T.seed());
  const before2 = await pg.evaluate(() => window.__T.snap());
  const multi = await run('change my theme to volcano and set my water goal to 3200', () => ({ actions: [{ name: 'setting_set', args: { key: 'theme', value: 'volcano' } }, { name: 'set_water_goal', args: { ml: 3200 } }] }));
  ok(multi.cards.length === 2, 'two changes in one answer give two cards', JSON.stringify(multi));
  await pg.evaluate(() => document.querySelector('#chat-log .prop-all').click());
  ok(await pg.evaluate(() => WATER_TARGET_ML === 3200 && document.body.classList.contains('theme-volcano')), 'Apply all applies both');
  await pg.evaluate(() => window.__aiUndoNow());
  ok(await pg.evaluate(() => window.__T.snap()) === before2, 'one Undo puts both back');

  // the AI is told the site state, and it stays small
  await pg.evaluate(() => window.__T.seed());
  const st = await pg.evaluate(() => { chatHistory.length = 0; chatHistory.push({ role: 'user', text: 'change my wake time' }); const s = buildChatSystem(chatNeeds()); return { s, state: buildSiteState() }; });
  ok(/wake 06:30/.test(st.state) && /water goal 2500/.test(st.state) && /dynamic water plan: on/.test(st.state) && /R1 "Vitamin C"/.test(st.state) && /T1 "buy bananas"/.test(st.state) && /L\d today .*idli/.test(st.state) && /yesterday .*dal rice/.test(st.state), 'site state lists settings, times, plan, reminders, to-dos and logs', st.state);
  console.log('   site state: ' + st.state.length + ' characters; whole system prompt for a change request: ' + st.s.length);
  ok(st.state.length < 3000, 'site state is short (under 3000 characters)', String(st.state.length));
  const plain = await pg.evaluate(() => { chatHistory.length = 0; chatHistory.push({ role: 'user', text: 'had poha and an iron tablet' }); return buildChatSystem(chatNeeds()); });
  ok(plain.indexOf('SITE STATE') < 0 && plain.indexOf('26. CHANGES') < 0, 'a plain logging request does not get the site state or the change rules');

  // ===== fixes from the S23 test =====
  // helper: send plain text exactly as typed (so the local command parser sees it); the mock AI is only used if it is called
  const say = (user, makeSrc) => pg.evaluate(([u, m]) => window.__T.ask(u, m ? eval('(' + m + ')') : () => ({ reply: 'I can only help with your Daily Log.', action: 'none' })), [user, makeSrc || '']);
  const clickAdd = () => pg.evaluate(() => window.__T.click('add'));

  // 1. wake / sleep / meal times: every way of writing a time, wake already set and wake empty
  const TIMES = [
    ['change my wake time to 6:45 am', { wake: '06:45' }], ['change my wake time to 6:45', { wake: '06:45' }], ['change my wake time to 06:45', { wake: '06:45' }],
    ['set my wake time to 6.45 am', { wake: '06:45' }], ['change wake time to 6:45 AM', { wake: '06:45' }], ['Please change my wake time to 7 am', { wake: '07:00' }],
    ['change my sleep time to 10:45 pm', { bed: '22:45' }], ['set my sleep time to 10:45', { bed: '22:45' }], ['change my bedtime to 23:15', { bed: '23:15' }],
    ['set breakfast to 8:15', { breakfast: '08:15' }], ['set my dinner time to 8:45', { dinner: '20:45' }], ['set lunch to 1:15 pm', { lunch: '13:15' }],
    ['change my wake time to 6:45 am and sleep at 11 pm', { wake: '06:45', bed: '23:00' }]
  ];
  for (const [user, want] of TIMES) {
    for (const mode of ['wake already set', 'wake empty']) {
      await pg.evaluate(m => { window.__T.seed(); if (m === 'wake empty') { SETTINGS.profile = {}; } }, mode);
      const r = await say(user);
      const emptyAndOnlyOne = mode === 'wake empty' && !(want.wake && want.bed);
      if (emptyAndOnlyOne && !want.wake) { // sleep alone while wake is empty: needs wake too
        ok(r.calls === 0 && r.cards.length === 0 && /I did not change anything/.test(r.text) && /wake-up time and a sleep time/.test(r.text), 'times (' + mode + '): "' + user + '" asks for the other time', JSON.stringify(r)); continue;
      }
      if (mode === 'wake empty' && want.wake && !want.bed) {
        ok(r.calls === 0 && r.cards.length === 0 && /sleep time/.test(r.text) && !/I will/.test(r.text), 'times (' + mode + '): "' + user + '" asks for the sleep time too, plainly', JSON.stringify(r)); continue;
      }
      await clickAdd();
      const prof = await pg.evaluate(() => JSON.stringify(Object.assign({}, SETTINGS.profile, SETTINGS.mealTimes)));
      const pj = JSON.parse(prof);
      ok(r.calls === 0 && r.cards.length === 1 && Object.keys(want).every(k => pj[k] === want[k]), 'times (' + mode + '): "' + user + '" -> ' + JSON.stringify(want), JSON.stringify([r, pj]));
    }
  }
  // the same request when the AI names it differently, or writes the time differently
  const AIFORMS = [
    ["set_times", { wake: '6:45 am' }], ["set_times", { wake: '6:45' }], ["set_times", { wake: '06:45' }], ["set_times", { wake: '6.45 am' }],
    ["set_wake_time", { time: '6:45 am' }], ["change_wake_time", { value: '06:45' }], ["wake_time", { wake_time: '6:45 am' }],
    ["setting_set", { key: 'wake_time', value: '6:45 am' }], ["setting_set", { key: 'wake', value: '06:45' }], ["Set-Times", { wake_time: '6:45 am' }]
  ];
  for (const [name, args] of AIFORMS) {
    await pg.evaluate(() => window.__T.seed());
    const r = await say('Hey assistant, change my wake time to 6:45 am', '() => ({ reply: "I will change your wake time to 6:45 am. Okay?", actions: [{ name: ' + JSON.stringify(name) + ', args: ' + JSON.stringify(args) + ' }] })');
    await clickAdd();
    const w = await pg.evaluate(() => SETTINGS.profile.wake);
    ok(r.calls === 1 && r.cards.length === 1 && w === '06:45' && !/Not possible/.test(r.text), 'AI wrote ' + name + ' ' + JSON.stringify(args) + ' -> wake 06:45', JSON.stringify([r, w]));
  }

  // 2. delete / edit my own log entries
  await pg.evaluate(() => window.__T.seed());
  let r = await say('delete my last idli entry');
  ok(r.calls === 0 && r.cards.length === 1 && /Delete entry \(today\)/.test(r.cards[0].title) && /idli/.test(r.cards[0].text), 'delete my last idli entry -> a delete card for the idli entry', JSON.stringify(r));
  ok(await pg.evaluate(() => getDayEntries(getTodayKey()).length) === 3, 'the delete card alone deletes nothing');
  await clickAdd();
  ok(await pg.evaluate(() => getDayEntries(getTodayKey()).length) === 2 && await pg.evaluate(() => !!document.querySelector('#ai-undo.show')), 'Apply deletes it and the Undo bar shows');
  await pg.evaluate(() => window.__aiUndoNow());
  ok(await pg.evaluate(() => getDayEntries(getTodayKey()).length) === 3, 'Undo brings the entry back');
  await pg.evaluate(() => window.__T.seed());
  r = await say('delete the water I just logged');
  ok(r.calls === 0 && r.cards.length === 1 && /water 250ml/.test(r.cards[0].text), 'delete the water I just logged -> the water entry', JSON.stringify(r));
  await clickAdd();
  ok(await pg.evaluate(() => getDayEntries(getTodayKey()).every(e => e.cat !== 'water')), 'the water entry is deleted after Apply');
  await pg.evaluate(() => { window.__T.seed(); getDayEntries(getTodayKey()); allData[getTodayKey()].push({ id: 'e9', text: 'idli 2', cat: 'food', time: '09:30', createdAt: 9 }); });
  r = await say('delete idli');
  ok(r.calls === 0 && r.cards.length === 0 && /Which entry/.test(r.text), 'two idli entries and no "last" -> asks which one', JSON.stringify(r));
  r = await say('delete my last idli entry');
  ok(r.cards.length === 1 && /idli 2/.test(r.cards[0].text), '"last" picks the newest idli entry (09:30)', JSON.stringify(r));
  await pg.evaluate(() => { window.__T.seed(); allData[getTodayKey()].push({ id: 'e8', text: 'breakfast: oats', cat: 'food', time: '08:05', createdAt: 8 }); });
  r = await say('edit the time of my breakfast to 8:15');
  await clickAdd();
  ok(r.calls === 0 && r.cards.length === 1 && await pg.evaluate(() => allData[getTodayKey()].find(e => e.id === 'e8').time) === '08:15', 'edit the time of my breakfast to 8:15 -> 08:15 (the reading nearest its old time)', JSON.stringify(r));
  // no local match: the AI (mocked) picks the entry from the site state
  await pg.evaluate(() => window.__T.seed());
  r = await say('edit the time of my breakfast to 8:15', '() => ({ reply: "I will change the time of idli 3 sambar to 8:15 AM. Okay?", actions: [act("log_edit", { id: __T.A("log", "idli"), time: "08:15" })] })');
  await clickAdd();
  ok(r.calls === 1 && r.cards.length === 1 && await pg.evaluate(() => allData[getTodayKey()].find(e => e.id === 'e2').time) === '08:15', 'no entry called breakfast: the AI picks idli and the card edits it', JSON.stringify(r));
  await pg.evaluate(() => window.__T.seed());
  r = await say('delete my last pizza entry');
  ok(r.calls === 1 && r.cards.length === 0 && r.text === 'I could not find that entry today or yesterday.', 'no matching entry -> "I could not find that entry today or yesterday."', JSON.stringify(r));
  r = await say('remove what I ate for the first meal', '() => ({ reply: "I can only help with your Daily Log.", action: "none" })');
  ok(r.cards.length === 0 && r.text === 'I could not find that entry today or yesterday.', 'an off-topic AI answer to a delete request is replaced by the plain not-found message', JSON.stringify(r));
  r = await say('remove what I ate for the first meal', '() => ({ reply: "I will delete idli 3 sambar. Okay?", actions: [act("log_delete", { id: __T.A("log", "idli") })] })');
  ok(r.cards.length === 1 && /Delete entry/.test(r.cards[0].title), 'the AI route also reaches log_delete', JSON.stringify(r));

  // 3. a refused request shows only the plain reason
  await pg.evaluate(() => window.__T.seed());
  r = await say('set my water goal to 9000');
  ok(r.cards.length === 0 && r.text === 'I did not change anything. 9000 ml is too high. The goal can be 500 to 6000 ml.', 'set my water goal to 9000 -> only the plain reason', r.text);
  const shown = async () => pg.evaluate(() => ({ open: !!document.querySelector('#chat-log .open-btn'), will: /I will/.test(document.getElementById('chat-log').textContent), btn: !!document.querySelector('#chat-log .prop-btn') }));
  let sh = await shown();
  ok(!sh.open && !sh.will && !sh.btn, 'refused: no "I will ... Okay?", no Open Settings button, no Apply button', JSON.stringify(sh));
  r = await say('Hey assistant, set my water goal to 9000', '() => ({ reply: "I will set your water goal to 9000 ml. Okay?", open: "settings", plan: {}, actions: [act("set_water_goal", { ml: 9000 })] })');
  sh = await shown();
  ok(r.text === 'I did not change anything. 9000 ml is too high. The goal can be 500 to 6000 ml.' && !sh.open && !sh.will, 'the AI route: same plain reason, even with plan:{} and open:"settings" in the answer', JSON.stringify([r.text, sh]));
  r = await say('Hey assistant, change the volume to 11', '() => ({ reply: "I will change the volume. Okay?", actions: [{ name: "set_volume", args: { level: 11 } }] })');
  ok(r.cards.length === 0 && r.text === 'I did not change anything. I cannot do that from chat.', 'an action that does not exist -> plain reason only', r.text);

  // 4. Apply and Undo are visible: take pictures of each state (390 x 844 phone)
  await pg.setViewportSize({ width: 390, height: 844 });
  // offline, the sign-in screen sits on top of the app; hide it so the pictures show the app as a signed-in person sees it
  await pg.evaluate(() => { window.__T.seed(); ['auth-gate', 'wp2-ci', 'ck'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); document.getElementById('chat-modal').classList.add('open'); });
  await say('change my theme to volcano');
  await pg.evaluate(() => document.getElementById('toast').classList.remove('show')); // a toast from the previous test would still be fading out
  await pg.waitForTimeout(400);
  const dir = path.resolve(process.env.DL_SHOTS || path.join(__dirname, '..', 'shots')); fs.mkdirSync(dir, { recursive: true });
  await pg.screenshot({ path: path.join(dir, '1-card-waiting.png') });
  const s1 = await pg.evaluate(() => ({ btns: Array.from(document.querySelectorAll('#chat-log .prop-btn')).map(b => b.textContent + ':' + (b.getBoundingClientRect().width > 20)), theme: UI_SET.theme.get(), bar: document.getElementById('ai-undo') && document.getElementById('ai-undo').classList.contains('show') }));
  ok(s1.btns.join() === 'Apply:true,Skip:true' && s1.theme === 'forest' && !s1.bar, 'state 1: the card shows Apply and Skip; nothing has changed; no Undo bar', JSON.stringify(s1));
  await clickAdd(); await pg.waitForTimeout(450);
  await pg.screenshot({ path: path.join(dir, '2-after-apply.png') });
  const s2 = await pg.evaluate(() => { const b = document.getElementById('ai-undo'), r = b.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const t = document.getElementById('toast'); return { theme: UI_SET.theme.get(), state: document.querySelector('#chat-log .prop-state').textContent, bar: b.classList.contains('show'), text: b.textContent, onTop: !!(el && b.contains(el)), within: r.bottom <= innerHeight && r.top >= 0, toast: t && t.classList.contains('show') }; });
  ok(s2.theme === 'volcano' && /Done/.test(s2.state) && s2.bar && /Done: Theme/.test(s2.text) && s2.onTop && s2.within && !s2.toast, 'state 2: after Apply the card says Done, the Undo bar is visible on top, no toast covers it', JSON.stringify(s2));
  await pg.evaluate(() => window.__aiUndoNow()); await pg.waitForTimeout(450);
  await pg.screenshot({ path: path.join(dir, '3-after-undo.png') });
  const s3 = await pg.evaluate(() => ({ theme: UI_SET.theme.get(), state: document.querySelector('#chat-log .prop-state').textContent, bar: document.getElementById('ai-undo').classList.contains('show') }));
  ok(s3.theme === 'forest' && s3.state === 'Undone' && !s3.bar, 'state 3: after Undo the card says Undone and the theme is back', JSON.stringify(s3));

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED');
  process.exit(bad ? 1 : 0);
})();
