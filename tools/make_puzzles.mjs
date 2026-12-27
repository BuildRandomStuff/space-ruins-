// Invents puzzles for Mercury and Europa and keeps only those with a proven answer.
// usage: node tools/make_puzzles.mjs light|ice <number>   (prints one puzzle as JSON)
import { trace, solve, solved, DIR } from '../js/puzzles.js';
const [kind, num] = process.argv.slice(2), N = +num; let s = 11 + N * 977; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, n = (a) => Math.floor(r() * a), until = Date.now() + 25000;
// lay the beam first, then put a mirror at every bend
// a splitter is never the first mirror: the crystal straight behind it would always be lit
function light({ w, h, mirrors, split = 0, rocks }) {
  while (Date.now() < until) {
    const taken = new Set(), key = (x, z) => x + ',' + z, path = new Set(), p = { w, h, src: [n(w), n(h), n(4) * 2], mirrors: [], goals: [], rocks: [] }, ans = []; taken.add(key(p.src[0], p.src[1])); let [x, z, d] = p.src, ok = true;
    const go = (x, z, d, len) => { for (let i = 0; i < len; i++) { x += DIR[d][0]; z += DIR[d][1]; if (x < 0 || z < 0 || x >= w || z >= h || taken.has(key(x, z))) return null; path.add(key(x, z)); } return taken.add(key(x, z)), [x, z]; };
    for (let i = 0; i < mirrors && ok; i++) { const q = go(x, z, d, 2 + n(3)); if (!q) { ok = false; break; } const e = [1, 2, 3, 5, 6, 7][n(6)], nd = (d + e) % 8, sp = i > 0 && i <= split ? 1 : 0; p.mirrors.push(sp ? [...q, 1] : q); ans.push((d + nd) % 8); if (sp) { const g = go(q[0], q[1], d, 1 + n(3)); if (!g) { ok = false; break; } p.goals.push(g); } [x, z] = q; d = nd; }
    if (!ok) continue; const g = go(x, z, d, 2 + n(3)); if (!g) continue; p.goals.push(g); for (let i = 0, t = 0; i < rocks && t < 60; t++) { const a = n(w), b = n(h); if (taken.has(key(a, b)) || path.has(key(a, b))) continue; taken.add(key(a, b)); p.rocks.push([a, b]); i++; }
    const t = trace(p, ans); if (t.hit.size !== p.goals.length || t.used.size !== mirrors || p.rocks.length < rocks) continue; let c = 0; const all = 8 ** mirrors; for (let i = 0; i < all; i++) if (trace(p, Array.from({ length: mirrors }, (_, k) => Math.floor(i / 8 ** k) % 8)).hit.size === p.goals.length) c++; if (c > Math.max(1, all / 500)) continue;
    let start = null; for (let i = 0; i < 200 && !start; i++) { const q = ans.map((v) => (v + 1 + n(7)) % 8); if (!trace(p, q).hit.size) start = q; } if (!start) continue; return { ...p, start, answer: ans, ways: c };
  }
  throw new Error('no puzzle found in time');
}
function cells(w, h, k) { const L = []; while (L.length < k) { const c = [n(w), n(h)]; if (!L.some((q) => q[0] === c[0] && q[1] === c[1])) L.push(c); } return L; }
function ice({ w, h, blocks, walls, want }) {
  let best = null; while (Date.now() < until) { const c = cells(w, h, blocks * 2 + walls), p = { w, h, blocks: c.slice(0, blocks), plates: c.slice(blocks, blocks * 2), walls: c.slice(blocks * 2) }; if (solved(p, p.blocks)) continue; const a = solve(p, p.blocks, 30000); if (!a || a.length > want) continue; if (!best || a.length > best.best) best = { ...p, best: a.length }; if (best.best >= want) break; } return best;
}
const L = [{ w: 5, h: 4, mirrors: 1, rocks: 1 }, { w: 6, h: 5, mirrors: 2, rocks: 2 }, { w: 7, h: 6, mirrors: 3, rocks: 3 }, { w: 7, h: 6, mirrors: 3, split: 1, rocks: 3 }, { w: 8, h: 6, mirrors: 4, split: 1, rocks: 3 }, { w: 8, h: 7, mirrors: 4, split: 2, rocks: 4 }], I = [{ w: 5, h: 5, blocks: 1, walls: 3, want: 3 }, { w: 6, h: 5, blocks: 2, walls: 3, want: 5 }, { w: 6, h: 6, blocks: 2, walls: 5, want: 7 }, { w: 7, h: 6, blocks: 2, walls: 6, want: 9 }, { w: 7, h: 6, blocks: 3, walls: 5, want: 10 }];
console.log(JSON.stringify(kind === 'light' ? light(L[N]) : ice(I[N])));
