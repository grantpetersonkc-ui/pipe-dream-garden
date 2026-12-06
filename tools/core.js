// Pipe Dream Garden — level generator + uniqueness solver.
// Runs in Node (tools/build-levels.js, tools/test.js). The game itself ships
// the precomputed output of this file, so levels load instantly on the phone.
'use strict';

const T_NORMAL = 0, T_ROCK = 1, T_WATER = 2, T_BRIDGE = 3;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // U D L R
const DCH = 'UDLR';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function seedFor(n) {
  let h = (0x9E3779B9 ^ (n * 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

// Difficulty curve: 5 packs x 30 levels.
function levelParams(n) {
  const pack = Math.floor((n - 1) / 30), i = (n - 1) % 30;
  const p = { size: 5, pairs: [4, 5], rocks: [0, 0], water: [0, 0], bridges: [0, 0], suns: false };
  const pairsFor = (s, late) => {
    const base = { 5: [4, 5], 6: [5, 6], 7: [5, 7], 8: [6, 8], 9: [7, 9] }[s];
    return late ? [base[0] - 1, base[1] - 1] : base; // fewer, longer vines later in a pack = harder
  };
  if (pack === 0) {
    p.size = i < 12 ? 5 : 6;
    p.pairs = i < 4 ? [5, 6] : pairsFor(p.size, i >= 24);
  } else if (pack === 1) {
    p.size = i < 12 ? 6 : 7;
    p.pairs = pairsFor(p.size, i >= 24);
    p.rocks = p.size === 6 ? [2, 3] : [3, 5];
  } else if (pack === 2) {
    p.size = i < 15 ? 7 : 8;
    p.pairs = pairsFor(p.size, i >= 24);
    p.rocks = [0, 3];
    p.water = i < 10 ? [2, 3] : [3, 5];
  } else if (pack === 3) {
    p.size = i < 10 ? 7 : 8;
    p.pairs = pairsFor(p.size, i >= 24);
    p.rocks = [0, 3];
    p.water = i < 10 ? [0, 0] : [1, 3];
    p.bridges = i < 15 ? [1, 1] : [1, 2];
  } else {
    p.size = i < 12 ? 8 : 9;
    p.pairs = pairsFor(p.size, i >= 24);
    p.rocks = [0, 4];
    p.water = [0, 3];
    p.bridges = i < 10 ? [0, 0] : [0, 1];
    p.suns = true;
  }
  return p;
}

function buildNB(N) {
  const C = N * N, NB = new Int32Array(C * 4);
  for (let i = 0; i < C; i++) {
    const r = (i / N) | 0, c = i % N;
    for (let d = 0; d < 4; d++) {
      const rr = r + DIRS[d][0], cc = c + DIRS[d][1];
      NB[i * 4 + d] = (rr < 0 || cc < 0 || rr >= N || cc >= N) ? -1 : rr * N + cc;
    }
  }
  return NB;
}

// ---------- generator ----------
function tryGenerate(P, rng) {
  const N = P.size, C = N * N, NB = buildNB(N);
  const ri = k => Math.floor(rng() * k);
  const pick = r => r[0] + ri(r[1] - r[0] + 1);
  const tiles = new Int8Array(C);
  const suns = new Uint8Array(C);

  const nRocks = pick(P.rocks);
  for (let k = 0, g = 0; k < nRocks && g < 500; g++) {
    const c = ri(C); if (tiles[c]) continue; tiles[c] = T_ROCK; k++;
  }
  const nBr = pick(P.bridges), bridges = [];
  for (let g = 0; bridges.length < nBr && g < 300; g++) {
    const r = 1 + ri(N - 2), c = 1 + ri(N - 2), i = r * N + c;
    if (tiles[i]) continue;
    let ok = true;
    for (let d = 0; d < 4; d++) if (tiles[NB[i * 4 + d]] !== T_NORMAL) ok = false;
    for (const b of bridges) if (Math.abs(((b / N) | 0) - r) + Math.abs(b % N - c) < 3) ok = false;
    if (!ok) continue;
    tiles[i] = T_BRIDGE; bridges.push(i);
  }
  if (bridges.length < nBr) return null;

  // Random path merging: start with every cell as its own path, then join
  // path ends until the target number of vines remains.
  const owner = new Int32Array(C).fill(-1);
  const paths = [];
  const newPath = (cells, br) => {
    const id = paths.length;
    paths.push({ cells, br, alive: true });
    for (const x of cells) if (tiles[x] !== T_BRIDGE) owner[x] = id;
  };
  for (const b of bridges) { newPath([b - 1, b, b + 1], [b]); newPath([b - N, b, b + N], [b]); }
  for (let i = 0; i < C; i++) if (tiles[i] === T_NORMAL && owner[i] < 0) newPath([i], []);

  let alive = paths.length;
  const target = pick(P.pairs);
  const maxLen = Math.ceil((C - nRocks) / target * 1.9);
  let stuck = 0;
  while (alive > target) {
    const live = paths.filter(p => p.alive);
    const shorts = live.filter(p => p.cells.length < 3);
    const pool = (shorts.length && rng() < 0.85) ? shorts : live;
    const p = pool[ri(pool.length)], pid = paths.indexOf(p);
    const cands = [];
    for (const end of [0, p.cells.length - 1]) {
      const e = p.cells[end];
      for (let d = 0; d < 4; d++) {
        const n = NB[e * 4 + d]; if (n < 0) continue;
        const q = owner[n]; if (q < 0 || q === pid) continue;
        const Q = paths[q];
        if (n !== Q.cells[0] && n !== Q.cells[Q.cells.length - 1]) continue;
        if (p.cells.length + Q.cells.length > maxLen) continue;
        if (Q.br.some(b => p.br.includes(b))) continue;
        let touches = 0;
        for (const y of Q.cells) {
          if (tiles[y] === T_BRIDGE) continue;
          for (let k = 0; k < 4; k++) {
            const z = NB[y * 4 + k];
            if (z >= 0 && owner[z] === pid && !(y === n && z === e)) touches++;
          }
        }
        cands.push({ end, q, n, touches });
      }
    }
    if (!cands.length) { if (++stuck > 300) return null; continue; }
    stuck = 0;
    let best = cands.filter(c => c.touches === 0);
    if (!best.length || rng() < 0.08) best = cands;
    const m = best[ri(best.length)];
    const Q = paths[m.q];
    let a = p.cells; if (m.end === 0) a = a.slice().reverse();
    let b = Q.cells; if (m.n !== b[0]) b = b.slice().reverse();
    p.cells = a.concat(b); p.br = p.br.concat(Q.br);
    Q.alive = false;
    for (const x of Q.cells) if (tiles[x] !== T_BRIDGE) owner[x] = pid;
    alive--;
  }
  const final = paths.filter(p => p.alive).map(p => p.cells);
  if (final.some(c => c.length < 3)) return null;

  // Water on random vine interiors.
  const interior = [];
  final.forEach(cells => { for (let k = 1; k < cells.length - 1; k++) if (tiles[cells[k]] === T_NORMAL) interior.push(cells[k]); });
  const nWater = pick(P.water);
  for (let k = 0; k < nWater && interior.length; k++) {
    const j = ri(interior.length); tiles[interior[j]] = T_WATER; interior.splice(j, 1);
  }
  if (P.suns) {
    for (const cells of final) {
      const opts = cells.slice(1, -1).filter(x => tiles[x] === T_NORMAL);
      if (!opts.length) return null;
      suns[opts[ri(opts.length)]] = 1;
    }
  }
  // shuffle vine order (colour assignment), random seed/flower orientation
  for (let k = final.length - 1; k > 0; k--) { const j = ri(k + 1); [final[k], final[j]] = [final[j], final[k]]; }
  const sol = final.map(c => rng() < 0.5 ? c : c.slice().reverse());
  const pairs = sol.map(c => ({ a: c[0], b: c[c.length - 1], len: c.reduce((s, x) => s + (tiles[x] === T_WATER ? 2 : 1), 0) }));
  return { size: N, tiles, suns, pairs, sol };
}

function generateLevel(n, opts = {}) {
  const P = levelParams(n);
  const rng = mulberry32(seedFor(n));
  const nodeLimit = opts.nodeLimit || 200000;
  for (let attempt = 1; attempt <= 50000; attempt++) {
    const lv = tryGenerate(P, rng);
    if (!lv) continue;
    const res = solve(lv, { limit: 2, nodeLimit });
    if (res.count === 1 && !res.aborted) { lv.n = n; lv.attempts = attempt; lv.nodes = res.nodes; return lv; }
  }
  throw new Error('generation failed for level ' + n);
}

// ---------- solver ----------
// Counts solutions (up to opts.limit) using only what the player sees:
// endpoints, target lengths, rocks, water, bridges, suns.
function solve(lv, opts = {}) {
  const limit = opts.limit || 2, nodeLimit = opts.nodeLimit || 1e7;
  const N = lv.size, C = N * N, tiles = lv.tiles, suns = lv.suns || new Uint8Array(C);
  const NB = buildNB(N);
  const P = lv.pairs.length;
  let hasWater = false, needSun = false;
  for (let i = 0; i < C; i++) { if (tiles[i] === T_WATER) hasWater = true; if (suns[i]) needSun = true; }
  const W = i => tiles[i] === T_WATER ? 2 : 1;
  const ROW = new Int32Array(C), COL = new Int32Array(C);
  for (let i = 0; i < C; i++) { ROW[i] = (i / N) | 0; COL[i] = i % N; }

  const occ = new Int32Array(C).fill(-1);
  const laneH = new Int32Array(C).fill(-1), laneV = new Int32Array(C).fill(-1);
  const endOwner = new Int32Array(C).fill(-1);
  const head = new Int32Array(P), used = new Int32Array(P), flower = new Int32Array(P);
  const L = new Int32Array(P), done = new Uint8Array(P), sunc = new Int32Array(P);
  const cellsOf = [];
  const bridgeList = [];
  for (let i = 0; i < C; i++) if (tiles[i] === T_BRIDGE) bridgeList.push(i);
  lv.pairs.forEach((pr, p) => {
    endOwner[pr.a] = endOwner[pr.b] = p; occ[pr.a] = occ[pr.b] = p;
    head[p] = pr.a; used[p] = 1; flower[p] = pr.b; L[p] = pr.len; cellsOf.push([pr.a]);
  });

  const feasible = (x, nu, f, Lp, s) => {
    const rem = Lp - nu - 1;
    if (rem < 0) return false;
    const md = Math.abs(ROW[x] - ROW[f]) + Math.abs(COL[x] - COL[f]);
    if (rem < md - 1) return false;
    if (!hasWater && ((rem + 1 - md) & 1)) return false;
    if (needSun && s === 0 && rem === 0) return false;
    return true;
  };

  function movesFor(p, out) {
    const h = head[p], f = flower[p], u = used[p], Lp = L[p], s0 = sunc[p];
    for (let d = 0; d < 4; d++) {
      const n = NB[h * 4 + d]; if (n < 0) continue;
      const t = tiles[n];
      if (t === T_ROCK) continue;
      if (n === f) { if (u + 1 === Lp && (!needSun || s0 > 0)) out.push(d, n, -1); continue; }
      if (endOwner[n] >= 0) continue;
      if (t === T_BRIDGE) {
        const lane = d < 2 ? laneV : laneH;
        if (lane[n] >= 0) continue;
        const n2 = NB[n * 4 + d]; if (n2 < 0) continue;
        const t2 = tiles[n2]; if (t2 === T_ROCK || t2 === T_BRIDGE) continue;
        if (n2 === f) { if (u + 2 === Lp && (!needSun || s0 > 0)) out.push(d, n, n2); continue; }
        if (endOwner[n2] >= 0 || occ[n2] >= 0) continue;
        if (!feasible(n2, u + 1 + W(n2), f, Lp, s0 + suns[n2])) continue;
        out.push(d, n, n2);
      } else {
        if (occ[n] >= 0) continue;
        if (!feasible(n, u + W(n), f, Lp, s0 + suns[n])) continue;
        out.push(d, n, -1);
      }
    }
  }

  function apply(p, d, n, n2) {
    const f = flower[p];
    if (n2 < 0) {
      cellsOf[p].push(n);
      if (n === f) { used[p] += 1; done[p] = 1; head[p] = f; return; }
      occ[n] = p; used[p] += W(n); sunc[p] += suns[n]; head[p] = n;
    } else {
      (d < 2 ? laneV : laneH)[n] = p;
      cellsOf[p].push(n, n2); used[p] += 1;
      if (n2 === f) { used[p] += 1; done[p] = 1; head[p] = f; return; }
      occ[n2] = p; used[p] += W(n2); sunc[p] += suns[n2]; head[p] = n2;
    }
  }
  function undo(p, d, n, n2, prevHead) {
    const f = flower[p];
    if (n2 < 0) {
      cellsOf[p].pop();
      if (n === f) { used[p] -= 1; done[p] = 0; }
      else { occ[n] = -1; used[p] -= W(n); sunc[p] -= suns[n]; }
    } else {
      (d < 2 ? laneV : laneH)[n] = -1;
      cellsOf[p].pop(); cellsOf[p].pop(); used[p] -= 1;
      if (n2 === f) { used[p] -= 1; done[p] = 0; }
      else { occ[n2] = -1; used[p] -= W(n2); sunc[p] -= suns[n2]; }
    }
    head[p] = prevHead;
  }

  // ---- global pruning ----
  const term = new Int32Array(C).fill(-1); // stamp-based
  let stamp = 0;
  const comp = new Int32Array(C), compH = new Int32Array(C), compV = new Int32Array(C);
  const cw = new Int32Array(C * 3 + 4), canSum = new Int32Array(C * 3 + 4), forced = new Int32Array(C * 3 + 4);
  const multi = new Uint8Array(C * 3 + 4);
  const stack = new Int32Array(C * 3 + 4);
  const isEmpty = i => occ[i] < 0 && tiles[i] !== T_ROCK && tiles[i] !== T_BRIDGE;

  function adjComps(t, outArr) {
    let k = 0;
    for (let d = 0; d < 4; d++) {
      const n = NB[t * 4 + d]; if (n < 0) continue;
      let c = -1;
      if (tiles[n] === T_BRIDGE) { if (d < 2) { if (laneV[n] < 0) c = compV[n]; } else if (laneH[n] < 0) c = compH[n]; }
      else if (isEmpty(n)) c = comp[n];
      if (c >= 0) { let dup = false; for (let j = 0; j < k; j++) if (outArr[j] === c) dup = true; if (!dup) outArr[k++] = c; }
    }
    return k;
  }
  const aC = new Int32Array(4), bC = new Int32Array(4);

  function globalCheck() {
    stamp++;
    for (let p = 0; p < P; p++) if (!done[p]) { term[head[p]] = stamp; term[flower[p]] = stamp; }
    const access = n => {
      if (tiles[n] === T_ROCK) return false;
      return isEmpty(n) || term[n] === stamp;
    };
    // dead ends
    for (let i = 0; i < C; i++) {
      if (!isEmpty(i)) continue;
      let cnt = 0;
      for (let d = 0; d < 4; d++) {
        const n = NB[i * 4 + d]; if (n < 0) continue;
        if (tiles[n] === T_BRIDGE) { if ((d < 2 ? laneV : laneH)[n] < 0) cnt++; }
        else if (access(n)) cnt++;
      }
      if (cnt < 2) return false;
    }
    for (const b of bridgeList) {
      if (laneH[b] < 0 && !(access(b - 1) && access(b + 1))) return false;
      if (laneV[b] < 0 && !(access(b - N) && access(b + N))) return false;
    }
    // components over empty cells + free bridge lanes
    comp.fill(-1); compH.fill(-1); compV.fill(-1);
    let nc = 0;
    const visitNode = (node, c) => { // returns true if newly marked
      if (node < C) { if (comp[node] >= 0) return false; comp[node] = c; cw[c] += W(node); return true; }
      if (node < 2 * C) { const b = node - C; if (compH[b] >= 0) return false; compH[b] = c; cw[c] += 1; return true; }
      const b = node - 2 * C; if (compV[b] >= 0) return false; compV[b] = c; cw[c] += 1; return true;
    };
    const flood = (start) => {
      const c = nc++; cw[c] = 0; canSum[c] = 0; forced[c] = 0; multi[c] = 0;
      let sp = 0;
      visitNode(start, c); stack[sp++] = start;
      while (sp) {
        const node = stack[--sp];
        if (node < C) {
          for (let d = 0; d < 4; d++) {
            const n = NB[node * 4 + d]; if (n < 0) continue;
            if (tiles[n] === T_BRIDGE) {
              if (d < 2) { if (laneV[n] < 0 && visitNode(2 * C + n, c)) stack[sp++] = 2 * C + n; }
              else if (laneH[n] < 0 && visitNode(C + n, c)) stack[sp++] = C + n;
            } else if (isEmpty(n) && visitNode(n, c)) stack[sp++] = n;
          }
        } else {
          const vert = node >= 2 * C, b = vert ? node - 2 * C : node - C;
          const x = vert ? b - N : b - 1, y = vert ? b + N : b + 1;
          if (isEmpty(x) && visitNode(x, c)) stack[sp++] = x;
          if (isEmpty(y) && visitNode(y, c)) stack[sp++] = y;
        }
      }
    };
    for (let i = 0; i < C; i++) if (isEmpty(i) && comp[i] < 0) flood(i);
    for (const b of bridgeList) {
      if (laneH[b] < 0 && compH[b] < 0) flood(C + b);
      if (laneV[b] < 0 && compV[b] < 0) flood(2 * C + b);
    }
    for (let p = 0; p < P; p++) {
      if (done[p]) continue;
      const rem = L[p] - used[p] - 1;
      const h = head[p], f = flower[p];
      if (rem === 0) {
        let adj = false;
        for (let d = 0; d < 4; d++) if (NB[h * 4 + d] === f) adj = true;
        if (!adj) return false;
        continue;
      }
      const ka = adjComps(h, aC), kb = adjComps(f, bC);
      let k = 0, only = -1, maxw = 0;
      for (let i = 0; i < ka; i++) for (let j = 0; j < kb; j++) if (aC[i] === bC[j]) {
        const c = aC[i]; k++; only = c; canSum[c] += rem; if (cw[c] > maxw) maxw = cw[c];
      }
      if (k === 0 || maxw < rem) return false;
      if (k === 1) forced[only] += rem;
      else for (let i = 0; i < ka; i++) for (let j = 0; j < kb; j++) if (aC[i] === bC[j]) multi[aC[i]] = 1;
    }
    for (let c = 0; c < nc; c++) {
      if (canSum[c] < cw[c]) return false;
      if (forced[c] > cw[c]) return false;
      if (!multi[c] && forced[c] !== cw[c]) return false;
    }
    return true;
  }

  let count = 0, nodes = 0, aborted = false, first = null;
  function dfs() {
    if (++nodes > nodeLimit) { aborted = true; return; }
    let best = -1, bestMv = null, open = false;
    for (let p = 0; p < P; p++) {
      if (done[p]) continue;
      open = true;
      const mv = [];
      movesFor(p, mv);
      if (!mv.length) return;
      if (!bestMv || mv.length < bestMv.length) { best = p; bestMv = mv; if (mv.length === 3) break; }
    }
    if (!open) {
      // all vines exact; verify full coverage
      for (let i = 0; i < C; i++) if (tiles[i] !== T_ROCK && tiles[i] !== T_BRIDGE && occ[i] < 0) return;
      for (const b of bridgeList) if (laneH[b] < 0 || laneV[b] < 0) return;
      count++;
      if (!first) first = cellsOf.map(a => a.slice());
      return;
    }
    if (!globalCheck()) return;
    const prevHead = head[best];
    for (let k = 0; k < bestMv.length; k += 3) {
      apply(best, bestMv[k], bestMv[k + 1], bestMv[k + 2]);
      dfs();
      undo(best, bestMv[k], bestMv[k + 1], bestMv[k + 2], prevHead);
      if (count >= limit || aborted) return;
    }
  }
  dfs();
  return { count, nodes, aborted, solution: first };
}

// ---------- compact encoding for the game ----------
function pathToDirs(cells, N) {
  let s = '';
  for (let k = 1; k < cells.length; k++) {
    const d = cells[k] - cells[k - 1];
    s += d === -N ? 'U' : d === N ? 'D' : d === -1 ? 'L' : 'R';
  }
  return s;
}
function encodeLevel(lv) {
  const N = lv.size, idx = t => { const o = []; lv.tiles.forEach((x, i) => { if (x === t) o.push(i); }); return o; };
  const o = { s: N, p: lv.pairs.map((pr, k) => [pr.a, pr.b, pr.len, pathToDirs(lv.sol[k], N)]) };
  const r = idx(T_ROCK), w = idx(T_WATER), b = idx(T_BRIDGE), u = [];
  (lv.suns || []).forEach((x, i) => { if (x) u.push(i); });
  if (r.length) o.r = r; if (w.length) o.w = w; if (b.length) o.b = b; if (u.length) o.u = u;
  return o;
}
function decodeLevel(o) {
  const N = o.s, C = N * N, tiles = new Int8Array(C), suns = new Uint8Array(C);
  (o.r || []).forEach(i => tiles[i] = T_ROCK);
  (o.w || []).forEach(i => tiles[i] = T_WATER);
  (o.b || []).forEach(i => tiles[i] = T_BRIDGE);
  (o.u || []).forEach(i => suns[i] = 1);
  const step = { U: -N, D: N, L: -1, R: 1 };
  const sol = o.p.map(([a, , , dirs]) => { const c = [a]; for (const ch of dirs) c.push(c[c.length - 1] + step[ch]); return c; });
  return { size: N, tiles, suns, pairs: o.p.map(([a, b, len]) => ({ a, b, len })), sol };
}

module.exports = { tryGenerate, buildNB, T_NORMAL, T_ROCK, T_WATER, T_BRIDGE, mulberry32, seedFor, levelParams, generateLevel, solve, encodeLevel, decodeLevel, pathToDirs };
