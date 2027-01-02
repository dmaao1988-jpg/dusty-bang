// 용과 봉황: 둘씩 편을 먹고 조합으로 겨루는 카드 게임. 상태는 전부 JSON이라 브라우저와 서버가 같은 파일을 쓴다
// 카드 번호: 0~51은 무늬*13 + (숫자-2), 52 까치, 53 나룻배, 54 봉황, 55 용
export const MAG = 52, BOAT = 53, PHX = 54, DRG = 55, GOALS = [500, 1000];
export const SUITS = ['매화', '대나무', '물결', '산'], SPECIAL = { 52: '까치', 53: '나룻배', 54: '봉황', 55: '용' };
export const rank = (c) => (c < 52 ? (c % 13) + 2 : c === MAG ? 1 : c === DRG ? 15 : 0), suit = (c) => (c < 52 ? Math.floor(c / 13) : -1);
export const face = (r) => ({ 1: '까치', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '용' }[r] || String(r));
export const worth = (cards) => cards.reduce((s, c) => s + (c === DRG ? 25 : c === PHX ? -25 : c < 52 ? { 5: 5, 10: 10, 13: 10 }[rank(c)] || 0 : 0), 0);
export const KIND = { one: '한 장', two: '페어', three: '트리플', full: '풀하우스', run: '스트레이트', pairs: '연속 페어', four: '폭탄', flush: '스트레이트 폭탄', boat: '나룻배' };
const rnd = (n) => Math.floor(Math.random() * n), range = (n) => Array.from({ length: n }, (_, i) => i);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const iga = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
const order = (a) => a.sort((x, y) => (x === PHX ? 14.5 : rank(x)) - (y === PHX ? 14.5 : rank(y)) || x - y);
const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };

/* ---------- 조합 ---------- */
export function combo(cards) { // 무슨 조합인가. {k 종류, r 세기, n 장수} 또는 null
  const n = cards.length, ph = cards.includes(PHX), R = cards.filter((c) => c !== PHX).map(rank).sort((a, b) => a - b); if (!n) return null;
  if (n === 1) return cards[0] === BOAT ? { k: 'boat', r: 0, n } : { k: 'one', r: ph ? 1.5 : R[0], n };
  if (cards.includes(BOAT) || cards.includes(DRG)) return null;
  const C = {}; R.forEach((r) => { C[r] = (C[r] || 0) + 1; }); const K = Object.keys(C).map(Number).sort((a, b) => a - b), lo = K[0], hi = K.at(-1), same = K.length === 1 && lo > 1;
  if (same && n === 2) return { k: 'two', r: lo, n };
  if (same && n === 3) return { k: 'three', r: lo, n };
  if (same && n === 4 && !ph) return { k: 'four', r: lo, n };
  if (n === 5 && K.length === 2 && lo > 1 && K.every((r) => C[r] < 4)) return { k: 'full', r: C[lo] === C[hi] || C[hi] === 3 ? hi : lo, n };
  if (n >= 5 && K.length === R.length) { const span = hi - lo + 1;
    if (!ph && span === n) return { k: lo > 1 && cards.every((c) => suit(c) === suit(cards[0])) ? 'flush' : 'run', r: hi, n };
    if (ph && span === n) return { k: 'run', r: hi, n };
    if (ph && span === n - 1 && (hi < 14 || lo > 2)) return { k: 'run', r: hi < 14 ? hi + 1 : 14, n }; }
  if (n >= 4 && n % 2 === 0 && lo > 1 && K.length === n / 2 && hi - lo + 1 === K.length && K.every((r) => C[r] < 3) && R.length + (ph ? 1 : 0) === n) return { k: 'pairs', r: hi, n };
  return null;
}
const boom = (c) => (c.k === 'four' ? c.r : c.k === 'flush' ? c.n * 100 + c.r : 0);
export const isBomb = (c) => !!c && boom(c) > 0;
export function beats(c, t) { // t가 없으면 새로 내는 차례
  if (!c) return false; if (!t) return true; if (boom(c)) return boom(c) > boom(t);
  if (c.k === 'one' && c.r === 1.5) return t.k === 'one' && t.r < 15;
  return c.k === t.k && c.n === t.n && c.r > t.r;
}
export function moves(h, t) { // 낼 수 있는 조합들 (같은 숫자끼리는 대표로 하나)
  const by = Array.from({ length: 15 }, () => []); h.forEach((c) => { if (c < 53) by[rank(c)].push(c); });
  const ph = h.includes(PHX), L = [], N = (r) => by[r].length, take = (r, n) => (N(r) >= n ? by[r].slice(0, n) : [...by[r], PHX]), can = (r, n) => r > 1 && N(r) && N(r) + (ph ? 1 : 0) >= n;
  h.forEach((c) => { if (c > 51 || by[rank(c)][0] === c) L.push([c]); });
  for (let r = 2; r < 15; r++) {
    if (can(r, 2)) L.push(take(r, 2)); if (can(r, 3)) L.push(take(r, 3)); if (N(r) === 4) L.push([...by[r]]);
    if (can(r, 3)) for (let q = 2; q < 15; q++) if (q !== r && can(q, 2) && (N(r) >= 3 || N(q) >= 2)) L.push([...take(r, 3), ...take(q, 2)]);
  }
  for (let a = 1; a < 11; a++) { let cs = [], gap = !ph; for (let r = a; r < 15; r++) { if (N(r)) cs = [...cs, by[r][0]]; else if (!gap && r > 1) { gap = true; cs = [...cs, PHX]; } else break; if (r - a >= 4) L.push(cs); } }
  for (let a = 2; a < 14; a++) { let cs = [], used = !ph; for (let r = a; r < 15; r++) { if (N(r) >= 2) cs = [...cs, ...by[r].slice(0, 2)]; else if (N(r) === 1 && !used) { used = true; cs = [...cs, by[r][0], PHX]; } else break; if (r > a) L.push(cs); } }
  for (let s = 0; s < 4; s++) for (let a = 2; a < 11; a++) { const cs = []; for (let r = a; r < 15; r++) { const c = s * 13 + r - 2; if (!h.includes(c)) break; cs.push(c); if (cs.length >= 5) L.push([...cs]); } }
  return L.filter((m) => beats(combo(m), t) && !(m[0] === BOAT && t));
}
const has = (m, r) => m.some((c) => c < 52 && rank(c) === r);
export function legal(S, h) { // 지금 차례에 낼 수 있는 조합. 까치의 소원을 들어줄 수 있으면 그것만
  const M = moves(h, S.top?.c); if (!S.wish) return M; const W = M.filter((m) => has(m, S.wish)); return W.length ? W : M;
}

