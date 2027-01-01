// 호수의 왕국: 규칙 엔진 + AI. 브라우저(싱글)와 Worker(온라인)가 같은 파일을 쓴다. 상태 S는 순수 JSON.
// 자원 번호: 0 광석 1 밀 2 나무 3 양털 4 벽돌. 땅 종류 -1은 가운데 호수
export const RES = ['광석', '밀', '나무', '양털', '벽돌'];
export const COST = { path: [0, 0, 1, 0, 1], house: [1, 1, 2, 1, 1], big: [3, 2, 0, 3, 1], card: [1, 1, 0, 0, 1], soothe: [0, 2, 0, 0, 0] };
export const LIMIT = { path: 16, house: 6, big: 4 };
export const WIN = 10, BASKET = 10, OFFERS = 3, DIE = 12, RICH = 4, LAST = 30; // 주사위 눈 1~12, 30바퀴가 지나면 점수로 가린다
export const CARDS = {
  chase:  { n: '기병대 추격', k: 6, d: '도적을 다른 땅으로 옮기고, 그 옆 집 주인의 카드 1장을 가져와요.' },
  chest:   { n: '보물 상자', k: 4, d: '원하는 자원 2개를 얻어요.' },
  road:  { n: '새로운 길', k: 3, d: '길 2칸을 공짜로 놓아요.' },
  tax: { n: '세금 걷기', k: 3, d: '자원 하나를 말하면, 가진 사람마다 1개씩 내요.' },
  crown:  { n: '황금 왕관', k: 4, d: '들고만 있어도 1점이에요. 남에게는 보이지 않아요.' },
};
export const GOALS = [
  { n: '호숫가의 성', d: '가운데 호수에 닿은 성 1채' },
  { n: '다섯 땅의 주인', d: '다섯 가지 땅에 모두 집이나 성 닿기' },
  { n: '먼 길', d: '끊기지 않는 길 7칸' },
  { n: '흥정의 달인', d: '다른 사람과 교환 3번' },
  { n: '평화 협정', d: '도적 2번 달래기' },
  { n: '두 개의 성', d: '성 2채' },
  { n: '모험가', d: '모험 카드 4장 사기' },
  { n: '좌판 주인', d: '좌판이 있는 모서리 2곳에 짓기' },
];

/* ---------- 지도: 육각형 땅 23칸 (5-4-5-4-5줄), 한가운데는 호수 ---------- */
const range = (n) => Array.from({ length: n }, (_, i) => i);
export const LAKE = 11, W = Math.sqrt(3) / 2; // 육각형 한 변을 1로 본 좌표. W는 폭의 절반
export const HEX = [5, 4, 5, 4, 5].flatMap((n, r) => range(n).map((c) => [(2 * c - n + 6) * W, 1 + r * 1.5]));
export const SPOT = [], EDGES = [];          // 모서리 좌표 [x, y], 길 [모서리, 모서리]
export const CORNERS = HEX.map(([x, y]) => [[0, -1], [W, -0.5], [W, 0.5], [0, 1], [-W, 0.5], [-W, -0.5]].map(([a, b]) => {
  const i = SPOT.findIndex((s) => Math.hypot(s[0] - x - a, s[1] - y - b) < 0.01); return i >= 0 ? i : SPOT.push([x + a, y + b]) - 1;
}));
CORNERS.forEach((c) => c.forEach((k, i) => { const e = [k, c[(i + 1) % 6]].sort((a, b) => a - b); if (!EDGES.some((x) => x[0] === e[0] && x[1] === e[1])) EDGES.push(e); }));
export const NC = SPOT.length, NE = EDGES.length, NT = HEX.length;
export const AT = range(NC).map((k) => EDGES.flatMap((e, i) => (e.includes(k) ? [i] : [])));           // 모서리에 닿은 길
export const NEAR = range(NC).map((k) => AT[k].map((e) => EDGES[e][0] + EDGES[e][1] - k));             // 이웃 모서리
export const TILES = range(NC).map((k) => range(NT).filter((t) => CORNERS[t].includes(k)));

