// 규칙 엔진 + AI. 브라우저(싱글)와 Worker(온라인)가 같은 파일을 쓴다. 상태 S는 순수 JSON.
// 색 번호: 0 다이아몬드 1 사파이어 2 에메랄드 3 루비 4 오닉스 5 황금
export const GEMS = ['다이아몬드', '사파이어', '에메랄드', '루비', '오닉스', '황금'];
const DATA = '4011110 4012110 4022010 4000131 4000210 4020200 4000300 4104000 1010111 1010121 1010220 1001310 1010002 1000202 1000003 1100040 0001111 0001211 0002201 0031001 0000021 0002002 0003000 0100400 2011011 2011012 2001022 2013100 2021000 2002020 2000030 2100004 3011101 3021101 3020102 3010013 3002100 3020020 3030000 3140000|4132200 4130302 4201420 4200530 4250000 4300006 1102230 1102303 1253000 1220014 1205000 1306000 0100322 0123030 0200142 0200053 0200050 0360000 2130230 2123002 2242001 2205300 2200500 2300600 3120023 3103023 3214200 3230005 3200005 3300060|4333530 4400070 4400363 4500073 1330335 1470000 1463003 1573000 0303353 0400007 0430036 0530007 2353033 2407000 2436300 2507300 3335303 3400700 3403630 3500730';
// 카드 번호 → {lv 단계, g 보너스 색, pt 점수, cost [5]}
export const CARDS = DATA.split('|').flatMap((l, lv) => l.split(' ').map((x) => ({ lv, g: +x[0], pt: +x[1], cost: [...x.slice(2)].map(Number) })));
export const NOBLES = [0, 1, 2, 3, 4].flatMap((i) => { // 이웃한 두 색 4장씩, 이웃한 세 색 3장씩
  const at = (n, k) => { const r = [0, 0, 0, 0, 0]; for (let j = 0; j < n; j++) r[(i + j) % 5] = k; return r; };
  return [at(2, 4), at(3, 3)];
});
export const WIN = 15, HOLD = 10;

const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
const iga = (w) => josa(w, '이', '가');

export function newGame(seats) { // seats: [{name, ai}] 2~4명
  const n = seats.length, k = [0, 0, 4, 5, 7][n];
  const decks = [0, 1, 2].map((l) => shuffle(CARDS.flatMap((c, i) => (c.lv === l ? [i] : []))));
  const S = {
    P: seats.map((s) => ({ name: s.name, ai: !!s.ai, tok: [0, 0, 0, 0, 0, 0], bon: [0, 0, 0, 0, 0], cards: [], res: [], nob: [], pts: 0 })),
    bank: [k, k, k, k, k, 5], decks, row: decks.map((d) => d.splice(-4)), nobles: shuffle(NOBLES.map((_, i) => i)).slice(0, n + 1),
    first: rnd(n), turn: 0, round: 1, last: false, winner: null, ask: null, log: [], fx: { n: 0 },
  };
  S.turn = S.first; S.ask = { p: S.turn, kind: 'play' };
  say(S, `${iga(S.P[S.turn].name)} 먼저 시작합니다.`);
  return S;
}
const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };
const gems = (g) => GEMS.flatMap((n, i) => { const k = g.filter((x) => x === i).length; return k ? [n + (k > 1 ? ` ${k}개` : '')] : []; }).join(', ');

// 이 카드를 살 때 낼 토큰 [6]. 못 사면 null
export function price(P, c) {
  const pay = CARDS[c].cost.map((x, i) => Math.max(0, x - P.bon[i])); let gold = 0;
  pay.forEach((x, i) => { if (x > P.tok[i]) { gold += x - P.tok[i]; pay[i] = P.tok[i]; } });
  return gold <= P.tok[5] ? [...pay, gold] : null;
}
export const canTake = (S, g) => {
  if (!Array.isArray(g) || !g.length || g.some((x) => ![0, 1, 2, 3, 4].includes(x) || !S.bank[x])) return false;
  if (g.length === 2 && g[0] === g[1]) return S.bank[g[0]] >= 4;
  return new Set(g).size === g.length && g.length === Math.min(3, S.bank.slice(0, 5).filter(Boolean).length);
};
export const mustPass = (S, p) => !S.bank.slice(0, 5).some(Boolean) && S.P[p].res.length >= 3 && ![...S.row.flat(), ...S.P[p].res.map((r) => r.c)].some((c) => c !== null && price(S.P[p], c));