/* ---------- 진행 ---------- */
export function newGame(seats, goal = 1000) { // 자리 0·2가 한편, 1·3이 한편
  const S = { P: seats.map((s) => ({ name: s.name, ai: !!s.ai, h: [], rest: [], won: [], call: 0, fresh: true })), goal, round: 0, score: [0, 0], hist: [], wait: null, swap: [], got: [], top: null, pile: [], pass: [], wish: 0, done: [], gone: [], ask: null, winner: null, log: [], fx: { n: 0 } };
  deal(S); return S;
}
function deal(S) {
  const d = shuffle(range(56)); S.round++; Object.assign(S, { swap: [null, null, null, null], got: [null, null, null, null], top: null, pile: [], pass: [], wish: 0, done: [], gone: [] });
  S.P.forEach((p, i) => { Object.assign(p, { h: order(d.slice(i * 14, i * 14 + 8)), rest: d.slice(i * 14 + 8, i * 14 + 14), won: [], call: 0, fresh: true }); });
  say(S, `${S.round}번째 판. 먼저 8장을 봐요.`); all(S, 'grand');
}
const all = (S, kind) => { const w = [0, 1, 2, 3].sort((a, b) => S.P[b].ai - S.P[a].ai); S.wait = { kind, left: w }; S.ask = { p: w[0], kind }; }; // 네 명이 함께 정한다
const turnTo = (S, p) => { for (let i = 0; i < 4; i++) { const q = (p + i) % 4; if (S.P[q].h.length) { S.ask = { p: q, kind: 'play' }; return; } } };
function next(S, p) { // 다음 사람. 낸 사람에게 돌아오면 그 사람이 판을 가져간다
  for (let i = 1; i <= 4; i++) { const q = (p + i) % 4; if (q === S.top.p) return sweep(S); if (S.P[q].h.length) { S.ask = { p: q, kind: 'play' }; return; } }
}
function sweep(S) {
  const w = S.top.p; if (S.top.cards[0] === DRG) { S.ask = { p: w, kind: 'dragon' }; return; }
  give(S, w, w);
}
function give(S, to, w) { S.P[to].won.push(...S.pile); fx(S, 'sweep', { p: to, w, pts: worth(S.pile) }); S.top = null; S.pile = []; S.pass = []; if (over(S)) finish(S); else turnTo(S, w); }
const over = (S) => S.done.length >= 3 || (S.done.length === 2 && (S.done[0] + S.done[1]) % 2 === 0);
function finish(S) {
  const g = [0, 0], calls = [], d = S.done, two = d.length === 2;
  if (two) g[d[0] % 2] = 200;
  else { const l = [0, 1, 2, 3].find((p) => !d.includes(p)); d.push(l); S.P.forEach((p, i) => { g[(i === l ? d[0] : i) % 2] += worth(p.won); }); g[1 - (l % 2)] += worth(S.P[l].h); }
  const cards = [...g]; S.P.forEach((p, i) => { if (p.call) { const v = (d[0] === i ? 100 : -100) * p.call; g[i % 2] += v; calls.push({ p: i, v }); } });
  S.score = S.score.map((x, i) => x + g[i]); S.hist.push({ g, cards, calls, two, done: [...d] }); S.top = null; S.pile = []; S.wish = 0;
  say(S, `${S.round}번째 판 끝! ${iga(S.P[d[0]].name)} 1등${two ? ', 같은 편이 1·2등이라 200점' : ''}`); fx(S, 'round', { p: d[0] });
  if (Math.max(...S.score) >= S.goal && S.score[0] !== S.score[1]) { const t = S.score[0] > S.score[1] ? 0 : 1; S.winner = [t, t + 2]; S.ask = null; } else S.ask = { p: Math.max(0, S.P.findIndex((p) => !p.ai)), kind: 'next' };
}

