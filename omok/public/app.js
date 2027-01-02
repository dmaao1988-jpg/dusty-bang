import * as emo from '../emote.js';
import { N, newGame, act, undo, back, turn, color, grid, at, bad } from './engine.js';
import { LEVEL, decide } from './ai.js';
const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem('om-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('om-' + k) : localStorage.setItem('om-' + k, v); } catch {} } };

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let pre = -1, drag = false, shown = 0, lastStep = '', timer = 0; // pre: 놓으려고 고른 자리, shown: 화면에 놓인 돌 수
let ws = null, room = null, net = null, due = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let side = store.get('side') || 'black', level = LEVEL[store.get('level')] === undefined ? 'mid' : store.get('level');
const LEVELS = { easy: '쉬움', mid: '보통', hard: '어려움' };
const levels = (v) => `<div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, n]) => `<button data-level="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const SIDES = { black: '흑 (먼저)', white: '백', rand: '무작위' };
const sides = () => `<div class="seg" role="group" aria-label="내 돌">${Object.entries(SIDES).map(([k, n]) => `<button data-side="${k}" aria-pressed="${k === side}">${n}</button>`).join('')}</div>`;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>오목</h1></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="기사" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${sides()}${levels(level)}
        <div class="row2">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn main" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row2"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법</button>
    </div></div>`;
}
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '기사'; };

/* ---------- 싱글 ---------- */
function solo(saved) {
  S = saved || newGame([{ name: myName() }, { name: '도사', ai: true }], side === 'black' ? 0 : side === 'white' ? 1 : Math.random() < 0.5 ? 0 : 1);
  if (!saved) S.level = level;
  mode = 'solo'; V = { ...S, me: 0 }; shown = S.moves.length; start(); soloStep();
}
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  V = { ...S, me: 0 }; render(); clearTimeout(timer);
  if (S.ask?.p === 1) timer = setTimeout(() => { const x = decide(S.moves, S.level); if (x < 0) Object.assign(S, { winner: [], why: 'full', ask: null }); else act(S, 1, { x }); soloStep(); }, 450);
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
    if (m.t === 'info') return toast(m.m);
    if (m.t === 'emo') { if (V && Number.isInteger(m.p)) emo.show(m.p, m.e, m.p === V.me); return; }
    if (m.t !== 'state') return;
    history.replaceState(null, '', location.pathname + '?room=' + code);
    const fresh = !net || !net.V !== !m.V; net = m; due = m.left ? Date.now() + m.left : 0; V = m.V && { ...m.V, me: m.me };
    if (fresh && V) { shown = V.moves.length; start(); }
    V ? render() : lobby();
  };
  sock.onclose = () => { if (ws !== sock) return; toast('연결이 끊겨 다시 접속하고 있어요.'); setTimeout(() => ws === sock && connect(code, create && !net), 1500); };
}
function leave() { const w = ws; ws = null; net = null; room = null; w?.close(); }
const send = (m) => ws?.readyState === 1 ? ws.send(JSON.stringify(m)) : toast('아직 연결 중이에요.');
setInterval(() => { if (ws?.readyState === 1) ws.send('{"t":"ping"}'); }, 30000);
const left = () => Math.max(0, Math.ceil((due - Date.now()) / 1000)) + '초';
setInterval(() => { const e = $('#left'); if (e && due) e.textContent = left(); }, 500);
function lobby() {
  closeSheet();
  const host = net.me === net.host, n = net.seats.length, ready = n === 2 && net.seats.every((s) => s.on);
  app.innerHTML = `<div class="home"><div class="menu">
    <h1 style="font-size:30px;text-align:center">방 코드</h1><div class="code">${esc(room)}</div>
    <button class="btn" data-do="share">초대 링크 보내기</button>
    <section class="box"><h2>참가자</h2><ul class="seats">${net.seats.map((s, i) => `<li><b>${esc(s.name)}${i === net.me ? ' (나)' : ''}</b><span>${s.on ? (i === net.host ? '방장' : '준비됐어요') : '연결 끊김'}</span></li>`).join('')}${n < 2 ? '<li class="bot"><b>빈자리</b><span>친구를 기다려요</span></li>' : ''}</ul>
    <p>흑백은 첫 판만 무작위로 정하고, 다음 판부터 번갈아 잡아요. 한 수에 30초예요.</p>
    ${host ? `<button class="btn main" data-do="begin" ${ready ? '' : 'disabled'}>게임 시작</button>` : '<p>방장이 시작하기를 기다리고 있어요.</p>'}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}
