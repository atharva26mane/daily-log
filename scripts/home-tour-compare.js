// Run: node scripts/home-tour-compare.js <baseline controls.json> <new controls.json>
// Every Home control from the safety check before the redesign must still be there and open the same thing.
// Controls are matched by what they say and what they open, not by where they sit, because the redesign moves them.
const fs = require('fs');
const [A, B] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const key = c => [c.label, [].concat(c.opened.overlays, c.opened.screens, c.opened.fixed.filter(x => x !== 'scroll-water'), (c.opened.toast || []).filter(Boolean)).sort().join('+')].join(' -> ');
const pool = B.controls.map(key);
let missing = 0;
A.controls.forEach(c => {
  const k = key(c), i = pool.indexOf(k);
  if (i >= 0) { pool.splice(i, 1); console.log('SAME    ' + k); }
  else { missing++; console.log('MISSING ' + k); }
});
pool.forEach(k => console.log('NEW     ' + k));
const errs = [].concat(B.loadErrors || [], ...B.controls.map(c => c.errors || []));
errs.forEach(e => console.log('ERROR   ' + e));
console.log(missing ? missing + ' control(s) from before are missing or open something else' : 'Every control from before is still there and opens the same thing');
process.exit(missing || errs.length ? 1 : 0);
