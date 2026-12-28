// 규칙 엔진 + AI. 브라우저(싱글)와 Worker(온라인)가 같은 파일을 쓴다.
// 상태 S는 순수 JSON. S.st는 할 일 스택, S.ask는 지금 답을 기다리는 질문.

export const KINDS = {
  bang:      { n: '뱅!', d: '사거리 안의 한 명을 쏩니다. 차례마다 한 번만 쓸 수 있어요.', tgt: 1 },
  missed:    { n: '빗나감!', d: '나를 향한 총격을 피합니다. 공격받을 때 냅니다.' },
  beer:      { n: '맥주', d: '생명 1을 회복합니다. 둘만 남으면 효과가 없어요. 쓰러질 때도 냅니다.' },
  saloon:    { n: '주점', d: '모두가 생명 1을 회복합니다.' },
  stage:     { n: '역마차', d: '카드 2장을 뽑습니다.' },
  wells:     { n: '웰스 파고', d: '카드 3장을 뽑습니다.' },
  panic:     { n: '강탈!', d: '거리 1에 있는 한 명의 카드 1장을 가져옵니다.', tgt: 1, pick: 1 },
  cat:       { n: '캣 벌로우', d: '아무나 한 명의 카드 1장을 버리게 합니다.', tgt: 1, pick: 1 },
  duel:      { n: '결투', d: '상대부터 번갈아 뱅!을 냅니다. 먼저 못 내는 쪽이 생명 1을 잃어요.', tgt: 1 },
  store:     { n: '잡화점', d: '살아 있는 사람 수만큼 펼치고, 나부터 한 장씩 가져갑니다.' },
  indians:   { n: '인디언!', d: '다른 모두가 뱅!을 버리거나 생명 1을 잃습니다.' },
  gatling:   { n: '기관총', d: '거리와 상관없이 다른 모두를 쏩니다.' },
  barrel:    { n: '술통', d: '총격을 받으면 카드를 뒤집어, 하트면 피합니다.', eq: 1 },
  scope:     { n: '조준경', d: '내가 보는 상대의 거리가 1 가까워집니다.', eq: 1 },
  mustang:   { n: '야생마', d: '남이 보는 나의 거리가 1 멀어집니다.', eq: 1 },
  jail:      { n: '감옥', d: '보안관이 아닌 한 명을 가둡니다. 차례에 하트가 나오지 않으면 쉽니다.', tgt: 1, eq: 1 },
  dynamite:  { n: '다이너마이트', d: '내 앞에 놓습니다. 차례마다 뒤집어 스페이드 2~9면 생명 3을 잃고, 아니면 옆으로 넘깁니다.', eq: 1 },
  volcanic:  { n: '볼캐닉', d: '사거리 1. 뱅!을 횟수 제한 없이 씁니다.', eq: 1, gun: 1 },
  schofield: { n: '스코필드', d: '사거리가 2가 됩니다.', eq: 1, gun: 2 },
  remington: { n: '레밍턴', d: '사거리가 3이 됩니다.', eq: 1, gun: 3 },
  carbine:   { n: '카빈', d: '사거리가 4가 됩니다.', eq: 1, gun: 4 },
  winchester:{ n: '윈체스터', d: '사거리가 5가 됩니다.', eq: 1, gun: 5 },
};

