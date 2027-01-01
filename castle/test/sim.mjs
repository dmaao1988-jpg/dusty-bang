// 규칙 점검과 난이도 확인: node test/sim.mjs 40
import assert from 'node:assert/strict';
import { TILES, SEGS, MEN, DIR, SLIP, newGame, act, decide, view, side, area, spots } from '../public/engine.js';
const N = +process.argv[2] || 40;
assert.equal(TILES.reduce((n, t) => n + t.n, 0), 84);
const check = (S) => {
  const G = {}; S.tiles.forEach((t, i) => { const k = t.x + ',' + t.y; assert(!(k in G)); G[k] = i; });
  for (const t of S.tiles) for (let d = 0; d < 4; d++) { const o = S.tiles[G[(t.x + DIR[d][0]) + ',' + (t.y + DIR[d][1])]]; if (o) assert.equal(side(t.t, t.q, d), side(o.t, o.q, (d + 2) % 4)); }
  S.P.forEach((p, i) => assert.equal(p.men + S.men.filter((m) => m.p === i).length, MEN));
};
let slow = 0;
function play(seats, lv) {
  const S = newGame(seats.map((n) => ({ name: n, ai: true }))); let drop = 0;
  while (!S.winner) {
    const p = S.ask.p, before = JSON.stringify(S);
    if (Math.random() < 0.03) { for (const a of [null, {}, { x: 99, y: 0, q: 0 }, { s: 77 }, { x: 0, y: 0, q: 0 }]) assert(!act(S, p, a)); assert(!act(S, (p + 1) % S.P.length, { s: null })); assert.equal(JSON.stringify(S), before); }
    if (S.ask.kind === 'man' && Math.random() < 0.05) { const t = S.tiles.length; assert(act(S, p, { back: true })); assert.equal(S.tiles.length, t - 1); continue; }
    const t0 = performance.now(), a = decide(view(S, p), lv[p]); slow = Math.max(slow, performance.now() - t0);
    assert(act(S, p, a), JSON.stringify([S.ask, a])); if (S.ask?.kind !== 'man') check(S);
  }
  assert.equal(S.P.reduce((n, p) => n + p.pts - Object.values(p.by).reduce((x, y) => x + y), 0), 0); return S;
}
for (const n of [2, 3, 4]) { let pts = 0, by = { city: 0, road: 0, abbey: 0, field: 0 }, tiles = 0, first = 0; for (let g = 0; g < N; g++) { const S = play(['가', '나', '다', '라'].slice(0, n), [0, 0, 0, 0]); tiles += S.tiles.length; S.P.forEach((p) => { pts += p.pts; for (const k in by) by[k] += p.by[k]; }); } for (const k in by) by[k] = (by[k] / N / n).toFixed(1); console.log(n + '인 평균 점수', (pts / N / n).toFixed(1), by, '놓은 타일', (tiles / N).toFixed(1)); }
for (const l of ['easy', 'mid']) { let w = 0; for (let g = 0; g < N * 2; g++) { const me = g % 2, S = play(['가', '나'], me ? [SLIP[l], 0] : [0, SLIP[l]]); if (S.winner.includes(me)) w += 1 / S.winner.length; } console.log('어려움 대', l, '승률', (w / N / 2 * 100).toFixed(0) + '%'); }
console.log('가장 오래 걸린 판단', slow.toFixed(0) + 'ms');
