// Run: node scripts/home-audit.js [outDir]   (needs playwright)
// Home and Water audit with a full, real-looking day (many entries in every category, reminders, to-dos).
//  1. Every theme, Home and Water, menu closed and open: scroll the whole page like a person would,
//     then check every piece of text for (a) too little contrast, (b) still faded after it was scrolled to,
//     (c) something else lying on top of it. Pictures at the top, middle and bottom.
//  2. Every control on Home and Water, tapped on a fresh page: what it opened, and whether it changed any saved data
//     or any other part of the page. A tap that only opens something must change no data.
// Writes audit/audit.json and audit/audit.md. Exit code 1 when a check fails.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../audit'));
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const FILE = 'file://' + path.resolve(__dirname, '../index.html');
const THEMES = ['forest', 'volcano', 'himalaya'];
const WHEN = new Date(2026, 11, 11, 19, 31, 0); // Fri 11 Dec 2026, 7:31 pm, like the real phone picture
const DAY = '2026-12-11';
let seq = 0;
const ent = (cat, text, time) => ({ id: 'e' + (++seq), text, cat, time, createdAt: 1765400000000 + seq });
const waterDay = [];
['06:40', '07:20', '08:05', '08:50', '09:30', '10:10', '10:55', '11:40', '12:20', '13:05', '13:50', '14:30', '15:10', '15:50', '16:30', '17:16', '17:44', '18:11']
  .forEach((t, i) => waterDay.push(ent('water', 'water ' + [100, 150, 95, 200, 100][i % 5] + 'ml', t)));
const DATA = {
  [DAY]: waterDay.concat([
    ent('food', 'poha and tea', '08:15'), ent('food', 'dal rice and sabzi', '13:10'), ent('food', 'banana and peanut butter', '17:00'),
    ent('fibre', 'chia seeds', '06:42'), ent('gudlax', 'gudlax 15ml', '22:00'), ent('stool', 'normal, no pain', '07:05'),
    ent('medicines', 'vitamin d', '09:00'), ent('symptoms', 'slight headache', '15:00'), ent('sleep', 'slept 23:10 woke 06:30', '06:30'),
    ent('weight', '57.4 kg', '06:50'), ent('notes', 'evening walk 20 min', '18:40')
  ]),
  '2026-12-10': [ent('water', 'water 500ml', '09:00'), ent('water', 'water 750ml', '13:00'), ent('notes', 'gym', '18:00')],
  '2026-12-09': [ent('water', 'water 1500ml', '12:00')]
};
const todo = (id, text, time, extra) => Object.assign({ id, text, when: 'today', due: DAY, time, done: false, doneAt: null, created: 1 }, extra || {});
const SETTINGS = {
  onboarded: 'done', waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
  reminders: { custom: [{ time: '20:00', label: 'Evening tablet', on: true }, { time: '22:30', label: 'Lights out', on: true }] },
  todos: [todo('t1', 'call the bank', '20:30'), todo('t2', 'pack gym bag', '21:15'), todo('t3', 'pay electricity bill', '09:00'),
    todo('t4', 'book train tickets', '', { when: 'week' }), todo('t5', 'buy socks', '')]
};

async function open(b, theme, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const pg = await ctx.newPage(); pg.errs = [];
  pg.on('pageerror', x => pg.errs.push(String(x)));
  pg.on('dialog', d => { pg.dialogs = (pg.dialogs || []).concat(d.message()); d.dismiss(); });
  await pg.clock.setFixedTime(WHEN);
  await pg.addInitScript(([d, s, th, day]) => {
    localStorage.setItem('daily_log_data_v1', JSON.stringify(d));
    localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
    localStorage.setItem('daily_log_theme_v1', th);
    localStorage.setItem('dl_wp2_ci_skip', day);
    window.__aiServer = async () => ({ text: JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [] }) });
  }, [DATA, SETTINGS, theme, DAY]);
  await pg.goto(FILE);
  await pg.addStyleTag({ content: '#auth-gate{display:none!important}' });
  await pg.waitForTimeout(1800);
  return pg;
}
const go = (pg, m) => pg.evaluate(x => { if (window.__tabs && window.__tabs.go) window.__tabs.go(x); }, m);

// Scroll down the page in steps, the way a thumb does, so anything that shows on scroll gets its chance.
async function scrollThrough(pg) {
  const H = await pg.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= H; y += 300) { await pg.evaluate(v => window.scrollTo(0, v), y); await pg.waitForTimeout(120); }
  await pg.waitForTimeout(500);
}