const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
const iga = (w) => josa(w, '이', '가');
export const text = (g) => g.flatMap((k, i) => (k ? [`${RES[i]} ${k}`] : [])).join(', ');
const has = (h, c) => c.every((x, i) => h[i] >= x);
const unit = (r, k = 1) => RES.map((_, i) => (i === r ? k : 0));

function makeMap() {
  const side = range(NT).map((t) => range(NT).filter((u) => u !== t && CORNERS[t].filter((k) => CORNERS[u].includes(k)).length === 2));
  let best = null;
  for (let k = 0; k < 150; k++) { // 같은 숫자나 같은 땅이 덜 붙어 있는 배치를 고른다
    const spare = shuffle(range(5)), kind = shuffle([...range(20).map((i) => i % 5), spare[0], spare[1]]); kind.splice(LAKE, 0, -1);
    const nums = shuffle(range(NT - 1 + RICH).map((i) => (i % DIE) + 1)), num = kind.map((x) => (x < 0 ? [] : [nums.pop()])), rich = shuffle(range(NT).filter((t) => kind[t] >= 0)).slice(0, RICH);
    rich.forEach((t) => { const x = nums.pop(); num[t].push(x !== num[t][0] ? x : (x % DIE) + 1); num[t].sort((a, b) => a - b); });
    let bad = 0; for (let t = 0; t < NT; t++) for (const s of side[t]) { if (kind[t] === kind[s]) bad++; if (num[t].some((x) => num[s].includes(x))) bad += 2; if (rich.includes(t) && rich.includes(s)) bad += 3; }
    if (!best || bad < best.bad) best = { bad, kind, num };
  }
  const { kind, num } = best, stall = {}; let r = 0;
  for (const k of shuffle(range(NC))) if (r < 5 && TILES[k].filter((t) => kind[t] >= 0).length >= 2 && !NEAR[k].some((x) => stall[x] !== undefined)) stall[k] = r++;
  return { kind, num, stall };
}

export function newGame(seats) { // seats: [{name, ai}] 2~4명
  const n = seats.length, first = rnd(n), order = range(n).map((i) => (first + i) % n), map = makeMap();
  const S = {
    P: seats.map((s) => ({ name: s.name, ai: !!s.ai, hand: [1, 1, 1, 1, 1], cards: [], goals: 0, trades: 0, soothes: 0, bought: 0 })),
    map, house: Array(NC).fill(null), road: Array(NE).fill(null), cat: map.kind.indexOf(-1),
    deck: shuffle(Object.entries(CARDS).flatMap(([k, c]) => Array(c.k).fill(k))), goals: shuffle(range(GOALS.length)).slice(0, 3).map((id) => ({ id, by: null })),
    setup: [...order, ...[...order].reverse()], first, turn: first, round: 0, dice: null, used: false, offers: 0, free: 0, offer: null, winner: null, log: [], fx: { n: 0 },
  };
  S.ask = { p: S.setup[0], kind: 'setup' };
  say(S, `${iga(S.P[first].name)} 먼저 자리를 잡아요.`);
  return S;
}
export const stir = (d) => Math.abs(d[0] - d[1]) <= 1; // 두 눈이 같거나 이웃한 수면 도적이 움직인다
const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };

/* ---------- 규칙 확인 ---------- */
export const houses = (S, p) => S.house.flatMap((h, k) => (h && h.p === p ? [k] : []));
export const roads = (S, p) => S.road.filter((x) => x === p).length;
export const openCorner = (S, k) => !S.house[k] && !NEAR[k].some((x) => S.house[x]) && TILES[k].some((t) => S.map.kind[t] >= 0);
const linked = (S, p, k) => S.house[k]?.p === p || (!S.house[k] && AT[k].some((e) => S.road[e] === p)); // 남의 집은 지나갈 수 없다
export const canPath = (S, p, e) => S.road[e] === null && roads(S, p) < LIMIT.path && EDGES[e].some((k) => linked(S, p, k));
export const canHouse = (S, p, k) => openCorner(S, k) && AT[k].some((e) => S.road[e] === p) && houses(S, p).filter((x) => !S.house[x].big).length < LIMIT.house;
export const canBig = (S, p, k) => S.house[k]?.p === p && !S.house[k].big && houses(S, p).filter((x) => S.house[x].big).length < LIMIT.big;
export const rate = (S, p, r) => (houses(S, p).some((k) => S.map.stall[k] === r) ? 2 : 3);
export const points = (S, p) => houses(S, p).reduce((a, k) => a + (S.house[k].big ? 2 : 1), 0) + S.P[p].goals * 2 + (S.P[p].cards || []).filter((c) => c === 'crown').length;
export const victims = (S, p, t) => [...new Set(CORNERS[t].flatMap((k) => (S.house[k] && S.house[k].p !== p ? [S.house[k].p] : [])))].filter((q) => count(S.P[q]) > 0);
export const count = (P) => (P.hand ? sum(P.hand) : P.hn);
export function longest(S, p) { // 같은 길을 두 번 지나지 않고 갈 수 있는 가장 긴 길
  const mine = S.road.flatMap((x, e) => (x === p ? [e] : [])), used = new Set(); let best = 0;
  const go = (k, n) => { if (n > best) best = n; if (n && S.house[k] && S.house[k].p !== p) return; for (const e of AT[k]) if (S.road[e] === p && !used.has(e)) { used.add(e); go(EDGES[e][0] + EDGES[e][1] - k, n + 1); used.delete(e); } };
  new Set(mine.flatMap((e) => EDGES[e])).forEach((k) => go(k, 0)); return best;
}
export function progress(S, p, id) { // 소원 [지금, 목표]
  const h = houses(S, p), P = S.P[p], kinds = new Set(h.flatMap((k) => TILES[k].map((t) => S.map.kind[t])));
  switch (id) {
    case 0: return [h.filter((k) => S.house[k].big && TILES[k].includes(LAKE)).length, 1];
    case 1: kinds.delete(-1); return [kinds.size, 5];
    case 2: return [longest(S, p), 7];
    case 3: return [P.trades, 3];
    case 4: return [P.soothes, 2];
    case 5: return [h.filter((k) => S.house[k].big).length, 2];
    case 6: return [P.bought, 4];
    default: return [h.filter((k) => S.map.stall[k] !== undefined).length, 2];
  }
}
const good = (g) => Array.isArray(g) && g.length === 5 && g.every((x) => Number.isInteger(x) && x >= 0 && x <= 4) && sum(g) > 0;
export const fair = (give, want) => good(give) && good(want) && sum(give) <= 4 && sum(want) <= 4 && give.every((x, i) => !x || !want[i]);

/* ---------- 진행 ---------- */
function pay(P, c) { c.forEach((x, i) => { P.hand[i] -= x; }); }
function check(S, p) { // 소원과 승리 확인
  for (const g of S.goals) if (g.by === null) { const [a, b] = progress(S, p, g.id); if (a >= b) { g.by = p; S.P[p].goals++; say(S, `${iga(S.P[p].name)} 소원 '${GOALS[g.id].n}'을 이뤘어요! (+2점)`); fx(S, 'goal', { p, id: g.id }); } }
  if (S.turn === p && !S.setup.length && points(S, p) >= WIN) { S.winner = [p]; S.ask = null; S.offer = null; say(S, `${iga(S.P[p].name)} ${points(S, p)}점으로 이겼어요!`); }
}
function begin(S, p) {
  S.turn = p; if (p === S.first) S.round++;
  if (S.round > LAST) { const pt = S.P.map((_, i) => points(S, i)), top = Math.max(...pt); S.winner = pt.flatMap((x, i) => (x === top ? [i] : [])); S.ask = null; say(S, `${LAST}바퀴가 지나 점수로 승부를 가렸어요.`); return; }
  S.used = false; S.offers = 0; S.free = 0; S.dice = null; S.ask = { p, kind: 'roll' }; check(S, p);
}
const back = (S, p) => { S.ask = { p, kind: 'play' }; };

