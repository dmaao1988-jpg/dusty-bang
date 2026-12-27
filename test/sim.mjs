// AI끼리 대전: 멈춤·카드 분실·정보 유출이 없는지 확인. node test/sim.mjs [판수]
import assert from 'node:assert';
import { newGame, act, decide, view, CARDS } from '../public/engine.js';
const N = +process.argv[2] || 1000;
assert.equal(CARDS.length, 80);
for (let n = 4; n <= 7; n++) {
  const win = {}; let steps = 0, turns = 0, rejected = 0;
  for (let g = 0; g < N; g++) {
    const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true })));
    let k = 0;
    while (!S.winner) {
      assert(S.ask, '질문 없이 멈춤'); assert(++k < 5000, '끝나지 않음');
      const p = S.ask.p, V = view(S, p);
      V.P.forEach((x, i) => { if (i !== p) assert(x.hand.every((c) => c === null)); if (i !== p && x.alive && S.P[i].role !== 'sheriff') assert.equal(x.role, null); });
      if (Math.random() < 0.2) { // 엉터리 답은 상태를 바꾸면 안 된다
        const b = JSON.stringify(S); const bad = { type: 'card', card: 999, cards: [999], target: 99 };
        if (S.ask.kind !== 'miner') { assert.equal(act(S, p, bad), false); assert.equal(JSON.stringify(S), b); rejected++; }
        assert.equal(act(S, (p + 1) % n, { type: 'end' }), false);
      }
      // 30%는 무작위 플레이로 드문 상황까지 밟는다
      let a = decide(V);
      if (S.ask.kind === 'play' && Math.random() < 0.3) { const c = V.P[p].hand[Math.floor(Math.random() * V.P[p].hand.length)]; const t = Math.floor(Math.random() * n); act(S, p, { type: 'card', card: c, target: t, pick: 'hand' }) || assert(act(S, p, a), JSON.stringify([S.ask, a])); }
      else assert(act(S, p, a), JSON.stringify([S.ask, a]));
      const all = [...S.deck, ...S.discard, ...(S.store || []), ...((S.ask && S.ask.cards) || []), ...S.P.flatMap((x) => [...x.hand, ...x.table])];
      assert.equal(all.length, 80); assert.equal(new Set(all).size, 80);
      S.P.forEach((x) => assert(x.hp <= x.max));
    }
    win[S.winner] = (win[S.winner] || 0) + 1; steps += k;
  }
  // 순수 AI 승률
  const pure = {};
  for (let g = 0; g < N; g++) { const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true }))); while (!S.winner) assert(act(S, S.ask.p, decide(view(S, S.ask.p)))); pure[S.winner] = (pure[S.winner] || 0) + 1; }
  console.log(n + '인', '평균 결정', Math.round(steps / N), '승률', Object.entries(pure).map(([k, v]) => `${k} ${(v / N * 100).toFixed(0)}%`).join(', '), '| 거부 확인', rejected);
}
