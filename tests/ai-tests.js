// Run: node tests/ai-tests.js   (needs playwright; opens index.html in a headless browser, no network, no real AI)
// 1. KEYWORDS match: localParse/localCat must agree with today's detectCategory on every line they handle.
// 2. About 50 real sentences: local lines (0 AI calls), questions the app asks, and mocked-AI cases.
// 3. Water units follow your own button sizes. Answer checks. Chat history size.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

let bad = 0;
const ok = (cond, name, extra) => { if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + (extra || ''))); };

// ---- mocked AI answers -------------------------------------------------------------------
const J = o => JSON.stringify(Object.assign({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }, o));
const E = (text, category, time, day) => ({ text, category, time: time || '08:00', day: day || 'today' });

// [sentence, expectation]
//  local:  { cards:[{cat, text?, time?}] }   handled with NO AI call
//  ask:    { ask:'text in the question' }    asked locally, NO AI call
//  mock:   { ai: <canned AI answer>, cards:[...] | ask:'...' | shape:true }   exactly 1 AI call
const SENTENCES = [
  // ---- local: water (your own sizes, default buttons 100/200/250/500) ----
  ['water 200', { local: [{ cat: 'water', text: 'water 200ml' }] }],
  ['water 250ml', { local: [{ cat: 'water', text: 'water 250ml' }] }],
  ['2 glass water', { local: [{ cat: 'water', text: 'water 400ml' }] }],
  ['1 katori water', { local: [{ cat: 'water', text: 'water 100ml' }] }],
  ['1 cup water', { local: [{ cat: 'water', text: 'water 250ml' }] }],
  ['1 bottle water', { ask: 'bottle size' }],
  ['half litre water', { local: [{ cat: 'water', text: 'water 500ml' }] }],
  ['1.5 litre water', { local: [{ cat: 'water', text: 'water 1500ml' }] }],
  ['water 300 at 8:30 am', { local: [{ cat: 'water', text: 'water 300ml', time: '08:30' }] }],
  ['wter 200', { local: [{ cat: 'water', text: 'water 200ml' }] }],
  // ---- local: asks (never guesses) ----
  ['water', { ask: 'How much water' }],
  ['drank water', { ask: 'How much water' }],
  ['drank some water', { ask: 'How much water' }],
  ['water 9000', { ask: 'too much or too little' }],
  ['water 5', { ask: 'How much water' }],
  ['water bottle', { ask: 'bottle size' }],
  // ---- local: food (English + Hindi/Marathi words that are in KEYWORDS) ----
  ['idli 3 sambar', { local: [{ cat: 'food', text: 'idli 3 sambar' }] }],
  ['2 chapati with dal', { local: [{ cat: 'food', text: '2 chapati with dal' }] }],
  ['poha', { local: [{ cat: 'food', text: 'poha' }] }],
  ['dal katori and chapati', { local: [{ cat: 'food', text: 'dal katori and chapati' }] }],
  ['paratha with curd', { local: [{ cat: 'food', text: 'paratha with curd' }] }],
  ['took vitamin', { local: [{ cat: 'medicines', text: 'took vitamin' }] }],
  ['dosa at 9:15 am', { local: [{ cat: 'food', text: 'dosa', time: '09:15' }] }],
  ['curd rice', { local: [{ cat: 'food', text: 'curd rice' }] }],
  ['ice cream', { local: [{ cat: 'food', text: 'ice cream' }] }],
  ['lunch dal rice sabzi', { local: [{ cat: 'food', text: 'lunch dal rice sabzi' }] }],
  // ---- local: medicines, fibre, gudlax, symptoms, sleep, weight, stool ----
  ['iron tablet', { local: [{ cat: 'medicines', text: 'iron tablet' }] }],
  ['vitamin d at 9 pm', { local: [{ cat: 'medicines', text: 'vitamin d', time: '21:00' }] }],
  ['sunfiber 1 scoop', { local: [{ cat: 'fibre', text: 'sunfiber 1 scoop' }] }],
  ['gudlax 10 ml at 10 pm', { local: [{ cat: 'gudlax', text: 'gudlax 10 ml', time: '22:00' }] }],
  ['headache', { local: [{ cat: 'symptoms', text: 'headache' }] }],
  ['slept at 11 pm', { local: [{ cat: 'sleep', text: 'slept at 11 pm', time: '23:00' }] }],
  ['weight 64.5 kg', { local: [{ cat: 'weight', text: 'weight 64.5 kg' }] }],
  ['stool normal', { local: [{ cat: 'stool', text: 'stool normal' }] }],
  // ---- local: to-dos and reminders ----
  ['buy bananas tomorrow', { local: [{ cat: 'todo', text: 'buy bananas' }] }],
  ['need to pay electricity bill', { local: [{ cat: 'todo', text: 'pay electricity bill' }] }],
  ['todo: call mom at 3:45 pm', { local: [{ cat: 'todo', text: 'call mom', time: '15:45' }] }],
  ['remind me to take iron at 8 pm', { local: [{ cat: 'reminder', text: 'take iron', time: '20:00' }] }],
  // ---- goes to the AI (local parser is not sure) ----
  ['had poha and iron tablet', { mock: { ai: J({ reply: 'I will add poha to Food and iron tablet to Medicines.', entries: [E('poha', 'food'), E('iron tablet', 'medicines')] }), cards: ['food', 'medicines'] } }],
  ['iron tablet NOT taken', { mock: { ai: J({ reply: 'I will add iron tablet NOT taken to Medicines.', entries: [E('iron tablet NOT taken', 'medicines')] }), cards: ['medicines'] } }],
  ['skipped lunch', { mock: { ai: J({ reply: 'I will add skipped lunch to Food.', entries: [E('skipped lunch', 'food')] }), cards: ['food'] } }],
  ['2 glasses milk', { mock: { ai: J({ reply: 'I will add 2 glasses milk to Food.', entries: [E('2 glasses milk', 'food')] }), cards: ['food'] } }],
  ['paani 2 katori', { mock: { ai: J({ reply: 'I will add water 200ml.', entries: [E('2 katori water', 'water')] }), cards: ['water'], text0: 'water 200ml' } }],
  ['kal raat 11 baje soya', { mock: { ai: J({ reply: 'I will add sleep at 11 PM yesterday.', entries: [E('slept', 'sleep', '23:00', 'yesterday')] }), cards: ['sleep'] } }],
  ['slept at 11 last night', { mock: { ai: J({ reply: 'I will add slept at 11 PM last night.', entries: [E('slept', 'sleep', '23:00', 'yesterday')] }), cards: ['sleep'] } }],
  ['how much water should I drink now?', { mock: { ai: J({ reply: 'About 250 ml now.', action: 'none' }), cards: [] } }],
  ['chai and biscuit at 4 pm', { mock: { ai: J({ reply: 'I will add chai and biscuit to Food at 16:00.', entries: [E('chai and biscuit', 'food', '16:00')] }), cards: ['food'] } }],
  ['call mom at 3.45 pm, add it to the to-do list and add a reminder', { mock: { ai: J({ reply: 'I will add call mom at 3:45 PM to your to-do and set a reminder.', todos: [{ text: 'call mom', when: 'today', time: '15:45' }], reminders: [{ label: 'Call mom', time: '15:45', repeat: 'today', replaces: '' }] }), cards: ['todo', 'reminder'] } }],
  // ---- mocked AI answers that must be REFUSED ----
  ['had poha at 8', { mock: { ai: J({ reply: 'I will add poha to Food at 8:00.', entries: [E('poha', 'food', '14:00')] }), ask: 'not sure about the time' } }],
  ['had a lot to drink today', { mock: { ai: J({ reply: 'I will add 9000 ml.', entries: [E('water 9000ml', 'water')] }), ask: 'too much or too little' } }],
  ['had something to drink', { mock: { ai: J({ reply: 'I will add water 250ml.', entries: [E('water 250ml', 'water')] }), ask: 'How much water' } }],
  ['around 300 ml of nimbu paani', { mock: { ai: J({ reply: 'I will add water 250ml.', entries: [E('water 250ml', 'water')] }), ask: 'How much water' } }],
  ['did yoga', { mock: { ai: J({ reply: 'I will add yoga.', entries: [E('yoga', 'fitness')] }), ask: 'which category' } }],
  ['felt weird', { mock: { ai: '{"reply": "ok", "entries": "none"}', shape: true } }],
  ['felt dizzy after lunch', { mock: { ai: 'Sure! I added it.', shape: true } }],
  ['tummy feels heavy', { mock: { ai: J({ action: 'maybe' }), shape: true } }],
];

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../index.html'));
  await pg.waitForTimeout(1500);

  // ===== 1. the KEYWORDS match test =====
  const bf = process.env.DL_BACKUP || path.resolve(__dirname, 'fixtures/sample-backup.json');
  const backup = JSON.parse(fs.readFileSync(bf, 'utf8'));
  const texts = [];
  Object.values(backup.data).forEach(arr => arr.forEach(e => texts.push(e.text)));
  const m = await pg.evaluate(ts => {
    let sureN = 0, agree = 0; const unsure = [], disagree = [], reasons = {};
    ts.forEach(t => {
      const det = detectCategory(t), lp = localParse(t), lc = localCat(t);
      let handled = false;
      if (lc) { handled = true; if (lc !== det) disagree.push([t, 'localCat ' + lc + ' vs ' + det]); }
      if (lp.sure && lp.items[0] && ['todo', 'reminder'].indexOf(lp.items[0].cat) < 0) { handled = true; if (lp.items[0].cat !== det) disagree.push([t, 'localParse ' + lp.items[0].cat + ' vs ' + det]); }
      if (handled) { sureN++; if (!disagree.some(d => d[0] === t)) agree++; }
      else { unsure.push([t, lp.why || 'to-do/reminder']); reasons[lp.why || 'x'] = (reasons[lp.why || 'x'] || 0) + 1; }
    });
    return { total: ts.length, sureN, agree, unsure, disagree, reasons };
  }, texts);
  console.log('KEYWORDS match: ' + m.agree + ' of ' + m.sureN + ' handled lines agree with detectCategory (' + m.total + ' lines in ' + path.basename(bf) + ')');
  const uniq = Array.from(new Set(m.unsure.map(u => u[1] + ' :: ' + u[0])));
  console.log('Lines that go to the AI instead of being sorted locally (' + uniq.length + ' different lines):');
  uniq.forEach(u => console.log('   ' + u));
  ok(m.disagree.length === 0 && m.agree === m.sureN, 'KEYWORDS match: localParse/localCat give the same category as detectCategory on every handled line', JSON.stringify(m.disagree.slice(0, 5)));

  // ===== 2. the sentences =====
  async function runSentence(text, mockAns) {
    return pg.evaluate(async ([t, ans]) => {
      chatHistory.length = 0;
      window.__calls = 0; window.__aiOn = () => true;
      window.__aiServer = async () => { window.__calls++; return ans == null ? { why: 'busy', detail: 'x' } : { text: ans, provider: 'groq', model: 'mock' }; };
      document.getElementById('chat-input').value = t;
      await sendChat();
      const last = chatHistory[chatHistory.length - 1] || {};
      return { calls: window.__calls, text: last.text || '', cards: (last.proposals || []).map(p => ({ cat: p.cat, text: p.text, time: p.time })), debug: last.debug || '' };
    }, [text, mockAns]);
  }
  let n = 0;
  for (const [text, exp] of SENTENCES) {
    n++;
    const r = await runSentence(text, exp.mock ? exp.mock.ai : null);
    let good, why = '';
    if (exp.local) {
      good = r.calls === 0 && r.cards.length === exp.local.length && exp.local.every((c, i) => r.cards[i].cat === c.cat && (!c.text || r.cards[i].text === c.text) && (!c.time || r.cards[i].time === c.time));
      why = JSON.stringify(r);
    } else if (exp.ask) {
      good = r.calls === 0 && r.cards.length === 0 && r.text.indexOf(exp.ask) >= 0; why = JSON.stringify(r);
    } else if (exp.mock.ask) {
      good = r.calls === 1 && r.cards.length === 0 && r.text.indexOf(exp.mock.ask) >= 0; why = JSON.stringify(r);
    } else if (exp.mock.shape) {
      good = r.calls === 1 && r.cards.length === 0 && r.text === "Didn't get that. Try again."; why = JSON.stringify(r);
    } else {
      good = r.calls === 1 && r.cards.map(c => c.cat).join(',') === exp.mock.cards.join(',') && (!exp.mock.text0 || r.cards[0].text === exp.mock.text0); why = JSON.stringify(r);
    }
    ok(good, String(n).padStart(2, '0') + ' ' + JSON.stringify(text), why);
  }

  // ===== 3. more checks =====
  // AI busy (429/5xx) says busy; a wrong-shape answer never says busy
  let r = await runSentence('had poha and iron tablet', null);
  ok(r.calls === 1 && r.text === 'AI is busy, try again in a minute.', 'busy server -> "AI is busy, try again in a minute."', JSON.stringify(r));
  ok(/server: x/.test(r.debug), 'busy: detail is only in the hidden debug line', r.debug);
  r = await runSentence('had poha and iron tablet', J({ entries: 'oops' }));
  ok(r.text === "Didn't get that. Try again." && r.text.indexOf('busy') < 0, 'wrong shape says "Didn\'t get that", not busy', r.text);

  // named water sizes follow Settings > Water sizes and My water bottle; the order of the quick buttons does not matter
  const u = await pg.evaluate(() => {
    SETTINGS.waterSizes = { glass: 180, cup: 300, katori: 150 }; SETTINGS.bottle = { size: 750 }; SETTINGS.quickMl = [500, 250, 200, 100];
    const o = ['1 katori water', '1 glass water', '1 cup water', '1 bottle water', '2 glass water'].map(t => localParse(t).items[0].text);
    SETTINGS.bottle = null; const nb = localParse('1 bottle water');
    SETTINGS.waterSizes = { glass: 5, cup: 'x' }; const bad = localParse('1 glass water').items[0].text;
    delete SETTINGS.quickMl; delete SETTINGS.waterSizes; SETTINGS.bottle = null;
    return { o, nb: nb.ask, bad };
  });
  ok(u.o.join('|') === 'water 150ml|water 180ml|water 300ml|water 750ml|water 360ml', 'named water sizes come from Settings and My water bottle (button order does not matter)', JSON.stringify(u.o));
  ok(/bottle size/.test(u.nb), 'bottle with no My water bottle set -> asks, does not guess', u.nb);
  ok(u.bad === 'water 200ml', 'a bad saved size falls back to the default', u.bad);
  // past totals do not change
  const pt = await pg.evaluate(() => { SETTINGS.waterSizes = { glass: 300, cup: 300, katori: 300 }; const v = extractWaterMl('2 glass water'); delete SETTINGS.waterSizes; return v; });
  ok(pt === 400, 'old entries like "2 glass water" still count 200 each', pt);

  // AI water with a unit: stored text uses my glass size, not a fixed 200
  const w = await pg.evaluate(async () => {
    SETTINGS.waterSizes = { glass: 250, cup: 250, katori: 100 };
    chatHistory.length = 0; window.__aiOn = () => true;
    window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'I will add 2 glass water.', action: 'propose', entries: [{ text: '2 glass water', category: 'water', time: '09:00', day: 'today' }], todos: [], reminders: [] }) });
    document.getElementById('chat-input').value = 'I drank 2 glass of paani at 9 am';
    await sendChat();
    const p = chatHistory[chatHistory.length - 1].proposals;
    delete SETTINGS.waterSizes;
    return p && p.map(x => x.text);
  });
  ok(w && w[0] === 'water 500ml', 'AI "2 glass" is stored as 2 x my glass size', JSON.stringify(w));

  // chat history keeps 12 messages
  const h = await pg.evaluate(() => {
    chatHistory.length = 0;
    for (let i = 0; i < 20; i++) { chatHistory.push({ role: 'user', text: 'u' + i }); chatHistory.push({ role: 'model', text: 'm' + i }); }
    const c = chatContents(); return { n: c.length, first: c[0].parts[0].text };
  });
  ok(h.n <= 12 && h.n >= 11, 'chat history sends 12 messages (not 16)', JSON.stringify(h));

  // "yes" adds waiting cards without calling the AI
  const y = await pg.evaluate(async () => {
    chatHistory.length = 0; window.__calls = 0; window.__aiOn = () => true; window.__aiServer = async () => { window.__calls++; return { why: 'busy' }; };
    document.getElementById('chat-input').value = 'water 200'; await sendChat();
    document.getElementById('chat-input').value = 'yes'; await sendChat();
    return { calls: window.__calls, st: chatHistory.filter(m => m.proposals).map(m => m.proposals[0].status) };
  });
  ok(y.calls === 0 && y.st.join() === 'added', '"yes" adds the waiting card with no AI call', JSON.stringify(y));

  // "Skip" changes nothing
  const sk = await pg.evaluate(async () => {
    const before = JSON.stringify(allData);
    chatHistory.length = 0; document.getElementById('chat-input').value = 'idli 3 sambar'; await sendChat();
    chatHistory[chatHistory.length - 1].proposals[0].status = 'skipped';
    return JSON.stringify(allData) === before;
  });
  ok(sk, 'a skipped card changes nothing');

  // Settings > Water sizes: opens, saves, refuses a bad value
  await pg.evaluate(() => document.getElementById('set-wsz-row').click());
  await pg.waitForTimeout(300);
  const ws = await pg.evaluate(() => {
    const m = document.getElementById('ws-modal'), o = { open: m.classList.contains('open') };
    const set = (k, v) => { m.querySelector('input[data-k="' + k + '"]').value = v; };
    set('glass', '5000'); m.querySelector('[data-ws="save"]').click(); o.badKept = !SETTINGS.waterSizes && m.classList.contains('open');
    set('glass', '220'); set('cup', '260'); set('katori', '120'); m.querySelector('[data-ws="save"]').click();
    o.saved = JSON.stringify(SETTINGS.waterSizes); o.label = document.getElementById('set-wsz-val').textContent; o.closed = !m.classList.contains('open');
    delete SETTINGS.waterSizes; return o;
  });
  ok(ws.open && ws.badKept && ws.saved === '{"glass":220,"cup":260,"katori":120}' && ws.closed && /Glass 220/.test(ws.label), 'Settings > Water sizes opens, refuses a bad value, saves good ones', JSON.stringify(ws));

  // ===== 4. quick sort (the Add entry sheet) uses local rules first, then the AI with MY categories =====
  const qs = await pg.evaluate(async () => {
    const res = {};
    SETTINGS.catCustom = [{ id: 'c_coffee', name: 'Coffee', keywords: ['coffee', 'espresso'], color: '#aa7744' }];
    applyCategorySettings(); populateCategorySelect();
    const seen = [];
    window.__aiOn = () => true; window.__calls = 0;
    let answer = '{"category":"notes"}';
    window.__aiServer = async (body) => { window.__calls++; seen.push(body.contents[0].parts[0].text); return answer === null ? { why: 'busy', detail: 'x' } : { text: answer, provider: 'groq', model: 'mock' }; };
    async function save(t) {
      allData[activeDateKey] = []; editingEntryId = null; manualCategoryLocked = false; window.__calls = 0;
      textInput.value = t; catSelect.value = detectCategory(t);
      await saveEntry();
      return { calls: window.__calls, saved: getDayEntries(activeDateKey).map(e => e.cat), locked: manualCategoryLocked };
    }
    res.local = await save('idli 3 sambar');
    res.custom = await save('espresso shot');
    res.ai = await save('went to the gym'); res.prompt = seen[seen.length - 1];
    answer = '{"category":"unsure"}'; res.unsure = await save('xyz abc');
    answer = '{"category":"banana"}'; res.unknown = await save('qrs tuv');
    answer = 'food'; res.plain = await save('hmm hmm');
    answer = null; res.down = await save('went to the gym');
    return res;
  });
  ok(qs.local.calls === 0 && qs.local.saved.join() === 'food', 'quick sort: "idli 3 sambar" is sorted locally, no AI call', JSON.stringify(qs.local));
  ok(qs.custom.calls === 0 && qs.custom.saved.join() === 'c_coffee', 'quick sort: my own category keywords work locally', JSON.stringify(qs.custom));
  ok(qs.ai.calls === 1 && qs.ai.saved.join() === 'notes', 'quick sort: an unclear line goes to the AI', JSON.stringify(qs.ai));
  ok(/c_coffee: Coffee/.test(qs.prompt) && /espresso/.test(qs.prompt) && /notes: Notes/.test(qs.prompt), 'quick sort prompt lists MY categories (including the custom one)', qs.prompt);
  ok(qs.unsure.saved.length === 0 && qs.unsure.locked, 'AI unsure -> nothing saved, asks me to pick', JSON.stringify(qs.unsure));
  ok(qs.unknown.saved.length === 0 && qs.unknown.locked, 'AI answers an unknown category -> nothing saved, asks me to pick', JSON.stringify(qs.unknown));
  ok(qs.plain.saved.length === 0, 'AI answers plain text (not JSON) -> not accepted', JSON.stringify(qs.plain));
  ok(qs.down.calls === 1 && qs.down.saved.length === 1 && qs.down.saved[0] === 'food', 'AI down: logging still works with keyword sorting (as today)', JSON.stringify(qs.down));

  // ===== the old key path is gone =====
  const src = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  ok(!/get_ai_keys|set_ai_keys|app_config|loadCloudKeys|getGroqKey|getGeminiKey|setGroqKey|setAiKey/.test(src), 'old key path: no get_ai_keys / app_config / own-key code left in index.html');
  ok(!/api\.groq\.com|generativelanguage\.googleapis/.test(src), 'the page never calls Groq or Gemini directly');
  const gone = await pg.evaluate(() => ['groq-key-input', 'ai-key-input', 'ai-save-btn', 'ai-remove-btn', 'ai-share-btn', 'adm-groq', 'adm-gemini', 'adm-save-keys'].filter(id => document.getElementById(id)));
  ok(gone.length === 0 && await pg.evaluate(() => !!document.getElementById('ai-diag-btn')), 'old key fields are gone; "Check my AI access" is still there', JSON.stringify(gone));
  const pg2 = await b.newPage();
  await pg2.addInitScript(() => { localStorage.setItem('daily_log_groq_key_v1', 'x'); localStorage.setItem('daily_log_gemini_key_v1', 'x'); localStorage.setItem('daily_log_cloud_ai_v1', '{"groq":"x"}'); localStorage.setItem('daily_log_gemini_model_v1', 'x'); });
  await pg2.goto('file://' + path.resolve(__dirname, '../index.html')); await pg2.waitForTimeout(1200);
  const left = await pg2.evaluate(() => ['daily_log_groq_key_v1', 'daily_log_gemini_key_v1', 'daily_log_cloud_ai_v1', 'daily_log_gemini_model_v1'].filter(k => localStorage.getItem(k) !== null));
  ok(left.length === 0, 'old keys saved on a phone are deleted when the app opens', JSON.stringify(left));
  const off = await pg2.evaluate(async () => { window.__aiOn = () => false; window.__calls = 0; window.__aiServer = async () => { window.__calls++; return { text: '{}' }; }; chatHistory.length = 0; document.getElementById('chat-input').value = 'had poha and an iron tablet'; await sendChat(); const m = chatHistory[chatHistory.length - 1]; return { calls: window.__calls, text: m.text }; });
  ok(off.calls === 0 && /not switched on for your account/.test(off.text), 'AI off for the account: no server call and a plain message', JSON.stringify(off));
  const local = await pg2.evaluate(async () => { window.__aiOn = () => false; chatHistory.length = 0; document.getElementById('chat-input').value = 'water 250'; await sendChat(); return chatHistory[chatHistory.length - 1].proposals[0].text; });
  ok(local === 'water 250ml', 'local parsing still works with AI off', local);
  await pg2.close();

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED');
  process.exit(bad ? 1 : 0);
})();