// 답 처리. 잘못된 답이면 상태를 바꾸지 않고 false.
export function act(S, p, a) {
  const q = S.ask; if (!q || q.p !== p || !a || typeof a !== 'object' || S.winner) return false;
  const P = S.P[p], is = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  switch (q.kind) {
    case 'setup': {
      if (!is(a.c, NC) || !is(a.e, NE) || !openCorner(S, a.c) || !EDGES[a.e].includes(a.c) || S.road[a.e] !== null) return false;
      S.house[a.c] = { p, big: false }; S.road[a.e] = p; S.setup.shift(); say(S, `${iga(P.name)} 집을 지었어요.`); fx(S, 'build', { p, c: a.c });
      if (S.setup.length) S.ask = { p: S.setup[0], kind: 'setup' }; else { S.P.forEach((_, i) => check(S, i)); begin(S, S.first); }
      return true;
    }
    case 'roll': {
      const d = S.dice = [rnd(DIE) + 1, rnd(DIE) + 1], gain = S.P.map(() => [0, 0, 0, 0, 0]);
      S.map.num.forEach((n, t) => { if (t !== S.cat && n.some((x) => d.includes(x))) for (const k of CORNERS[t]) if (S.house[k]) gain[S.house[k].p][S.map.kind[t]] += S.house[k].big ? 2 : 1; });
      gain.forEach((g, i) => g.forEach((x, r) => { S.P[i].hand[r] += x; }));
      say(S, `${P.name}: 주사위 ${d[0]}, ${d[1]}${stir(d) ? ' 도적이 움직여요!' : ''}`); fx(S, 'roll', { p, d, gain });
      if (stir(d)) S.ask = { p, kind: 'cat' }; else back(S, p);
      return true;
    }
    case 'cat': {
      if (!is(a.t, NT) || a.t === S.cat || S.map.kind[a.t] < 0) return false;
      const v = victims(S, p, a.t); if (v.length ? !v.includes(a.from) : a.from !== undefined && a.from !== null) return false;
      S.cat = a.t; say(S, `${iga(P.name)} 도적을 ${RES[S.map.kind[a.t]]} 땅으로 보냈어요.`); fx(S, 'cat', { p, t: a.t, tgt: v.length ? a.from : undefined });
      if (v.length) { const h = S.P[a.from].hand, bag = h.flatMap((k, r) => Array(k).fill(r)), r = bag[rnd(bag.length)]; h[r]--; P.hand[r]++; say(S, `${iga(P.name)} ${S.P[a.from].name}의 카드 1장을 가져갔어요.`); }
      back(S, p); return true;
    }
    case 'drop':
      if (!good(a.g) && !(Array.isArray(a.g) && a.g.length === 5 && a.g.every((x) => Number.isInteger(x) && x >= 0))) return false;
      if (sum(a.g) !== q.n || !has(P.hand, a.g)) return false;
      pay(P, a.g); say(S, `${P.name}: 바구니가 넘쳐 ${q.n}장을 내려놨어요.`); begin(S, (p + 1) % S.P.length); return true;
    case 'offer': {
      const o = S.offer;
      if (a.ans === 'yes') { if (!has(P.hand, o.want)) return false; o.ok.push({ q: p, give: o.want, want: o.give }); }
      else if (a.ans === 'counter') { if (!fair(a.give, a.want) || !has(P.hand, a.give)) return false; o.ok.push({ q: p, give: a.give, want: a.want, counter: true }); }
      else if (a.ans !== 'no') return false;
      o.queue.shift();
      if (o.queue.length) S.ask = { p: o.queue[0], kind: 'offer', from: o.p, give: o.give, want: o.want };
      else if (o.ok.length) S.ask = { p: o.p, kind: 'pick', list: o.ok };
      else { say(S, '아무도 교환하지 않았어요.'); S.offer = null; back(S, o.p); }
      return true;
    }
    case 'pick': { // 받아들일 상대 고르기 (-1이면 취소)
      if (a.i !== -1) {
        const d = is(a.i, q.list.length) && q.list[a.i]; if (!d || !has(P.hand, d.want)) return false;
        const Q = S.P[d.q]; pay(P, d.want); pay(Q, d.give); d.give.forEach((x, r) => { P.hand[r] += x; }); d.want.forEach((x, r) => { Q.hand[r] += x; });
        P.trades++; Q.trades++; say(S, `${P.name} ⇄ ${Q.name}: ${text(d.want)} ↔ ${text(d.give)}`); fx(S, 'trade', { p, tgt: d.q }); S.offer = null; back(S, p); check(S, d.q); if (!S.winner) check(S, p);
      } else { say(S, `${iga(P.name)} 흥정을 그만뒀어요.`); S.offer = null; back(S, p); }
      return true;
    }
  }
  // 내 차례 행동
  switch (a.type) {
    case 'path': if (!is(a.e, NE) || !canPath(S, p, a.e) || !(S.free || has(P.hand, COST.path))) return false;
      if (S.free) S.free--; else pay(P, COST.path); S.road[a.e] = p; say(S, `${iga(P.name)} 길을 놓았어요.`); fx(S, 'path', { p, e: a.e }); break;
    case 'house': if (!is(a.c, NC) || !canHouse(S, p, a.c) || !has(P.hand, COST.house)) return false;
      pay(P, COST.house); S.house[a.c] = { p, big: false }; say(S, `${iga(P.name)} 집을 지었어요.`); fx(S, 'build', { p, c: a.c }); break;
    case 'big': if (!is(a.c, NC) || !canBig(S, p, a.c) || !has(P.hand, COST.big)) return false;
      pay(P, COST.big); S.house[a.c].big = true; say(S, `${iga(P.name)} 성을 세웠어요.`); fx(S, 'build', { p, c: a.c, big: true }); break;
    case 'card': if (!S.deck.length || !has(P.hand, COST.card)) return false;
      pay(P, COST.card); P.cards.push(S.deck.pop()); P.bought++; say(S, `${iga(P.name)} 모험 카드를 샀어요.`); fx(S, 'card', { p }); break;
    case 'soothe': if (!has(P.hand, COST.soothe) || S.map.kind[S.cat] < 0) return false;
      pay(P, COST.soothe); P.soothes++; S.cat = S.map.kind.indexOf(-1); say(S, `${iga(P.name)} 밀로 도적을 달랬어요. 도적이 호수 은신처로 돌아갔어요.`); fx(S, 'soothe', { p }); break;
    case 'bank': if (!is(a.give, 5) || !is(a.want, 5) || a.give === a.want || P.hand[a.give] < rate(S, p, a.give)) return false;
      { const k = rate(S, p, a.give); P.hand[a.give] -= k; P.hand[a.want]++; say(S, `${P.name}: 장터에서 ${RES[a.give]} ${k} → ${RES[a.want]} 1`); fx(S, 'bank', { p }); } break;
    case 'use': {
      const i = P.cards.indexOf(a.k); if (i < 0 || S.used || a.k === 'crown') return false;
      if (a.k === 'chest' && !(Array.isArray(a.g) && a.g.length === 2 && a.g.every((x) => is(x, 5)))) return false;
      if (a.k === 'tax' && !is(a.r, 5)) return false;
      P.cards.splice(i, 1); S.used = true; say(S, `${P.name}: ${CARDS[a.k].n}!`); fx(S, 'use', { p, k: a.k });
      if (a.k === 'chase') { S.ask = { p, kind: 'cat' }; return true; }
      if (a.k === 'chest') a.g.forEach((r) => { P.hand[r]++; });
      if (a.k === 'road') S.free = 2;
      if (a.k === 'tax') { let k = 0; S.P.forEach((Q, j) => { if (j !== p && Q.hand[a.r]) { Q.hand[a.r]--; k++; } }); P.hand[a.r] += k; say(S, `${iga(P.name)} ${RES[a.r]} ${k}개를 세금으로 받았어요.`); }
      break;
    }
    case 'offer': if (S.offers >= OFFERS || !fair(a.give, a.want) || !has(P.hand, a.give)) return false;
      S.offers++; S.offer = { p, give: a.give, want: a.want, queue: range(S.P.length - 1).map((i) => (p + 1 + i) % S.P.length), ok: [] };
      say(S, `${P.name}: ${text(a.give)} 줄게, ${text(a.want)} 줄 사람?`); fx(S, 'offer', { p }); S.ask = { p: S.offer.queue[0], kind: 'offer', from: p, give: a.give, want: a.want }; return true;
    case 'end': { const n = sum(P.hand) - BASKET; if (n > 0) S.ask = { p, kind: 'drop', n }; else begin(S, (p + 1) % S.P.length); return true; }
    default: return false;
  }
  check(S, p); return true;
}

