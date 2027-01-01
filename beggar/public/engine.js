// 왕과 거지: 같은 숫자를 모아 내며 먼저 손을 비우는 계급 게임. 상태는 전부 JSON이라 브라우저와 서버가 같은 파일을 쓴다
export const NAMES = ['', '왕', '대신', '공작부인', '장군', '점성술사', '상인', '대장장이', '악사', '제빵사', '어부', '농부', '거지', '광대'];
export const JK = 13, ROUNDS = [3, 5, 7]; // 광대는 13번 자리에 센다
const rnd = (n) => Math.floor(Math.random() * n), range = (n) => Array.from({ length: n }, (_, i) => i);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const iga = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
export const count = (h) => h.reduce((a, b) => a + b, 0);
export const title = (i, n) => (i === 0 ? '왕' : i === 1 ? '귀족' : i === n - 1 ? '거지' : i === n - 2 ? '농노' : '시민'); // 이번 판의 신분
const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };

export function newGame(seats, rounds = 3) { // seats: [{name, ai}]
  const S = { P: seats.map((s) => ({ name: s.name, ai: !!s.ai, h: [], pts: 0 })), rounds, round: 0, order: [], done: [], top: null, pass: [], gone: [], tax: [], ask: null, winner: null, log: [], fx: { n: 0 } };
  const f = rnd(seats.length); S.order = range(seats.length).map((i) => (f + i) % seats.length);
  deal(S); return S;
}
function deal(S) {
  S.round++; Object.assign(S, { done: [], top: null, pass: [], tax: [], gone: Array(14).fill(0) });
  S.P.forEach((p) => { p.h = Array(14).fill(0); });
  shuffle([...range(12).flatMap((i) => Array(i + 1).fill(i + 1)), JK, JK]).forEach((c, i) => { S.P[S.order[i % S.order.length]].h[c]++; });
  if (S.round === 1) { say(S, `첫 판은 신분이 없어요. ${iga(S.P[S.order[0]].name)} 먼저 내요.`); return start(S); }
  say(S, `${S.round}번째 판. ${iga(S.P[S.order[0]].name)} 왕, ${iga(S.P[S.order.at(-1)].name)} 거지예요.`);
  const j = S.P.findIndex((p) => p.h[JK] === 2);
  if (j >= 0) S.ask = { p: j, kind: 'revolt' }; else collect(S);
}
const start = (S) => { S.ask = { p: S.order[0], kind: 'play' }; };
function collect(S) { // 거지는 왕에게 2장, 농노는 귀족에게 1장. 가장 좋은 카드가 저절로 나간다 (광대는 빼고)
  const o = S.order, n = o.length;
  for (const [from, to, k] of [[o[n - 1], o[0], 2], [o[n - 2], o[1], 1]]) {
    const cards = []; for (let r = 1; r < JK && cards.length < k; r++) while (S.P[from].h[r] && cards.length < k) { S.P[from].h[r]--; cards.push(r); }
    cards.forEach((r) => { S.P[to].h[r]++; }); S.tax.push({ from, to, cards, back: null });
  }
  say(S, `세금: ${iga(S.P[o[n - 1]].name)} 왕에게 2장, ${iga(S.P[o[n - 2]].name)} 귀족에게 1장을 바쳤어요.`); fx(S, 'tax', {});
  S.ask = { p: o[0], kind: 'give', n: S.tax[0].cards.length };
}
const active = (S) => S.order.filter((p) => count(S.P[p].h));
const after = (S, p) => { const o = S.order, i = o.indexOf(p); for (let k = 1; k <= o.length; k++) { const q = o[(i + k) % o.length]; if (count(S.P[q].h)) return q; } };
export function options(h, top) { // 낼 수 있는 숫자들
  if (!top) return range(13).map((i) => i + 1).filter((r) => h[r]);
  return range(12).map((i) => i + 1).filter((r) => r < top.r && h[r] && h[r] + h[JK] >= top.c);
}
function move(S, p) { // 다음 차례. 낸 사람 말고 모두 넘기면 그 사람이 새로 낸다
  const t = S.top, rest = active(S).filter((q) => q !== t.p);
  if (t.r === 1 || rest.every((q) => S.pass.includes(q))) {
    const q = count(S.P[t.p].h) ? t.p : after(S, t.p); S.top = null; S.pass = []; S.ask = { p: q, kind: 'play' }; fx(S, 'clear', { p: q, last: t });
  } else S.ask = { p: after(S, p), kind: 'play' };
}
function finish(S) {
  const n = S.P.length; S.done.forEach((p, i) => { S.P[p].pts += n - 1 - i; }); S.order = [...S.done]; S.top = null; S.pass = [];
  say(S, `${S.round}번째 판 끝! ${iga(S.P[S.done[0]].name)} 1등, ${iga(S.P[S.done[n - 1]].name)} 꼴찌예요.`); fx(S, 'round', { p: S.done[0], last: S.done[n - 1] });
  if (S.round >= S.rounds) { const m = Math.max(...S.P.map((p) => p.pts)); S.winner = S.P.flatMap((p, i) => (p.pts === m ? [i] : [])); S.ask = null; } else S.ask = { p: Math.max(0, S.P.findIndex((p) => !p.ai)), kind: 'next' };
}

