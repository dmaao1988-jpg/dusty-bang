// 컴퓨터 상대. 줄 모양으로 좋은 자리를 추려 몇 수 앞을 읽는다
import { N, DIR, at, grid, shape, bad, TWO, OPEN2, THREE, OPEN3, FOUR, OPEN4, FIVE } from './engine.js';
export const LEVEL = { easy: { noise: 0.9, miss: 0.35 }, mid: { depth: 2, wide: 8, noise: 0.25 }, hard: { depth: 12, wide: 12, ms: 700, vcf: true } };
const G = [0, 2, 9, 14, 60, 55, 400, 2000], WIN = 1e6, CELLS = Array.from({ length: N * N }, (_, x) => at(x));
const Z = [0, 1, 2].map(() => Float64Array.from({ length: 625 }, () => Math.floor(Math.random() * 2 ** 52)));
let P, Q, sum, key, TT, stop, nodes; // Q[색][자리*4+방향] = 거기 놓았을 때의 모양

const mix = (a, b) => { const H = 2 ** 26, ah = Math.floor(a / H), bh = Math.floor(b / H); return ((ah ^ bh) >>> 0) * H + ((a - ah * H) ^ (b - bh * H)); };
function put(y, c) { // c가 0이면 들어낸다
  for (let t = 0; t < 2; t++) {
    for (let j = 0; j < 4; j++) for (let i = -5, d = DIR[j]; i < 6; i++) {
      const z = y + i * d; if (P[z] || (!i && j)) continue;
      for (let k = 1; k < 3; k++) for (let m = i ? j : 0; m <= (i ? j : 3); m++) { const o = z * 4 + m; if (t) Q[k][o] = shape(P, z, DIR[m], k); sum[k] += t ? G[Q[k][o]] : -G[Q[k][o]]; }
    }
    if (!t) { key = mix(key, Z[c || P[y]][y]); P[y] = c; }
  }
}
function val(c, y) { // 한 자리의 값. 1만 이상이면 막을 수 없는 승리
  const q = Q[c], o = y * 4; let f = 0, t = 0, s = 0;
  for (let j = 0; j < 4; j++) { const v = q[o + j]; if (v === FIVE) return 1e5; if (v === OPEN4) f += 2; else if (v === FOUR) f++; else if (v === OPEN3) t++; s += G[v]; }
  if (t > 1 && bad(P, y, c)) return -1;
  return f > 1 ? 1e4 : f && t ? 3000 + s : s;
}
const four = (c, y) => { const q = Q[c], o = y * 4; return q[o] >= FOUR || q[o + 1] >= FOUR || q[o + 2] >= FOUR || q[o + 3] >= FOUR; };
function scan(c) { // 둘 만한 자리들과 급한 상황
  const o = 3 - c, L = []; let five = 0, must = [], win = 0, risk = false;
  for (const y of CELLS) {
    if (P[y]) continue; const a = val(c, y), b = val(o, y); if (a < 0) { if (b >= 1e5) must.push(0); continue; } if (!a && b <= 0) continue;
    if (a >= 1e5) five = y; else if (a >= 1e4) win = y; if (b >= 1e5) must.push(y); if (b >= 1e4) risk = true;
    L.push([a * 1.15 + Math.max(0, b), y, a, b]);
  }
  return { five, win, must, risk, L };
}
function vcf(c, n) { // 4를 계속 만들어 이기는 길
  if (stop && performance.now() > stop || ++nodes > 4000) return 0;
  const s = scan(c); if (s.five) return s.five; if (s.must.length > 1) return 0; if (s.win && !s.must.length) return s.win; if (!n) return 0;
  for (const [, y] of s.L.filter((m) => four(c, m[1]) && (!s.must.length || m[1] === s.must[0])).sort((a, b) => b[0] - a[0])) {
    put(y, c); const r = scan(3 - c); let ok = 0;
    if (!r.five) { const e = r.must[0]; if (r.must.length > 1 || e === 0) ok = y; else if (e) { put(e, 3 - c); if (vcf(c, n - 1)) ok = y; put(e, 0); } }
    put(y, 0); if (ok) return ok;
  }
  return 0;
}
function search(c, depth, a, b, ply, wide) {
  if (++nodes % 64 === 0 && stop && performance.now() > stop) throw stop;
  const s = scan(c); if (s.five) return WIN - ply;
  if (s.must.length > 1 || s.must[0] === 0) return ply + 2 - WIN; if (s.win && !s.must.length) return WIN - ply - 2;
  if (!s.L.length) return 0;
  if (depth <= 0 && (!s.must.length || ply > 24)) return sum[c] * 1.25 - sum[3 - c] + (s.risk ? -250 : 0);
  const k = key * 2 + c - 1, h = TT.get(k); if (h && h[0] >= depth) { if (!h[2]) return h[1]; if (h[2] > 0 ? h[1] >= b : h[1] <= a) return h[1]; }
  let L = s.L; if (s.must.length) L = L.filter((m) => m[1] === s.must[0]); else if (s.risk) L = L.filter((m) => four(c, m[1]) || four(3 - c, m[1]));
  if (h) for (const m of L) if (m[1] === h[3]) m[0] += 1e7;
  L.sort((x, y) => y[0] - x[0]); if (L.length > wide && !s.risk) L.length = wide;
  let best = -Infinity, mv = 0, lo = a;
  for (const [, y] of L) {
    put(y, c); let v; try { v = -search(3 - c, depth - (s.must.length ? 0 : 1), -b, -lo, ply + 1, Math.max(6, wide - 1)); } finally { put(y, 0); }
    if (v > best) { best = v; mv = y; } if (v > lo) lo = v; if (lo >= b) break;
  }
  TT.set(k, [depth, best, best >= b ? 1 : best <= a ? -1 : 0, mv]); return best;
}
const back = (y) => (Math.floor(y / 25) - 5) * N + (y % 25) - 5;
export function decide(moves, level = 'hard', ms) {
  const o = LEVEL[level], c = (moves.length % 2) + 1, R = Math.random, n = moves.length;
  if (!n) return 7 * N + 7;
  if (n === 1) { const r = Math.floor(moves[0] / N), q = moves[0] % N, f = (v) => (v < 7 ? 1 : v > 7 ? -1 : R() < 0.5 ? 1 : -1); return R() < 0.5 ? (r + f(r)) * N + q + f(q) : r * N + q + f(q); }
  P = grid(moves); Q = [0, new Uint8Array(2500), new Uint8Array(2500)]; sum = [0, 0, 0]; key = 0; TT = new Map(); stop = 0; nodes = 0;
  for (const y of CELLS) if (!P[y]) for (let k = 1; k < 3; k++) for (let j = 0; j < 4; j++) sum[k] += G[(Q[k][y * 4 + j] = shape(P, y, DIR[j], k))];
  const s = scan(c); let L = s.L;
  if (!L.length) { const f = CELLS.filter((y) => !P[y] && !bad(P, y, c)); return f.length ? back(f[Math.floor(R() * f.length)]) : -1; }
  if (s.five) return back(s.five);
  if (s.must.filter(Boolean).length) return back(s.must.find(Boolean));
  if (level === 'easy') { const miss = R() < o.miss; return back(L.map(([, y, a, b]) => [(a >= 1e4 ? 3000 : a) + (miss ? Math.min(b, 20) : b >= 1e4 ? 2000 : b * 0.7) + 25 * o.noise * R(), y]).reduce((x, y) => (y[0] > x[0] ? y : x))[1]); }
  if (s.win) return back(s.win);
  if (o.vcf) { stop = performance.now() + (ms || o.ms) * 0.3; const w = vcf(c, 9); if (w) return back(w); nodes = 0; stop = performance.now() + (ms || o.ms); }
  if (s.risk) L = L.filter((m) => four(c, m[1]) || four(3 - c, m[1]));
  L.sort((x, y) => y[0] - x[0]); L = L.slice(0, s.risk ? 20 : o.wide + 4); let mv = L[0][1];
  for (let d = 1; d <= o.depth; d++) {
    let best = -Infinity, m = mv; const save = [P.slice(), Q.map((q) => q && q.slice()), [...sum], key];
    try { for (const e of L) { const y = e[1]; put(y, c); let v = -search(3 - c, d - 1, -Infinity, -best, 1, o.wide); put(y, 0); if (o.noise) v += (R() - 0.5) * 400 * o.noise; else if (n < 6) v += R() * 20; e[3] = v; if (v > best) { best = v; m = y; } } }
    catch (x) { if (x !== stop) throw x; [P, Q, sum, key] = save; if (best > -WIN / 2) mv = m; break; }
    mv = m; L.sort((x, y) => (y[1] === mv) - (x[1] === mv) || y[3] - x[3]); if (Math.abs(best) > WIN / 2) break;
  }
  return back(mv);
}