const reply = (a) => { pre = -1; if (mode === 'solo') { if (act(S, 0, a)) soloStep(); } else send({ t: 'act', a }); };

/* ---------- 게임판 ---------- */
const mine = (k) => !!V.ask && V.ask.p === V.me && (!k || V.ask.kind === k);
const put = (x, w) => `left:${((x % N) + 0.5) / N * 100}%;top:${(Math.floor(x / N) + 0.5) / N * 100}%;width:${w / N * 100}%`;
function start() {
  pre = -1; drag = false; lastStep = ''; closeSheet(); const foe = 1 - V.me;
  app.innerHTML = `<div class="game"><div class="bar"><b>${mode === 'net' ? '방 ' + esc(room) : '오목'}</b><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}</div>
    <div class="who" id="p${foe}"></div><div class="table"><div class="board" id="board" role="img" aria-label="오목판"><div id="stones"></div><div id="ghost"></div></div></div><div class="who" id="p${V.me}"></div><div class="ask" id="ask"></div></div>`;
}
const who = (i) => { const on = V.ask && turn(V) === i, off = mode === 'net' && net.seats[i] && !net.seats[i].on; $('#p' + i).className = 'who' + (on ? ' on' : ''); $('#p' + i).innerHTML = `<img src="img/${color(V, i) === 1 ? 'black' : 'white'}.webp" alt="${color(V, i) === 1 ? '흑' : '백'}"><b>${esc(V.P[i].name)}</b><span>${off ? '연결 끊김' : V.winner?.includes(i) ? '승리!' : on ? (V.ask.kind === 'undo' ? '무르기 확인 중' : V.P[i].ai ? '생각 중' : i === V.me ? '내 차례' : '두는 중') : ''}</span>${on && mode === 'net' ? `<em id="left">${due ? left() : ''}</em>` : ''}`; };