export const CHARS = {
  veteran:    { n: '윌리 더 키드', hp: 4, d: '뱅!을 한 차례에 몇 번이든 쓸 수 있어요.' },
  sharp:      { n: '슬랩 더 킬러', hp: 4, d: '내 뱅!을 피하려면 빗나감!이 2장 필요해요.' },
  smith:      { n: '바트 캐시디', hp: 4, d: '생명을 1 잃을 때마다 카드 1장을 뽑아요.' },
  gambler:    { n: '럭키 듀크', hp: 4, d: '카드 뒤집기를 할 때 2장을 뒤집어 유리한 쪽을 써요.' },
  doctor:     { n: '시드 케첨', hp: 4, d: '손패 2장을 버리고 생명 1을 회복할 수 있어요.' },
  miner:      { n: '페드로 라미레즈', hp: 4, d: '첫 카드를 버린 더미 맨 위에서 가져올 수 있어요.' },
  courier:    { n: '폴 리그레트', hp: 3, d: '남이 보는 나의 거리가 항상 1 멀어요.' },
  hunter:     { n: '로즈 둘란', hp: 4, d: '내가 보는 상대의 거리가 항상 1 가까워요.' },
  keeper:     { n: '키트 칼슨', hp: 4, d: '카드 3장을 보고 그중 2장을 가져요.' },
  robber:     { n: '제시 존스', hp: 4, d: '첫 카드를 다른 사람의 손에서 가져올 수 있어요.' },
  undertaker: { n: '벌처 샘', hp: 4, d: '누가 쓰러지면 그 사람의 카드를 모두 가져요.' },
  rancher:    { n: '수지 라파예트', hp: 4, d: '손패가 다 떨어지면 카드 1장을 뽑아요.' },
  trickster:  { n: '캘러미티 자넷', hp: 4, d: '뱅!을 빗나감!으로, 빗나감!을 뱅!으로 쓸 수 있어요.' },
  trainer:    { n: '주르도네', hp: 4, d: '술통이 없어도 총격 때 뒤집어, 하트면 피해요.' },
  blaster:    { n: '블랙 잭', hp: 4, d: '두 번째로 뽑은 카드가 빨간색이면 1장 더 뽑아요.' },
  drifter:    { n: '엘 그링고', hp: 3, d: '남에게 생명을 잃을 때마다 그 사람의 손패 1장을 가져요.' },
};

export const ROLES = {
  sheriff:  { n: '보안관', d: '무법자와 배신자를 모두 쓰러뜨리세요.' },
  deputy:   { n: '부관', d: '보안관을 지키세요. 보안관 편이 이기면 함께 이깁니다.' },
  outlaw:   { n: '무법자', d: '보안관을 쓰러뜨리세요.' },
  renegade: { n: '배신자', d: '마지막 한 명으로 남으세요. 보안관은 맨 마지막에 쓰러뜨려야 해요.' },
};
export const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const roleCount = (n) => ({ sheriff: 1, renegade: 1, outlaw: n < 6 ? 2 : 3, deputy: n < 5 ? 0 : n < 7 ? 1 : 2 });

const R = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const DECK = {
  bang: 'AS 2D 3D 4D 5D 6D 7D 8D 9D 10D JD QD KD AD 2C 3C 4C 5C 6C 7C 8C 9C QH KH AH',
  missed: '10C JC QC KC AC 2S 3S 4S 5S 6S 7S 8S', beer: '6H 7H 8H 9H 10H JH',
  panic: 'JH QH AH 8D', cat: 'KH 9D 10D JD', duel: 'QD JS 8C', store: '9C QS', indians: 'KD AD',
  stage: '9S 9S', gatling: '10H', saloon: '5H', wells: '3H', barrel: 'QS KS', dynamite: '2H',
  jail: 'JS 4H 10S', mustang: '8H 9H', scope: 'AS', volcanic: '10S 10C', schofield: 'JC QC KS',
  remington: 'KC', carbine: 'AC', winchester: '8S',
};
// 카드 번호 → {k 종류, r 숫자, s 무늬}
export const CARDS = Object.entries(DECK).flatMap(([k, v]) => v.split(' ').map((x) => ({ k, r: x.slice(0, -1), s: x.slice(-1) })));
const red = (c) => 'HD'.includes(CARDS[c].s);
const K = (c) => CARDS[c].k;

const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
const iga = (w) => josa(w, '이', '가');

export const dealRoles = (n) => shuffle(Object.entries(roleCount(n)).flatMap(([r, c]) => Array(c).fill(r)));
export const dealChars = () => shuffle(Object.keys(CHARS));
export function newGame(seats, roles = dealRoles(seats.length), chars = dealChars()) { // seats: [{name, ai}]
  const deck = shuffle(CARDS.map((_, i) => i));
  const P = seats.map((s, i) => {
    const max = CHARS[chars[i]].hp + (roles[i] === 'sheriff' ? 1 : 0);
    return { name: s.name, ai: !!s.ai, role: roles[i], char: chars[i], hp: max, max, hand: deck.splice(0, max), table: [], alive: true, sus: 0 };
  });
  const turn = roles.indexOf('sheriff');
  const S = { P, deck, discard: [], turn, bangs: 0, skip: false, st: [{ t: 'start', p: turn }], ask: null, winner: null, log: [], fx: { n: 0 }, store: null };
  say(S, `${iga(P[turn].name)} 보안관입니다.`);
  return run(S);
}

