// 규칙 점검과 난이도 확인: node test/sim.mjs 경기수
import assert from 'node:assert/strict';
import { newGame, act, turn, grid, at, bad, shape, timeout, undo, OPEN3, FOUR, OPEN4, FIVE, THREE } from '../public/engine.js';
import { decide } from '../public/ai.js';
const G = +process.argv[2] || 20, xy = (r, c) => r * 15 + c;
const pos = (me, foe = []) => { const P = grid([]); me.forEach(([r, c]) => { P[at(xy(r, c))] = 1; }); foe.forEach(([r, c]) => { P[at(xy(r, c))] = 2; }); return P; };
const isBad = (me, x, foe) => bad(pos(me, foe), at(xy(...x)), 1), sh = (row, x, foe) => shape(pos(row.map((c) => [7, c]), (foe || []).map((c) => [7, c])), at(xy(7, x)), 1, 1);
// 한 줄 모양
for (const [a, x, f, w] of [[[5, 6], 7, [], OPEN3], [[5, 6], 8, [], OPEN3], [[5, 6], 9, [], THREE], [[5, 6, 7], 8, [], OPEN4], [[5, 6, 7], 8, [4], FOUR], [[5, 6, 8], 9, [], FOUR], [[4, 5, 6, 7], 8, [], FIVE], [[3, 4, 5, 6, 7], 8, [], 0], [[0, 1], 2, [], THREE], [[5, 6], 7, [4], THREE], [[5, 6], 7, [3, 9], THREE], [[5, 6, 7, 9, 10], 8, [], 0], [[3, 5, 6, 9], 7, [], OPEN4]]) assert.equal(sh(a, x, f), w, JSON.stringify([a, x, f]));
// 삼삼
assert(isBad([[7, 5], [7, 6], [5, 7], [6, 7]], [7, 7])); assert(isBad([[7, 6], [7, 8], [6, 6], [5, 5]], [7, 7])); assert(isBad([[7, 5], [7, 6], [9, 9], [10, 10]], [7, 7]));
assert(!isBad([[7, 5], [7, 6], [5, 7], [6, 7]], [7, 7], [[4, 7]])); // 한쪽 막힘
assert(!isBad([[7, 4], [7, 5], [7, 6], [5, 7], [6, 7]], [7, 7])); // 사삼
assert(!isBad([[7, 4], [7, 5], [7, 6], [4, 7], [5, 7], [6, 7]], [7, 7])); // 사사
assert(!isBad([[7, 3], [7, 4], [7, 5], [7, 6], [5, 7], [6, 7], [6, 6], [5, 5]], [7, 7])); // 오목이 되면 예외
// 경기 진행
{ const S = newGame([{ name: 'a' }, { name: 'b' }], 1); assert.equal(turn(S), 1); assert(!act(S, 0, { x: 3 }) && !act(S, 1, { undo: true })); assert(act(S, 1, { x: 112 }) && !act(S, 0, { x: 112 }) && !act(S, 0, { x: 225 }) && !act(S, 0, { x: 1.5 }) && !act(S, 0, null));
  assert(!act(S, 0, { undo: true })); assert(act(S, 1, { undo: true }) && S.ask.p === 0 && !act(S, 0, { x: 5 }) && act(S, 0, { ok: false }) && S.moves.length === 1 && S.left[1] === 3);
  act(S, 0, { x: 0 }); assert(act(S, 1, { undo: true }) && act(S, 0, { ok: true }) && S.moves.length === 0 && S.ask.p === 1 && S.left[1] === 2);
  act(S, 1, { x: 112 }); act(S, 0, { x: 0 }); act(S, 1, { x: 113 }); assert(act(S, 0, { undo: true }) && act(S, 1, { ok: true }) && S.moves.length === 1 && S.ask.p === 0); timeout(S); assert.deepEqual([S.winner, S.why, S.ask], [[1], 'time', null]); }
{ const S = newGame([{ name: 'a' }, { name: 'b' }], 0); [0, 30, 1, 31, 2, 32, 3, 33, 5, 40, 4].forEach((x, i) => assert(act(S, i % 2, { x }))); assert.equal(S.winner, null); // 6목은 승리 아님
  act(S, 1, { x: 34 }); assert.deepEqual(S.winner, [1]); assert.deepEqual(S.line, [30, 31, 32, 33, 34]); assert(undo(S, 0) && S.winner === null && S.ask.p === 0 && S.moves.length === 10); }
// 아무 데나 두는 판: 표 계산과 직접 세는 계산이 같은지
for (let g = 0; g < 200; g++) { const S = newGame([{ name: 'a' }, { name: 'b' }], 0); while (!S.winner) { const e = []; for (let x = 0; x < 225; x++) if (!S.moves.includes(x)) e.push(x); let x, n = 0; do x = e[Math.floor(Math.random() * e.length)]; while (!act(S, turn(S), { x }) && n++ < 999); if (n > 998) break;
  const P = grid(S.moves), c = P[at(x)]; let five = false; for (const d of [1, 25, 26, 24]) { let k = 1; for (const s of [-d, d]) for (let y = at(x) + s; P[y] === c; y += s) k++; if (k === 5) five = true; } assert.equal(five, S.why === 'five'); } }
console.log('규칙 통과');
let slow = 0;
function game(a, b, ms) { const S = newGame([{ name: 'a' }, { name: 'b' }], 0); const lv = [a, b]; while (!S.winner) { const p = turn(S), t = performance.now(), x = decide(S.moves, lv[p], ms); slow = Math.max(slow, performance.now() - t); if (x < 0) break; assert(act(S, p, { x }), JSON.stringify([S.moves, x, lv[p]])); } return S; }
for (const [a, b] of [['hard', 'easy'], ['hard', 'mid'], ['mid', 'easy'], ['hard', 'hard'], ['mid', 'mid']]) { let w = 0, d = 0, bw = 0, len = 0; for (let g = 0; g < G; g++) { const f = g % 2, S = game(f ? b : a, f ? a : b, 150); len += S.moves.length; if (!S.winner?.length) d++; else { if (S.winner[0] === f) w++; if (S.winner[0] === 0) bw++; } } console.log(`${a} 대 ${b}: ${Math.round(w / G * 100)}% 승, 비김 ${d}, 흑 승 ${bw}/${G}, 평균 ${Math.round(len / G)}수`); }
console.log('가장 오래 걸린 한 수', Math.round(slow) + 'ms');