export function act(S, p, a) { // 잘못된 행동이면 상태를 바꾸지 않고 false
  const q = S.ask; if (!q || q.p !== p || !a || typeof a !== 'object' || S.winner) return false;
  const me = S.P[p], h = me.h, ok = (x, m) => Number.isInteger(x) && x >= 0 && x <= m;
  if (q.kind === 'next') { deal(S); return true; }
  if (q.kind === 'revolt') {
    if (a.yes !== true) { collect(S); return true; }
    const big = S.order.at(-1) === p; if (big) S.order.reverse();
    say(S, big ? `대혁명! ${iga(me.name)} 왕이 되고 신분이 모두 뒤집혔어요.` : `혁명! ${iga(me.name)} 일어나 이번 판은 세금이 없어요.`); fx(S, 'revolt', { p, big }); start(S); return true;
  }
  if (q.kind === 'give') {
    const g = a.g; if (!Array.isArray(g) || g.length !== q.n || !g.every((r) => ok(r, 13) && r)) return false;
    if (g.some((r) => g.filter((x) => x === r).length > h[r])) return false;
    const t = S.tax.find((x) => x.to === p); g.forEach((r) => { h[r]--; S.P[t.from].h[r]++; }); t.back = [...g];
    if (p === S.order[0]) S.ask = { p: S.order[1], kind: 'give', n: S.tax[1].cards.length }; else start(S);
    return true;
  }
  if (a.pass === true) { if (!S.top) return false; S.pass.push(p); fx(S, 'pass', { p }); move(S, p); return true; }
  const { r, n, j } = a; if (!ok(r, 13) || !r || !ok(n, 12) || !ok(j, 2) || j > h[JK] || (r === JK ? n || !j : !n || n > h[r])) return false;
  if (S.top && (n + j !== S.top.c || r >= S.top.r)) return false;
  if (r !== JK) h[r] -= n; h[JK] -= j; S.gone[r] += n; S.gone[JK] += j; S.top = { p, r, c: n + j, j }; S.pass = [];
  say(S, `${me.name}: ${NAMES[r]} ${n + j}장${j && r !== JK ? ` (광대 ${j})` : ''}`);
  if (!count(h)) { S.done.push(p); say(S, `${iga(me.name)} ${S.done.length}등으로 손을 비웠어요!`); }
  fx(S, 'play', { p, out: count(h) ? 0 : S.done.length });
  const left = active(S); if (left.length === 1) { S.done.push(left[0]); left[0] !== undefined && finish(S); } else move(S, p);
  return true;
}
export function view(S, p) { // 남의 손패, 남의 세금, 혁명할 수 있는 사람은 가린다
  const hide = S.ask?.kind === 'revolt' && S.ask.p !== p;
  return { ...S, me: p, ask: hide ? { p: -1, kind: 'wait' } : S.ask, tax: S.tax.map((t) => (t.from === p || t.to === p ? t : { from: t.from, to: t.to, n: t.cards.length })), P: S.P.map((q, i) => ({ ...q, h: i === p ? q.h : null, cn: count(q.h) })) };
}