function render() {
  const step = [V.moves.length, V.ask?.p, V.ask?.kind, V.undo?.ok, V.winner, net?.step].join(), fresh = step !== lastStep, last = V.moves.length - 1;
  if (fresh) {
    lastStep = step; if (V.moves.includes(pre) || !mine('move')) pre = -1; if (sheet.dataset.kind === 'ask') closeSheet();
    $('#stones').innerHTML = (V.line || []).map((x) => `<i class="glow" style="${put(x, 1.5)}"></i>`).join('') + V.moves.map((x, i) => `<img class="${i === last && i >= shown ? 'drop' : ''} ${V.line?.includes(x) ? 'win' : ''}" src="img/${i % 2 ? 'white' : 'black'}.webp" alt="" style="${put(x, 1.3)}">`).join('') + (last >= 0 && !V.line ? `<i class="last" style="${put(V.moves[last], 0.26)}"></i>` : '');
    shown = V.moves.length;
    if (V.undo && V.undo.p === V.me && mode === 'net') toast(V.undo.ok ? '상대가 무르기를 허락했어요.' : '상대가 무르기를 거절했어요.');
    if (mode === 'net' && mine('undo')) openSheet(`<h2>한 수 물러 줄까요?</h2><p>${esc(V.P[1 - V.me].name)} 님이 마지막 수를 무르고 싶어 해요.</p><div class="btns"><button class="btn line" data-do="no">안 돼요</button><button class="btn main" data-do="yes">물러 줄게요</button></div>`, 'ask');
    if (V.winner) { mood(); setTimeout(() => V?.winner && sheet.hidden && result(), 1500); }
  }
  who(0); who(1); ghost(); ask();
}
const illegal = () => pre >= 0 && bad(grid(V.moves), at(pre), color(V, V.me));
function ghost() {
  const g = $('#ghost'); if (pre < 0) { g.innerHTML = ''; return; }
  g.innerHTML = `<i class="h" style="top:${(Math.floor(pre / N) + 0.5) / N * 100}%"></i><i class="v" style="left:${((pre % N) + 0.5) / N * 100}%"></i>${illegal() ? `<s style="${put(pre, 0.9)}">×</s>` : `<img src="img/${color(V, V.me) === 1 ? 'black' : 'white'}.webp" alt="" style="${put(pre, 1.3)}">`}`;
}
function ask() {
  const my = mine('move'), no = illegal(), can = mode === 'solo' ? back(V, V.me) > 0 : !V.winner && V.ask?.kind === 'move' && V.left[V.me] > 0 && back(V, V.me) > 0;
  const t = V.winner ? [V.winner.length ? (V.winner.includes(V.me) ? '이겼어요!' : '이번엔 졌어요') : '비겼어요', ''] : V.ask.kind === 'undo' ? ['무르기를 물어보는 중', ''] : !my ? ['상대 차례예요', ''] : no ? ['삼삼이라 둘 수 없어요', '열린 3이 한꺼번에 두 줄 생겨요.'] : pre >= 0 ? ['여기에 둘까요?', '끌어서 옮길 수 있어요.'] : ['내 차례예요', '둘 곳을 누르세요.'];
  $('#ask').innerHTML = `<p class="${no ? 'no' : ''}"><b>${t[0]}</b>${t[1]}</p><button class="btn line" data-do="undo" ${can ? '' : 'disabled'}>무르기${mode === 'net' ? ` ${V.left[V.me]}` : ''}</button>${V.winner ? '<button class="btn main" data-do="result">결과</button>' : `<button class="btn main" data-do="put" ${my && pre >= 0 && !no ? '' : 'disabled'}>두기</button>`}`;
}