export function act(S, p, a) { // 잘못된 행동이면 상태를 바꾸지 않고 false
  const q = S.ask, me = S.P[p]; if (!q || !me || !a || typeof a !== 'object' || S.winner) return false;
  if (a.call === true) { // 승천 선언: 첫 카드를 내기 전이면 언제든
    if (me.call || !me.fresh || me.h.length !== 14 || !['swap', 'play'].includes(q.kind)) return false;
    me.call = 1; say(S, `${iga(me.name)} 승천을 선언했어요!`); fx(S, 'call', { p, n: 1 }); return true;
  }
  if (S.wait) {
    const w = S.wait, i = w.left.indexOf(p); if (i < 0) return false;
    if (w.kind === 'grand') { if (typeof a.yes !== 'boolean') return false; if (a.yes) { me.call = 2; say(S, `${iga(me.name)} 대승천을 선언했어요!`); fx(S, 'call', { p, n: 2 }); } }
    else { const g = a.g; if (!Array.isArray(g) || g.length !== 3 || new Set(g).size !== 3 || !g.every((c) => me.h.includes(c))) return false; S.swap[p] = [...g]; }
    w.left.splice(i, 1); if (w.left.length) { S.ask = { p: w.left[0], kind: w.kind }; return true; }
    if (w.kind === 'grand') { S.P.forEach((x) => { order(x.h.push(...x.rest) && x.h); x.rest = []; }); all(S, 'swap'); return true; }
    S.wait = null; S.P.forEach((x, k) => { x.h = x.h.filter((c) => !S.swap[k].includes(c)); S.got[k] = [S.swap[(k + 1) % 4][2], S.swap[(k + 2) % 4][1], S.swap[(k + 3) % 4][0]]; x.h.push(...S.got[k]); order(x.h); }); // got: [오른쪽, 짝, 왼쪽]에게서 받은 카드
    const f = S.P.findIndex((x) => x.h.includes(MAG)); say(S, `카드를 주고받았어요. 까치를 가진 ${iga(S.P[f].name)} 먼저 내요.`); S.ask = { p: f, kind: 'play' }; fx(S, 'swap', {}); return true;
  }
  if (q.kind === 'next') { if (q.p !== p) return false; deal(S); return true; }
  if (q.kind === 'dragon') { if (q.p !== p || !Number.isInteger(a.to) || a.to < 0 || a.to > 3 || (a.to - p) % 2 === 0) return false; say(S, `${iga(me.name)} 용으로 딴 카드를 ${S.P[a.to].name}에게 줬어요.`); give(S, a.to, p); return true; }
  if (a.pass === true) { if (q.p !== p || !S.top || (S.wish && moves(me.h, S.top.c).some((m) => has(m, S.wish)))) return false; S.pass.push(p); fx(S, 'pass', { p }); next(S, p); return true; }
  const cs = a.cards; if (!Array.isArray(cs) || !cs.length || cs.length > 14 || new Set(cs).size !== cs.length || !cs.every((c) => me.h.includes(c))) return false;
  const c = combo(cs); if (!c || !beats(c, S.top?.c) || (c.k === 'boat' && S.top)) return false;
  if (q.p !== p && !(isBomb(c) && S.top && S.top.p !== p)) return false; // 폭탄은 차례가 아니어도 낼 수 있다
  if (q.p === p && S.wish && !has(cs, S.wish) && moves(me.h, S.top?.c).some((m) => has(m, S.wish))) return false;
  const wish = cs.includes(MAG) && Number.isInteger(a.wish) && a.wish > 1 && a.wish < 15 ? a.wish : 0;
  if (c.k === 'one' && c.r === 1.5 && S.top) c.r = S.top.c.r + 0.5; // 봉황 한 장은 앞 카드보다 반 끗 높다
  me.h = me.h.filter((x) => !cs.includes(x)); me.fresh = false; S.gone.push(...cs);
  if (S.wish && has(cs, S.wish)) { say(S, `소원 ${face(S.wish)}이(가) 이루어졌어요.`); S.wish = 0; }
  if (wish) { S.wish = wish; }
  say(S, `${me.name}: ${c.n === 1 ? SPECIAL[cs[0]] || face(rank(cs[0])) : `${KIND[c.k]} ${c.k === 'run' || c.k === 'pairs' || c.k === 'flush' ? `${c.n}장 ` : ''}${face(c.r)}`}${wish ? `, 소원은 ${face(wish)}` : ''}`);
  if (!me.h.length) { S.done.push(p); say(S, `${iga(me.name)} ${S.done.length}등으로 나갔어요!`); }
  fx(S, isBomb(c) ? 'bomb' : 'play', { p, out: me.h.length ? 0 : S.done.length });
  if (c.k === 'boat') { S.P[p].won.push(BOAT); S.pass = []; fx(S, 'boat', { p }); if (over(S)) finish(S); else turnTo(S, (p + 2) % 4); return true; }
  S.top = { p, c, cards: order([...cs]) }; S.pile.push(...cs); S.pass = [];
  if (!over(S)) next(S, p); else if (S.done.length === 2) finish(S); else sweep(S);
  return true;
}
export function view(S, p) { // 남의 손패와 건넨 카드는 가린다
  const w = S.wait, { swap, got, pile, ...o } = S;
  return { ...o, me: p, ask: w?.left.includes(p) ? { p, kind: w.kind } : S.ask, swap: swap[p], got: got[p], pts: worth(pile), P: S.P.map((q, i) => ({ name: q.name, ai: q.ai, call: q.call, fresh: q.fresh, h: i === p ? q.h : null, cn: q.h.length, pts: worth(q.won) })) };
}

