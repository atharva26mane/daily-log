// Run: node scripts/check-protected.js [base-ref]     (default base: origin/main)
// Proves the protected code is byte-for-byte unchanged compared with the base: sync, widgets, the water plan rules,
// the AI parser, server call, actions and their checks, Apply/Skip, Undo, and app-latest. Exits 1 if anything moved.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const base = process.argv[2] || 'origin/main';
const root = path.resolve(__dirname, '..');
const sh = c => execSync(c, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const oldLines = sh('git show ' + base + ':index.html').split('\n');
const newLines = fs.readFileSync(path.join(root, 'index.html'), 'utf8').split('\n');

// where each protected piece starts; the end is the first later line at the same indent that starts with "}"
const FN = ['localParse', 'localCommand', 'checkActions', 'checkChatOut', 'aiRunAction', 'aiUndoBar', 'aiUndoClose', 'aiUndoPush', 'aiUndoNow', 'addProposal', 'sendChat', 'aiGenerate', 'saveSettings', 'loadSettings', 'chatContents', 'fixTypos', 'localCat', 'extractWaterMl'];
const items = [];
FN.forEach(n => items.push({ name: 'function ' + n, re: new RegExp('^\\s*(async )?function ' + n + '\\(') }));
items.push({ name: 'const AI_ACTIONS (every action and its checks)', re: /^\s*const AI_ACTIONS = \{/ });
items.push({ name: 'const ACTIONS_SCHEMA', re: /^\s*const ACTIONS_SCHEMA = / });
// whole <script> blocks, found by a marker inside them
const BLOCKS = [['script: water plan engine (rules, check-in % clamp)', '<script id="wp2-engine">'], ['script: widgets native bridge', '<script id="wp2-native">'], ['script: sync (cloud push / user_data)', 'window.__cloud = {']];

function span(lines, it) {
  if (it.block) {
    let s = it.marker.startsWith('<script') ? lines.findIndex(l => l.includes(it.marker)) : -1;
    if (s < 0) { const m = lines.findIndex(l => l.includes(it.marker)); let i = m; while (i >= 0 && !/<script/.test(lines[i])) i--; s = i; }
    if (s < 0) return null; let e = s; while (e < lines.length && !/<\/script>/.test(lines[e])) e++; return [s, e];
  }
  const s = lines.findIndex(l => it.re.test(l)); if (s < 0) return null;
  const ind = lines[s].match(/^\s*/)[0].length; let e = s + 1;
  while (e < lines.length && !(lines[e].match(/^\s*/)[0].length === ind && /^\s*\}/.test(lines[e]))) e++;
  return [s, e];
}
BLOCKS.forEach(b => items.push({ name: b[0], block: true, marker: b[1] }));

// changed lines on the OLD side: [first, last] (insertions count as touching the line they follow)
const hunks = []; sh('git diff -U0 ' + base + ' -- index.html').split('\n').forEach(l => { const m = l.match(/^@@ -(\d+)(?:,(\d+))? \+/); if (m) { const a = +m[1], n = m[2] === undefined ? 1 : +m[2]; hunks.push(n === 0 ? [a, a] : [a, a + n - 1]); } });

let bad = 0;
items.forEach(it => {
  const so = span(oldLines, it), sn = span(newLines, it);
  if (!so || !sn) { bad++; console.log('FAIL ' + it.name + '  (not found)'); return; }
  const same = oldLines.slice(so[0], so[1] + 1).join('\n') === newLines.slice(sn[0], sn[1] + 1).join('\n');
  const touched = hunks.filter(h => h[0] <= so[1] + 1 && h[1] >= so[0] + 1 && !(h[0] === h[1] && h[0] === so[1] + 1 && false));
  const good = same && touched.length === 0;
  if (!good) bad++;
  console.log((good ? 'PASS ' : 'FAIL ') + it.name + '  (' + (so[1] - so[0] + 1) + ' lines, base lines ' + (so[0] + 1) + '-' + (so[1] + 1) + ')' + (good ? '' : '  changed: ' + JSON.stringify(touched)));
});
// whole files and folders
[['supabase/ (server function)', 'supabase'], ['android-app/ (widgets, native code, app)', 'android-app'], ['manifest.webmanifest', 'manifest.webmanifest'], ['app-latest workflow (.github/workflows/android.yml)', '.github/workflows/android.yml']].forEach(([n, p]) => {
  const d = sh('git diff --stat ' + base + ' -- ' + p).trim(); const good = d === ''; if (!good) bad++;
  console.log((good ? 'PASS ' : 'FAIL ') + n + (good ? '  (no changes)' : '\n' + d));
});
// sw.js: only the cache version name and the list of cached files may change (owner-approved 12 Dec 2026, so new files like design/ work offline).
{
  const strip = t => t.replace(/^const CACHE = .*$/m, '').replace(/^const FILES = \[[\s\S]*?\];$/m, '');
  const o = sh('git show ' + base + ':sw.js'), n = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const good = strip(o) === strip(n); if (!good) bad++;
  console.log((good ? 'PASS ' : 'FAIL ') + 'sw.js' + (good ? (o === n ? '  (no changes)' : '  (only cache name / cached file list changed, allowed)') : '  (logic changed)'));
}
console.log('\nNote: buildChatSystem got ONE added line (the tone line); it is not on the protected list and tests/tone-tests.js proves it is the only difference.');
console.log(bad ? bad + ' protected item(s) changed' : 'All protected code is unchanged.');
process.exit(bad ? 1 : 0);