const say = (S, t) => { S.log.push(t); if (S.log.length > 80) S.log.shift(); };
const fx = (S, kind, o) => { S.fx = { n: S.fx.n + 1, kind, ...o }; };
export const alive = (S) => S.P.flatMap((p, i) => (p.alive ? [i] : []));
const after = (S, p) => { const n = S.P.length; for (let i = 1; i <= n; i++) if (S.P[(p + i) % n].alive) return (p + i) % n; };
const others = (S, p) => { const n = S.P.length, r = []; for (let i = 1; i < n; i++) if (S.P[(p + i) % n].alive) r.push((p + i) % n); return r; };
export const has = (S, p, k) => S.P[p].table.some((c) => K(c) === k);
export const gun = (S, p) => S.P[p].table.find((c) => KINDS[K(c)].gun);
export const range = (S, p) => { const g = gun(S, p); return g === undefined ? 1 : KINDS[K(g)].gun; };
export function dist(S, a, b) {
  const l = alive(S), d = Math.abs(l.indexOf(a) - l.indexOf(b));
  return Math.max(1, Math.min(d, l.length - d) + (has(S, b, 'mustang') + (S.P[b].char === 'courier')) - (has(S, a, 'scope') + (S.P[a].char === 'hunter')));
}
const as = (S, p, c, want) => K(c) === want || (S.P[p].char === 'trickster' && ((want === 'bang' && K(c) === 'missed') || (want === 'missed' && K(c) === 'bang')));
export const usable = (S, p, want) => S.P[p].hand.filter((c) => c !== null && as(S, p, c, want));

// 지금 이 카드를 낼 수 있나? false | true(대상 없음) | [대상...]
export function playable(S, p, c) {
  const me = S.P[p], k = K(c), ot = others(S, p);
  if (as(S, p, c, 'bang') && k !== 'bang' || k === 'bang') {
    if (S.bangs && me.char !== 'veteran' && !has(S, p, 'volcanic')) return false;
    const t = ot.filter((q) => dist(S, p, q) <= range(S, p));
    return t.length ? t : false;
  }
  const loot = (q) => S.P[q].hand.length + S.P[q].table.length > 0;
  let t;
  switch (k) {
    case 'missed': return false;
    case 'beer': return me.hp < me.max && ot.length > 1;
    case 'saloon': return true;
    case 'panic': t = ot.filter((q) => dist(S, p, q) <= 1 && loot(q)); return t.length ? t : false;
    case 'cat': t = ot.filter(loot); return t.length ? t : false;
    case 'duel': return ot;
    case 'jail': t = ot.filter((q) => S.P[q].role !== 'sheriff' && !has(S, q, 'jail')); return t.length ? t : false;
  }
  return KINDS[k].eq ? !has(S, p, k) : true;
}

function flipDeck(S) {
  if (!S.deck.length) { const top = S.discard.pop(); S.deck = shuffle(S.discard); S.discard = top === undefined ? [] : [top]; }
  return S.deck.pop();
}
function draw(S, p, n) { for (let i = 0; i < n; i++) { const c = flipDeck(S); if (c === undefined) return; S.P[p].hand.push(c); } }
function lose(S, p, c) { const P = S.P[p]; for (const z of [P.hand, P.table]) { const i = z.indexOf(c); if (i >= 0) { z.splice(i, 1); return; } } }
const toss = (S, p, c) => { lose(S, p, c); S.discard.push(c); };
const label = (c) => `${SUITS[CARDS[c].s]}${CARDS[c].r}`;
function check(S, p, why, good) { // 카드 뒤집기
  const cs = [];
  for (let i = 0; i < (S.P[p].char === 'gambler' ? 2 : 1); i++) { const c = flipDeck(S); if (c !== undefined) { cs.push(c); S.discard.push(c); } }
  const ok = cs.some((c) => good(CARDS[c]));
  say(S, `${S.P[p].name}, ${why} 판정: ${cs.map(label).join(' ')} ${ok ? '성공' : '실패'}`);
  fx(S, 'check', { src: p, card: cs[cs.length - 1], ok });
  return ok;
}
const heart = (c) => c.s === 'H';
const push = (S, ...t) => { for (const x of t.reverse()) S.st.push(x); }; // 앞에 쓴 것부터 실행
const suspect = (S, a, b, w) => { // a가 b를 공격 → 공개 정보로만 의심도 계산 (+ 무법자 쪽, - 보안관 쪽)
  if (S.P[a].role === 'sheriff') return;
  const s = S.P[b].role === 'sheriff' ? w * 2 : S.P[b].sus > 0 ? -w * 0.6 : S.P[b].sus < 0 ? w * 0.6 : 0;
  S.P[a].sus = Math.max(-6, Math.min(6, S.P[a].sus + s));
};
const setAsk = (S, p, kind, o) => { S.ask = { p, kind, ...o }; };