/* ---------- 컴퓨터 상대 ---------- */
export const SLIP = { easy: 3, mid: 1.3, hard: 0 };
// 손을 묶음으로 나눠, 이기지 못하는 묶음이 몇 개 남는지 어림한다. 작을수록 좋은 손
// W: 컴퓨터끼리 붙여 고른 값 (test/tune.mjs)
export const W = { lead0: 0.212, leadk: 0.434, max: 0.58, pts: 0.005, ours: 0.531, high: 0.864, first: 0.434, pass: 0.03, bomb: 0.844, late: 0.701, hot: 0.245, call: 2.082, g: -0.006, low: 0.894, sl: 0.05, a: 0.073, k: 0.23, q: 0.389, two: 0.844, ts: 0.045, full: 0.929, run: 1.542, mag: 0.55, drg: 0.095, phx: 0.064, h1: 0.972, h2: 0.862 };
const one = (r) => W.g + (r === 1 ? W.mag : r === 14 ? W.a : r === 13 ? W.k : r === 12 ? W.q : W.low - r * W.sl), two = (r) => W.g + Math.max(0, W.two - r * W.ts - (r > 12 ? 0.2 : 0)), three = (r) => W.g + 0.85 - r * 0.045, full = (r) => W.g + W.full - r * 0.045, run = (hi, n) => W.g + W.run - hi * 0.045 - (n - 5) * 0.09, pairs = (hi, n) => W.g + 0.75 - hi * 0.035 - n * 0.05;
let memo = new Map();
function part(C) {
  let i = 1; while (i < 15 && !C[i]) i++; if (i === 15) return 0;
  const key = C.join(''), m = memo.get(key); if (m !== undefined) return m;
  const go = (...d) => { for (const [r, n] of d) C[r] -= n; const v = part(C); for (const [r, n] of d) C[r] += n; return v; };
  let b = one(i) + go([i, 1]);
  if (i > 1) {
    if (C[i] > 1) { b = Math.min(b, two(i) + go([i, 2])); for (let j = i + 1; j < 15; j++) if (C[j] > 2) b = Math.min(b, full(j) + go([i, 2], [j, 3])); }
    if (C[i] > 2) { b = Math.min(b, three(i) + go([i, 3])); for (let j = i + 1; j < 15; j++) if (C[j] > 1) b = Math.min(b, full(i) + go([i, 3], [j, 2])); }
    if (C[i] > 3) b = Math.min(b, -0.55 + go([i, 4]));
    const d = []; for (let j = i; j < 15 && C[j] > 1; j++) { d.push([j, 2]); if (j > i) b = Math.min(b, pairs(j, d.length) + go(...d)); }
  }
  const d = []; for (let j = i; j < 15 && C[j]; j++) { d.push([j, 1]); if (d.length > 4) b = Math.min(b, run(j, d.length) + go(...d)); }
  memo.set(key, b); return b;
}
export function need(h) {
  const C = Array(15).fill(0); let x = 0, ph = false; for (const c of h) { if (c < 53) C[rank(c)]++; else if (c === BOAT) x += 0.45; else if (c === DRG) x -= W.drg; else ph = true; }
  if (!ph) return x + part(C); let b = part(C) - W.phx;
  for (let r = 2; r < 15; r++) if (C[r] < 3 && (C[r] || (C[r - 1] && C[r + 1]))) { C[r]++; b = Math.min(b, part(C) + 0.04); C[r]--; }
  return x + b;
}
function hold(V, c) { // 이 조합이 그대로 이길 만한 정도 0~1
  if (isBomb(c)) return 0.97; const seen = new Set([...V.gone, ...V.P[V.me].h]), left = (r) => [0, 1, 2, 3].filter((s) => !seen.has(s * 13 + r - 2)).length;
  let n = 0; if (c.k === 'one') { for (let r = Math.floor(c.r) + 1; r < 15; r++) n += left(r); n += (seen.has(DRG) || c.r >= 15 ? 0 : 1) + (seen.has(PHX) || c.r >= 15 ? 0 : 1); return Math.max(0.03, W.h1 ** n * 0.97); }
  const u = c.k === 'two' || c.k === 'pairs' ? 2 : c.k === 'run' ? 1 : 3; for (let r = c.r + 1; r < 15; r++) n += left(r) >= u ? 1 : 0;
  return Math.max(0.05, (c.k === 'two' ? W.h2 : c.k === 'pairs' ? 0.94 : 0.9) ** n * 0.96);
}
export function decide(V, slip = 0) {
  memo = new Map(); const me = V.me, h = V.P[me].h, q = V.ask, noise = () => slip * Math.random(), mate = (me + 2) % 4, foes = [(me + 1) % 4, (me + 3) % 4];
  if (q.kind === 'next') return {};
  if (q.kind === 'grand') { const A = h.filter((c) => rank(c) === 14).length, s = (h.includes(DRG) ? 1.25 : 0) + (h.includes(PHX) ? 1.25 : 0) + A * 0.8 + h.filter((c) => rank(c) === 13).length * 0.25; return { yes: !V.P[mate].call && s + (Math.random() - 0.5) * slip > 3.6 }; }
  if (q.kind === 'dragon') { const [a, b] = foes, l = (i) => V.P[i].cn - (V.P[i].call ? 9 : 0); return { to: l(a) >= l(b) ? a : b }; }
  if (q.kind === 'swap') {
    const k = [...h], out = [], base = need(h), pull = (f) => { let b = null; for (const c of k) { const v = f(c) + noise() * 0.3; if (!b || v < b[0]) b = [v, c]; } k.splice(k.indexOf(b[1]), 1); return b[1]; }, rest = (c) => need(k.filter((x) => x !== c));
    const call = V.P[mate].call, weak = base > 4.3 && !V.P[me].call, str = (c) => (c === PHX ? 18 : c === DRG ? 17 : c === BOAT ? 3 : rank(c));
    const m = pull((c) => rest(c) - str(c) * (call ? 0.3 : weak ? 0.17 : 0.09) + (c > 53 && !call ? (weak ? 0.5 : 9) : 0) + (c === MAG ? 1 : 0));
    const bad = (c) => rest(c) + str(c) * 0.09 + (c > 53 ? 9 : 0) + (c === MAG ? 0.4 : 0) + (worth([c]) ? 0.15 : 0);
    out[0] = pull(bad); out[2] = pull((c) => bad(c) + (rank(c) === rank(out[0]) ? 0.6 : 0)); out[1] = m; return { g: out };
  }
  const t = V.top, base = need(h), M = legal(V, h), low = Math.min(...foes.map((i) => V.P[i].cn || 99)), hot = foes.some((i) => V.P[i].call && V.P[i].cn), ours = t && t.p === mate, called = V.P[mate].call && V.P[mate].cn && V.done.length === 0;
  if (V.P[me].fresh && h.length === 14 && !V.P[me].call && !V.P[mate].call && !foes.some((i) => V.P[i].cn < 6) && base + (Math.random() - 0.5) * slip < W.call) return { call: true };
  let best = null; const put = (v, a) => { const s = v + noise(); if (!best || s > best[0]) best = [s, a]; };
  const urge = (low <= 3 ? W.late : 0) + (hot ? W.hot : 0), lead = Math.max(W.lead0, Math.min(W.max, base * W.leadk)) + urge;
  for (const m of M) {
    const c = combo(m), r = h.filter((x) => !m.includes(x)); if (!r.length) { put(c.k === 'one' && ours && called ? 1 : 30, { cards: m }); continue; }
    const w = hold(V, c), bomb = isBomb(c); let v = -need(r);
    if (c.k === 'boat') { put(v + (called ? 1.6 : V.P[mate].cn ? 0.1 + (base > 4 ? 0.4 : 0) : -0.6), { cards: m }); continue; }
    if (t) { v += w * (lead + (V.pts + worth(m)) * W.pts); if (ours) v -= W.ours + (called ? 1.3 : 0) + (t.c.r > 10 || t.c.k !== 'one' ? W.high : 0) + (bomb ? 3 : 0); if (bomb && !(hot || low <= 4 || V.pts >= 20 || base < 1.6)) v -= W.bomb; }
    else { v += w * lead * W.first - (bomb ? 0.5 : 0); if (c.k === 'one' && low === 1) v -= (1 - w) * 0.9; if (c.k === 'two' && low === 2) v -= (1 - w) * 0.5; if (c.k === 'one' && V.P[mate].cn === 1 && c.r < 8) v += 0.9; if (called) v += c.k === 'one' ? 0.3 - c.r * 0.03 : 0; }
    put(v, { cards: m });
  }
  if (t && !(V.wish && M.some((m) => has(m, V.wish)))) put(-base - W.pass, { pass: true });
  const a = best[1]; if (a.cards?.includes(MAG)) { const x = V.swap ? rank(V.swap[0]) : 0; a.wish = x > 1 && x < 15 && !h.some((c) => c < 52 && rank(c) === x) ? x : 14; }
  return a;
}