// p에게 보여도 되는 정보만 남긴다 (남의 손패와 모험 카드는 장수만)
export function view(S, p) {
  const { deck, offer, ...o } = S;
  return { ...o, me: p, deck: deck.length, ask: S.ask && (S.ask.p === p || S.ask.kind === 'offer' ? S.ask : { p: S.ask.p, kind: S.ask.kind }),
    P: S.P.map((x, i) => ({ ...x, hn: sum(x.hand), cn: x.cards.length, hand: i === p || S.winner ? x.hand : null, cards: i === p || S.winner ? x.cards : null })) };
}

/* ---------- AI: 사람과 같은 view만 본다 ---------- */
export const SLIP = { easy: 2.4, mid: 1, hard: 0 }; // 판단에 섞는 실수의 크기
const odds = (V, t) => (V.map.kind[t] < 0 ? 0 : (1 - ((DIE - V.map.num[t].length) / DIE) ** 2) * (t === V.cat ? 0.4 : 1));
const income = (V, p) => { const g = [0, 0, 0, 0, 0]; for (const k of houses(V, p)) for (const t of TILES[k]) if (V.map.kind[t] >= 0) g[V.map.kind[t]] += odds(V, t) * (V.house[k].big ? 2 : 1); return g; };
function spot(V, p, k, inc) { // 모서리의 가치: 모자란 자원일수록 높게
  let v = 0; const g = [...inc];
  for (const t of TILES[k]) { const r = V.map.kind[t]; if (r >= 0) { v += odds(V, t) / (0.45 + g[r]); g[r] += odds(V, t); } }
  if (V.map.stall[k] !== undefined) v += 0.25 + 0.3 * inc[V.map.stall[k]];
  for (const q of V.goals) if (q.by === null) { if (q.id === 0 && TILES[k].some((t) => V.map.kind[t] < 0)) v += 0.5; if (q.id === 7 && V.map.stall[k] !== undefined) v += 0.5; if (q.id === 1) v += 0.3 * TILES[k].filter((t) => V.map.kind[t] >= 0 && !inc[V.map.kind[t]]).length; }
  return v;
}
function reach(V, p) { // 길을 몇 칸 놓아야 지을 수 있는 모서리에 닿는지. {모서리: [거리, 첫 길]}
  const out = {}, seen = new Map(), queue = [];
  for (let k = 0; k < NC; k++) if (linked(V, p, k)) { seen.set(k, [0, null]); queue.push(k); }
  while (queue.length) {
    const k = queue.shift(), [d, f] = seen.get(k); if (openCorner(V, k)) out[k] = [d, f];
    if (d >= 4 || (V.house[k] && V.house[k].p !== p)) continue;
    for (const e of AT[k]) if (V.road[e] === null) { const n = EDGES[e][0] + EDGES[e][1] - k; if (!seen.has(n)) { seen.set(n, [d + 1, f ?? e]); queue.push(n); } }
  }
  return out;
}
const lack = (h, c) => c.map((x, i) => Math.max(0, x - h[i]));
function wait(V, p, c, inc) { // 이 비용을 모으는 데 걸리는 대략의 바퀴 수
  const h = V.P[p].hand, need = lack(h, c), n = V.P.length; let swap = h.reduce((a, x, i) => a + Math.floor(Math.max(0, x - c[i]) / rate(V, p, i)), 0), t = 0;
  const all = sum(inc) * n; need.forEach((x, i) => { while (x > 0 && swap > 0) { x--; swap--; } if (x > 0) t += x / (inc[i] * n + all / 5 + 0.15); });
  return t;
}
function plans(V, p, slip) {
  const inc = income(V, p), my = houses(V, p), L = [], pts = points(V, p), add = (c, v, a) => L.push({ c, a, s: (v + (pts + (v >= 1 ? 1 : 0) >= WIN ? 3 : 0)) / (wait(V, p, c, inc) + 0.8) + slip * Math.random() });
  const want = (id) => V.goals.some((g) => g.by === null && g.id === id);
  for (const k of my) if (canBig(V, p, k)) add(COST.big, 1.35 + 0.35 * TILES[k].reduce((a, t) => a + odds(V, t), 0) + (want(5) ? 0.8 : 0), { type: 'big', c: k });
  if (my.filter((k) => !V.house[k].big).length < LIMIT.house) for (const [k, [d, f]] of Object.entries(reach(V, p))) {
    if (roads(V, p) + d > LIMIT.path) continue;
    const free = Math.max(0, d - V.free), c = COST.house.map((x, i) => x + COST.path[i] * free);
    add(c, (1.2 + 0.45 * spot(V, p, +k, inc)) * 0.93 ** d, d ? { type: 'path', e: f } : { type: 'house', c: +k });
  }
  if (V.deck) add(COST.card, 0.42 + (want(6) ? 0.3 : 0), { type: 'card' });
  if (want(2) && roads(V, p) < LIMIT.path) { const e = range(NE).find((x) => canPath(V, p, x) && EDGES[x].some((k) => AT[k].every((y) => V.road[y] !== p) && !V.house[k])); if (e !== undefined) add(COST.path, 0.35 + 0.12 * longest(V, p), { type: 'path', e }); }
  return L.sort((a, b) => b.s - a.s);
}
const stepCost = (V, a) => (a.type === 'path' ? (V.free ? [0, 0, 0, 0, 0] : COST.path) : COST[a.type]);
function worth(V, p, plan) { // 자원 하나하나가 지금 내게 얼마나 아쉬운지
  const h = V.P[p].hand, inc = income(V, p), c = plan ? plan.c : COST.house;
  return h.map((x, i) => (x < c[i] ? 1.2 : x === c[i] && c[i] ? 1.1 : 0.45) / (0.75 + 0.3 * inc[i]));
}
const rival = (V, p) => range(V.P.length).filter((q) => q !== p).sort((a, b) => points(V, b) - points(V, a))[0];