const TASK = {
  start(S, { p }) {
    S.turn = p; S.bangs = 0; S.skip = false;
    fx(S, 'turn', { src: p });
    push(S, { t: 'dyn', p }, { t: 'jail', p }, { t: 'draw', p }, { t: 'play', p }, { t: 'drop', p }, { t: 'next', p });
  },
  dyn(S, { p }) {
    const c = S.P[p].table.find((x) => K(x) === 'dynamite');
    if (c === undefined) return;
    if (!check(S, p, '다이너마이트', (x) => !(x.s === 'S' && R.indexOf(x.r) < 8))) {
      toss(S, p, c); say(S, `쾅! ${S.P[p].name} 앞에서 다이너마이트가 터졌습니다.`); fx(S, 'boom', { tgt: p, card: c });
      push(S, { t: 'hurt', p, n: 3, src: null });
    } else { lose(S, p, c); S.P[after(S, p)].table.push(c); }
  },
  jail(S, { p }) {
    const c = S.P[p].table.find((x) => K(x) === 'jail');
    if (S.skip || c === undefined) return;
    toss(S, p, c);
    if (!check(S, p, '감옥', heart)) { S.skip = true; say(S, `${iga(S.P[p].name)} 감옥에서 차례를 쉽니다.`); }
  },
  draw(S, { p }) {
    if (S.skip) return;
    const me = S.P[p];
    if (me.char === 'robber') { const t = others(S, p).filter((q) => S.P[q].hand.length); if (t.length) return setAsk(S, p, 'robber', { targets: t }); }
    if (me.char === 'miner' && S.discard.length) return setAsk(S, p, 'miner');
    if (me.char === 'keeper') { const cards = []; for (let i = 0; i < 3; i++) { const c = flipDeck(S); if (c !== undefined) cards.push(c); } return setAsk(S, p, 'keeper', { cards }); }
    draw(S, p, 2);
    if (me.char === 'blaster') { const c = me.hand[me.hand.length - 1]; say(S, `${me.name}, 두 번째 카드 공개: ${label(c)}`); if (red(c)) draw(S, p, 1); }
  },
  play(S, { p }) { if (!S.skip) setAsk(S, p, 'play'); },
  drop(S, { p }) { const n = S.P[p].hand.length - S.P[p].hp; if (!S.skip && n > 0) setAsk(S, p, 'drop', { n }); },
  next(S, { p }) { push(S, { t: 'start', p: after(S, p) }); },

  // 총격: need장만큼 피해야 한다
  shot(S, { p, src, need, first }) {
    if (!S.P[p].alive) return;
    if (first) for (const on of [has(S, p, 'barrel'), S.P[p].char === 'trainer'])
      if (on && need > 0 && check(S, p, on && has(S, p, 'barrel') ? '술통' : '몸 숨기기', heart)) need--;
    if (need > 0) setAsk(S, p, 'dodge', { n: need, src }); else say(S, `${iga(S.P[p].name)} 총알을 피했습니다.`);
  },
  indian(S, { p, src }) { if (S.P[p].alive) setAsk(S, p, 'indian', { src }); },
  duel(S, { p, foe, src }) { setAsk(S, p, 'duel', { foe, src }); },
  store(S, { order }) {
    if (!S.store.length) { S.store = null; return; }
    const [p, ...rest] = order;
    push(S, { t: 'store', order: rest });
    if (S.store.length === 1) take(S, p, S.store[0]); else setAsk(S, p, 'store');
  },
  hurt(S, { p, n, src }) {
    if (!S.P[p].alive) return;
    S.P[p].hp -= n; say(S, `${iga(S.P[p].name)} 생명 ${n}을 잃었습니다.`); fx(S, 'hurt', { tgt: p, src, n });
    push(S, { t: 'dying', p, src }, { t: 'scar', p, n, src });
  },
  dying(S, { p, src }) {
    const me = S.P[p]; if (me.hp > 0) return;
    const beers = alive(S).length > 2 ? me.hand.filter((c) => K(c) === 'beer').length : 0;
    const most = me.char === 'doctor' ? beers + Math.floor((me.hand.length - beers) / 2) : beers;
    if (me.hp + most > 0) setAsk(S, p, 'save', { src }); else die(S, p, src);
  },
  scar(S, { p, n, src }) {
    const me = S.P[p]; if (!me.alive) return;
    if (me.char === 'smith') draw(S, p, n);
    if (me.char === 'drifter' && src !== null && src !== p) for (let i = 0; i < n && S.P[src].hand.length; i++) steal(S, p, src, null);
  },
};

