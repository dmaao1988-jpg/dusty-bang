// 오목 규칙. 15×15, 흑 먼저. 정확히 5개를 이으면 승리, 삼삼은 흑백 모두 금지(5개가 완성되면 예외)
// 놓은 자리(0~224)만 순서대로 저장한다. 짝수 번째가 흑(1), 홀수 번째가 백(2)
export const N = 15, UNDO = 3, DIR = [1, 25, 26, 24];
export const at = (x) => (Math.floor(x / N) + 5) * 25 + (x % N) + 5; // 가장자리를 5칸 두른 25×25 판에서의 위치
export const grid = (moves) => { const P = new Uint8Array(625).fill(3); for (let x = 0; x < N * N; x++) P[at(x)] = 0; moves.forEach((x, i) => { P[at(x)] = (i % 2) + 1; }); return P; };

// 한 줄에서 가운데에 놓았을 때의 모양. 앞뒤 5칸씩만 보면 되므로 표로 기억해 둔다
export const TWO = 1, OPEN2 = 2, THREE = 3, OPEN3 = 4, FOUR = 5, OPEN4 = 6, FIVE = 7;
const T = new Uint8Array(3 ** 10).fill(255), POW = [1, 3, 9, 27, 81, 243, 729, 2187, 6561, 19683];
const run = (w) => { let a = 5, b = 5; while (a > 0 && w[a - 1] === 1) a--; while (b < 10 && w[b + 1] === 1) b++; return [a, b]; };
function look(w) {
  let k = 0; for (let i = 0; i < 11; i++) if (i !== 5) k += w[i] * POW[i < 5 ? i : i - 1];
  if (T[k] < 255) return T[k];
  const [a, b] = run(w), len = b - a + 1; let r = 0;
  if (len === 5) r = FIVE;
  else if (len < 5) {
    let best = 0, fives = 0;
    for (let i = 1; i < 10; i++) if (!w[i]) { w[i] = 1; const s = look(w), [p, q] = run(w); if (s === FIVE) fives++; else best = Math.max(best, s === OPEN4 && q - p !== 3 ? FOUR : s); w[i] = 0; }
    r = fives > 1 ? OPEN4 : fives ? FOUR : best === OPEN4 ? OPEN3 : best === FOUR ? THREE : best === OPEN3 ? OPEN2 : best === THREE ? TWO : 0;
  }
  return (T[k] = r);
}
const buf = new Uint8Array(11);
export function shape(P, y, d, c) {
  let k = 0;
  for (let i = -5; i < 6; i++) if (i) { const v = P[y + i * d]; if (v) k += (v === c ? 1 : 2) * POW[i < 0 ? i + 5 : i + 4]; }
  if (T[k] < 255) return T[k];
  for (let i = -5; i < 6; i++) { const v = i ? P[y + i * d] : c; buf[i + 5] = v === c ? 1 : v ? 2 : 0; }
  return look(buf);
}
// 삼삼인가: 막지 않으면 양쪽이 열린 4가 되는 3이 두 줄 이상. 그 4를 만드는 자리가 다시 삼삼이면 3으로 치지 않는다
export function bad(P, y, c) {
  const open = []; for (const d of DIR) { const s = shape(P, y, d, c); if (s === FIVE) return false; if (s === OPEN3) open.push(d); }
  if (open.length < 2) return false;
  P[y] = c;
  const real = open.filter((d) => {
    for (const g of [-1, 1]) for (let i = 1; i < 5; i++) {
      const e = y + g * i * d; if (P[e] === c) continue; if (P[e]) break;
      P[e] = c; let a = y, b = y; while (P[a - d] === c) a -= d; while (P[b + d] === c) b += d; P[e] = 0;
      if ((b - a) / d === 3 && !P[a - d] && !P[b + d] && P[a - 2 * d] !== c && P[b + 2 * d] !== c && !bad(P, e, c)) return true;
      if (i > 3) break;
    }
    return false;
  });
  P[y] = 0;
  return real.length > 1;
}
const line = (P, x, c) => { for (const d of DIR) { let a = at(x), b = a; while (P[a - d] === c) a -= d; while (P[b + d] === c) b += d; if ((b - a) / d === 4) return [0, 1, 2, 3, 4].map((i) => { const y = a + i * d; return (Math.floor(y / 25) - 5) * N + (y % 25) - 5; }); } return null; };

export const newGame = (seats, black) => ({ P: seats.map(({ name, ai }) => ({ name, ai: !!ai })), black, moves: [], ask: { p: black, kind: 'move' }, winner: null, why: '', line: null, left: [UNDO, UNDO], undo: null });
export const turn = (S) => (S.moves.length % 2 ? 1 - S.black : S.black);
export const color = (S, p) => (p === S.black ? 1 : 2);
const end = (S, winner, why) => { S.winner = winner; S.why = why; S.ask = null; return true; };
// 되돌릴 수: 상대가 벌써 두었으면 상대 수까지 두 개
export const back = (S, p) => (S.moves.length > (p === S.black ? 0 : 1) ? (turn(S) === p ? 2 : 1) : 0);
export const undo = (S, p) => { const n = back(S, p); if (!n) return false; S.moves.splice(-n); Object.assign(S, { ask: { p, kind: 'move' }, winner: null, why: '', line: null }); return true; };
export const timeout = (S) => (S.ask.kind === 'undo' ? act(S, S.ask.p, { ok: false }) : end(S, [1 - S.ask.p], 'time'));
export function act(S, p, a) {
  const q = S.ask; if (!q || !a || typeof a !== 'object') return false;
  if (a.undo === true) { if (q.kind !== 'move' || !S.left[p] || !back(S, p)) return false; S.ask = { p: 1 - p, kind: 'undo' }; S.undo = null; return true; }
  if (q.p !== p) return false;
  if (q.kind === 'undo') { if (typeof a.ok !== 'boolean') return false; S.undo = { p: 1 - p, ok: a.ok, n: S.moves.length }; if (a.ok) { S.left[1 - p]--; return undo(S, 1 - p); } S.ask = { p: turn(S), kind: 'move' }; return true; }
  const x = a.x; if (!Number.isInteger(x) || x < 0 || x >= N * N) return false;
  const P = grid(S.moves), c = color(S, p); if (P[at(x)] || bad(P, at(x), c)) return false;
  S.moves.push(x); S.undo = null; P[at(x)] = c; S.line = line(P, x, c);
  if (S.line) return end(S, [p], 'five');
  if (S.moves.length === N * N) return end(S, [], 'full');
  S.ask = { p: 1 - p, kind: 'move' }; return true;
}
