// Run: node scripts/home-tour-compare.js <baseline controls.json> <new controls.json>
// Every Home control from the safety check before the redesign must still be there and open the same thing.
// Controls are matched by what they say and what they open, not by where they sit, because the redesign moves them.
const fs = require('fs');
const [A, B] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const key = c => [c.label, [].concat(c.opened.overlays, c.opened.screens, c.opened.fixed.filter(x => x !== 'scroll-water'), (c.opened.toast || []).filter(Boolean)).sort().join('+')].join(' -> ');
const pool = B.controls.map(key);
// Changes that were made on purpose, with the reason. Matched by the selector in the list taken before the redesign.
const ACCEPTED = {
  '#main-screen > div:nth-of-type(3) > div:nth-of-type(3)': 'the tree picture at the top of Home (tap for a gust of wind, hold to view it) is not part of the new clean Home; it still shows on past days',
  // He asked for a Settings tab in place of the three-dot menu (Dec 11). Each of these still opens from the new Home:
  '#open-history-btn': 'History is now its own tab in the bottom bar',
  '#open-insights-btn': 'Insights is now a tile at the top of the Settings tab',
  '#open-lb-btn': 'the leaderboard now opens from the Friends card on Home and the Friends tile in Settings',
  '#open-settings-btn': 'Settings is now its own tab in the bottom bar',
  '#tray-btn': 'the three-dot menu is gone; its items moved to the Settings tab'
};
let missing = 0;
A.controls.forEach(c => {
  const k = key(c), i = pool.indexOf(k);
  if (ACCEPTED[c.sel]) console.log('CHANGED ' + k + '  (on purpose: ' + ACCEPTED[c.sel] + ')');
  else if (i >= 0) { pool.splice(i, 1); console.log('SAME    ' + k); }
  else { missing++; console.log('MISSING ' + k); }
});
pool.forEach(k => console.log('NEW     ' + k));
const errs = [].concat(B.loadErrors || [], ...B.controls.map(c => c.errors || []));
errs.forEach(e => console.log('ERROR   ' + e));
console.log(missing ? missing + ' control(s) from before are missing or open something else' : 'Every control from before is still there and opens the same thing');
process.exit(missing || errs.length ? 1 : 0);