function steal(S, p, q, c) { const h = S.P[q].hand; if (c === null) c = h[rnd(h.length)]; lose(S, q, c); S.P[p].hand.push(c); }
function take(S, p, c) { S.store.splice(S.store.indexOf(c), 1); S.P[p].hand.push(c); say(S, `${iga(S.P[p].name)} 잡화점에서 ${KINDS[K(c)].n} 카드를 골랐습니다.`); }

function die(S, p, src) {
  const d = S.P[p]; d.alive = false; d.hp = 0;
  say(S, `${iga(d.name)} 쓰러졌습니다. 정체는 ${ROLES[d.role].n}!`); fx(S, 'dead', { tgt: p, src });
  const all = [...d.hand, ...d.table]; d.hand = []; d.table = [];
  const v = S.P.findIndex((x) => x.alive && x.char === 'undertaker');
  if (v >= 0) S.P[v].hand.push(...all); else S.discard.push(...all);
  const l = alive(S), role = (r) => l.some((i) => S.P[i].role === r);
  if (!role('sheriff')) S.winner = l.length === 1 && role('renegade') ? 'renegade' : 'outlaw';
  else if (!role('outlaw') && !role('renegade')) S.winner = 'law';
  if (S.winner) { say(S, { law: '보안관 편의 승리!', outlaw: '무법자의 승리!', renegade: '배신자의 승리!' }[S.winner]); S.st = []; return; }
  if (src !== null && src !== p && S.P[src].alive) {
    if (d.role === 'outlaw') { draw(S, src, 3); say(S, `${iga(S.P[src].name)} 현상금으로 3장을 뽑았습니다.`); }
    if (d.role === 'deputy' && S.P[src].role === 'sheriff') {
      for (const c of [...S.P[src].hand, ...S.P[src].table]) toss(S, src, c);
      say(S, '보안관이 부관을 쏴서 카드를 모두 버립니다.');
    }
  }
  if (S.turn === p) S.skip = true;
}

function run(S) {
  while (!S.ask && !S.winner && S.st.length) {
    if (['play', 'drop', 'next'].includes(S.st[S.st.length - 1].t))
      S.P.forEach((x, i) => { if (x.alive && x.char === 'rancher' && !x.hand.length) draw(S, i, 1); });
    const t = S.st.pop(); TASK[t.t](S, t);
  }
  return S;
}

export const won = (S, p) => !!S.winner && (S.winner === 'law' ? ['sheriff', 'deputy'].includes(S.P[p].role) : S.winner === S.P[p].role);

