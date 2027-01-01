// AI끼리 대전으로 규칙 점검: node test/sim.mjs [판수]
import assert from 'node:assert';
import { newGame, act, decide, view, points, CARDS, EDGES, NC, NE, NT, WIN, LAST, SLIP } from '../public/engine.js';
const N = +process.argv[2] || 300, sum = (a) => a.reduce((x, y) => x + y, 0), pick = (a) => a[Math.floor(Math.random() * a.length)];
console.log('땅', NT, '모서리', NC, '길', NE);
const junk = () => pick([{ type: 'path', e: 99 }, { type: 'house', c: -1 }, { type: 'bank', give: 1, want: 1 }, { type: 'offer', give: [1, 0, 0, 0, 0], want: [1, 0, 0, 0, 0] }, { type: 'offer', give: [0.5, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }, { type: 'use', k: 'crown' }, { type: 'use', k: '__proto__' }, { c: 0, e: 59 }, { t: 99 }, { g: [-1, 1, 0, 0, 0] }, { ans: 'counter', give: [9, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }, { i: 9 }]);
for (let n = 2; n <= 4; n++) for (const wild of [0.25, 0]) {
  const seat = Array(n).fill(0), why = {}; let rounds = 0, max = 0, deals = 0, asks = 0, acts = 0, stuck = 0, late = 0;
  for (let g = 0; g < N; g++) {
    const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true }))); let t = 0;
    while (!S.winner) {
      if (++t > 20000) { stuck++; break; }
      const p = S.ask.p, V = view(S, p), before = JSON.stringify(S);
      V.P.forEach((x, i) => { if (i !== p) assert(x.hand === null && x.cards === null); }); assert(typeof V.deck === 'number');
      if (S.ask.kind !== 'roll') { assert.equal(act(S, p, junk()), false); assert.equal(act(S, (p + 1) % n, decide(V)), false); assert.equal(JSON.stringify(S), before); }
      let a = decide(V);
      if (wild && S.ask.kind === 'play' && Math.random() < wild) { const r = pick([{ type: 'path', e: pick([...Array(NE).keys()]) }, { type: 'house', c: pick([...Array(NC).keys()]) }, { type: 'card' }, { type: 'bank', give: pick([0, 1, 2, 3, 4]), want: pick([0, 1, 2, 3, 4]) }, { type: 'soothe' }, { type: 'end' }]); if (act(S, p, r)) a = null; }
      if (a) { if (a.type === 'offer') asks++; if (S.ask.kind === 'pick' && a.i >= 0) deals++; assert(act(S, p, a), JSON.stringify([S.ask, a, S.P[p]])); } acts++;
      S.P.forEach((x) => assert(x.hand.every((v) => Number.isInteger(v) && v >= 0), JSON.stringify(x)));
      assert(S.deck.length + sum(S.P.map((x) => x.cards.length)) <= sum(Object.values(CARDS).map((c) => c.k)));
      for (const [i, h] of S.house.entries()) if (h) EDGES.forEach(([x, y]) => { if (x === i || y === i) assert(!S.house[x === i ? y : x], '집이 붙어 있음'); });
    }
    if (!S.winner) continue; const w = S.winner[0]; rounds += S.round; max = Math.max(max, S.round); seat[(w - S.first + n) % n]++; assert(points(S, w) >= WIN || S.round > LAST); if (S.round > LAST) late++; why[S.P[w].goals] = (why[S.P[w].goals] || 0) + 1;
  }
  console.log(`${n}인 ${wild ? '무작위 섞음' : '순수 AI'}`, '평균 바퀴', (rounds / N).toFixed(1), '최대', max, '선 순서별', seat.map((x) => (x / N * 100).toFixed(0) + '%').join(' '), '행동/판', (acts / N).toFixed(0), '흥정 제안/성사', (asks / N).toFixed(1), (deals / N).toFixed(1), '이긴 사람 소원 수', JSON.stringify(why), '점수 판정', late, '안 끝남', stuck);
}
// 난이도: 어려움 1명이 나머지를 상대로 이기는 비율
for (const k of ['easy', 'mid', 'hard']) { let w = 0, r = 0; for (let g = 0; g < N; g++) { const S = newGame([1, 2, 3].map(() => ({ name: 'x', ai: true }))); let t = 0; while (!S.winner && ++t < 20000) act(S, S.ask.p, decide(view(S, S.ask.p), S.ask.p === 0 ? 0 : SLIP[k])); if (S.winner?.[0] === 0) w++; r += S.round; } console.log('어려움 1명 대', k, '2명: 승률', (w / N * 100).toFixed(0) + '%', '바퀴', (r / N).toFixed(1)); }