/* ---------- 컴퓨터 상대 ---------- */
export const SLIP = { easy: 2.6, mid: 0.8, hard: 0 };
const C = (n, k) => { let x = 1; for (let i = 0; i < k; i++) x = (x * (n - i)) / (i + 1); return x; };
function reader(V, h) { // 남은 카드를 보고, r번 c장이 그대로 이길 확률을 어림한다
  const m = V.P.filter((p, i) => i !== V.me && p.cn).length || 1, left = V.P.reduce((s, p, i) => s + (i === V.me ? 0 : p.cn), 0) || 1, memo = {};
  const U = range(14).map((r) => (r === JK ? 2 : r) - V.gone[r] - h[r]), draw = Math.max(1, left / m);
  return (r, c) => memo[r * 99 + c] ??= (() => { let w = 1; const jk = U[JK] * 0.3;
    for (let k = 1; k < r; k++) { const u = U[k]; if (u + jk < c) continue; let s = 0; for (let x = c; x <= u; x++) s += C(u, x) * (1 / m) ** x * (1 - 1 / m) ** (u - x); w *= 1 - Math.min(0.97, m * s * Math.min(1, draw / c) + (jk && u === c - 1 ? 0.1 : 0)); }
    return w; })();
}
function cost(h, win) { // 손을 비우는 데 드는 수고. 이길 묶음은 짐을 하나씩 덜어 준다
  let need = 0, gift = 0, g = 0;
  for (let r = 1; r < JK; r++) if (h[r]) { const w = win(r, h[r]); g++; need += (1 - w) * (0.35 + 0.65 * (r / 12) ** 1.3) + 0.22; gift += w * 0.55; }
  const jk = h[JK]; if (!g) return jk ? 0.2 : -3;
  return need - Math.min(gift, need * 0.8) - jk * 0.55;
}
export function decide(V, slip = 0) {
  const q = V.ask, h = V.P[V.me].h, n = V.order.length, at = V.order.indexOf(V.me), noise = () => slip * Math.random();
  if (q.kind === 'next') return {};
  if (q.kind === 'revolt') return { yes: at >= n - 2 };
  const win = reader(V, h), cut = (r, x, j) => { const k = [...h]; if (r !== JK) k[r] -= x; k[JK] -= j; return k; };
  if (q.kind === 'give') { const k = [...h], g = []; for (let i = 0; i < q.n; i++) { let b = null; for (let r = 1; r <= JK; r++) if (k[r]) { k[r]--; const v = cost(k, win) + (r === JK ? 1 : 0) + noise() * 0.3; k[r]++; if (!b || v < b[0]) b = [v, r]; } k[b[1]]--; g.push(b[1]); } return { g }; }
  const base = cost(h, win), L = []; let low = Infinity; V.P.forEach((p, i) => { if (i !== V.me && p.cn) low = Math.min(low, p.cn); });
  const add = (r, x, j) => { const k = cut(r, x, j), w = win(r, x + j), lead = Math.max(0.15, Math.min(1, base * 0.45)); L.push([count(k) ? -cost(k, win) + w * lead * (V.top ? 1 : 0.55) + (V.top ? 0 : (x + j) * 0.05) - (low <= 3 && !V.top && x + j < low ? 0.25 : 0) : 9, { r, n: x, j }]); };
  if (V.top) { for (const r of options(h, V.top)) { const c = V.top.c, x = Math.min(h[r], c); add(r, x, c - x); } L.push([-base - 0.02, { pass: true }]); }
  else { for (const r of options(h, null)) { if (r === JK) { if (count(h) === h[JK]) add(JK, 0, h[JK]); continue; } add(r, h[r], 0); if (h[r] > 2) add(r, h[r] - 1, 0); if (h[JK]) add(r, h[r], 1); if (h[JK] > 1) add(r, h[r], 2); } }
  let best = null; for (const [v, a] of L) { const s = v + noise(); if (!best || s > best[0]) best = [s, a]; }
  return best[1];
}