// 답 처리. 잘못된 답이면 상태를 바꾸지 않고 false.
export function act(S, p, a) {
  const q = S.ask;
  if (!q || q.p !== p || !a || S.winner) return false;
  const me = S.P[p], ids = Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
  const mine = (n) => ids.length === n && ids.every((c) => me.hand.includes(c));
  const go = () => { S.ask = null; return true; };
  const heal2 = () => { ids.forEach((c) => toss(S, p, c)); me.hp++; say(S, `${iga(me.name)} 카드 2장을 버리고 생명 1을 회복했습니다.`); fx(S, 'heal', { tgt: p }); };
  switch (q.kind) {
    case 'play':
      if (a.type === 'end') { go(); break; }
      if (a.type === 'heal') { if (me.char !== 'doctor' || me.hp >= me.max || !mine(2)) return false; go(); push(S, { t: 'play', p }); heal2(); break; }
      if (a.type !== 'card' || !me.hand.includes(a.card)) return false;
      { const ok = playable(S, p, a.card); if (!ok || (Array.isArray(ok) && !ok.includes(a.target))) return false;
        const pick = KINDS[K(a.card)].pick;
        if (pick && !(a.pick === 'hand' ? S.P[a.target].hand.length : S.P[a.target].table.includes(a.pick))) return false; }
      go(); push(S, { t: 'play', p }); playCard(S, p, a);
      break;
    case 'drop': if (!mine(q.n)) return false; go(); ids.forEach((c) => toss(S, p, c)); say(S, `${iga(me.name)} ${q.n}장을 버렸습니다.`); break;
    case 'dodge': case 'indian': case 'duel': {
      const n = q.kind === 'dodge' ? q.n : 1, want = q.kind === 'dodge' ? 'missed' : 'bang';
      if (ids.length && !(mine(n) && ids.every((c) => as(S, p, c, want)))) return false;
      go();
      if (ids.length) {
        ids.forEach((c) => toss(S, p, c)); fx(S, 'reply', { src: p, card: ids[0] });
        say(S, `${iga(me.name)} ${KINDS[K(ids[0])].n}${n > 1 ? ` ${n}장` : ''} 카드로 ${q.kind === 'duel' ? '맞섰습니다' : '막았습니다'}.`);
        if (q.kind === 'duel') push(S, { t: 'duel', p: q.foe, foe: p, src: q.src });
      } else push(S, { t: 'hurt', p, n: 1, src: q.src === p ? null : q.src }); // 스스로 건 결투에서 지면 가해자 없음
      break;
    }
    case 'save':
      if (ids.length === 0) { go(); die(S, p, q.src); break; }
      if (me.char === 'doctor' && mine(2)) { go(); heal2(); }
      else if (mine(1) && K(ids[0]) === 'beer' && alive(S).length > 2) { go(); toss(S, p, ids[0]); me.hp++; say(S, `${iga(me.name)} 맥주로 버텼습니다.`); fx(S, 'heal', { tgt: p, card: ids[0] }); }
      else return false;
      push(S, { t: 'dying', p, src: q.src });
      break;
    case 'store': if (!S.store.includes(a.card)) return false; go(); take(S, p, a.card); break;
    case 'robber':
      if (a.target !== undefined && !q.targets.includes(a.target)) return false;
      go();
      if (a.target !== undefined) { steal(S, p, a.target, null); say(S, `${iga(me.name)} ${S.P[a.target].name}의 손패 1장을 가져갔습니다.`); draw(S, p, 1); } else draw(S, p, 2);
      break;
    case 'miner':
      go();
      if (a.discard) { const c = S.discard.pop(); me.hand.push(c); say(S, `${iga(me.name)} 버린 ${KINDS[K(c)].n} 카드를 주웠습니다.`); draw(S, p, 1); } else draw(S, p, 2);
      break;
    case 'keeper': // 돌려놓을 한 장
      if (!q.cards.includes(a.card)) return false;
      go(); S.deck.push(a.card); me.hand.push(...q.cards.filter((c) => c !== a.card)); break;
    default: return false;
  }
  run(S); return true;
}

function playCard(S, p, a) {
  const me = S.P[p], c = a.card, q = a.target, k = K(c) === 'missed' ? 'bang' : K(c), kd = KINDS[k];
  say(S, `${me.name}: ${kd.n}${q !== undefined && kd.tgt ? ` → ${S.P[q].name}` : ''}`);
  fx(S, 'card', { src: p, tgt: kd.tgt ? q : undefined, card: c });
  if (kd.eq) {
    lose(S, p, c);
    if (kd.gun) { const g = gun(S, p); if (g !== undefined) toss(S, p, g); }
    if (k === 'jail') suspect(S, p, q, 1);
    S.P[k === 'jail' ? q : p].table.push(c);
    return;
  }
  toss(S, p, c);
  const each = (t) => push(S, ...others(S, p).map((x) => ({ ...t, p: x, src: p })));
  switch (k) {
    case 'bang': S.bangs++; suspect(S, p, q, 1.5); push(S, { t: 'shot', p: q, src: p, need: me.char === 'sharp' ? 2 : 1, first: true }); break;
    case 'gatling': each({ t: 'shot', need: 1, first: true }); break;
    case 'indians': each({ t: 'indian' }); break;
    case 'duel': suspect(S, p, q, 1.5); push(S, { t: 'duel', p: q, foe: p, src: p }); break;
    case 'beer': me.hp++; break;
    case 'saloon': alive(S).forEach((i) => { S.P[i].hp = Math.min(S.P[i].max, S.P[i].hp + 1); }); break;
    case 'stage': draw(S, p, 2); break;
    case 'wells': draw(S, p, 3); break;
    case 'store': S.store = []; for (const _ of alive(S)) { const x = flipDeck(S); if (x !== undefined) S.store.push(x); } push(S, { t: 'store', order: [p, ...others(S, p)] }); break;
    case 'panic': case 'cat': {
      if (a.pick === 'hand' || !['jail', 'dynamite'].includes(K(a.pick))) suspect(S, p, q, 1);
      const h = S.P[q].hand, x = a.pick === 'hand' ? h[rnd(h.length)] : a.pick;
      if (k === 'panic') steal(S, p, q, x); else toss(S, q, x);
      if (a.pick !== 'hand' || k === 'cat') say(S, `${S.P[q].name}의 ${KINDS[K(x)].n} 카드를 ${k === 'panic' ? '빼앗았습니다' : '버렸습니다'}.`);
    }
  }
}

