// 규칙 점검과 난이도 확인: node test/sim.mjs 60
import assert from 'node:assert/strict';
import { MAG, BOAT, PHX, DRG, SLIP, combo, beats, moves, legal, newGame, act, decide, view, worth } from '../public/engine.js';
const N = +process.argv[2] || 60, c = (r, s = 0) => s * 13 + r - 2, k = (...x) => { const z = combo(x); return z ? z.k + z.r + '/' + z.n : null; };
// 조합 판정
for (const [got, want] of [[k(c(5), c(5, 1)), 'two5/2'], [k(c(5), PHX), 'two5/2'], [k(MAG, PHX), null], [k(c(5), c(5, 1), c(5, 2), PHX), null], [k(c(5), c(5, 1), c(5, 2), c(5, 3)), 'four5/4'], [k(c(5), c(5, 1), c(9), c(9, 1), PHX), 'full9/5'], [k(c(5), c(5, 1), c(5, 2), c(9), PHX), 'full5/5'], [k(c(5), c(5, 1), c(5, 2), c(5, 3), PHX), null],
  [k(MAG, c(2), c(3, 1), c(4), c(5)), 'run5/5'], [k(c(2), c(3), c(4), c(5), c(6)), 'flush6/5'], [k(c(2), c(3, 1), c(4), PHX, c(6)), 'run6/5'], [k(c(10), c(11, 1), c(12), c(13), PHX), 'run14/5'], [k(c(11), c(12, 1), c(13), c(14), PHX), 'run14/5'], [k(c(3), c(3, 1), c(4), c(4, 1)), 'pairs4/4'], [k(c(3), c(3, 1), c(4), PHX), 'pairs4/4'], [k(c(3), c(3, 1), c(5), c(5, 1)), null], [k(c(3), c(3, 1), c(4), c(4, 1), c(5), PHX), 'pairs5/6'], [k(DRG, c(3)), null], [k(BOAT, c(3)), null], [k(MAG, c(2), c(3, 1), c(4), PHX), 'run5/5'], [k(c(3), c(3, 1), c(3, 2), c(4), c(4, 1), PHX), null]]) assert.equal(got, want);
assert(beats(combo([PHX]), combo([c(14)])) && !beats(combo([PHX]), combo([DRG])) && beats(combo([2, 3, 4, 5, 6]), combo([c(9), c(9, 1), c(9, 2), c(9, 3)])) && !beats(combo([c(9)]), combo([c(9, 1)])));
let slow = 0, sum = 0, cnt = 0, st = { rounds: 0, call: 0, callOk: 0, grand: 0, grandOk: 0, two: 0, bomb: 0, wish: 0 };
function play(lv, goal = 1000) {
  const S = newGame([0, 1, 2, 3].map((i) => ({ name: 'P' + i, ai: true })), goal); let t = 0, h = 0;
  while (!S.winner) {
    assert(++t < 20000, '안 끝남'); const p = S.ask.p, V = view(S, p), kind = V.ask.kind;
    const cards = [...S.P.flatMap((x) => [...x.h, ...x.rest, ...x.won]), ...S.pile]; if (kind !== 'next') { assert.equal(cards.length, 56); assert.equal(new Set(cards).size, 56); }
    assert(V.P.every((x, i) => i === p || x.h === null) && !('pile' in V) && !JSON.stringify(V).includes('"rest"'));
    if (Math.random() < 0.04) { const b = JSON.stringify(S); for (const a of [null, {}, { cards: [] }, { cards: [99] }, { cards: [0, 0] }, { g: [1, 1, 2] }, { to: p }]) if (kind !== 'next') assert(!act(S, p, a), JSON.stringify(a)); if (kind === 'play') assert(!act(S, (p + 1) % 4, { pass: true })); assert.equal(JSON.stringify(S), b); }
    if (kind === 'play' && S.top && Math.random() < 0.1) for (let o = 0; o < 4; o++) if (o !== p && o !== S.top.p) { const m = moves(S.P[o].h, S.top.c).find((m) => ['four', 'flush'].includes(combo(m).k)); if (m && Math.random() < 0.3) { assert(act(S, o, { cards: m })); st.bomb++; break; } } // 차례가 아닐 때 폭탄
    if (!S.ask || S.ask.p !== p || S.ask.kind !== kind || S.winner) continue;
    const t0 = performance.now(), a = decide(view(S, p), lv[p]), d = performance.now() - t0; slow = Math.max(slow, d); sum += d; cnt++;
    assert(act(S, p, a), JSON.stringify([S.ask, S.top, S.wish, a, S.P[p].h])); if (a.wish) st.wish++;
    if (S.hist.length > h) { const x = S.hist.at(-1); h++; st.rounds++; if (x.two) st.two++; else assert.equal(x.cards[0] + x.cards[1], 100); x.calls.forEach((q) => { const g = Math.abs(q.v) === 200; st[g ? 'grand' : 'call']++; if (q.v > 0) st[g ? 'grandOk' : 'callOk']++; }); }
  }
  return S;
}
for (let g = 0; g < N; g++) play([0, 0, 0, 0]);
console.log('판 수/경기', (st.rounds / N).toFixed(1), '행동/판', (cnt / st.rounds).toFixed(0), st, `승천 성공 ${(st.callOk / st.call * 100).toFixed(0)}%, 대승천 성공 ${(st.grandOk / st.grand * 100).toFixed(0)}%`);
for (const l of ['easy', 'mid']) { let w = 0; for (let g = 0; g < N; g++) { const a = g % 2, lv = [0, 1, 2, 3].map((i) => (i % 2 === a ? 0 : SLIP[l])); if (play(lv, 500).winner[0] === a) w++; } console.log('어려움 팀 대', l, '승률', (w / N * 100).toFixed(0) + '%'); }
console.log('판단 평균', (sum / cnt).toFixed(1) + 'ms, 최대', slow.toFixed(0) + 'ms');
