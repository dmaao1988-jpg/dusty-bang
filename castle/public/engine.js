// 께르께성: 타일을 이어 길·성·수도원·들판을 차지하는 게임. 상태는 전부 JSON이라 브라우저와 서버가 같은 파일을 쓴다
import { TILES } from './tiles.js';
export { TILES };
export const MEN = 7, DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 북동남서
export const KIND = { city: '성', road: '길', abbey: '수도원', field: '들판' }, ROLE = { city: '기병', road: '도둑', abbey: '수도사', field: '농부' };
// 타일마다 차지할 수 있는 구역. p: 이어지는 자리 (성·길은 모서리 0~3, 들판은 반쪽 모서리 0~7)
export const SEGS = TILES.map((t) => [
  ...t.city.map((g, i) => ({ k: 'city', p: [...g].map(Number), flag: t.flag && !i ? 1 : 0 })),
  ...t.road.map((g) => ({ k: 'road', p: [...g].map(Number) })),
  ...(t.mon ? [{ k: 'abbey', p: [] }] : []),
  ...t.field.map((p, i) => ({ k: 'field', p, near: t.near[i] })),
]);
const range = (n) => Array.from({ length: n }, (_, i) => i), rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const iga = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
const river = (i) => !!TILES[i].river, end = (i) => TILES[i].end;
export const side = (t, q, d) => TILES[t].e[(d - q + 4) % 4]; // q번 오른쪽으로 돌린 타일의 d쪽 모서리
const key = (x, y) => x + ',' + y;
const grid = (S) => { const G = {}; S.tiles.forEach((t, i) => { G[key(t.x, t.y)] = i; }); return G; };

export function newGame(seats) { // seats: [{name, ai}]
  const ids = range(TILES.length).flatMap((i) => Array(TILES[i].n).fill(i)), R = ids.filter(river);
  const S = {
    P: seats.map((s) => ({ name: s.name, ai: !!s.ai, men: MEN, pts: 0, by: { city: 0, road: 0, abbey: 0, field: 0 } })),
    bag: [...shuffle(ids.filter((i) => !river(i))), R.find((i) => end(i) === 'lake'), ...shuffle(R.filter((i) => !end(i)))], // 뒤에서부터 뽑는다
    tiles: [{ t: R.find((i) => end(i) === 'spring'), q: 0, x: 0, y: 0 }], men: [], turn: rnd(seats.length), bend: 0, cur: null, ask: null, winner: null, log: [], fx: { n: 0 },
  };
  say(S, `${iga(S.P[S.turn].name)} 먼저 시작해요. 강부터 이어요.`);
  deal(S); return S;
}
const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };

// 강이 꺾이는 방향. 1 오른쪽, -1 왼쪽, 0 직진
function bend(S, t, q, from) { // from: 이 타일에서 강이 들어온 쪽
  const out = range(4).find((d) => d !== from && side(t, q, d) === 'w'); if (out === undefined) return 0;
  return { 1: -1, 2: 0, 3: 1 }[(out - from + 4) % 4];
}
export function spots(S, t = S.cur) { // 놓을 수 있는 곳 [{x, y, q}]
  const G = grid(S), seen = new Set(), L = [], wet = river(t);
  for (const b of S.tiles) for (const [dx, dy] of DIR) {
    const x = b.x + dx, y = b.y + dy, k = key(x, y); if (seen.has(k) || G[k] !== undefined) continue; seen.add(k);
    for (let q = 0; q < 4; q++) {
      if (q && range(4).every((d) => side(t, q, d) === side(t, 0, d)) && TILES[t].e[0] === TILES[t].e[1]) break; // 돌려도 같은 타일
      let ok = true, flow = null;
      for (let d = 0; d < 4 && ok; d++) { const o = S.tiles[G[key(x + DIR[d][0], y + DIR[d][1])]]; if (!o) continue; const a = side(o.t, o.q, (d + 2) % 4); if (a !== side(t, q, d)) ok = false; else if (a === 'w') flow = d; }
      if (!ok || (wet && flow === null)) continue;
      if (wet && S.bend && bend(S, t, q, flow) === S.bend) continue; // 강이 같은 쪽으로 두 번 연달아 꺾이면 막힌다
      L.push({ x, y, q });
    }
  }
  return L;
}