// p에게 보여도 되는 정보만 남긴다
export function view(S, p) {
  const q = S.ask;
  return {
    me: p, turn: S.turn, bangs: S.bangs, winner: S.winner, log: S.log, fx: S.fx, store: S.store, deck: S.deck.length, discard: S.discard.slice(-1),
    ask: q && (q.p === p ? q : { p: q.p, kind: q.kind }),
    P: S.P.map((x, i) => ({ ...x, hand: i === p || S.winner ? x.hand : x.hand.map(() => null), role: i === p || !x.alive || S.winner || x.role === 'sheriff' ? x.role : null })),
  };
}

/* ---------- AI: 사람과 같은 view만 본다 ---------- */
// 무법자 입장에서 공개된 정체만 세어 q가 확실한 동료(1)인지 적(-1)인지, 모르면 0
export function sure(V, q) {
  if (V.P[V.me].role !== 'outlaw' || q === V.me || V.P[q].role === 'sheriff') return 0;
  const rc = roleCount(V.P.length), left = (r) => rc[r] - V.P.filter((x) => !x.alive && x.role === r).length;
  return left('renegade') + left('deputy') === 0 ? 1 : left('outlaw') === 1 ? -1 : 0;
}
function hate(V, q) { // 클수록 적
  const p = V.me, me = V.P[p], o = V.P[q], l = alive(V), sh = o.role === 'sheriff', s = o.sus;
  if (l.length === 2) return 10;
  const k = sure(V, q);
  if (k) return k > 0 ? -5 : 3;
  if (me.role === 'outlaw') return sh ? 10 : s < 0 ? 3 - s : s > 0 ? -5 : 0.3;
  if (me.role === 'renegade') {
    const dead = (r) => V.P.filter((x) => !x.alive && x.role === r).length;
    const out = roleCount(V.P.length).outlaw - dead('outlaw');
    if (sh) return -3;
    const law = 1 + roleCount(V.P.length).deputy - dead('deputy');
    if (!out) return 5;
    // 센 쪽을 먼저 깎아 균형을 맞춘다
    return out > law || (out === law && V.P.length > 5) ? (s > 0 ? 4 + s : 0.5) : (s < 0 ? 4 - s : 0.5);
  }
  if (sh) return -100;
  const dep = roleCount(V.P.length).deputy - V.P.filter((x) => !x.alive && x.role === 'deputy').length - (me.role === 'deputy' ? 1 : 0);
  if (dep <= 0) return 6 + s;
  return s > 0 ? 4 + s : s < 0 ? -5 : 0.5;
}
const WORTH = { missed: 7, beer: 8, bang: 6, wells: 9, stage: 8, gatling: 6, indians: 5, duel: 5, panic: 6, cat: 6, store: 4, saloon: 3, barrel: 7, mustang: 6, scope: 5, jail: 4, dynamite: 1, volcanic: 5, schofield: 4, remington: 5, carbine: 6, winchester: 6 };
const worth = (V, c) => { const p = V.me, k = K(c), g = KINDS[k].gun; if (g && g <= range(V, p)) return 0.5; if (KINDS[k].eq && has(V, p, k)) return 0.5; return WORTH[k]; };
const low = (V, cs) => [...cs].sort((a, b) => worth(V, a) - worth(V, b));

