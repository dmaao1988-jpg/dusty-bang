import * as emo from '../emote.js';
import { RES, COST, LIMIT, WIN, BASKET, OFFERS, LAST, CARDS, GOALS, EDGES, CORNERS, HEX, SPOT, LAKE, TILES, NC, newGame, act, decide, view, SLIP, houses, roads, openCorner, canPath, canHouse, canBig, rate, points, victims, count, progress, fair, text, stir } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem('kd-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('kd-' + k) : localStorage.setItem('kd-' + k, v); } catch {} } };
const img = (n) => `<img src="img/${n}.webp" alt="">`;
const sum = (a) => a.reduce((x, y) => x + y, 0), zero = () => [0, 0, 0, 0, 0], five = [0, 1, 2, 3, 4];
const BOTS = ['에드윈', '로즈', '가레스'];
const ico = (r) => `<img class="ico" src="img/r${r}.webp" alt="">`;
const price = (c) => `<span class="price">${c.map((k, r) => (k ? ico(r) + (k > 1 ? `<i>${k}</i>` : '') : '')).join('')}</span>`;
const pack = (c) => c.map((k, r) => (k ? `<span class="it r${r}">${ico(r)}${RES[r]} ${k}</span>` : '')).join('');

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let tool = null, spotC = null, drop = zero(), T = null, lastFx = 0, lastAsk = '', timer = 0, big = false;
let ws = null, room = null, net = null, due = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let size = +store.get('size') || 3, level = SLIP[store.get('level')] === undefined ? 'mid' : store.get('level');
const LEVELS = { easy: '쉬움', mid: '보통', hard: '어려움' };
const levels = (v) => `<div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, n]) => `<button data-level="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const seg = (n, min = 2) => `<div class="seg" role="group" aria-label="인원">${[2, 3, 4].map((i) => `<button data-size="${i}" aria-pressed="${i === n}" ${i < min ? 'disabled' : ''}>${i}명</button>`).join('')}</div>`;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>호수의 왕국</h1></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="영주" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${seg(size)}${levels(level)}
        <div class="row2">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn main" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row2"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법</button>
    </div></div>`;
}
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '영주'; };

/* ---------- 싱글 ---------- */
function solo(saved) {
  S = saved || newGame([{ name: myName() }, ...BOTS.slice(0, size - 1).map((name) => ({ name, ai: true }))]);
  if (!saved) S.level = level;
  mode = 'solo'; start(S.fx.n); soloStep();
}
const PACE = { play: 1100, roll: 700, setup: 700, cat: 1000, offer: 450, pick: 700, drop: 500 };
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.turn) hurry = -1;
  V = view(S, 0); render(); clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) timer = setTimeout(() => { act(S, S.ask.p, decide(view(S, S.ask.p), SLIP[S.level] ?? 0)); soloStep(); }, hurry === S.turn ? 200 : PACE[S.ask.kind]);
}

/* ---------- 온라인 ---------- */
function connect(code, create) {
  leave(); room = code; mode = 'net';
  let token = store.get('token'); if (!token) { token = crypto.randomUUID(); store.set('token', token); }
  const name = myName();
  const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${location.pathname}ws/${code}`);
  sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', token, name, create }));
  sock.onmessage = (e) => {
    if (ws !== sock) return;
    const m = JSON.parse(e.data);
    if (m.t === 'err') { toast(m.m); leave(); history.replaceState(null, '', location.pathname); return home(); }
    if (m.t === 'emo') { if (V && Number.isInteger(m.p)) emo.show(m.p, m.e, m.p === V.me); return; }
    if (m.t !== 'state') return;
    history.replaceState(null, '', location.pathname + '?room=' + code);
    const fresh = !net || !net.V !== !m.V; net = m; due = m.left ? Date.now() + m.left : 0; V = m.V;
    if (fresh) start(V ? V.fx.n : 0);
    V ? render() : lobby();
  };
  sock.onclose = () => { if (ws !== sock) return; toast('연결이 끊겨 다시 접속하고 있어요.'); setTimeout(() => ws === sock && connect(code, create && !net), 1500); };
}
function leave() { const w = ws; ws = null; net = null; room = null; w?.close(); }
const send = (m) => ws?.readyState === 1 ? ws.send(JSON.stringify(m)) : toast('아직 연결 중이에요.');
setInterval(() => { if (ws?.readyState === 1) ws.send('{"t":"ping"}'); }, 30000);
setInterval(() => { const e = $('#left'); if (e && due) e.textContent = Math.max(0, Math.ceil((due - Date.now()) / 1000)) + '초'; }, 500);
function lobby() {
  closeSheet();
  const host = net.me === net.host, bots = net.size - net.seats.length;
  app.innerHTML = `<div class="home"><div class="menu">
    <h1 style="font-size:30px;text-align:center">방 코드</h1><div class="code">${esc(room)}</div>
    <button class="btn" data-do="share">초대 링크 보내기</button>
    <section class="box"><h2>참가자</h2><ul class="seats">${net.seats.map((s, i) => `<li><b>${esc(s.name)}${i === net.me ? ' (나)' : ''}</b><span>${s.on ? (i === net.host ? '방장' : '접속 중') : '연결 끊김'}</span></li>`).join('')}${bots > 0 ? `<li class="bot"><b>빈자리 ${bots}개</b><span>AI가 채워요</span></li>` : ''}</ul>
    ${host ? seg(net.size, net.seats.length) + '<p>컴퓨터 난이도</p>' + levels(net.level) + '<button class="btn main" data-do="begin">게임 시작</button>' : `<p>컴퓨터 난이도: ${LEVELS[net.level]}</p><p>방장이 시작하기를 기다리고 있어요.</p>`}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}
const reply = (a) => {
  tool = null; spotC = null; drop = zero(); closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); }
  else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 지도: 땅은 한 번만 그리고, 위에 얹는 것만 다시 그린다 ---------- */
const M = 38, U = 100, MW = 5 * Math.sqrt(3) * U + 2 * M, MH = 8 * U + 2 * M;
const pos = ([x, y]) => [+(M + x * U).toFixed(1), +(M + y * U).toFixed(1)], at = (k) => pos(SPOT[k]), tile = (t) => pos(HEX[t]);
const hex = (s) => [[0, -1], [0.866, -0.5], [0.866, 0.5], [0, 1], [-0.866, 0.5], [-0.866, -0.5]].map(([x, y]) => `${(x * s).toFixed(1)},${(y * s).toFixed(1)}`).join(' ');
const pic = (n, x, y, w, h, c = '') => `<image ${c} href="img/${n}.webp" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
function ground() {
  const { kind, num, stall } = V.map, each = (f) => HEX.map((_, t) => `<g transform="translate(${tile(t)})">${f(t)}</g>`).join('');
  return `<svg id="map" viewBox="0 0 ${MW.toFixed(0)} ${MH}" role="group" aria-label="개척 지도"><defs><clipPath id="hex"><polygon points="${hex(96)}"/></clipPath><radialGradient id="sh"><stop offset=".35" stop-opacity=".6"/><stop offset="1" stop-opacity="0"/></radialGradient><radialGradient id="coin" cy=".3"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e3cfa2"/></radialGradient></defs>
    ${each(() => `<polygon points="${hex(128)}" fill="#02121c" opacity=".35" transform="translate(0 10)"/>`)}${each(() => `<polygon points="${hex(116)}" fill="#b89a63"/>`)}${each(() => `<polygon points="${hex(109)}" fill="#dcc492"/>`)}
    ${each((t) => pic(kind[t] < 0 ? 'lake' : 'f' + kind[t], -88, -101, 176, 202, 'clip-path="url(#hex)" preserveAspectRatio="xMidYMid slice"') + `<polygon id="g${t}" class="glow" points="${hex(91)}"/>` + num[t].map((n, i) => `<g class="num" transform="translate(${num[t].length > 1 ? (i ? 33 : -33) : 0} 6)"><circle r="31"/><text y="13">${n}</text></g>`).join(''))}
    ${Object.entries(stall).map(([k, r]) => { const [x, y] = at(k), [a, b] = tile(TILES[k].filter((t) => kind[t] >= 0).sort((t, u) => num[t].length - num[u].length)[0]), d = [(a - x) * 0.42, (b - y) * 0.42]; return `<g class="stall" transform="translate(${x + d[0]} ${y + d[1]})"><path d="M0 0L${-d[0]} ${-d[1]}"/><circle r="25"/>${pic('r' + r, -19, -19, 38, 38)}</g>`; }).join('')}
    <g id="dyn"></g></svg>`;
}
const piece = (p, b) => `<ellipse class="sh" cx="6" cy="17" rx="${b ? 52 : 44}" ry="20"/>${b ? pic('c' + p, -44, -84, 88, 115) : pic('h' + p, -38, -50, 76, 76)}`;
const bridge = (p, e) => { const [a, b] = EDGES[e].map(at); return `<g class="road" transform="translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI).toFixed(0)})"><rect class="rsh" x="-43" y="-12" width="86" height="28" rx="8"/>${pic('b' + p, -46, -15, 92, 30, 'preserveAspectRatio="none"')}</g>`; };
function dynamic() {
  const me = V.me, play = mine('play'), set = mine('setup'), [cx, cy] = tile(V.cat), rest = V.cat === LAKE, L = [], up = [];
  V.road.forEach((p, e) => { if (p !== null) L.push(bridge(p, e)); });
  V.house.forEach((h, k) => { if (h) up.push([at(k)[1], `<g class="hut" transform="translate(${at(k)})">${piece(h.p, h.big)}</g>`]); });
  if (set && spotC !== null) up.push([at(spotC)[1], `<g class="hut ghost" transform="translate(${at(spotC)})">${piece(me)}</g>`]);
  L.push(...up.sort((a, b) => a[0] - b[0]).map((x) => x[1])); // 아래쪽 건물이 위쪽 건물을 가리게
  L.push(`<g class="cat" style="transform:translate(${cx + (rest ? 0 : 46)}px,${cy + (rest ? 12 : 54)}px)"><ellipse class="lair" cy="20" rx="34" ry="14"/>${pic('bandit', -37, -62, 74, 92)}</g>`);
  const edge = (e) => { const [a, b] = EDGES[e].map(at); return `<g class="spot" data-e="${e}" role="button" aria-label="길 ${e + 1}"><path d="M${a[0] + (b[0] - a[0]) * 0.16} ${a[1] + (b[1] - a[1]) * 0.16}L${b[0] + (a[0] - b[0]) * 0.16} ${b[1] + (a[1] - b[1]) * 0.16}"/><circle class="tap" cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" r="42"/></g>`; };
  const corner = (k, c = '') => `<g class="spot ${c}" data-c="${k}" role="button" aria-label="모서리 ${k + 1}" transform="translate(${at(k)})"><circle class="dot" r="19"/><circle class="tap" r="49"/></g>`;
  const E = EDGES.map((_, e) => e), C = Array.from({ length: NC }, (_, k) => k);
  if (set && spotC === null) C.filter((k) => openCorner(V, k)).forEach((k) => L.push(corner(k)));
  if (set && spotC !== null) E.filter((e) => EDGES[e].includes(spotC) && V.road[e] === null).forEach((e) => L.push(edge(e)));
  if (play && (tool === 'path' || V.free)) E.filter((e) => canPath(V, me, e)).forEach((e) => L.push(edge(e)));
  if (play && tool === 'house') C.filter((k) => canHouse(V, me, k)).forEach((k) => L.push(corner(k)));
  if (play && tool === 'big') C.filter((k) => canBig(V, me, k)).forEach((k) => L.push(corner(k, 'up')));
  if (mine('cat')) V.map.kind.forEach((k, t) => { if (k >= 0 && t !== V.cat) L.push(`<polygon class="field" data-t="${t}" role="button" aria-label="${RES[k]} 땅" points="${hex(88)}" transform="translate(${tile(t)})"/>`); });
  $('#dyn').innerHTML = L.join('');
  V.map.num.forEach((n, t) => $('#g' + t).classList.toggle('lit', !!V.dice && t !== V.cat && n.some((x) => V.dice.includes(x))));
}

/* ---------- 게임판 ---------- */
function start(n) { tool = null; spotC = null; drop = zero(); lastFx = n; lastAsk = ''; app.innerHTML = ''; closeSheet(); }
const mine = (k) => !!V.ask && V.ask.p === V.me && !V.winner && (!k || V.ask.kind === k);
const has = (c) => c.every((x, r) => V.P[V.me].hand[r] >= x);
const anyEdge = () => EDGES.some((_, e) => canPath(V, V.me, e)), anyCorner = (f) => V.house.some((_, k) => f(V, V.me, k));
const why = { // 지금 못 하는 이유. 할 수 있으면 빈 값
  path: () => (roads(V, V.me) >= LIMIT.path ? '길을 다 놓았어요.' : !anyEdge() ? '길을 이을 곳이 없어요.' : !V.free && !has(COST.path) ? 1 : ''),
  house: () => (houses(V, V.me).filter((k) => !V.house[k].big).length >= LIMIT.house ? '집을 다 지었어요. 성으로 바꾸면 더 지을 수 있어요.' : !anyCorner(canHouse) ? '먼저 내 길을 빈 모서리까지 이으세요. 다른 집과 한 칸은 떨어져야 해요.' : !has(COST.house) ? 1 : ''),
  big: () => (!anyCorner(canBig) ? '성으로 바꿀 집이 없어요.' : !has(COST.big) ? 1 : ''),
  card: () => (!V.deck ? '모험 카드가 다 떨어졌어요.' : !has(COST.card) ? 1 : ''),
  soothe: () => (V.map.kind[V.cat] < 0 ? '도적은 지금 호수 은신처에 있어요.' : !has(COST.soothe) ? 1 : ''),
  offer: () => (V.offers >= OFFERS ? `흥정은 한 차례에 ${OFFERS}번까지예요.` : !sum(V.P[V.me].hand) ? '줄 자원이 없어요.' : ''),
  bank: () => (!five.some((r) => V.P[V.me].hand[r] >= rate(V, V.me, r)) ? '같은 자원이 3개 모이면 쓸 수 있어요. 좌판 옆에 집이 있으면 2개예요.' : ''),
};
const NAME = { path: '길', house: '집', big: '성', card: '모험 카드', soothe: '달래기', offer: '흥정', bank: '장터' };

function render() {
  const me = V.P[V.me], n = V.P.length, foes = Array.from({ length: n - 1 }, (_, i) => (V.me + 1 + i) % n);
  const ask = JSON.stringify([V.ask, V.turn, V.round, V.fx.n, net?.step]);
  if (ask !== lastAsk) { lastAsk = ask; spotC = null; drop = zero(); if (!mine('play')) tool = null; if (sheet.dataset.kind === 'ask' || mine('offer') || mine('pick')) closeSheet(); }
  if (mine('offer') && !has(V.ask.want)) { const k = lastAsk; setTimeout(() => lastAsk === k && reply({ ans: 'no' }), 500); } // 줄 게 없으면 묻지 않고 넘긴다
  if (!$('#map')) {
    app.innerHTML = `<div class="game"><div class="bar" id="bar"></div><div class="foes" id="foes"></div><div class="goals" id="goals"></div><div class="wrap"><div class="land" id="land">${ground()}</div><button class="zoom" data-do="zoom" aria-label="지도 크게 보기">크게</button></div><div id="ask"></div><div class="self" id="p${V.me}"></div><div id="acts"></div></div>`;
    $('#land').classList.toggle('big', big);
  }
  $('#bar').innerHTML = `<b>${mode === 'net' ? '방 ' + esc(room) : '호수의 왕국'}</b><span>${V.round ? V.round + '바퀴' : '자리 잡기'}</span><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}`;
  $('#foes').innerHTML = foes.map(foe).join('');
  $('#goals').innerHTML = V.goals.map((g) => { const [a, b] = progress(V, V.me, g.id); return `<button data-do="wishes" class="${g.by === null ? '' : 'done p' + g.by}"><b>${GOALS[g.id].n}</b><small>${g.by === null ? `나 ${Math.min(a, b)}/${b}` : g.by === V.me ? '내가 달성!' : esc(V.P[g.by].name) + ' 달성'}</small></button>`; }).join('');
  dynamic(); $('#ask').innerHTML = prompt();
  $('#p' + V.me).innerHTML = `<button class="pts p${V.me} ${V.turn === V.me && !V.winner ? 'on' : ''}" data-who="${V.me}"><b>${points(V, V.me)}</b>/${WIN}점</button>${me.hand.map((k, r) => `<button class="res r${r} ${k ? '' : 'z'} ${drop[r] ? 'pick' : ''}" data-res="${r}" aria-label="${RES[r]} ${k}개">${ico(r)}<b>${k - drop[r]}</b><small>${RES[r]}</small></button>`).join('')}`;
  const on = mine('play') && !V.free, buy = (k, sub) => `<button class="act ${on && !why[k]() ? '' : 'no'} ${tool === k ? 'sel' : ''}" data-act="${k}"><b>${NAME[k]}</b>${sub}</button>`;
  $('#acts').innerHTML = '<div class="acts buy">' + ['path', 'house', 'big', 'card'].map((k) => buy(k, price(COST[k]))).join('') + '</div><div class="acts">' + buy('offer', '<small>사람과 교환</small>') + buy('bank', '<small>3개 → 1개</small>') + buy('soothe', price(COST.soothe)) + `<button class="act mycards ${me.cards.length ? '' : 'no'}" data-do="cards"><b>내 카드</b><small>${me.cards.length}장</small></button></div>`;
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (V.winner) { if (sheet.hidden) result(); } else if (sheet.hidden) { if (mine('offer') && has(V.ask.want)) offerSheet(); else if (mine('pick')) pickSheet(); }
}
function foe(i) {
  const p = V.P[i], off = mode === 'net' && net.seats[i] && !net.seats[i].on;
  return `<button class="foe p${i} ${V.turn === i && !V.winner ? 'on' : ''}" data-who="${i}" id="p${i}"><img src="img/h${i}.webp" alt=""><span class="hd"><span>${esc(p.name)}${off ? ' (끊김)' : ''}</span><b>${points(V, i)}</b></span><small>자원${count(p)} 카드${p.cn}</small></button>`;
}
const dice = () => (V.dice ? `<span class="dice ${stir(V.dice) ? 'cat' : ''}" aria-label="주사위 ${V.dice.join(', ')}">${V.dice.map((x) => `<i>${x}</i>`).join('')}</span>` : '');
function prompt() {
  const box = (t, d, b = '', my = true) => `<div class="ask ${my ? 'my' : ''}">${dice()}<p><b>${t}</b>${d}</p>${b}${my && mode === 'net' && due ? '<span id="left"></span>' : ''}</div>`;
  const btn = (d, t, c = '', dis) => `<button class="btn ${c}" data-do="${d}" ${dis ? 'disabled' : ''}>${t}</button>`, last = esc(V.log[V.log.length - 1]);
  if (V.winner) return box('게임 끝', last, btn('result', '결과'), false);
  if (!mine()) return box(V.ask ? `${esc(V.P[V.ask.p].name)} ${V.ask.kind === 'offer' ? '고민 중' : '차례'}` : '기다리는 중', last, '', false);
  switch (V.ask.kind) {
    case 'setup': return spotC === null ? box(`${houses(V, V.me).length ? '두' : '첫'} 번째 집 자리를 고르세요`, '여러 땅에 닿을수록 자원이 많이 나와요.') : box('이어서 첫 길을 고르세요', '집에서 뻗는 방향이에요.', btn('unspot', '다시', 'line'));
    case 'roll': return box('내 차례예요', '나온 두 숫자의 땅에서 자원이 나와요.', btn('roll', '주사위', 'main'));
    case 'cat': return box('도적을 보낼 땅을 누르세요', '그 땅은 쉬고, 옆집의 자원 1개를 가져와요.');
    case 'drop': return box(`자원 ${V.ask.n}개를 내려놓으세요`, `바구니에는 ${BASKET}개까지만 담아요.`, (sum(drop) ? btn('undrop', '취소', 'line') : '') + btn('drop', `${sum(drop)}/${V.ask.n}`, 'main', sum(drop) !== V.ask.n));
    case 'offer': return has(V.ask.want) ? box('흥정이 들어왔어요', '', btn('offer', '보기', 'main')) : box('흥정이 들어왔어요', '줄 자원이 없어서 넘어가요.');
    case 'pick': return box('흥정 대답이 왔어요', '', btn('pick', '보기', 'main'));
  }
  if (V.free) return box(`공짜 길 ${V.free}칸`, '놓을 곳을 누르세요.', anyEdge() ? '' : btn('end', '차례 끝', 'main'));
  if (tool) return box(`${NAME[tool]} 놓을 곳을 누르세요`, '반짝이는 곳에 놓을 수 있어요.', btn('untool', '취소', 'line'));
  return box('무엇을 할까요?', last, btn('end', '차례 끝', 'main'));
}

/* ---------- 연출 ---------- */
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function animate(f) {
  $('#p' + f.p)?.classList.add('hit'); if (still) return;
  const mid = (e) => { const r = e?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; };
  const fly = (html, from, to, delay = 0) => { if (!from || !to) return; const e = document.createElement('div'); e.className = 'fly'; e.innerHTML = html; document.body.append(e); const w = e.offsetWidth / 2, pos = ([x, y], s) => `translate(${x - w}px,${y - w}px) scale(${s})`;
    e.animate([{ transform: pos(from, 0.6), opacity: 0 }, { transform: pos(from, 1.25), opacity: 1, offset: 0.3 }, { transform: pos(to, 0.7), opacity: 0.3 }], { duration: 950, delay, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => e.remove(); };
  if (f.kind === 'roll') {
    const d = document.createElement('div'); d.className = 'pop'; d.innerHTML = f.d.map((x) => `<i>${x}</i>`).join(''); $('.wrap').append(d); setTimeout(() => d.remove(), 1100);
    f.gain.forEach((g, p) => g.forEach((k, r) => { if (!k) return; const t = V.map.kind.findIndex((x, i) => x === r && i !== V.cat && V.map.num[i].some((y) => f.d.includes(y)) && CORNERS[i].some((c) => V.house[c]?.p === p)); fly(ico(r) + (k > 1 ? `<b>${k}</b>` : ''), mid($('#g' + t)), mid(p === V.me ? $(`[data-res="${r}"]`) : $('#p' + p)), 450 + r * 70); }));
  }
  if (f.kind === 'cat' && f.tgt !== undefined) fly('<b>1장</b>', mid($('#p' + f.tgt)), mid($('#p' + f.p)), 200);
  if (f.kind === 'trade') { fly('⇄', mid($('#p' + f.p)), mid($('#p' + f.tgt))); fly('⇄', mid($('#p' + f.tgt)), mid($('#p' + f.p))); }
  if (f.kind === 'card') fly(img('back'), mid($('#land')), mid($('#p' + f.p)));
  if (f.kind === 'use') { const d = document.createElement('div'); d.className = 'pop card'; d.innerHTML = `${img(f.k)}<b>${CARDS[f.k].n}</b>`; $('.wrap').append(d); setTimeout(() => d.remove(), 1500); }
  if (f.kind === 'goal') toast(`${V.P[f.p].name}: 소원 '${GOALS[f.id].n}' 달성! +2점`);
}

/* ---------- 이모티콘 ---------- */
let hurry = -1;
emo.init((e) => { // 내가 이모티콘을 골랐을 때
  if (!V) return;
  if (mode === 'net') return send({ t: 'emo', e });
  emo.show(V.me, e, true);
  const bots = V.P.flatMap((p, i) => (i !== V.me && p.ai ? [i] : [])), turn = V.ask && bots.includes(V.ask.p) ? V.ask.p : bots[Math.floor(Math.random() * bots.length)];
  if (e === emo.E.hurry && V.ask && V.ask.p !== V.me) { hurry = V.turn; soloStep(); } // 재촉하면 그 차례는 빨리 둔다
  if (turn !== undefined) emo.answer(turn, e);
});
function mood(f) { // AI가 상황에 맞게 가끔 표정을 짓는다
  const { thanks, good, tease, laugh, smug, cry, angry, wow } = emo.E, P = V.P, o = [], add = (i, p, list) => { if (P[i].ai) o.push([i, p, list]); }, rest = P.flatMap((_, i) => (i !== f.p ? [i] : []));
  if (V.winner) P.forEach((_, i) => add(i, 0.8, V.winner.includes(i) ? [laugh, smug] : [good, cry]));
  else if (f.kind === 'goal') { add(f.p, 0.8, [laugh, smug]); rest.forEach((i) => add(i, 0.3, [cry, wow, good])); }
  else if (f.kind === 'cat' && f.tgt !== undefined) { add(f.tgt, 0.5, [angry, cry]); add(f.p, 0.3, [tease, laugh]); }
  else if (f.kind === 'trade') { add(f.p, 0.35, [thanks]); add(f.tgt, 0.25, [thanks, good]); }
  else if (f.kind === 'build' && f.big) { add(f.p, 0.3, [smug, laugh]); rest.forEach((i) => add(i, 0.15, [wow, good])); }
  emo.react([V.log[V.log.length - 1], f.n, V.deck].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
const chooser = (key, a, stock) => `<div class="five">${five.map((r) => `<button class="res r${r} ${a[r] ? 'pick' : ''} ${stock && !stock[r] ? 'z' : ''}" data-set="${key}" data-r="${r}" aria-label="${RES[r]} ${a[r]}개">${ico(r)}<b>${a[r]}</b><small>${stock ? '보유 ' + stock[r] : RES[r]}</small></button>`).join('')}</div>`;
function trade(counter) { // 흥정 창 (역제안도 같은 창)
  T ??= { give: zero(), want: zero(), counter };
  openSheet(`<h2>${T.counter ? '이렇게 바꾸자고 하기' : '흥정하기'}</h2><p>누를 때마다 1개씩 늘어요. 4개까지 담을 수 있어요.</p><p><b>내가 줄 것</b></p>${chooser('give', T.give, V.P[V.me].hand)}<p><b>내가 받을 것</b></p>${chooser('want', T.want)}
    <div class="btns"><button class="btn line" data-do="tclear">비우기</button><button class="btn main" data-do="tsend" ${fair(T.give, T.want) && has(T.give) ? '' : 'disabled'}>${T.counter ? '제안하기' : '모두에게 물어보기'}</button></div>${closeBtn}`, 'ask');
}
function offerSheet() {
  const q = V.ask, h = V.P[V.me].hand;
  openSheet(`<h2>${esc(V.P[q.from].name)}의 흥정</h2><div class="deal"><div><small>내가 받아요</small>${pack(q.give)}</div><em>⇄</em><div><small>내가 줘요</small>${pack(q.want)}</div></div><p>내 자원: ${text(h) || '없음'}</p>
    <div class="btns"><button class="btn line" data-do="no">싫어요</button><button class="btn" data-do="counter">다르게 제안</button><button class="btn main" data-do="yes">좋아요</button></div>`, 'ask');
}
function pickSheet() {
  openSheet(`<h2>누구와 바꿀까요?</h2>${V.ask.list.map((d, i) => `<div class="deal"><div><small>${esc(V.P[d.q].name)}${d.counter ? '의 새 제안' : '에게 받아요'}</small>${pack(d.give)}</div><em>⇄</em><div><small>내가 줘요</small>${pack(d.want)}</div><button class="btn main" data-pick="${i}" ${has(d.want) ? '' : 'disabled'}>교환</button></div>`).join('')}<button class="btn line" data-pick="-1">안 바꿀래요</button>`, 'ask');
}
function bankSheet() {
  const h = V.P[V.me].hand, me = V.me, r = T.g, k = r === null ? 0 : rate(V, me, r);
  openSheet(`<h2>장터</h2><p>같은 자원 3개를 다른 자원 1개로 바꿔요. 좌판 옆에 내 집이 있으면 그 자원은 2개면 돼요.</p><p><b>낼 것</b></p><div class="five">${five.map((i) => `<button class="res r${i} ${r === i ? 'pick' : ''} ${h[i] >= rate(V, me, i) ? '' : 'z'}" data-bg="${i}" ${h[i] >= rate(V, me, i) ? '' : 'disabled'}>${ico(i)}<b>${rate(V, me, i)}</b><small>보유 ${h[i]}</small></button>`).join('')}</div>
    <p><b>받을 것</b></p><div class="five">${five.map((i) => `<button class="res r${i} ${T.w === i ? 'pick' : ''}" data-bw="${i}" ${i === r ? 'disabled' : ''}>${ico(i)}<b>1</b><small>${RES[i]}</small></button>`).join('')}</div><button class="btn main" data-do="bank" ${r === null || T.w === null ? 'disabled' : ''}>${r === null || T.w === null ? '바꾸기' : `${RES[r]} ${k}개를 ${RES[T.w]} 1개로`}</button>${closeBtn}`, 'ask');
}
function cardsSheet() {
  const c = V.P[V.me].cards, can = mine('play') && !V.used && !V.free;
  openSheet(`<h2>내 모험 카드</h2><p>${V.used ? '이번 차례에는 이미 한 장을 썼어요.' : '주사위를 굴린 뒤, 한 차례에 한 장만 쓸 수 있어요.'}</p>${c.length ? '' : '<p>아직 카드가 없어요.</p>'}${Object.keys(CARDS).filter((k) => c.includes(k)).map((k) => `<div class="tail">${img(k)}<div><b>${CARDS[k].n}${c.filter((x) => x === k).length > 1 ? ` x${c.filter((x) => x === k).length}` : ''}</b><p>${CARDS[k].d}</p>${k === 'crown' ? '' : `<button class="btn main" data-use="${k}" ${can ? '' : 'disabled'}>쓰기</button>`}</div></div>`).join('')}${closeBtn}`);
}
function useCard(k) {
  if (k === 'chase') return reply({ type: 'use', k });
  if (k === 'road') return anyEdge() && roads(V, V.me) < LIMIT.path ? reply({ type: 'use', k }) : toast('길을 놓을 곳이 없어요.');
  T = { k, g: [] }; cardPick();
}
function cardPick() {
  const two = T.k === 'chest';
  openSheet(`<h2>${CARDS[T.k].n}</h2><p>${two ? '얻을 자원 2개를 고르세요. 같은 것 2개도 돼요.' : '세금으로 받을 자원을 고르세요.'}</p><div class="five">${five.map((r) => { const n = T.g.filter((x) => x === r).length; return `<button class="res r${r} ${n ? 'pick' : ''}" data-cp="${r}">${ico(r)}<b>${n || ''}</b><small>${RES[r]}</small></button>`; }).join('')}</div>${closeBtn}`, 'ask');
}
function whoSheet(i) {
  const p = V.P[i], h = houses(V, i), b = h.filter((k) => V.house[k].big).length, st = h.flatMap((k) => (V.map.stall[k] !== undefined ? [RES[V.map.stall[k]]] : []));
  openSheet(`<h2>${esc(p.name)} · ${points(V, i)}점</h2><div class="facts"><span>집<b>${h.length - b}</b></span><span>성<b>${b}</b></span><span>소원<b>${p.goals}</b></span><span>길<b>${roads(V, i)}</b></span></div>
    <p>자원 ${count(p)}개, 모험 카드 ${p.cn}장${i === V.me ? '' : '. 무엇인지는 보이지 않아요.'}</p><p>좌판: ${st.join(', ') || '없음'}</p><p><b>소원까지</b></p>${V.goals.map((g) => { const [x, y] = progress(V, i, g.id); return `<p>${GOALS[g.id].n}: ${g.by === null ? `${Math.min(x, y)}/${y}` : esc(V.P[g.by].name) + ' 달성'}</p>`; }).join('')}${closeBtn}`);
}
const wishes = () => openSheet(`<h2>소원</h2><p>가장 먼저 이룬 한 명만 2점을 받아요.</p>${V.goals.map((g) => `<div class="wish ${g.by === null ? '' : 'done p' + g.by}"><b>${GOALS[g.id].n}</b><p>${GOALS[g.id].d}</p><small>${g.by === null ? V.P.map((p, i) => { const [a, b] = progress(V, i, g.id); return `${esc(p.name)} ${Math.min(a, b)}/${b}`; }).join(' · ') : esc(V.P[g.by].name) + ' 달성'}</small></div>`).join('')}${closeBtn}`);
function rules() {
  const row = (n, c, d) => `<div class="rule"><b>${n}</b>${price(c)}<span>${d}</span></div>`;
  openSheet(`<h2>게임 방법</h2><p>새 땅에 길을 잇고 집과 성을 세워서, 내 차례에 먼저 <b>${WIN}점</b>이 되면 이겨요.</p>
    <p><b>1. 주사위</b><br>1~12가 적힌 주사위 2개를 굴려요. 나온 두 숫자의 땅이 모두 자원을 내요. 그 땅 모서리에 집이 있으면 1개, 성이면 2개를 받아요.</p>
    <p><b>2. 도적</b><br>두 숫자가 같거나 바로 옆 수(예: 7과 8)면 도적을 옮겨요. 도적이 있는 땅은 쉬고, 그 옆집에서 자원 1개를 가져와요.</p>
    <p><b>3. 짓고 바꾸기</b> (원하는 만큼)</p>
    ${row('길', COST.path, '집을 지으려면 길이 이어져야 해요')}${row('집', COST.house, '1점. 다른 집과 길 2칸 이상 떨어져야 해요')}${row('성', COST.big, '2점. 내 집을 성으로 키워요')}${row('모험 카드', COST.card, '무엇이 나올지 몰라요')}${row('달래기', COST.soothe, '도적을 호수 은신처로 보내요')}
    <p><b>흥정:</b> 한 차례에 ${OFFERS}번까지 모두에게 물어봐요. 상대가 다른 조건을 내놓기도 해요.</p>
    <p><b>장터:</b> 같은 자원 3개를 1개로. 좌판(지도의 작은 동그라미) 모서리에 내 집이 있으면 그 자원은 2개면 돼요.</p>
    <p><b>소원:</b> 위쪽 세 가지를 가장 먼저 이루면 2점이에요.</p>
    <p><b>바구니:</b> 차례가 끝날 때 자원이 ${BASKET}개를 넘으면 넘는 만큼 내려놔요.</p>
    <p>${LAST}바퀴가 지나도 안 끝나면 점수가 가장 높은 사람이 이겨요.</p>${closeBtn}`);
}
function result() {
  const won = V.winner.includes(V.me), order = V.P.map((_, i) => i).sort((a, b) => points(V, b) - points(V, a));
  const again = mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn main" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>';
  openSheet(`<div class="end">${img(won ? 'town' : 'bandit_face')}<div><h2>${won ? '이겼어요!' : '이번엔 졌어요'}</h2><p>${V.round > LAST ? LAST : V.round}바퀴 만에 끝났어요.${mode === 'solo' && V.level ? `<br>난이도: ${LEVELS[V.level]}` : ''}</p></div></div><div class="rank">${order.map((i) => { const h = houses(V, i), b = h.filter((k) => V.house[k].big).length; return `<div class="p${i} ${V.winner.includes(i) ? 'w' : ''}"><b>${esc(V.P[i].name)}</b><small>집 ${h.length - b} · 성 ${b} · 소원 ${V.P[i].goals} · 왕관 ${V.P[i].cards.filter((c) => c === 'crown').length}</small><em>${points(V, i)}</em></div>`; }).join('')}</div>${again}<button class="btn line" data-do="close">판 보기</button>`);
}

/* ---------- 입력 ---------- */
const DO = {
  home() { leave(); history.replaceState(null, '', location.pathname); home(); },
  quit() { openSheet(`<h2>나갈까요?</h2><p>${mode === 'solo' ? '지금 판은 저장돼서 이어 할 수 있어요.' : '나가 있는 동안 AI가 대신 결정해요. 같은 링크로 돌아올 수 있어요.'}</p><button class="btn main" data-do="home">나가기</button><button class="btn line" data-do="close">계속하기</button>`); },
  solo() { closeSheet(); solo(); },
  resume() { try { solo(JSON.parse(store.get('solo'))); } catch { store.set('solo', null); home(); } },
  make() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; connect(Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => A[b % A.length]).join(''), true); },
  join() { const c = $('#code').value.trim().toUpperCase(); /^[A-Z0-9]{4}$/.test(c) ? connect(c) : toast('방 코드 4자리를 입력해 주세요.'); },
  async share() {
    const url = `${location.origin}${location.pathname}?room=${room}`;
    try { if (navigator.share) await navigator.share({ title: '호수의 왕국', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, wishes, close: closeSheet, cards: cardsSheet, offer: offerSheet, pick: pickSheet,
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  zoom() { const l = $('#land'); big = l.classList.toggle('big'); $('.zoom').textContent = big ? '작게' : '크게'; if (big) { l.scrollLeft = (l.scrollWidth - l.clientWidth) / 2; l.scrollTop = (l.scrollHeight - l.clientHeight) / 2; } },
  roll() { reply({ type: 'roll' }); }, end() { reply({ type: 'end' }); }, unspot() { spotC = null; render(); }, untool() { tool = null; render(); },
  drop() { reply({ g: drop }); }, undrop() { drop = zero(); render(); },
  yes() { reply({ ans: 'yes' }); }, no() { reply({ ans: 'no' }); }, counter() { T = { give: zero(), want: [...V.ask.give], counter: true }; trade(); },
  tclear() { T.give = zero(); T.want = zero(); trade(); }, tsend() { const { give, want, counter } = T; reply(counter ? { ans: 'counter', give, want } : { type: 'offer', give, want }); },
  bank() { reply({ type: 'bank', give: T.g, want: T.w }); },
};
function action(k) {
  if (!mine('play')) return toast(mine('roll') ? '먼저 주사위를 굴리세요.' : '내 차례에 할 수 있어요.');
  if (V.free) return toast('먼저 공짜 길을 놓으세요.');
  const no = why[k](); if (no) return toast(no === 1 ? `${COST[k].flatMap((x, r) => { const d = x - V.P[V.me].hand[r]; return d > 0 ? [`${RES[r]} ${d}`] : []; }).join(', ')}개가 모자라요.` : no);
  if (k === 'card' || k === 'soothe') return openSheet(`<h2>${NAME[k]}</h2><p>${k === 'card' ? `한 장을 뽑아요. ${V.deck}장 남았어요.` : '도적이 호수 은신처로 돌아가고, 막혀 있던 땅이 다시 자원을 내요.'}</p><div class="chips">${pack(COST[k])}</div><button class="btn main" data-go="${k}">${k === 'card' ? '사기' : '달래기'}</button>${closeBtn}`, 'ask');
  if (k === 'offer') { T = { give: zero(), want: zero() }; return trade(); }
  if (k === 'bank') { T = { g: null, w: null }; return bankSheet(); }
  tool = tool === k ? null : k; render();
}
function land(d) { // 지도에서 누른 곳
  if (d.c !== undefined) { const c = +d.c; if (mine('setup')) { spotC = c; return render(); } return reply({ type: tool, c }); }
  if (d.e !== undefined) return reply(mine('setup') ? { c: spotC, e: +d.e } : { type: 'path', e: +d.e });
  const t = +d.t, v = victims(V, V.me, t); if (v.length < 2) return reply({ t, from: v[0] });
  openSheet(`<h2>누구에게서 가져올까요?</h2>${v.map((q) => `<button class="btn p${q} from" data-from="${q}" data-tt="${t}">${esc(V.P[q].name)} (자원 ${count(V.P[q])}개, ${points(V, q)}점)</button>`).join('')}${closeBtn}`, 'ask');
}
document.addEventListener('click', (e) => {
  if (e.target === sheet) return closeSheet();
  const spot = e.target.closest('#dyn [data-c],#dyn [data-e],#dyn [data-t]'); if (spot) return land(spot.dataset);
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.size) { if (mode === 'net') return send({ t: 'size', n: +d.size }); size = +d.size; store.set('size', size); document.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.level) { if (mode === 'net') return send({ t: 'level', l: d.level }); level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.act) return action(d.act);
  if (d.go) return reply({ type: d.go });
  if (d.res) { const r = +d.res; if (mine('drop') && sum(drop) < V.ask.n && drop[r] < V.P[V.me].hand[r]) { drop[r]++; render(); } return; }
  if (d.set) { const a = T[d.set], o = T[d.set === 'give' ? 'want' : 'give'], r = +d.r, max = d.set === 'give' ? V.P[V.me].hand[r] : 4; if (!max) return toast(`${RES[r]}: 가진 게 없어요.`); a[r] = a[r] >= max || sum(a) >= 4 ? 0 : a[r] + 1; if (a[r]) o[r] = 0; return trade(); }
  if (d.bg) { T.g = +d.bg; if (T.w === T.g) T.w = null; return bankSheet(); }
  if (d.bw) { T.w = +d.bw; return bankSheet(); }
  if (d.pick) return reply({ i: +d.pick });
  if (d.use) return useCard(d.use);
  if (d.cp) { T.g.push(+d.cp); return T.k === 'tax' ? reply({ type: 'use', k: 'tax', r: T.g[0] }) : T.g.length === 2 ? reply({ type: 'use', k: 'chest', g: T.g }) : cardPick(); }
  if (d.from) return reply({ t: +d.tt, from: +d.from });
  if (d.who) return whoSheet(+d.who);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