// 답 처리. 잘못된 답이면 상태를 바꾸지 않고 false.
export function act(S, p, a) {
  const q = S.ask; if (!q || q.p !== p || !a || S.winner) return false;
  const P = S.P[p];
  if (q.kind === 'drop') {
    const g = a.g; if (!Array.isArray(g) || g.length !== q.n || g.some((x) => !(x in P.tok) || g.filter((y) => y === x).length > P.tok[x])) return false;
    g.forEach((x) => { P.tok[x]--; S.bank[x]++; }); say(S, `${P.name}: ${gems(g)} 반납`); return after(S, p);
  }
  if (q.kind === 'noble') { if (!q.list.includes(a.noble)) return false; visit(S, p, a.noble); return next(S, p); }
  if (a.type === 'take') {
    if (!canTake(S, a.g)) return false;
    a.g.forEach((x) => { P.tok[x]++; S.bank[x]--; }); say(S, `${P.name}: ${gems(a.g)} 가져옴`); fx(S, 'take', { p, g: a.g });
  } else if (a.type === 'res') {
    if (P.res.length >= 3) return false;
    const hid = a.card === undefined; let c;
    if (hid) { if (!S.decks[a.lv]?.length) return false; c = S.decks[a.lv].pop(); fx(S, 'res', { p, lv: a.lv }); }
    else { c = a.card; const at = find(S, c); if (!at) return false; fx(S, 'res', { p, c, lv: at[0] }); refill(S, at); }
    P.res.push({ c, hid }); const gold = S.bank[5] > 0; if (gold) { S.bank[5]--; P.tok[5]++; }
    say(S, `${P.name}: ${CARDS[c].lv + 1}단계 카드${hid ? '를 덱에서' : ''} 예약${gold ? ', 황금 1개' : ''}`);
  } else if (a.type === 'buy') {
    const i = P.res.findIndex((r) => r.c === a.card), at = i < 0 && find(S, a.card); if (i < 0 && !at) return false;
    const pay = price(P, a.card); if (!pay) return false;
    pay.forEach((x, j) => { P.tok[j] -= x; S.bank[j] += x; }); fx(S, 'buy', { p, c: a.card });
    if (at) refill(S, at); else P.res.splice(i, 1);
    const c = CARDS[a.card]; P.cards.push(a.card); P.bon[c.g]++; P.pts += c.pt;
    say(S, `${P.name}: ${GEMS[c.g]} 카드 구매${c.pt ? ` (+${c.pt}점)` : ''}`);
  } else if (a.type === 'pass' && mustPass(S, p)) say(S, `${P.name}: 할 수 있는 행동이 없어 넘어감`);
  else return false;
  S.idle = a.type === 'pass' ? (S.idle || 0) + 1 : 0;
  if (S.idle >= S.P.length && !S.last) { S.last = true; say(S, '아무도 움직일 수 없어 이번 라운드로 끝냅니다.'); }
  const over = sum(P.tok) - HOLD;
  if (over > 0) { S.ask = { p, kind: 'drop', n: over }; return true; }
  return after(S, p);
}
const find = (S, c) => { for (let l = 0; l < 3; l++) { const i = S.row[l].indexOf(c); if (c !== null && i >= 0) return [l, i]; } return null; };
const refill = (S, [l, i]) => { S.row[l][i] = S.decks[l].length ? S.decks[l].pop() : null; };
function visit(S, p, n) { S.nobles.splice(S.nobles.indexOf(n), 1); S.P[p].nob.push(n); S.P[p].pts += 3; say(S, `귀족이 ${S.P[p].name}에게 찾아왔습니다. (+3점)`); fx(S, 'noble', { p, noble: n }); }
function after(S, p) {
  const list = S.nobles.filter((n) => NOBLES[n].every((x, i) => S.P[p].bon[i] >= x));
  if (list.length > 1) { S.ask = { p, kind: 'noble', list }; return true; }
  if (list.length) visit(S, p, list[0]);
  return next(S, p);
}
function next(S, p) {
  if (S.P[p].pts >= WIN && !S.last) { S.last = true; say(S, `${iga(S.P[p].name)} ${S.P[p].pts}점! 이번 라운드가 마지막입니다.`); }
  S.turn = (p + 1) % S.P.length;
  if (S.turn === S.first) {
    if (S.last) { // 점수가 같으면 카드를 적게 산 쪽
      const best = [...S.P].sort((x, y) => y.pts - x.pts || x.cards.length - y.cards.length)[0];
      S.winner = S.P.flatMap((x, i) => (x.pts === best.pts && x.cards.length === best.cards.length ? [i] : [])); S.ask = null;
      say(S, `${S.winner.map((i) => S.P[i].name).join(', ')} 승리!`); return true;
    }
    S.round++;
  }
  S.ask = { p: S.turn, kind: 'play' }; return true;
}