export function decide(V) {
  const p = V.me, me = V.P[p], q = V.ask, hand = me.hand;
  const foes = others(V, p).map((i) => [i, hate(V, i)]).sort((a, b) => b[1] - a[1] || V.P[a[0]].hp - V.P[b[0]].hp);
  const h = Object.fromEntries(foes);
  switch (q.kind) {
    case 'dodge': { const u = low(V, usable(V, p, 'missed')); return { cards: u.length >= q.n ? u.slice(0, q.n) : [] }; }
    case 'indian': return { cards: low(V, usable(V, p, 'bang')).slice(0, 1) };
    case 'duel': return { cards: h[q.foe] < -50 ? [] : low(V, usable(V, p, 'bang')).slice(0, 1) };
    case 'save': { const b = hand.find((c) => K(c) === 'beer'); return { cards: b !== undefined && alive(V).length > 2 ? [b] : low(V, hand).slice(0, 2) }; }
    case 'drop': return { cards: low(V, hand).slice(0, q.n) };
    case 'store': return { card: low(V, V.store).pop() };
    case 'keeper': return { card: low(V, q.cards)[0] };
    case 'miner': return { discard: worth(V, V.discard[0]) >= 6 };
    case 'robber': { const t = foes.find(([i, x]) => x > 0 && q.targets.includes(i)); return t ? { target: t[0] } : {}; }
  }
  // 내 차례
  const can = hand.map((c) => [c, playable(V, p, c)]).filter(([, t]) => t);
  const of = (k) => can.find(([c]) => K(c) === k);
  const best = (t, min = 0) => { const f = foes.find(([i, x]) => t.includes(i) && x > min); return f && f[0]; };
  const use = (c, target, pick) => ({ type: 'card', card: c, target, pick });
  for (const k of ['wells', 'stage']) if (of(k)) return use(of(k)[0]);
  for (const [c] of can) {
    const k = K(c), g = KINDS[k].gun;
    if (g && g > range(V, p) || k === 'volcanic' && range(V, p) === 1 && gun(V, p) === undefined || ['barrel', 'mustang', 'scope'].includes(k)) return use(c);
  }
  if (of('beer')) return use(of('beer')[0]);
  if (me.char === 'doctor' && me.hp < me.max && (hand.length > me.hp || me.hp === 1) && hand.length > 2) return { type: 'heal', cards: low(V, hand).slice(0, 2) };
  if (of('store')) return use(of('store')[0]);
  const pals = foes.map(([i]) => i).filter((i) => sure(V, i) > 0), boss = V.P.findIndex((x) => x.role === 'sheriff');
  for (const k of ['panic', 'cat']) { // 확실한 동료의 감옥을 없애 준다
    const x = of(k), t = x && pals.find((i) => x[1].includes(i) && has(V, i, 'jail'));
    if (t !== undefined) return use(x[0], t, V.P[t].table.find((c) => K(c) === 'jail'));
  }
  for (const k of ['panic', 'cat']) {
    const x = of(k); if (!x) continue;
    const t = best(x[1]); if (t === undefined) continue;
    if (pals.length && t === boss) { // 동료도 쏘기 쉽게 보안관의 방어부터 벗긴다
      const c = ['barrel', 'mustang'].map((n) => V.P[t].table.find((y) => K(y) === n)).find((y) => y !== undefined);
      if (c !== undefined) return use(x[0], t, c);
    }
    const good = low(V, V.P[t].table.filter((c) => !['jail', 'dynamite'].includes(K(c)))).pop();
    if (good !== undefined && (K(good) !== 'volcanic' || !V.P[t].hand.length)) return use(x[0], t, good);
    if (V.P[t].hand.length) return use(x[0], t, 'hand');
  }
  if (of('jail')) { const t = best(of('jail')[1], 1); if (t !== undefined) return use(of('jail')[0], t); }
  const mood = foes.reduce((a, [i, x]) => a + (x < -50 ? (V.P[i].hp < 3 ? -30 : -4) : x), 0);
  const risky = V.P[boss].hp > 1 && pals.some((i) => V.P[i].hp === 1); // 동료가 쓰러질 전체 공격은 참는다
  for (const k of ['indians', 'gatling']) if (of(k) && mood > 0 && !risky) return use(of(k)[0]);
  if (of('duel') && usable(V, p, 'bang').length) { const t = best(of('duel')[1], 0.9); if (t !== undefined) return use(of('duel')[0], t); }
  const b = can.filter(([c]) => as(V, p, c, 'bang')).sort((x, y) => worth(V, x[0]) - worth(V, y[0]))[0];
  if (b && (K(b[0]) === 'bang' || me.hp > 2)) { const t = best(b[1], hand.length > me.hp ? 0.4 : 0.55); if (t !== undefined) return use(b[0], t); }
  if (of('saloon') && me.hp < me.max && mood < 6) return use(of('saloon')[0]);
  if (of('dynamite') && me.role !== 'sheriff' && me.hp > 3 && hand.length > me.hp) return use(of('dynamite')[0]);
  return { type: 'end' };
}