/* ---------- 이모티콘 ---------- */
emo.init((e) => { // 내가 이모티콘을 골랐을 때
  if (!V) return;
  if (mode === 'net') return send({ t: 'emo', e });
  emo.show(V.me, e, true);
  emo.answer(1, e);
});
function mood() { // 경기가 끝나면 컴퓨터가 표정을 짓는다
  const { good, laugh, smug, cry, wow } = emo.E;
  if (V.P[1].ai) emo.react(V.moves.join(), [[1, 0.8, V.winner.includes(1) ? [laugh, smug] : V.winner.length ? [good, cry] : [wow]]]);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
function rules() {
  openSheet(`<h2>게임 방법</h2><p>번갈아 돌을 놓아 가로, 세로, 대각선 어디로든 <b>정확히 5개</b>를 먼저 이으면 이겨요. 흑이 먼저 둬요.</p>
    <p><b>6개 이상</b><br>이기는 모양이 아니에요. 그대로 이어서 둬요.</p>
    <p><b>삼삼 금지</b><br>한 수로 열린 3이 두 줄 이상 생기는 자리는 흑도 백도 둘 수 없어요. 열린 3은 그냥 두면 양쪽이 모두 열린 4가 되는 3개예요. 그 수로 5개가 완성되면 둘 수 있어요.</p>
    <p><b>사사, 사삼</b><br>둘 수 있어요. 상대가 한 번에 못 막는 가장 좋은 공격이에요.</p>
    <p><b>두는 법</b><br>자리를 누르면 돌이 흐리게 보여요. 손가락을 끌어 옮긴 뒤 “두기”를 누르면 놓여요.</p>
    <p><b>무르기</b><br>혼자 할 때는 마음껏, 온라인에서는 상대가 허락하면 한 경기에 3번까지 돼요.</p>
    <p><b>온라인 시간</b><br>한 수에 30초예요. 넘기면 져요. 연결이 끊긴 사람은 60초까지 기다려요.</p>${closeBtn}`);
}
function result() {
  const won = V.winner.includes(V.me), draw = !V.winner.length, late = V.why === 'time';
  const again = mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button><button class="btn line" data-do="undo">한 수 무르고 이어서</button>' : net.me === net.host ? '<button class="btn main" data-do="begin">한 판 더 (흑백 바꿔서)</button><button class="btn line" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 시작하면 넘어가요.</p>';
  openSheet(`<div class="end"><img src="img/poster.webp" alt=""><div><h2>${draw ? '비겼어요' : won ? '이겼어요!' : '이번엔 졌어요'}</h2><p>${draw ? '둘 곳이 더 없어요.' : late ? (won ? '상대가 시간을 넘겼어요.' : '시간을 넘겼어요.') : `${won ? '' : '상대가 '}${V.moves.length}수 만에 5개를 이었어요.`}</p>${mode === 'solo' ? `<p>난이도 ${LEVELS[V.level]}</p>` : ''}</div></div>${again}<button class="btn line" data-do="close">판 보기</button>`);
}

/* ---------- 입력 ---------- */
const DO = {
  home() { leave(); history.replaceState(null, '', location.pathname); home(); },
  quit() { openSheet(`<h2>나갈까요?</h2><p>${mode === 'solo' ? '두던 판은 저장돼서 이어 할 수 있어요.' : V?.winner ? '방에서 나가요.' : '60초 안에 같은 링크로 돌아오지 않으면 져요.'}</p><button class="btn main" data-do="home">나가기</button><button class="btn line" data-do="close">계속하기</button>`); },
  solo() { closeSheet(); solo(); },
  resume() { try { solo(JSON.parse(store.get('solo'))); } catch { store.set('solo', null); home(); } },
  make() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; connect(Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => A[b % A.length]).join(''), true); },
  join() { const c = $('#code').value.trim().toUpperCase(); /^[A-Z0-9]{4}$/.test(c) ? connect(c) : toast('방 코드 4자리를 입력해 주세요.'); },
  async share() {
    const url = `${location.origin}${location.pathname}?room=${room}`;
    try { if (navigator.share) await navigator.share({ title: '오목', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { closeSheet(); send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet,
  put() { if (pre >= 0 && !illegal()) reply({ x: pre }); }, yes() { closeSheet(); reply({ ok: true }); }, no() { closeSheet(); reply({ ok: false }); },
  undo() { closeSheet(); if (mode === 'net') return send({ t: 'act', a: { undo: true } }); clearTimeout(timer); if (undo(S, 0)) { pre = -1; soloStep(); } },
};
// 판을 누르거나 끌면 가장 가까운 자리를 고른다
function aim(e) {
  const r = $('#board').getBoundingClientRect(), f = (v) => Math.max(0, Math.min(N - 1, Math.floor(v * N))), x = f((e.clientY - r.top) / r.height) * N + f((e.clientX - r.left) / r.width);
  if (V.moves.includes(x) || x === pre) return; pre = x; ghost(); ask();
}
document.addEventListener('pointerdown', (e) => { if (V && e.target.closest('#board') && mine('move')) { drag = true; aim(e); } });
document.addEventListener('pointermove', (e) => { if (drag && V && $('#board') && mine('move')) aim(e); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { drag = false; });
document.addEventListener('click', (e) => {
  if (e.target === sheet) return sheet.dataset.kind === 'ask' ? undefined : closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.level) { level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.side) { side = d.side; store.set('side', side); document.querySelectorAll('[data-side]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.dataset.kind !== 'ask') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