// Text checks on what is in the window right now.
const TEXT_CHECK = (rootIds) => {
  const out = [];
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const mix = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const roots = (rootIds || ['main-screen', 'tabbar']).map(id => document.getElementById(id)).filter(Boolean);
  const els = [];
  roots.forEach(r => r.querySelectorAll('*').forEach(e => { if (Array.from(e.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) els.push(e); }));
  els.forEach(e => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2) return;
    if (r.bottom < 0 || r.top > innerHeight || e.closest('[hidden],[aria-hidden="true"]')) return;
    // how see-through it is, counting every parent
    let op = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const text = e.textContent.replace(/\s+/g, ' ').trim().slice(0, 50);
    if (op < 0.6) { out.push({ kind: 'faded', el: name(e), text, opacity: +op.toFixed(2) }); return; }
    // the colour behind it: the first parent with a plain background, skipping ones with a picture or gradient
    const layers = []; let unknown = false;
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage && s.backgroundImage !== 'none') { unknown = true; break; }
      const c = parse(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let bg = null;
    if (!unknown) { bg = { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) bg = mix(layers[i], bg); if (!layers.length) bg = null; }
    if (unknown || !bg) return;
    let fg = parse(cs.color); if (!fg) return; fg = mix({ r: fg.r, g: fg.g, b: fg.b, a: fg.a * op }, bg);
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const big = parseFloat(cs.fontSize) >= 18.6 || (parseFloat(cs.fontSize) >= 14 && +cs.fontWeight >= 700);
    if (ratio < (big ? 3 : 4.5) - 0.01) out.push({ kind: 'contrast', el: name(e), text, ratio: +ratio.toFixed(2), need: big ? 3 : 4.5, fg: cs.color, bg: 'rgb(' + [bg.r, bg.g, bg.b].map(Math.round).join(',') + ')' });
    // something else on top of the middle of it (only things that are not part of it)
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width, 40) / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    if (cy > 0 && cy < innerHeight) {
      const top = document.elementFromPoint(cx, cy);
      if (top && top !== e && !e.contains(top) && !top.contains(e)) {
        const tb = document.getElementById('tabbar');
        const underBar = tb && tb.contains(top); // the tab bar floats over the page on purpose
        const fx = top.closest('.edge-blur');
        if (!underBar && !fx) out.push({ kind: 'covered', el: name(e), text, by: name(top) });
      }
    }
  });
  return out;
};

// Saved data and what is on the page, to see what a tap changed.
const SNAP = () => {
  const vis = e => { if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^daily_log_(data|settings)/.test(k)) ls[k] = localStorage.getItem(k); }
  const overlays = Array.from(document.querySelectorAll('.overlay.open')).map(e => e.id).sort();
  const screens = Array.from(document.querySelectorAll('[id$="-screen"]')).filter(vis).map(e => e.id).sort();
  const cards = Array.from(document.querySelectorAll('#main-screen .ground .container > *')).filter(vis).map(e => e.id || e.className.split(' ')[0]);
  const toast = Array.from(document.querySelectorAll('#toast')).filter(vis).map(e => e.textContent.trim()).filter(Boolean);
  return { ls, overlays, screens, cards, toast, body: document.body.className };
};

const FIND = () => {
  const root = document.getElementById('main-screen');
  const isVis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && r.width > 2 && r.height > 2; };
  const sel = e => {
    if (e.id) return '#' + CSS.escape(e.id);
    const parts = []; let n = e;
    while (n && n !== document.body && !n.id) { const p = n.parentElement; const i = Array.from(p.children).filter(c => c.tagName === n.tagName).indexOf(n) + 1; parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')'); n = p; }
    if (n && n.id) parts.unshift('#' + CSS.escape(n.id));
    return parts.join(' > ');
  };
  const hits = Array.from(root.querySelectorAll('*')).filter(e => {
    if (!isVis(e)) return false;
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.getAttribute('role') === 'button' || e.hasAttribute('onclick')) return true;
    return getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer');
  });
  const seen = new Set();
  return hits.map(e => ({ sel: sel(e), label: (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 60) }))
    .filter(x => !seen.has(x.sel) && seen.add(x.sel));
};

// A label that says the tap saves, ticks or removes something; every other tap must leave saved data alone.
const WRITES = /^(log|done|mark done|\+\d|add \d|\d+ ?ml|undo)|tick|delete|remove|clear|set up/i;