export function decide(V, slip = 0) {
  const p = V.me, me = V.P[p], h = me.hand, q = V.ask, noise = () => slip * Math.random();
  if (q.kind === 'setup') {
    const inc = income(V, p), open = range(NC).filter((k) => openCorner(V, k)).map((k) => [k, spot(V, p, k, inc) * 2 + noise() * 1.5]).sort((a, b) => b[1] - a[1]), c = open[0][0];
    const ahead = (e) => { const n = EDGES[e][0] + EDGES[e][1] - c; return Math.max(0, ...NEAR[n].filter((x) => x !== c && openCorner(V, x)).map((x) => spot(V, p, x, inc))); };
    return { c, e: AT[c].filter((e) => V.road[e] === null).sort((a, b) => ahead(b) - ahead(a))[0] };
  }
  if (q.kind === 'roll') return { type: 'roll' };
  if (q.kind === 'cat') {
    let best = null;
    for (let t = 0; t < NT; t++) if (t !== V.cat && V.map.kind[t] >= 0) {
      let s = noise() * 2; for (const k of CORNERS[t]) if (V.house[k]) { const o = V.house[k].p, w = odds(V, t) * (V.house[k].big ? 2 : 1); s += o === p ? -3 * w : w * (1 + points(V, o) * 0.15); }
      const v = victims(V, p, t).sort((a, b) => points(V, b) - points(V, a) || V.P[b].hn - V.P[a].hn); if (v.length) s += 0.5;
      if (!best || s > best[0]) best = [s, { t, from: v[0] }];
    }
    return best[1];
  }
  const L = plans(V, p, q.kind === 'play' ? slip : 0), top = L[0], val = worth(V, p, top), sell = (g) => sum(g.map((x, i) => x * val[i]));
  if (q.kind === 'drop') { const g = [0, 0, 0, 0, 0]; for (let n = 0; n < q.n; n++) { let b = -1; for (let i = 0; i < 5; i++) { const left = h[i] - g[i]; if (left > 0 && (b < 0 || left - (top ? top.c[i] : 0) > h[b] - g[b] - (top ? top.c[b] : 0))) b = i; } g[b]++; } return { g }; }
  const shy = (o) => points(V, o) >= WIN - 2; // 곧 이길 사람과는 거래하지 않는다
  if (q.kind === 'offer') {
    if (shy(q.from)) return { ans: 'no' };
    if (has(h, q.want) && sell(q.give) - sell(q.want) > 0.1 - noise() * 0.3) return { ans: 'yes' };
    const give = q.want.findIndex((x, i) => x && h[i] > (top ? top.c[i] : 0)), get = range(5).filter((i) => !q.want[i] && top && h[i] < top.c[i]).sort((a, b) => val[b] - val[a])[0];
    if (give >= 0 && get !== undefined && !(q.give[get] === 1 && sum(q.give) === 1 && sum(q.want) === 1) && val[get] - val[give] > 0.1) return { ans: 'counter', give: unit(give), want: unit(get) };
    return { ans: 'no' };
  }
  if (q.kind === 'pick') { const s = q.list.map((d, i) => [i, has(h, d.want) && !shy(d.q) ? sell(d.give) - sell(d.want) : -9]).sort((a, b) => b[1] - a[1])[0]; return { i: s[1] > 0 ? s[0] : -1 }; }

  const short = top ? lack(h, top.c) : [0, 0, 0, 0, 0], miss = sum(short), can = (k) => !V.used && me.cards.includes(k);
  const onMe = V.map.kind[V.cat] >= 0 && CORNERS[V.cat].some((k) => V.house[k]?.p === p);
  if (V.free) { if (top?.a.type === 'path') return top.a; const e = range(NE).find((x) => canPath(V, p, x)); if (e !== undefined) return { type: 'path', e }; }
  if (can('chase') && (onMe || points(V, rival(V, p)) >= WIN - 3)) return { type: 'use', k: 'chase' };
  if (can('road') && top?.a.type === 'path') return { type: 'use', k: 'road' };
  if (can('chest') && miss > 0 && miss <= 2) { const g = short.flatMap((x, i) => Array(x).fill(i)); return { type: 'use', k: 'chest', g: [g[0], g[1] ?? val.indexOf(Math.max(...val))] }; }
  if (can('tax') && miss > 0) return { type: 'use', k: 'tax', r: short.indexOf(Math.max(...short)) };
  // 지금 할 수 있는 것 중 계획을 망치지 않는 것
  for (const x of L) if (has(h, stepCost(V, x.a)) && (x === top || (miss > 0 && has(h.map((y, i) => y - stepCost(V, x.a)[i] - (top.c[i] && x.s < top.s * 0.9 ? top.c[i] : 0)), [0, 0, 0, 0, 0])))) return x.a;
  const spare = (r) => h[r] - (top ? top.c[r] : 0);
  if (onMe && spare(1) >= 2 || V.goals.some((g) => g.by === null && g.id === 4) && V.map.kind[V.cat] >= 0 && spare(1) >= 2) return { type: 'soothe' };
  if (top && miss) {
    const get = short.indexOf(Math.max(...short)), rich = range(5).filter((r) => r !== get && spare(r) > 0).sort((a, b) => spare(b) - spare(a));
    if (V.offers < 1 && rich.length && Math.random() < 0.6) { const r = rich[0]; return { type: 'offer', give: unit(r), want: unit(get) }; }
    const r = range(5).find((i) => i !== get && spare(i) >= rate(V, p, i)); if (r !== undefined) return { type: 'bank', give: r, want: get };
  }
  return { type: 'end' };
}
