// 규칙 점검과 난이도 확인: node test/sim.mjs 200
import assert from 'node:assert/strict';
import { JK, SLIP, newGame, act, decide, view, count } from '../public/engine.js';
const N = +process.argv[2] || 200; let slow = 0, acts = 0, games = 0, rev = [0, 0];
function play(n, lv, rounds = 3) {
  const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true })), rounds), ranks = []; let t = 0, seen = 0;
  while (!S.winner) {
    assert(++t < 5000, '안 끝남'); const p = S.ask.p, V = view(S, p), k = S.ask.kind;
    if (k !== 'next') assert.equal(S.P.reduce((s, q) => s + count(q.h), 0) + count(S.gone), 80);
    if (Math.random() < 0.05) { const b = JSON.stringify(S); for (const a of [null, {}, { r: 5, n: 99, j: 0 }, { r: 0, n: 1, j: 0 }, { r: 13, n: 1, j: 0 }, { r: 3, n: 1, j: 3 }, { g: [1] }, { g: 'x' }]) if (k !== 'next' && k !== 'revolt' && !(k === 'give' && a?.g)) assert(!act(S, p, a), JSON.stringify(a)); assert(!act(S, (p + 1) % n, { pass: true })); assert.equal(JSON.stringify(S), b); }
    assert(V.P.every((q, i) => i === p || q.h === null));
    const t0 = performance.now(), a = decide(V, lv[p]); slow = Math.max(slow, performance.now() - t0);
    assert(act(S, p, a), JSON.stringify([S.ask, S.top, a, S.P[p].h])); if (k === 'revolt' && a.yes) rev[0]++; if (S.done.length === n && seen !== S.round) { seen = S.round; ranks.push([...S.done]); }
  }
  acts += t; games++; assert.equal(S.P.reduce((s, q) => s + q.pts, 0), rounds * n * (n - 1) / 2); return [S, ranks];
}
for (const n of [4, 5, 6, 7, 8]) { acts = games = 0; let keep = 0, tot = 0; for (let g = 0; g < N / 2; g++) { const [, R] = play(n, Array(n).fill(0)); for (let i = 1; i < R.length; i++) { tot++; if (R[i][0] === R[i - 1][0]) keep++; } } console.log(n + '명: 한 경기', (acts / games).toFixed(0) + '번 행동, 왕이 왕을 지킨 비율', (keep / tot * 100).toFixed(0) + '%'); }
for (const l of ['easy', 'mid', 'hard']) { let w = 0, avg = 0; for (let g = 0; g < N; g++) { const me = g % 5, lv = Array(5).fill(SLIP[l]); lv[me] = 0; const [S] = play(5, lv, 3); if (S.winner.includes(me)) w += 1 / S.winner.length; avg += S.P[me].pts; } console.log(`어려움 1명 대 ${l} 4명: 우승`, (w / N * 100).toFixed(0) + '% (기준 20%), 평균', (avg / N).toFixed(1), '점 (기준 6)'); }
{ let avg = 0; for (let g = 0; g < N; g++) { const me = g % 5; const S = newGame(Array.from({ length: 5 }, (_, i) => ({ name: 'P' + i, ai: true })), 3); while (!S.winner) { const p = S.ask.p; let a; if (p === me && S.ask.kind === 'play') { const h = S.P[p].h, t = S.top; if (t) { a = { pass: true }; for (let r = t.r - 1; r; r--) if (h[r] >= t.c) { a = { r, n: t.c, j: 0 }; break; } } else { let r = 12; while (r && !h[r]) r--; a = r ? { r, n: h[r], j: 0 } : { r: JK, n: 0, j: h[JK] }; } } else a = decide(view(S, p), 0); act(S, p, a); } avg += S.P[me].pts; } console.log('단순한 사람(가장 나쁜 것부터 내기) 대 어려움 4명: 평균', (avg / N).toFixed(1)); }
console.log('혁명', rev[0], '가장 오래 걸린 판단', slow.toFixed(1) + 'ms');