(async () => {
  const b = await chromium.launch();
  const A = { when: WHEN.toString(), text: [], taps: [], errors: [], scoped: {} };
  let n = 0;
  // 1. Text: every theme, Home and Water, and the Settings page
  for (const th of THEMES) for (const md of ['home', 'water']) for (const tray of [false, true]) {
    const pg = await open(b, th);
    await go(pg, md); await pg.waitForTimeout(500);
    const tag = th + '-' + md + (tray ? '-settings' : '');
    A.scoped[th] = await pg.evaluate(() => window.__hx && window.__hx.scoped ? window.__hx.scoped() : -1);
    if (tray) {
      await pg.evaluate(() => document.querySelector('#tabbar .tab[data-tab="settings"]').click()); await pg.waitForTimeout(500);
      A.text.push(...(await pg.evaluate(TEXT_CHECK, ['settings-modal', 'tabbar'])).map(x => Object.assign(x, { where: tag, at: 'top' }))); // the page covers Home on purpose, so check the page itself
      const hid = await pg.evaluate(() => Array.from(document.querySelectorAll('#set-quick .sq-tile')).filter(b => { const r = b.getBoundingClientRect(); if (r.width < 2 || getComputedStyle(b).display === 'none' || r.top > innerHeight) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(t && (t === b || b.contains(t))); }).map(b => b.textContent.trim() || b.id));
      hid.forEach(h => A.text.push({ kind: 'covered', el: 'settings tile', text: h, by: 'something on top', where: tag, at: 'top' }));
      await pg.screenshot({ path: path.join(OUT, 'shots', tag + '-top.jpg'), type: 'jpeg', quality: 75 });
    } else {
      await scrollThrough(pg);
      const H = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      for (const [lab, y] of [['top', 0], ['mid', Math.round(H / 2)], ['end', H]]) {
        await pg.evaluate(v => window.scrollTo(0, v), y); await pg.waitForTimeout(450);
        A.text.push(...(await pg.evaluate(TEXT_CHECK)).map(x => Object.assign(x, { where: tag, at: lab })));
        await pg.screenshot({ path: path.join(OUT, 'shots', tag + '-' + lab + '.jpg'), type: 'jpeg', quality: 75 });
      }
    }
    A.errors.push(...pg.errs.map(e => tag + ': ' + e));
    await pg.context().close();
  }
  // 3. Pictures of the places that keep their theme: History, a past day, and a sheet opened from Home
  for (const th of THEMES) {
    const pg = await open(b, th);
    await pg.evaluate(() => document.querySelector('#tabbar .tab[data-tab="history"]').click()); await pg.waitForTimeout(700);
    await pg.screenshot({ path: path.join(OUT, 'shots', th + '-history.jpg'), type: 'jpeg', quality: 70 });
    const opened = await pg.evaluate(() => { const it = document.querySelector('#history-list .history-item[data-date="2026-12-10"]'); if (!it) return false; it.click(); return true; });
    await pg.waitForTimeout(800);
    if (opened) await pg.screenshot({ path: path.join(OUT, 'shots', th + '-past-day.jpg'), type: 'jpeg', quality: 70 });
    await pg.evaluate(() => document.querySelector('#tabbar .tab[data-tab="home"]').click()); await pg.waitForTimeout(600);
    await pg.evaluate(() => document.querySelector('#tabbar .tab[data-tab="add"]').click()); await pg.waitForTimeout(600);
    await pg.screenshot({ path: path.join(OUT, 'shots', th + '-add-sheet.jpg'), type: 'jpeg', quality: 70 });
    A.errors.push(...pg.errs.map(e => th + ' history: ' + e));
    await pg.context().close();
  }
  // 2. Taps (forest): each control on a fresh page
  for (const md of ['home', 'water']) {
    let pg = await open(b, 'forest'); await go(pg, md); await pg.waitForTimeout(500); await scrollThrough(pg);
    const list = await pg.evaluate(FIND); await pg.context().close();
    for (const c of list) {
      pg = await open(b, 'forest'); await go(pg, md); await pg.waitForTimeout(400);
      const before = await pg.evaluate(SNAP);
      let err = '';
      // the icon row lives under the ... menu: open it first, the way a person would
      const inTray = await pg.evaluate(q => { const e = document.querySelector(q); return !!(e && e.closest('#today-actions')); }, c.sel);
      if (inTray) { await pg.evaluate(() => document.getElementById('tray-btn').click()); await pg.waitForTimeout(450); }
      try {
        const h = pg.locator(c.sel).first();
        await h.scrollIntoViewIfNeeded({ timeout: 2000 });
        await pg.waitForTimeout(250);
        await h.click({ timeout: 2500 });
      } catch (e) {
        err = String(e.message || e).split('\n')[0];
        // something that keeps moving (the crab) is never "still" for the robot: a plain tap is fine for it
        if (/not stable|scrollIntoViewIfNeeded/.test(err)) { const ok = await pg.evaluate(q => { const e = document.querySelector(q); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; }, c.sel); if (ok) err = ''; }
      }
      await pg.waitForTimeout(700);
      const after = await pg.evaluate(SNAP);
      const data = Object.keys(Object.assign({}, before.ls, after.ls)).filter(k => before.ls[k] !== after.ls[k]);
      // which to-dos changed and how many entries were added or removed: one tap must touch one thing
      const td = k => { try { return (JSON.parse(k || '{}').todos || []).reduce((m, t) => (m[t.id] = !!t.done, m), {}); } catch (e) { return {}; } };
      const t0 = td(before.ls.daily_log_settings_v1), t1 = td(after.ls.daily_log_settings_v1);
      const todosChanged = Object.keys(Object.assign({}, t0, t1)).filter(i => t0[i] !== t1[i]);
      const cnt = k => { try { return Object.values(JSON.parse(k || '{}')).reduce((a, d) => a + (Array.isArray(d) ? d.length : 0), 0); } catch (e) { return 0; } };
      const entriesDelta = cnt(after.ls.daily_log_data_v1) - cnt(before.ls.daily_log_data_v1);
      const cardsGone = before.cards.filter(x => !after.cards.includes(x)), cardsNew = after.cards.filter(x => !before.cards.includes(x));
      const t = { mode: md, sel: c.sel, label: c.label, err, opened: after.overlays.filter(x => !before.overlays.includes(x)), screens: after.screens, toast: after.toast, data, cardsGone, cardsNew, errors: pg.errs.slice() };
      t.todosChanged = todosChanged; t.entriesDelta = entriesDelta;
      t.writesExpected = WRITES.test(c.label);
      t.problem = (t.errors.length ? 'page error' : '') || (data.length && !t.writesExpected && !t.opened.length ? 'changed saved data without saying so' : '') || (todosChanged.length > 1 ? 'one tap changed ' + todosChanged.length + ' to-dos' : '') || (Math.abs(entriesDelta) > 1 ? 'one tap changed ' + entriesDelta + ' entries' : '') || (err && !/intercepts pointer|outside of the viewport/.test(err) ? 'could not tap: ' + err : '') || (err ? 'something lies on top of it' : '');
      A.taps.push(t);
      if (++n % 10 === 0) console.log('tapped ' + n);
      await pg.context().close();
    }
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(A, null, 1));
  const uniq = {}; A.text.forEach(x => { const k = x.kind + ' ' + x.el + ' ' + x.text; (uniq[k] = uniq[k] || Object.assign({ places: [] }, x)).places.push(x.where + '@' + x.at); });
  const md = ['# Home and Water audit', '', 'Theme rules kept off Home and Water: ' + JSON.stringify(A.scoped), 'Text problems: ' + Object.keys(uniq).length, ''];
  Object.values(uniq).forEach(x => md.push('- ' + x.kind + ' | ' + x.el + ' | "' + x.text + '" | ' + (x.ratio ? x.ratio + ' (need ' + x.need + ') ' + x.fg + ' on ' + x.bg : x.by ? 'under ' + x.by : 'opacity ' + x.opacity) + ' | ' + x.places.slice(0, 6).join(', ') + (x.places.length > 6 ? ' +' + (x.places.length - 6) : '')));
  md.push('', 'Taps: ' + A.taps.length + ', problems: ' + A.taps.filter(t => t.problem).length, '');
  A.taps.forEach(t => md.push((t.problem ? 'PROBLEM ' : 'ok      ') + t.mode + ' | ' + t.label + ' | opened ' + (t.opened.join('+') || '-') + ' | data ' + (t.data.join('+') || '-') + (t.todosChanged.length ? ' todos ' + t.todosChanged.join(',') : '') + (t.entriesDelta ? ' entries ' + (t.entriesDelta > 0 ? '+' : '') + t.entriesDelta : '') + ' | cards -' + (t.cardsGone.join(',') || '') + ' +' + (t.cardsNew.join(',') || '') + (t.toast.length ? ' | toast ' + t.toast.join(' ') : '') + (t.problem ? ' | ' + t.problem : '')));
  md.push('', 'Page errors: ' + A.errors.length); A.errors.forEach(e => md.push('- ' + e));
  fs.writeFileSync(path.join(OUT, 'audit.md'), md.join('\n') + '\n');
  console.log(md.slice(0, 4).join('\n'));
  const bad = Object.keys(uniq).length + A.taps.filter(t => t.problem).length + A.errors.length;
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
