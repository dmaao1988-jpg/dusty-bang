// AI끼리 대전으로 규칙 점검: node test/sim.mjs [판수]
import assert from 'node:assert';
import { newGame, act, decide, view, CARDS, NOBLES } from '../public/engine.js';
const N = +process.argv[2] || 500, sum = (a) => a.reduce((x, y) => x + y, 0);
assert.deepEqual([0, 1, 2].map((l) => CARDS.filter((c) => c.lv === l).length), [40, 30, 20]); assert.equal(NOBLES.length, 10);
for (let n = 2; n <= 4; n++) for (const wild of [0.3, 0]) {
  const seat = Array(n).fill(0); let rounds = 0, pts = 0, max = 0, ties = 0, pass = 0, res = 0, nob = 0;
  for (let g = 0; g < N; g++) {
    const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true }))), k = [0, 0, 4, 5, 7][n]; let t = 0;
    while (!S.winner) {
      assert(++t < 3000, '끝나지 않음'); const p = S.ask.p, V = view(S, p);
      V.P.forEach((x, i) => x.res.forEach((r) => assert(i === p || !r.hid || r.c === null))); assert(V.decks.every((d) => typeof d === 'number'));
      const b = JSON.stringify(S); for (const bad of S.ask.kind !== 'play' ? [{ g: [9] }, { g: [] }, { noble: 99 }] : [{ type: 'buy', card: 999 }, { type: 'take', g: [0, 0, 1] }, { type: 'take', g: [5] }, { g: [9] }, { type: 'res', lv: 7 }, { noble: 99 }, { type: 'res', card: null }]) assert.equal(act(S, p, bad), false);
      assert.equal(act(S, (p + 1) % n, decide(V)), false); assert.equal(JSON.stringify(S), b);
      let a = decide(V);
      if (S.ask.kind === 'play' && Math.random() < wild) { const r = Math.random(); const c = S.row.flat()[Math.floor(Math.random() * 12)]; const alt = r < 0.3 ? { type: 'res', card: c } : r < 0.5 ? { type: 'res', lv: Math.floor(Math.random() * 3) } : r < 0.7 ? { type: 'buy', card: c } : { type: 'take', g: [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 3) }; if (act(S, p, alt)) a = null; }
      if (a) { if (a.type === 'pass') pass++; if (a.type === 'res') res++; assert(act(S, p, a), JSON.stringify([S.ask, a, S.bank, S.P[p]])); }
      for (let c = 0; c < 6; c++) assert.equal(S.bank[c] + sum(S.P.map((x) => x.tok[c])), c === 5 ? 5 : k);
      const all = [...S.decks.flat(), ...S.row.flat().filter((c) => c !== null), ...S.P.flatMap((x) => [...x.cards, ...x.res.map((r) => r.c)])]; assert.equal(new Set(all).size, 90); assert.equal(all.length, 90);
      S.P.forEach((x) => { assert(x.tok.every((v) => v >= 0)); assert(x.res.length <= 3); assert.equal(x.pts, sum(x.cards.map((c) => CARDS[c].pt)) + 3 * x.nob.length); if (S.ask?.kind !== 'drop' || S.P[S.ask.p] !== x) assert(sum(x.tok) <= 10); });
    }
    rounds += S.round; max = Math.max(max, S.round); if (S.winner.length > 1) ties++; S.winner.forEach((w) => { seat[(w - S.first + n) % n]++; pts += S.P[w].pts; }); nob += sum(S.P.map((x) => x.nob.length));
  }
  console.log(`${n}인 ${wild ? '무작위 섞음' : '순수 AI'}`, '평균 라운드', (rounds / N).toFixed(1), '최대', max, '이긴 점수', (pts / N).toFixed(1), '선 순서별 승률', seat.map((x) => (x / N * 100).toFixed(0) + '%').join(' '), '무승부', ties, '넘김', pass, '예약/판', (res / N).toFixed(1), '귀족/판', (nob / N).toFixed(1));
}