// 타일 i의 구역 s가 속한 덩어리 전체
export function area(S, i, s, G = grid(S)) {
  const k = SEGS[S.tiles[i].t][s].k, seen = new Set([i * 16 + s]), todo = [[i, s]], tiles = new Set(); let open = 0, flags = 0;
  while (todo.length) {
    const [a, b] = todo.pop(), T = S.tiles[a], g = SEGS[T.t][b]; tiles.add(a); flags += g.flag || 0;
    for (const p of g.p) {
      const half = k === 'field', w = half ? (p + 2 * T.q) % 8 : (p + T.q) % 4, d = half ? w >> 1 : w, j = G[key(T.x + DIR[d][0], T.y + DIR[d][1])];
      if (j === undefined) { open++; continue; }
      const o = S.tiles[j], back = half ? (((d + 2) % 4) * 2 + 1 - (w & 1) - 2 * o.q + 8) % 8 : (d + 2 - o.q + 4) % 4, c = SEGS[o.t].findIndex((z) => z.k === k && z.p.includes(back)), id = j * 16 + c;
      if (c >= 0 && !seen.has(id)) { seen.add(id); todo.push([j, c]); }
    }
  }
  if (k === 'abbey') { const T = S.tiles[i]; for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) if (G[key(T.x + dx, T.y + dy)] === undefined) open++; }
  return { k, segs: seen, tiles, open, flags, men: S.men.filter((m) => seen.has(m.i * 16 + m.s)) };
}
export const owners = (S, men) => { const c = S.P.map(() => 0); men.forEach((m) => { c[m.p]++; }); const top = Math.max(...c); return top ? c.flatMap((x, p) => (x === top ? [p] : [])) : []; };
export function worth(a, done) { // 지금 계산하면 몇 점인가 (들판 제외)
  if (a.k === 'city') return (a.tiles.size + a.flags) * (done ? 2 : 1);
  return a.k === 'road' ? a.tiles.size : 9 - a.open;
}
export function cities(S, f, G = grid(S)) { // 들판에 닿은 성 [{open}], 같은 성은 한 번만
  const seen = new Set(), L = [];
  for (const id of f.segs) { const i = id >> 4; for (const c of SEGS[S.tiles[i].t][id & 15].near) if (!seen.has(i * 16 + c)) { const a = area(S, i, c, G); a.segs.forEach((z) => seen.add(z)); L.push(a); } }
  return L;
}
export const free = (S, i) => { const G = grid(S); return S.P[S.turn].men ? SEGS[S.tiles[i].t].flatMap((_, s) => (area(S, i, s, G).men.length ? [] : [s])) : []; };

function pay(S, a, n, k) { const w = owners(S, a.men); for (const p of w) { S.P[p].pts += n; S.P[p].by[k] += n; } return w; }
function deal(S) { // 다음 타일을 뽑는다. 놓을 곳이 없는 타일은 버리고 다시 뽑는다
  while (S.bag.length) {
    S.cur = S.bag.pop();
    if (spots(S).length) { S.ask = { p: S.turn, kind: 'place' }; return; }
    say(S, '놓을 곳이 없는 타일 1장을 버렸어요.');
  }
  S.cur = null; finish(S);
}
function finish(S) { // 남은 말로 마지막 계산
  const G = grid(S), seen = new Set(), sum = S.P.map(() => 0);
  for (const m of S.men) {
    if (seen.has(m)) continue; const a = area(S, m.i, m.s, G); a.men.forEach((x) => seen.add(x));
    const n = a.k === 'field' ? 3 * cities(S, a, G).filter((c) => !c.open).length : worth(a, false);
    pay(S, a, n, a.k).forEach((p) => { sum[p] += n; });
  }
  const top = Math.max(...S.P.map((p) => p.pts)); S.winner = S.P.flatMap((p, i) => (p.pts === top ? [i] : [])); S.ask = null;
  say(S, `타일을 다 썼어요. 마지막 계산: ${S.P.map((p, i) => `${p.name} +${sum[i]}`).join(', ')}`); fx(S, 'end', { sum });
}
function score(S) { // 방금 놓은 타일로 완성된 곳을 계산하고 말을 돌려준다
  const G = grid(S), i = S.tiles.length - 1, T = S.tiles[i], seen = new Set(), done = [];
  const check = (j, s) => { if (seen.has(j * 16 + s)) return; const a = area(S, j, s, G); a.segs.forEach((z) => seen.add(z)); if (!a.open) done.push([a, j, s]); };
  SEGS[T.t].forEach((g, s) => { if (g.k !== 'field') check(i, s); });
  for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const j = G[key(T.x + dx, T.y + dy)]; if (j !== undefined) SEGS[S.tiles[j].t].forEach((g, s) => { if (g.k === 'abbey') check(j, s); }); }
  const got = [];
  for (const [a, j, s] of done) {
    if (!a.men.length) continue;
    const n = worth(a, true), w = pay(S, a, n, a.k); got.push({ i: a.men[0].i, s: a.men[0].s, n, w, k: a.k });
    a.men.forEach((m) => { S.P[m.p].men++; }); S.men = S.men.filter((m) => !a.men.includes(m));
    say(S, `${KIND[a.k]} 완성! ${w.map((p) => S.P[p].name).join(', ')} +${n}점`);
  }
  return got;
}