// p에게 보여도 되는 정보만 남긴다 (덱에서 뒤집어 예약한 카드는 본인만)
export function view(S, p) {
  return { ...S, me: p, decks: S.decks.map((d) => d.length), P: S.P.map((x, i) => ({ ...x, res: x.res.map((r) => ({ hid: r.hid, lv: CARDS[r.c].lv, c: i === p || !r.hid || S.winner ? r.c : null })) })) };
}

/* ---------- AI: 사람과 같은 view만 본다 ---------- */
// 할 수 있는 행동을 하나씩 해 본 뒤의 내 형편을 점수로 매겨 가장 좋은 것을 고른다
// 자기들끼리 겨루게 해서 다듬은 값. 사람처럼 보이게 귀족(nob)은 더 노리고 예약(slot)은 덜 하도록 조정했다
export const W = { eng: 0.552, dem: 0.007, nob: 0.8, disc: 0.7, second: 0.309, own: 1.014, tok: 0.104, gold: 0.055, slot: 0.5, win: 30, block: 8 };
function turns(P, c, bank) { // 토큰을 모아 이 카드를 사기까지 대략 몇 차례
  let tot = 0, big = 0, dry = 0;
  CARDS[c].cost.forEach((x, i) => { const n = Math.max(0, x - P.bon[i] - P.tok[i]); tot += n; if (n > big) big = n; if (n > bank[i]) dry += n - bank[i]; });
  tot -= P.tok[5]; big -= P.tok[5]; dry -= P.tok[5];
  return tot <= 0 ? 0 : Math.max(tot / 2.6, big * 0.8, 1) + Math.max(0, dry) * 1.5;
}
// 카드 한 장의 가치: 점수 + 앞으로 아껴 줄 보석 + 귀족에 다가가는 정도
function value(V, P, c, row, w) {
  const d = CARDS[c], left = Math.max(0, 1 - P.pts / WIN); let v = d.pt, dem = 0;
  for (const x of row) if (x !== null && x !== c) dem += Math.min(3, Math.max(0, CARDS[x].cost[d.g] - P.bon[d.g])) * (1 + CARDS[x].pt * 0.25);
  v += (w.eng + dem * w.dem) * left;
  for (const n of V.nobles) if (NOBLES[n][d.g] > P.bon[d.g]) { const need = sum(NOBLES[n].map((x, i) => Math.max(0, x - P.bon[i]))); v += need === 1 ? 3 : w.nob * 3 / need; }
  return P.pts + d.pt >= WIN ? v + w.win : v;
}
// 앞으로 살 만한 카드 상위 몇 장의 가치를, 걸리는 차례만큼 깎아서 더한다
function score(V, P, bank, row, w) {
  const vs = [], add = (c, k) => { if (c !== null) vs.push(k * value(V, P, c, row, w) * w.disc ** (turns(P, c, bank) + 1)); };
  row.forEach((c) => add(c, 1)); P.res.forEach((r) => add(r.c, w.own)); vs.sort((a, b) => b - a);
  let s = P.tok[5] * w.gold + sum(P.tok) * w.tok - P.res.length * w.slot, k = 1;
  for (const v of vs.slice(0, 5)) { s += k * v; k *= w.second; }
  return s;
}
const copy = (P) => ({ ...P, tok: [...P.tok], bon: [...P.bon], res: [...P.res] });
function trim(V, P, bank, row, w, keep = []) { // 10개를 넘으면 가장 덜 아까운 것부터 반납. 방금 가져온 색(keep)을 도로 내면 제자리걸음이라 피한다
  const out = []; P = copy(P); bank = [...bank];
  while (sum(P.tok) > HOLD) {
    let best = null;
    const can = [0, 1, 2, 3, 4, 5].filter((i) => P.tok[i]), other = can.filter((i) => !keep.includes(i));
    for (const i of other.length ? other : can) { P.tok[i]--; bank[i]++; const s = score(V, P, bank, row, w); if (!best || s > best[0]) best = [s, i]; P.tok[i]++; bank[i]--; }
    P.tok[best[1]]--; bank[best[1]]++; out.push(best[1]);
  }
  return { P, bank, out };
}
// slip: 판단에 섞는 실수의 크기. 0이면 가장 잘 두고, 클수록 덜 좋은 수를 자주 고른다
export const SLIP = { easy: 14, mid: 5, hard: 0 };
export function decide(V, w = W, slip = 0) {
  const p = V.me, me = V.P[p], q = V.ask, row = V.row.flat();
  if (q.kind === 'drop') return { g: trim(V, me, V.bank, row, w, V.fx.kind === 'take' ? V.fx.g : []).out };
  if (q.kind === 'noble') return { noble: q.list[0] };
  // 다음 차례에 상대가 사서 이길 수 있는 카드는 막을 가치가 있다
  const danger = new Set(); if (slip < 2) V.P.forEach((o, i) => { if (i !== p) for (const c of row) if (c !== null && o.pts + CARDS[c].pt >= WIN && price(o, c)) danger.add(c); });
  let best = null;
  const tryIt = (a, P, bank, r, extra = 0) => { const t = trim(V, P, bank, r, w, a.g), s = score(V, t.P, t.bank, r, w) + extra + slip * Math.random(); if (!best || s > best[0]) best = [s, a]; };
  const gs = [0, 1, 2, 3, 4], sets = [];
  for (const a of gs) { sets.push([a], [a, a]); for (const b of gs) if (b > a) { sets.push([a, b]); for (const c of gs) if (c > b) sets.push([a, b, c]); } }
  for (const g of sets) if (canTake(V, g)) { const P = copy(me), bank = [...V.bank]; g.forEach((x) => { P.tok[x]++; bank[x]--; }); tryIt({ type: 'take', g }, P, bank, row); }
  for (const c of new Set([...row, ...me.res.map((r) => r.c)])) {
    if (c === null) continue;
    const rest = row.map((x) => (x === c ? null : x)), pay = price(me, c), shut = danger.has(c) ? w.block : 0;
    if (pay) { const P = copy(me), bank = V.bank.map((x, i) => x + pay[i]); pay.forEach((x, i) => { P.tok[i] -= x; }); P.bon[CARDS[c].g]++; P.pts += CARDS[c].pt; P.res = P.res.filter((r) => r.c !== c); tryIt({ type: 'buy', card: c }, P, bank, rest, shut + value(V, me, c, row, w)); }
    if (me.res.length < 3 && row.includes(c)) { const P = copy(me), bank = [...V.bank]; P.res.push({ c }); if (bank[5]) { bank[5]--; P.tok[5]++; } tryIt({ type: 'res', card: c }, P, bank, rest, shut); }
  }
  if (best) return best[1];
  const lv = [2, 1, 0].find((l) => V.decks[l]); return me.res.length < 3 && lv !== undefined ? { type: 'res', lv } : { type: 'pass' };
}
