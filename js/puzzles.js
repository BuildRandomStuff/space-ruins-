// Puzzle rules with no graphics, so tools/make_puzzles.mjs can prove that every puzzle has an answer.

// ---------- light and mirrors (Mercury) ----------
// Eight directions, turning left: 0 is right, 2 is up. A mirror turned to k sends direction d to (k - d).
export const DIR = [[1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]];
export function trace(p, rot) {
  const hit = new Set(), used = new Set(), segs = [], seen = new Set(), todo = [[p.src[0], p.src[1], p.src[2]]], at = (L, x, z) => L.findIndex((q) => q[0] === x && q[1] === z);
  while (todo.length) {
    let [x, z, d] = todo.pop(); const x0 = x, z0 = z; if (seen.has([x, z, d].join())) continue; seen.add([x, z, d].join()); let steps = 0;
    for (;;) {
      x += DIR[d][0]; z += DIR[d][1]; steps++; if (x < -1 || z < -1 || x > p.w || z > p.h) { segs.push([x0, z0, x, z]); break; }
      const g = at(p.goals, x, z); if (g >= 0) { hit.add(g); segs.push([x0, z0, x, z]); break; }
      if (at(p.rocks, x, z) >= 0 || (x === p.src[0] && z === p.src[1])) { segs.push([x0, z0, x, z]); break; }
      const m = at(p.mirrors, x, z); if (m >= 0) { const e = (((rot[m] - d) % 8) + 8) % 8; used.add(m); if (e === d) continue; segs.push([x0, z0, x, z]); todo.push([x, z, e]); if (p.mirrors[m][2]) todo.push([x, z, d]); break; }
    }
  }
  return { hit, used, segs };
}

// ---------- sliding ice blocks (Europa) ----------
// A pushed block slides until something stops it. walls and plates are cells [x, y].
export function slide(p, blocks, i, dx, dy) {
  let [x, y] = blocks[i]; for (;;) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= p.w || b >= p.h || p.walls.some((q) => q[0] === a && q[1] === b) || blocks.some((q, j) => j !== i && q[0] === a && q[1] === b)) break; x = a; y = b; } return [x, y];
}
export const solved = (p, blocks) => p.plates.every((q) => blocks.some((b) => b[0] === q[0] && b[1] === q[1]));
// can you stand behind the block to push it?
const free = (p, B, x, y) => x >= -1 && y >= -1 && x <= p.w && y <= p.h && !p.walls.some((q) => q[0] === x && q[1] === y) && !B.some((q) => q[0] === x && q[1] === y);
export function solve(p, start = p.blocks, max = 400000) {
  const key = (B) => B.map((b) => b[0] * 16 + b[1]).sort((a, b) => a - b).join(), q = [{ B: start, path: [] }], seen = new Set([key(start)]); let i = 0;
  while (i < q.length && i < max) { const { B, path } = q[i++]; if (solved(p, B)) return path; for (let k = 0; k < B.length; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!free(p, B, B[k][0] - dx, B[k][1] - dy)) continue; const n = slide(p, B, k, dx, dy); if (n[0] === B[k][0] && n[1] === B[k][1]) continue; const C = B.map((b, j) => (j === k ? n : b)), s = key(C); if (seen.has(s)) continue; seen.add(s); q.push({ B: C, path: [...path, [B[k][0], B[k][1], dx, dy]] }); } }
  return null;
}