export function act(S, p, a) { // 잘못된 행동이면 상태를 바꾸지 않고 false
  const q = S.ask; if (!q || q.p !== p || !a || typeof a !== 'object' || S.winner) return false;
  const me = S.P[p];
  if (q.kind === 'place') {
    const z = spots(S).find((m) => m.x === a.x && m.y === a.y && m.q === a.q); if (!z) return false;
    S.tiles.push({ t: S.cur, ...z, by: p }); S.ask = { p, kind: 'man', spots: free(S, S.tiles.length - 1) }; fx(S, 'tile', { p });
    if (!S.ask.spots.length) return act(S, p, { s: null });
    return true;
  }
  if (a.back === true) { S.tiles.pop(); S.ask = { p, kind: 'place' }; fx(S, 'back', { p }); return true; } // 말을 놓기 전에는 타일을 다시 놓을 수 있다
  if (a.s !== null && !q.spots.includes(a.s)) return false;
  const i = S.tiles.length - 1, T = S.tiles[i];
  if (river(T.t)) { const G = grid(S), from = range(4).find((d) => side(T.t, T.q, d) === 'w' && G[key(T.x + DIR[d][0], T.y + DIR[d][1])] !== undefined), b = bend(S, T.t, T.q, from); if (b) S.bend = b; }
  if (a.s !== null) { S.men.push({ p, i, s: a.s }); me.men--; say(S, `${iga(me.name)} ${ROLE[SEGS[T.t][a.s].k]}을 놓았어요.`.replace(/(수도사|농부)을/, '$1를')); }
  const got = score(S); fx(S, 'done', { p, got, man: a.s !== null });
  S.turn = (S.turn + 1) % S.P.length; deal(S); return true;
}
export const view = (S, p) => { const { bag, ...o } = S; return { ...o, me: p, left: bag.length + (S.cur === null ? 0 : 1) }; };

/* ---------- 컴퓨터 상대 ---------- */
export const SLIP = { easy: 14, mid: 5, hard: 0 };
const fee = [99, 4.2, 2.6, 1.9, 1.5, 1.2, 1, 0.9]; // 남은 말이 적을수록 아낀다
function guess(S, a, G, left) { // 이 구역이 끝에 줄 점수의 어림
  if (a.k === 'field') { const C = cities(S, a, G); return C.filter((c) => !c.open).length * 3 + C.filter((c) => c.open).reduce((n, c) => n + 3 * Math.min(0.75, left / 60) * 0.8 ** c.open, 0) + Math.min(1, left / 70) * a.open * 0.12; }
  if (a.k === 'abbey') return worth(a) + a.open * Math.min(0.85, left / 30);
  const now = worth(a, false); if (!a.open) return worth(a, true);
  const pr = Math.min(1, left / (a.open * 9)) * (a.k === 'city' ? 0.8 : 0.9) ** a.open;
  return now * (1 - pr) + (a.k === 'city' ? worth(a, true) + 2 * a.open : now + a.open) * pr;
}
function total(S, me, left) { // 말이 놓인 모든 구역: 내 몫 - 남의 몫
  const G = grid(S), seen = new Set(); let v = 0;
  for (const m of S.men) {
    if (seen.has(m)) continue; const a = area(S, m.i, m.s, G); a.men.forEach((x) => seen.add(x));
    const g = guess(S, a, G, left), w = owners(S, a.men), back = a.k !== 'field' && !a.open;
    if (w.includes(me)) v += g; const foes = w.filter((p) => p !== me).length; v -= (foes * g * 0.9) / Math.max(1, S.P.length - 1);
    if (back) v += a.men.filter((x) => x.p === me).length * fee[Math.min(7, S.P[me].men + 1)] * Math.min(1, left / 25);
  }
  return v;
}
function manned(S, me, left) { // 방금 놓은 타일에 말을 놓는 가장 좋은 방법 [가치, 구역]
  const i = S.tiles.length - 1, G = grid(S), cost = fee[S.P[me].men] * Math.min(1, left / 25); let best = [0, null];
  if (!S.P[me].men) return best;
  SEGS[S.tiles[i].t].forEach((g, s) => {
    const a = area(S, i, s, G); if (a.men.length) return;
    let v = guess(S, a, G, left); if (g.k === 'field') v -= Math.min(5, left / 9); // 농부는 끝까지 못 돌아온다
    v -= !a.open && g.k !== 'field' ? 0 : cost; if (v > best[0]) best = [v, s];
  });
  return best;
}
export function decide(V, slip = 0) {
  const me = V.me, S = { ...V, tiles: [...V.tiles] }, left = V.left;
  if (V.ask.kind === 'man') { const b = manned(S, me, left); return { s: b[1] !== null && b[0] + slip * (Math.random() - 0.5) > 0 ? b[1] : null }; }
  let best = null;
  for (const z of spots(V)) { S.tiles.push({ t: V.cur, ...z }); const v = total(S, me, left) + manned(S, me, left)[0] + slip * Math.random() + Math.random() * 0.01; S.tiles.pop(); if (!best || v > best[0]) best = [v, z]; }
  return best[1];
}
