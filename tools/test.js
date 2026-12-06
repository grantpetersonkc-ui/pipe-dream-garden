// Verifies every level shipped in index.html:
//  1. the stored solution is legal (exact lengths, suns, full coverage, straight bridge crossings)
//  2. an independent solve from the visible clues finds exactly ONE solution, equal to the stored one
//  3. regenerating level N from its seed reproduces the identical puzzle (determinism)
// Usage: node tools/test.js
'use strict';
const fs = require('fs'), path = require('path');
const core = require('./core.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/\/\*LEVELS_START\*\/([\s\S]*?)\/\*LEVELS_END\*\//);
const LEVELS = JSON.parse(m[1]);
let fail = 0;
const check = (cond, msg) => { if (!cond) { fail++; console.log('  FAIL:', msg); } return cond; };

function legal(lv) {
  const N = lv.size, C = N * N, used = new Map();
  const needSun = lv.suns.some(x => x);
  lv.sol.forEach((cells, p) => {
    const pr = lv.pairs[p];
    check(cells[0] === pr.a && cells[cells.length - 1] === pr.b, `pair ${p} endpoints`);
    let len = 0, sun = false;
    cells.forEach((x, k) => {
      check(lv.tiles[x] !== core.T_ROCK, `pair ${p} through rock`);
      if (k) { const d = Math.abs(x - cells[k - 1]); check(d === N || (d === 1 && ((x / N) | 0) === ((cells[k - 1] / N) | 0)), `pair ${p} non-orthogonal step`); }
      len += lv.tiles[x] === core.T_WATER ? 2 : 1;
      if (lv.suns[x]) sun = true;
      let key = x;
      if (lv.tiles[x] === core.T_BRIDGE) {
        check(k > 0 && k < cells.length - 1 && cells[k + 1] - x === x - cells[k - 1], `pair ${p} turns on bridge`);
        key = C + x * 2 + (Math.abs(x - cells[k - 1]) === 1 ? 0 : 1);
      }
      check(!used.has(key), `cell ${x} used twice`); used.set(key, p);
    });
    check(len === pr.len, `pair ${p} length ${len} != ${pr.len}`);
    if (needSun) check(sun, `pair ${p} misses sun`);
  });
  for (let i = 0; i < C; i++) {
    if (lv.tiles[i] === core.T_ROCK) continue;
    if (lv.tiles[i] === core.T_BRIDGE) check(used.has(C + i * 2) && used.has(C + i * 2 + 1), `bridge ${i} not crossed both ways`);
    else check(used.has(i), `cell ${i} empty`);
  }
}

console.log('Level | Grid | Pairs | Rocks Water Bridge Sun | Solutions | Search nodes | Matches stored | Deterministic');
const t0 = Date.now();
LEVELS.forEach((o, i) => {
  const n = i + 1, lv = core.decodeLevel(o);
  const before = fail;
  legal(lv);
  const visible = { size: lv.size, tiles: lv.tiles, suns: lv.suns, pairs: lv.pairs }; // no solution given
  const res = core.solve(visible, { limit: 10, nodeLimit: 5e7 });
  check(!res.aborted, `level ${n} solver aborted`);
  check(res.count === 1, `level ${n} has ${res.count} solutions`);
  const match = res.solution && JSON.stringify(res.solution) === JSON.stringify(lv.sol);
  check(match, `level ${n} solver solution differs from stored`);
  const regen = JSON.stringify(core.encodeLevel(core.generateLevel(n))) === JSON.stringify(o);
  check(regen, `level ${n} not reproducible from seed`);
  if (n <= 30 || fail > before || n % 30 === 0) {
    const cnt = k => (o[k] || []).length;
    console.log(`${String(n).padStart(5)} | ${lv.size}x${lv.size}  | ${String(lv.pairs.length).padStart(5)} | ${String(cnt('r')).padStart(5)} ${String(cnt('w')).padStart(5)} ${String(cnt('b')).padStart(6)} ${String(cnt('u')).padStart(3)} | ${String(res.count).padStart(9)} | ${String(res.nodes).padStart(12)} | ${match ? 'yes' : 'NO'} | ${regen ? 'yes' : 'NO'}`);
  }
});
console.log(`\nChecked ${LEVELS.length} levels in ${Date.now() - t0} ms: ${fail ? fail + ' FAILURES' : 'all unique, legal and reproducible'}`);
process.exit(fail ? 1 : 0);
