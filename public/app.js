import * as emo from '../emote.js';
import { KINDS, CHARS, ROLES, CARDS, SUITS, newGame, dealRoles, dealChars, act, decide, view, playable, usable, dist, range, won, roleCount } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const img = (n) => `<img src="img/${n}.webp" alt="">`;
// 블랙 잭은 카드 든 신사, 캘러미티 자넷은 땋은 머리 그림을 쓴다
const face = (k) => 'c_' + ({ blaster: 'trickster', trickster: 'blaster' }[k] || k);
const K = (c) => CARDS[c].k;
const BOTS = ['먼지 톰', '버드', '루시', '홀리데이', '카심', '비다'];

let mode = null;        // 'solo' | 'net'
let S = null;           // 싱글 게임 전체 상태
let V = null;           // 내가 보는 상태 (싱글·온라인 공통)
let sel = [], heal = false, lastFx = 0, lastAsk = '', timer = 0;
let ws = null, room = null, net = null, due = 0;

const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let size = +store.get('size') || 5;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  const fan = ['c_gambler', 'c_sharp', 'c_veteran', 'c_blaster', 'c_keeper'];
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>뱅!</h1><div class="fan">${fan.map((n, i) => `<img src="img/${n}.webp" alt="" style="--i:${i - 2}">`).join('')}</div></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="총잡이" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${seg(size)}
        <div class="row">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn red" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법과 카드 보기</button>
    </div></div>`;
}
const seg = (n, min = 4) => `<div class="seg" role="group" aria-label="인원">${[4, 5, 6, 7].map((i) => `<button data-size="${i}" aria-pressed="${i === n}" ${i < min ? 'disabled' : ''}>${i}명</button>`).join('')}</div>`;
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '총잡이'; };

/* ---------- 싱글 ---------- */
let deal = null; // 새 게임 직전에 나눈 역할과 캐릭터
function chooseChar() { // 앞의 두 명 중 한 명을 고른다
  deal = { roles: dealRoles(size), chars: dealChars() };
  openSheet(`<h2>캐릭터 고르기</h2>${choices(deal.roles[0], deal.chars)}<button class="btn line" data-do="close">취소</button>`, 'ask');
}
const choices = (r, chars, pick = null) => `<p>내 역할은 <b>${ROLES[r].n}</b>이에요. ${ROLES[r].d}</p>${[0, 1].map((i) => { const c = CHARS[chars[i]], hp = c.hp + (r === 'sheriff' ? 1 : 0);
  return `<button class="who pickc" data-char="${i}" ${pick === null ? '' : 'disabled'} aria-pressed="${pick === i}"><span class="pic">${img(face(chars[i]))}</span><span><b class="cn">${c.n}</b>${pips({ hp, max: hp })}<span>${c.d}</span></span></button>`; }).join('')}`;
function solo(saved) {
  S = saved || newGame([{ name: myName() }, ...BOTS.slice(0, deal.roles.length - 1).map((name) => ({ name, ai: true }))], deal.roles, deal.chars);
  mode = 'solo'; start(); soloStep();
}
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.turn) hurry = -1;
  V = view(S, 0); render();
  clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) {
    const wait = hurry === S.turn ? 250 : !S.P[0].alive ? 350 : S.ask.kind === 'play' ? 1100 : 750;
    timer = setTimeout(() => { act(S, S.ask.p, decide(view(S, S.ask.p))); soloStep(); }, wait);
  }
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
    if (fresh) start();
    V ? render() : m.draft ? draft() : lobby();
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
    <h1 style="font-size:32px;text-align:center">방 코드</h1><div class="code">${esc(room)}</div>
    <button class="btn" data-do="share">초대 링크 보내기</button>
    <section class="box"><h2>참가자</h2><ul class="seats">${net.seats.map((s, i) => `<li><b>${esc(s.name)}${i === net.me ? ' (나)' : ''}</b><span>${s.on ? (i === net.host ? '방장' : '접속 중') : '연결 끊김'}</span></li>`).join('')}${bots > 0 ? `<li class="bot"><b>빈자리 ${bots}개</b><span>AI가 채워요</span></li>` : ''}</ul>
    ${host ? seg(net.size, net.seats.length) + '<button class="btn red" data-do="begin">게임 시작</button>' : '<p>방장이 시작하기를 기다리고 있어요.</p>'}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}

function draft() { // 온라인: 각자 두 명 중 한 명을 고른다
  closeSheet(); const d = net.draft, wait = net.seats.filter((_, i) => !d.done[i]).map((s) => esc(s.name));
  app.innerHTML = `<div class="home"><div class="menu"><h1 style="font-size:30px;text-align:center">캐릭터 고르기 <span id="left"></span></h1>${choices(d.role, d.chars, d.pick)}
    <p>${d.pick === null ? '시간이 지나면 첫 번째 캐릭터로 시작해요.' : `내 선택: ${CHARS[d.chars[d.pick]].n}`}<br>고르는 중: ${wait.join(', ') || '없음'}</p></div></div>`;
}

const reply = (a) => {
  sel = []; heal = false; closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); } else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 게임판 ---------- */
function start() { sel = []; heal = false; lastFx = V?.fx.n ?? (mode === 'solo' ? S.fx.n : 0); lastAsk = ''; app.innerHTML = ''; closeSheet(); }

const card = (c, cls = '', attr = '') => { const { k, r, s } = CARDS[c], d = KINDS[k];
  return `<button class="card ${d.eq ? 'e' : ''} ${cls}" ${attr || `data-card="${c}"`} aria-label="${d.n} ${SUITS[s]}${r}"><span class="art">${img(k)}${d.gun ? `<em class="rg">사거리<b>${d.gun}</b></em>` : ''}</span><span class="t">${d.n}</span><span class="rk ${'HD'.includes(s) ? 'r' : ''}">${r}${SUITS[s]}</span></button>`; };
const pips = (p) => `<span class="pips" aria-label="생명 ${p.hp}/${p.max}">${Array.from({ length: p.max }, (_, i) => `<i class="${i < p.hp ? '' : 'no'}"></i>`).join('')}</span>`;
const eq = (p) => p.table.map((c) => `<span class="${['jail', 'dynamite'].includes(K(c)) ? 'bad' : ''}">${img(K(c))}${KINDS[K(c)].gun ? `<em class="rg">${KINDS[K(c)].gun}</em>` : ''}</span>`).join('');
const mine = () => V.ask && V.ask.p === V.me && !V.winner;
const targets = () => { // 지금 고를 수 있는 상대
  if (!mine()) return [];
  if (V.ask.kind === 'robber') return V.ask.targets;
  if (V.ask.kind !== 'play' || heal || !sel.length) return [];
  const t = playable(V, V.me, sel[0]); return Array.isArray(t) ? t : [];
};

function render() {
  const me = V.P[V.me], n = V.P.length, order = Array.from({ length: n - 1 }, (_, i) => (V.me + 1 + i) % n), T = targets();
  const ask = JSON.stringify([V.ask, V.turn, net?.step]);
  if (ask !== lastAsk) { // 새 질문이면 선택 초기화
    lastAsk = ask; sel = []; heal = false;
    if (sheet.dataset.kind === 'ask') closeSheet();
    if (mine()) { const q = V.ask; const u = q.kind === 'dodge' ? usable(V, V.me, 'missed') : ['indian', 'duel'].includes(q.kind) ? usable(V, V.me, 'bang') : q.kind === 'save' ? me.hand.filter((c) => K(c) === 'beer') : [];
      const need = q.kind === 'dodge' ? q.n : 1; if (u.length >= need) sel = u.slice(0, need); }
  }
  const scroll = $('.hand')?.scrollLeft || 0;
  app.innerHTML = `<div class="game ${T.length ? 'targeting' : ''}">
    <div class="bar"><b>${mode === 'net' ? '방 ' + esc(room) : '뱅!'}</b><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}</div>
    <div class="foes n${n - 1}">${order.map((i) => foe(i, T)).join('')}</div>
    <div class="table"><div class="pile" id="deck">${img('back')}<em>${V.deck}</em></div><div class="pile ${V.discard.length ? '' : 'none'}" id="disc">${V.discard.length ? card(V.discard[0], '', 'data-info="1"') : ''}</div>
      <div class="say">${V.log.slice(-3).map((l) => `<p>${esc(l)}</p>`).join('')}</div></div>
    ${prompt()}
    <button class="self" data-who="${V.me}" id="p${V.me}"><span class="face">${img(face(me.char))}</span><span><span class="nm">${esc(me.name)}</span> <span class="role">${ROLES[me.role].n}</span>${pips(me)}</span><span class="eq">${eq(me)}</span></button>
    <div class="hand">${handCards()}</div></div>`;
  const h = $('.hand'), cs = h.children.length;
  if (cs > 1) { const w = h.firstElementChild.offsetWidth, room = h.clientWidth - 20; h.style.setProperty('--lap', Math.max(-w * 0.45, Math.min(5, (room - w * cs) / (cs - 1))) + 'px'); }
  h.scrollLeft = scroll;
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (V.winner) { if (sheet.hidden) result(); } else if (mine() && sheet.hidden) askSheet();
}

function foe(i, T) {
  const p = V.P[i], cls = [V.turn === i && p.alive && !V.winner && 'turn', T.includes(i) && 'can', V.ask?.p === i && V.turn !== i && 'asked', !p.alive && 'dead'].filter(Boolean).join(' ');
  const off = mode === 'net' && net.seats[i] && !net.seats[i].on;
  return `<button class="foe ${cls}" data-who="${i}" id="p${i}"><span class="face">${img((p.alive ? face(p.char) : 'r_' + p.role))}</span>
    <span class="inf"><span class="nm">${esc(p.name)}</span>${p.alive ? `${pips(p)}<small>손패 ${p.hand.length}</small>` : `<small>${ROLES[p.role].n}</small>`}</span>
    <span class="eq">${eq(p)}${off ? '<small>끊김</small>' : ''}${p.alive && V.P[V.me].alive ? `<small class="ds">거리 ${dist(V, V.me, i)}</small>` : ''}</span>${p.alive && p.role ? `<span class="tag">${ROLES[p.role].n}</span>` : ''}</button>`;
}

function handCards() {
  const q = V.ask, my = mine();
  return V.P[V.me].hand.map((c) => {
    let ok = false;
    if (my) ok = q.kind === 'play' ? (heal || playable(V, V.me, c)) : q.kind === 'drop' ? true : q.kind === 'dodge' ? usable(V, V.me, 'missed').includes(c) : ['indian', 'duel'].includes(q.kind) ? usable(V, V.me, 'bang').includes(c) : q.kind === 'save' ? K(c) === 'beer' || V.P[V.me].char === 'doctor' : false;
    return card(c, `${my ? (ok ? 'ok' : 'off') : ''} ${sel.includes(c) ? 'sel' : ''}`);
  }).join('');
}

function prompt() {
  const q = V.ask, me = V.P[V.me], box = (t, d, b = '', on = true) => `<div class="ask ${on ? 'on' : ''}"><p><b>${t}</b>${d}</p>${b}${on && mode === 'net' && due ? '<span id="left"></span>' : ''}</div>`;
  const btn = (d, t, c = '', dis) => `<button class="btn ${c}" data-do="${d}" ${dis ? 'disabled' : ''}>${t}</button>`;
  if (!mine()) {
    const who = q ? esc(V.P[q.p].name) : '';
    return box(V.winner ? '게임 끝' : `${who ? who + ' 차례를 ' : ''}기다리는 중`, !me.alive ? '쓰러졌어요. 끝까지 지켜보세요.' : `나는 ${ROLES[me.role].n}. ${ROLES[me.role].d}`, V.winner ? btn('result', '결과') : '', false);
  }
  const src = q.src !== undefined && q.src !== null ? esc(V.P[q.src].name) : '';
  switch (q.kind) {
    case 'play': {
      if (heal) return box('버릴 카드 2장을 고르세요', '생명 1을 회복해요.', btn('healgo', '회복', 'red', sel.length !== 2) + btn('cancel', '취소', 'line'), false);
      if (sel.length) {
        const c = sel[0], d = KINDS[K(c)], t = playable(V, V.me, c), swap = K(c) === 'missed' && t;
        const why = K(c) === 'bang' ? (V.bangs && me.char !== 'veteran' ? '이번 차례에 이미 뱅!을 썼어요.' : `사거리 ${range(V, V.me)} 안에 상대가 없어요.`) : K(c) === 'missed' ? '공격받을 때 낼 수 있어요.' : K(c) === 'beer' ? '지금은 효과가 없어요.' : '지금은 쓸 수 없어요.';
        return box(swap ? '뱅!으로 쓰기' : d.n, !t ? why : Array.isArray(t) ? d.d.split('. ')[0].replace(/\.$/, '') + '. <u>빛나는 상대를 고르세요.</u>' : d.d, (t === true ? btn('use', '사용', 'red') : '') + btn('cancel', '취소', 'line'), false);
      }
      const canHeal = me.char === 'doctor' && me.hp < me.max && me.hand.length > 1;
      return box('내 차례예요', me.hand.length > me.hp ? `끝내면 ${me.hand.length - me.hp}장을 버려야 해요.` : '노란 테두리 카드를 쓸 수 있어요.', (canHeal ? btn('heal', '회복') : '') + btn('end', '차례 끝'), true);
    }
    case 'drop': return box(`${q.n}장을 버리세요`, `손패는 생명 수(${me.hp})까지만 남길 수 있어요.`, btn('drop', `버리기 ${sel.length}/${q.n}`, 'red', sel.length !== q.n));
    case 'dodge': return box(`${src}의 총격!`, usable(V, V.me, 'missed').length >= q.n ? `빗나감! ${q.n}장으로 피할 수 있어요.` : `빗나감! ${q.n}장이 필요한데 부족해요.`, btn('play', '피하기', 'red', sel.length !== q.n) + btn('pass', '맞기'));
    case 'indian': return box('인디언의 습격!', '뱅! 1장을 버리지 않으면 생명 1을 잃어요.', btn('play', '뱅! 내기', 'red', !sel.length) + btn('pass', '맞기'));
    case 'duel': return box(`${esc(V.P[q.foe].name)} 상대로 결투 중`, '뱅!을 못 내는 쪽이 생명 1을 잃어요.', btn('play', '뱅! 내기', 'red', !sel.length) + btn('pass', '포기'));
    case 'save': return box('쓰러지기 직전!', me.char === 'doctor' ? '맥주 1장, 또는 아무 카드 2장으로 버틸 수 있어요.' : '맥주로 버틸 수 있어요.', btn('play', '버티기', 'red', !(sel.length === 2 && me.char === 'doctor' || sel.length === 1 && K(sel[0]) === 'beer')) + btn('pass', '포기'));
    case 'robber': return box('첫 카드 뽑기', '빛나는 상대를 고르면 손패에서 1장을 가져와요.', btn('deck', '덱에서 2장'));
    case 'miner': return box('첫 카드 뽑기', `버린 더미의 ${KINDS[K(V.discard[0])].n} 카드를 가져올 수 있어요.`, btn('dig', '줍기', 'red') + btn('deck', '덱에서'));
    case 'keeper': return box('카드 고르기', '3장 중 2장을 가져요.', btn('asksheet', '열기'));
    case 'store': return box('잡화점', '한 장을 고르세요.', btn('asksheet', '열기'));
  }
}

/* ---------- 연출 ---------- */
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function animate(f) {
  const at = (id) => { const r = $(id)?.getBoundingClientRect(); return r && [r.left + r.width / 2 - 29, r.top + r.height / 2 - 40]; };
  if (f.kind === 'hurt' || f.kind === 'boom') $('#p' + f.tgt)?.classList.add('hit');
  if (still || f.card === undefined) return;
  const from = at(f.kind === 'check' ? '#deck' : '#p' + (f.src ?? f.tgt)), to = at(f.tgt !== undefined && f.tgt !== f.src ? '#p' + f.tgt : '#disc');
  if (!from || !to) return;
  const e = document.createElement('div'); e.className = 'fly pile'; e.innerHTML = card(f.card); document.body.append(e);
  const tr = ([x, y], s) => `translate(${x}px,${y}px) scale(${s})`;
  e.animate([{ transform: tr(from, 0.7), opacity: 0.6 }, { transform: tr(from, 1.25), opacity: 1, offset: 0.25 }, { transform: tr(to, 1.25), opacity: 1, offset: 0.75 }, { transform: tr(to, 0.8), opacity: 0 }], { duration: 750, easing: 'ease-in-out' }).onfinish = () => e.remove();
}

/* ---------- 이모티콘 ---------- */
let hurry = -1;
emo.init((e) => { // 내가 이모티콘을 골랐을 때
  if (!V) return;
  if (mode === 'net') return send({ t: 'emo', e });
  emo.show(V.me, e, true);
  const bots = V.P.flatMap((p, i) => (i !== V.me && p.alive ? [i] : [])), turn = V.ask && bots.includes(V.ask.p) ? V.ask.p : bots[Math.floor(Math.random() * bots.length)];
  if (e === emo.E.hurry && V.ask && V.ask.p !== V.me) { hurry = V.turn; soloStep(); } // 재촉하면 그 차례는 빨리 둔다
  if (turn !== undefined) emo.answer(turn, e);
});
function mood(f) { // AI가 상황에 맞게 가끔 표정을 짓는다
  const { thanks, good, tease, laugh, smug, cry, angry, wow } = emo.E, P = V.P, bot = (i) => i !== undefined && i !== null && P[i].ai, o = [];
  const add = (i, p, list) => { if (bot(i)) o.push([i, p, list]); }, rest = P.flatMap((p, i) => (p.ai && p.alive && i !== f.src && i !== f.tgt ? [i] : []));
  if (V.winner) P.forEach((_, i) => add(i, 0.8, won(V, i) ? [laugh, smug] : [good, cry]));
  else if (f.kind === 'dead') { add(f.src, 0.6, [laugh, smug, tease]); rest.forEach((i) => add(i, 0.25, [wow])); }
  else if (f.kind === 'hurt') { add(f.tgt, 0.35, [angry, cry, wow]); add(f.src, 0.15, [tease, laugh, smug]); }
  else if (f.kind === 'boom') { add(f.tgt, 0.7, [cry, wow]); rest.forEach((i) => add(i, 0.3, [laugh])); }
  else if (f.kind === 'card' && f.card !== undefined) { const k = K(f.card);
    if (['panic', 'cat'].includes(k)) { add(f.src, 0.2, [tease]); add(f.tgt, 0.2, [angry, cry]); }
    if (k === 'jail') { add(f.src, 0.3, [tease, laugh]); add(f.tgt, 0.3, [cry, angry]); }
    if (k === 'duel') add(f.src, 0.35, [smug]);
    if (k === 'saloon' || k === 'store') rest.forEach((i) => add(i, 0.2, [thanks])); }
  emo.react([V.log[V.log.length - 1], f.n, V.deck].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn" data-do="close">닫기</button>';

function askSheet() {
  const q = V.ask;
  if (q.kind === 'store') openSheet(`<h2>잡화점</h2><p>가져갈 카드 한 장을 고르세요.</p><div class="picks">${V.store.map((c) => card(c, '', `data-take="${c}"`)).join('')}</div>`, 'ask');
  if (q.kind === 'keeper') openSheet(`<h2>덱 위의 3장</h2><p>덱에 <b>돌려놓을</b> 한 장을 고르세요. 나머지 2장을 가져요.</p><div class="picks">${q.cards.map((c) => card(c, '', `data-take="${c}"`)).join('')}</div>`, 'ask');
}
function pickSheet(c, t) {
  const p = V.P[t], steal = K(c) === 'panic';
  openSheet(`<h2>${esc(p.name)}의 카드</h2><p>${steal ? '가져올' : '버리게 할'} 카드를 고르세요.</p><div class="picks">${p.hand.length ? `<button class="card" data-pick="hand"><span class="art">${img('back')}</span><span class="t">손패 무작위</span></button>` : ''}${p.table.map((x) => card(x, '', `data-pick="${x}"`)).join('')}</div><button class="btn line" data-do="close">취소</button>`);
  sheet.dataset.card = c; sheet.dataset.t = t;
}
const item = (k) => `<div class="item"><span>${img(k)}</span><p><b>${KINDS[k].n}</b>${KINDS[k].d}</p></div>`;
function whoSheet(i) {
  const p = V.P[i], c = CHARS[p.char], me = i === V.me;
  openSheet(`<div class="who"><span class="pic">${img(face(p.char))}</span><div><h2>${c.n}</h2><p>${esc(p.name)}${p.role ? ` · ${ROLES[p.role].n}` : ' · 정체 모름'}</p><p style="margin-top:8px"><b>${c.d}</b></p></div></div>
    ${me ? `<div class="who"><span class="pic">${img('r_' + p.role)}</span><div><h2>${ROLES[p.role].n}</h2><p>${ROLES[p.role].d}</p></div></div>` : ''}
    <div class="list">${p.table.map((x) => item(K(x))).join('') || (p.alive ? `<div class="item"><span>${img('colt')}</span><p><b>기본 권총</b>사거리는 1이에요.</p></div>` : '')}</div>${closeBtn}`);
}
function rules() {
  const rc = [4, 5, 6, 7].map((n) => { const r = roleCount(n); return `<p>${n}명: 보안관 1, 배신자 1, 무법자 ${r.outlaw}${r.deputy ? `, 부관 ${r.deputy}` : ''}</p>`; }).join('');
  openSheet(`<h2>게임 방법</h2><p>보안관만 정체를 드러내고 시작해요. 누가 누구를 쏘는지 보고 정체를 짐작하세요.</p>
    <p>차례마다 카드 2장을 뽑고, 원하는 만큼 쓴 다음, 생명 수보다 많은 손패를 버려요. 뱅!은 차례에 한 번만 쓸 수 있어요.</p>
    <p>자리 간격이 거리예요. 사거리가 거리보다 짧으면 쏠 수 없으니 총을 바꾸세요. 쓰러진 사람은 거리에서 빠져요.</p>
    <p>무법자를 쓰러뜨리면 3장을 뽑아요. 보안관이 부관을 쓰러뜨리면 카드를 모두 버려요.</p>
    <div class="list">${Object.entries(ROLES).map(([k, r]) => `<div class="item"><span>${img('r_' + k)}</span><p><b>${r.n}</b>${r.d}</p></div>`).join('')}</div>${rc}
    <h2>카드</h2><div class="list">${Object.keys(KINDS).map(item).join('')}</div>${closeBtn}`);
}
function result() {
  const w = { law: '보안관 편 승리', outlaw: '무법자 승리', renegade: '배신자 승리' }[V.winner];
  const again = mode === 'solo' ? '<button class="btn red" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn red" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>';
  openSheet(`<h2>${w}</h2><p>${won(V, V.me) ? '이겼어요! 멋진 한 판이었어요.' : '이번엔 졌어요.'}</p><div class="res">${V.P.map((p, i) => `<div class="${won(V, i) ? 'win' : ''}"><div class="pic">${img('r_' + p.role)}</div><b>${esc(p.name)}</b><br>${ROLES[p.role].n}</div>`).join('')}</div>${again}<button class="btn line" data-do="close">판 보기</button>`);
}

/* ---------- 입력 ---------- */
const DO = {
  home() { leave(); history.replaceState(null, '', location.pathname); home(); },
  quit() { openSheet(`<h2>나갈까요?</h2><p>${mode === 'solo' ? '지금 판은 저장돼서 이어 할 수 있어요.' : '나가 있는 동안 AI가 대신 결정해요. 같은 링크로 돌아올 수 있어요.'}</p><button class="btn red" data-do="home">나가기</button><button class="btn line" data-do="close">계속하기</button>`); },
  solo() { chooseChar(); },
  resume() { try { solo(JSON.parse(store.get('solo'))); } catch { store.set('solo', null); home(); } },
  make() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; connect(Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => A[b % A.length]).join(''), true); },
  join() { const c = $('#code').value.trim().toUpperCase(); /^[A-Z0-9]{4}$/.test(c) ? connect(c) : toast('방 코드 4자리를 입력해 주세요.'); },
  async share() {
    const url = `${location.origin}${location.pathname}?room=${room}`;
    try { if (navigator.share) await navigator.share({ title: '뱅!', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet, asksheet: askSheet,
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  cancel() { sel = []; heal = false; render(); }, heal() { heal = true; sel = []; render(); },
  end() { reply({ type: 'end' }); }, use() { reply({ type: 'card', card: sel[0] }); }, healgo() { reply({ type: 'heal', cards: sel }); },
  drop() { reply({ cards: sel }); }, play() { reply({ cards: sel }); }, pass() { reply({ cards: [] }); },
  deck() { reply({}); }, dig() { reply({ discard: true }); },
};

document.addEventListener('click', (e) => {
  if (e.target === sheet && sheet.dataset.kind !== 'ask') return closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.size) { if (mode === 'net') return send({ t: 'size', n: +d.size }); size = +d.size; store.set('size', size); document.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.char && mode === 'net') return send({ t: 'char', i: +d.char });
  if (d.char) { if (d.char === '1') deal.chars.push(deal.chars.shift()); return solo(); }
  if (d.take) return reply({ card: +d.take });
  if (d.pick) return reply({ type: 'card', card: +sheet.dataset.card, target: +sheet.dataset.t, pick: d.pick === 'hand' ? 'hand' : +d.pick });
  if (d.who) {
    const i = +d.who;
    if (!targets().includes(i)) return whoSheet(i);
    if (V.ask.kind === 'robber') return reply({ target: i });
    return KINDS[K(sel[0])].pick ? pickSheet(sel[0], i) : reply({ type: 'card', card: sel[0], target: i });
  }
  if (d.card) {
    const c = +d.card;
    if (!mine()) return openSheet(`<div class="list">${item(K(c))}</div>${closeBtn}`);
    const max = heal ? 2 : V.ask.kind === 'play' ? 1 : V.ask.n || (V.ask.kind === 'save' ? 2 : 1);
    if (sel.includes(c)) sel = sel.filter((x) => x !== c);
    else if (b.classList.contains('off') && V.ask.kind !== 'play') return openSheet(`<div class="list">${item(K(c))}</div>${closeBtn}`);
    else sel = [...sel, c].slice(-max);
    render();
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.dataset.kind !== 'ask') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

const linked = new URLSearchParams(location.search).get('room');
home();
if (linked && store.get('token') && store.get('name')) DO.join();
