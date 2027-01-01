import * as emo from '../emote.js';
import { GEMS, CARDS, NOBLES, HOLD, newGame, act, decide, W, SLIP, view, price, canTake, mustPass } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 뱅!과 저장 공간이 섞이지 않게 이름 앞에 sp-를 붙인다
const store = { get(k) { try { return localStorage.getItem('sp-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('sp-' + k) : localStorage.setItem('sp-' + k, v); } catch {} } };
const img = (n) => `<img src="img/${n}.webp" alt="">`;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const BOTS = ['로렌초', '비앙카', '마르코'];
const LV = ['1단계', '2단계', '3단계'];

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let sel = [], lastFx = 0, lastAsk = '', timer = 0;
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
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>스플렌더</h1><div class="fan">${['u2', 'g3', 'n0', 'r2', 'w3'].map((n, i) => `<img src="img/${n}.webp" alt="" style="--i:${i - 2}">`).join('')}</div></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="보석상" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${seg(size)}${levels(level)}
        <div class="row2">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn main" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row2"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법</button>
    </div></div>`;
}
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '보석상'; };

/* ---------- 싱글 ---------- */
function solo(saved) {
  S = saved || newGame([{ name: myName() }, ...BOTS.slice(0, size - 1).map((name) => ({ name, ai: true }))]);
  if (!saved) S.level = level;
  mode = 'solo'; start(S.fx.n); soloStep();
}
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.turn) hurry = -1;
  V = view(S, 0); render(); clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) timer = setTimeout(() => { act(S, S.ask.p, decide(view(S, S.ask.p), W, SLIP[S.level] ?? 0)); soloStep(); }, hurry === S.turn ? 250 : S.ask.kind === 'play' ? 1200 : 500);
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
    <h1 style="font-size:32px;text-align:center">방 코드</h1><div class="code">${esc(room)}</div>
    <button class="btn" data-do="share">초대 링크 보내기</button>
    <section class="box"><h2>참가자</h2><ul class="seats">${net.seats.map((s, i) => `<li><b>${esc(s.name)}${i === net.me ? ' (나)' : ''}</b><span>${s.on ? (i === net.host ? '방장' : '접속 중') : '연결 끊김'}</span></li>`).join('')}${bots > 0 ? `<li class="bot"><b>빈자리 ${bots}개</b><span>AI가 채워요</span></li>` : ''}</ul>
    ${host ? seg(net.size, net.seats.length) + '<p>컴퓨터 난이도</p>' + levels(net.level) + '<button class="btn main" data-do="begin">게임 시작</button>' : `<p>컴퓨터 난이도: ${LEVELS[net.level]}</p><p>방장이 시작하기를 기다리고 있어요.</p>`}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}
const reply = (a) => {
  sel = []; closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); }
  else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 게임판 ---------- */
function start(n) { sel = []; lastFx = n; lastAsk = ''; app.innerHTML = ''; closeSheet(); }
const mine = (k) => !!V.ask && V.ask.p === V.me && !V.winner && (!k || V.ask.kind === k);
const chips = (a, cls = '') => a.map((n, i) => (n ? `<i class="c${i} ${cls}">${n}</i>` : '')).join('');
const label = (c) => `${GEMS[CARDS[c].g]} ${CARDS[c].pt}점, 비용 ${CARDS[c].cost.flatMap((n, i) => (n ? [GEMS[i] + ' ' + n] : [])).join(' ')}`;
function card(c, cls = '') {
  const d = CARDS[c];
  return `<button class="card ${cls}" data-card="${c}" aria-label="${label(c)}">${img('wugrk'[d.g] + (d.lv + 1))}${d.pt ? `<span class="pt">${d.pt}</span>` : ''}<span class="gm b${d.g}">${img('t' + d.g)}</span><span class="cs ${d.cost.filter(Boolean).length > 3 ? 'q' : ''}">${chips(d.cost)}</span></button>`;
}
const noble = (n) => `<button class="noble" data-noble="${n}" aria-label="귀족 3점">${img('n' + n)}<span class="rq">${chips(NOBLES[n])}</span><em>3</em></button>`;
const able = (c) => mine('play') && price(V.P[V.me], c);

function render() {
  const me = V.P[V.me], n = V.P.length, foes = Array.from({ length: n - 1 }, (_, i) => (V.me + 1 + i) % n);
  const ask = JSON.stringify([V.ask, V.turn, V.round, net?.step]);
  if (ask !== lastAsk) { lastAsk = ask; sel = []; if (sheet.dataset.kind === 'ask') closeSheet(); }
  app.innerHTML = `<div class="game">
    <div class="bar"><b>${mode === 'net' ? '방 ' + esc(room) : '스플렌더'}</b><span>${V.last ? '마지막 라운드' : V.round + '라운드'}</span><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}</div>
    <div class="foes">${foes.map(foe).join('')}</div>
    <div class="felt">
      <div class="nobles">${V.nobles.map(noble).join('')}</div>
      ${[2, 1, 0].map((l) => `<div class="lane"><button class="card back ${V.decks[l] ? '' : 'none'}" data-deck="${l}" aria-label="${LV[l]} 덱 ${V.decks[l]}장">${img('b' + l)}<em>${V.decks[l]}</em></button>${V.row[l].map((c) => (c === null ? '<span class="card none"></span>' : card(c, able(c) ? 'can' : ''))).join('')}</div>`).join('')}
      <div class="bank">${V.bank.map((k, i) => { const m = sel.filter((x) => x === i).length; return `<button class="tk b${i} ${k && !(mine('play') && i === 5) ? '' : k ? '' : 'off'} ${mine('play') && m ? 'pick' : ''}" data-tok="${i}" id="t${i}" aria-label="${GEMS[i]} ${k}개">${img('t' + i)}<em>${k - (mine('play') ? m : 0)}</em>${mine('play') && m > 1 ? '<span class="n2">2</span>' : ''}</button>`; }).join('')}</div>
    </div>
    ${prompt()}
    <div class="self" id="p${V.me}"><button class="pts" data-who="${V.me}"><b>${me.pts}</b>점 · 토큰 ${sum(me.tok)}</button>
      <div class="hold">${me.bon.map((k, i) => `<span class="c${i} ${k ? '' : 'z'}" aria-label="${GEMS[i]} 카드 ${k}장">${k}</span>`).join('')}<span class="none"></span>
        ${me.tok.map((k, i) => { const m = mine('drop') ? sel.filter((x) => x === i).length : 0; return `<button class="c${i} ${k ? '' : 'z'} ${m ? 'pick' : ''}" data-mine="${i}" aria-label="내 ${GEMS[i]} 토큰 ${k}개">${k - m}</button>`; }).join('')}</div>
      <div class="mine">${[0, 1, 2].map((i) => (me.res[i] ? card(me.res[i].c, able(me.res[i].c) ? 'can' : '') : '<span class="slot">예약</span>')).join('')}</div></div></div>`;
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (V.winner) { if (sheet.hidden) result(); } else if (mine('noble') && sheet.hidden) nobleSheet();
}
function foe(i) {
  const p = V.P[i], off = mode === 'net' && net.seats[i] && !net.seats[i].on;
  return `<button class="foe ${V.turn === i && !V.winner ? 'on' : ''}" data-who="${i}" id="p${i}"><div class="hd"><span>${esc(p.name)}${off ? ' (끊김)' : ''}</span>${p.res.length ? `<small>예약${p.res.length}</small>` : ''}<b>${p.pts}</b></div>
    <div class="mini">${p.bon.map((k, j) => `<i class="c${j} ${k ? '' : 'z'}">${k}</i>`).join('')}<i></i>${p.tok.map((k, j) => `<i class="o c${j} ${k ? '' : 'z'}">${k}</i>`).join('')}</div></button>`;
}
function prompt() {
  const box = (t, d, b = '', my = true) => `<div class="ask ${my ? 'my' : ''}"><p><b>${t}</b>${d}</p>${b}${my && mode === 'net' && due ? '<span id="left"></span>' : ''}</div>`;
  const btn = (d, t, c = '', dis) => `<button class="btn ${c}" data-do="${d}" ${dis ? 'disabled' : ''}>${t}</button>`;
  if (V.winner) return box('게임 끝', esc(V.log[V.log.length - 1]), btn('result', '결과'), false);
  if (!mine()) return box(V.ask ? `${esc(V.P[V.ask.p].name)} 차례` : '기다리는 중', esc(V.log[V.log.length - 1]), '', false);
  if (mine('drop')) return box(`토큰 ${V.ask.n}개를 반납하세요`, `${HOLD}개까지만 가질 수 있어요. 아래 내 토큰을 누르세요.`, (sel.length ? btn('clear', '취소', 'line') : '') + btn('drop', `반납 ${sel.length}/${V.ask.n}`, 'main', sel.length !== V.ask.n));
  if (mine('noble')) return box('귀족 고르기', '한 명만 맞이할 수 있어요.', btn('noble', '열기'));
  if (sel.length) return box(sel.map((g) => GEMS[g]).join(', '), canTake(V, sel) ? '가져갈 수 있어요.' : '서로 다른 3개, 또는 4개 이상 남은 색 2개', btn('clear', '취소', 'line') + btn('take', '가져가기', 'main', !canTake(V, sel)));
  if (mustPass(V, V.me)) return box('할 수 있는 행동이 없어요', '이번 차례는 넘어갑니다.', btn('pass', '넘기기', 'main'));
  return box('내 차례예요', '보석을 고르거나, 카드를 눌러 구매·예약하세요.');
}

/* ---------- 연출 ---------- */
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function animate(f) {
  $('#p' + f.p)?.classList.add('hit'); if (still) return;
  const mid = (e) => { const r = e?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; };
  const to = mid($('#p' + f.p)); if (!to) return;
  const fly = (html, from, cls, delay) => { if (!from) return; const e = document.createElement('div'); e.className = 'fly ' + cls; e.innerHTML = html; document.body.append(e); const w = e.offsetWidth / 2, h = e.offsetHeight / 2, at = ([x, y], s) => `translate(${x - w}px,${y - h}px) scale(${s})`;
    e.animate([{ transform: at(from, 1), opacity: 1 }, { transform: at(from, 1.3), opacity: 1, offset: 0.3 }, { transform: at(to, 0.7), opacity: 0.2 }], { duration: 750, delay, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => e.remove(); };
  if (f.kind === 'take') f.g.forEach((g, i) => fly(img('t' + g), mid($('#t' + g)), '', i * 110));
  if (f.kind === 'buy' || f.kind === 'res') { const d = f.c === undefined ? null : CARDS[f.c]; fly(img(d ? 'wugrk'[d.g] + (d.lv + 1) : 'b' + f.lv), mid($(`[data-deck="${d ? d.lv : f.lv}"]`)?.parentElement), 'c', 0); }
  if (f.kind === 'noble') fly(img('n' + f.noble), mid($('.nobles')), 'c', 0);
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
  else if (f.kind === 'noble') { add(f.p, 0.8, [thanks, laugh]); rest.forEach((i) => add(i, 0.3, [cry, wow])); }
  else if (f.kind === 'buy' && CARDS[f.c].pt >= 2) { add(f.p, 0.25, [smug, laugh, tease]); rest.forEach((i) => add(i, 0.15, [wow, good])); }
  else if (f.kind === 'res' && f.c !== undefined) { add(f.p, 0.1, [tease]); rest.forEach((i) => add(i, 0.1, [angry, cry])); }
  emo.react([V.log[V.log.length - 1], f.n, ...V.decks].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
const list = (a) => a.flatMap((k, i) => (k ? [`<span class="c${i}">${GEMS[i]} ${k}</span>`] : [])).join('') || '<span class="c0">무료</span>';
function cardSheet(c) {
  const d = CARDS[c], me = V.P[V.me], pay = price(me, c), kept = me.res.some((r) => r.c === c), my = mine('play');
  const lack = d.cost.map((x, i) => Math.max(0, x - me.bon[i] - me.tok[i])), short = sum(lack) - me.tok[5];
  openSheet(`<div class="big">${card(c)}<div class="chips" style="align-content:center"><h2 style="width:100%">${GEMS[d.g]} 카드</h2><p>${LV[d.lv]} · ${d.pt}점<br>사면 ${GEMS[d.g]}를 매번 1개씩 아껴요.</p></div></div>
    ${pay ? `<p><b>낼 토큰</b></p><div class="chips">${list(pay)}</div>` : `<p><b>아직 ${short}개 부족해요</b></p><div class="chips">${list(lack)}</div>`}
    ${my ? `<div class="btns"><button class="btn main" data-buy="${c}" ${pay ? '' : 'disabled'}>구매</button>${kept ? '' : `<button class="btn" data-res="${c}" ${me.res.length < 3 ? '' : 'disabled'}>예약${V.bank[5] ? ' +황금' : ''}</button>`}</div>${!kept && me.res.length >= 3 ? '<p>예약은 3장까지만 할 수 있어요.</p>' : ''}` : ''}${closeBtn}`, 'ask');
}
function deckSheet(l) {
  const full = V.P[V.me].res.length >= 3;
  openSheet(`<h2>${LV[l]} 덱</h2><p>맨 위 카드를 보지 않고 예약해요. 다른 사람에게는 보이지 않아요.${V.bank[5] ? ' 황금 1개도 받아요.' : ''}</p>${full ? '<p>예약은 3장까지만 할 수 있어요.</p>' : ''}<button class="btn main" data-resdeck="${l}" ${full ? 'disabled' : ''}>예약하기</button>${closeBtn}`, 'ask');
}
function nobleSheet() { openSheet(`<h2>귀족이 찾아왔어요</h2><p>맞이할 귀족 한 명을 고르세요. 누구든 3점이에요.</p><div class="npick">${V.ask.list.map(noble).join('')}</div>`, 'ask'); }
function whoSheet(i) {
  const p = V.P[i];
  openSheet(`<h2>${esc(p.name)} · ${p.pts}점</h2><p><b>카드 할인</b></p><div class="chips">${list(p.bon)}</div><p><b>토큰 ${sum(p.tok)}개</b></p><div class="chips">${p.tok.some(Boolean) ? list(p.tok) : '없음'}</div>
    ${p.res.length ? `<p><b>예약한 카드</b></p><div class="cards">${p.res.map((r) => (r.c === null ? `<span class="card back">${img('b' + r.lv)}<em>비공개</em></span>` : card(r.c))).join('')}</div>` : ''}
    ${p.nob.length ? `<p><b>맞이한 귀족</b></p><div class="cards">${p.nob.map(noble).join('')}</div>` : ''}
    ${p.cards.length ? `<p><b>산 카드 ${p.cards.length}장</b></p><div class="cards">${p.cards.map((c) => card(c)).join('')}</div>` : ''}${closeBtn}`);
}
function rules() {
  openSheet(`<h2>게임 방법</h2><p>보석을 모아 카드를 사고, 먼저 <b>15점</b>을 넘기세요. 누군가 15점이 되면 그 라운드까지만 하고 점수가 가장 높은 사람이 이겨요. 점수가 같으면 카드를 적게 산 쪽이 이겨요.</p>
    <p><b>차례마다 하나만 해요</b></p>
    <p>1. 서로 다른 보석 3개 가져오기<br>2. 같은 보석 2개 가져오기 (그 색이 4개 이상 남았을 때만)<br>3. 카드 예약하고 황금 1개 받기 (3장까지)<br>4. 카드 구매하기 (예약한 카드도 가능)</p>
    <p><b>할인:</b> 산 카드 오른쪽 위의 보석은 영구 할인이에요. 루비 카드가 2장이면 앞으로 루비 비용이 2 줄어요.</p>
    <p><b>황금:</b> 아무 보석 대신 쓸 수 있어요. 예약할 때만 받아요.</p>
    <p><b>귀족:</b> 차례가 끝났을 때 귀족 왼쪽에 적힌 만큼 카드를 모았으면 저절로 찾아와 3점을 줘요. 토큰은 세지 않아요.</p>
    <p><b>토큰은 10개까지:</b> 넘으면 남는 만큼 반납해요.</p>
    <p><b>화면 보기:</b> 네모 숫자는 카드 할인, 동그라미 숫자는 토큰이에요. 노란 테두리 카드는 지금 살 수 있어요.</p>${closeBtn}`);
}
function result() {
  const won = V.winner.includes(V.me), order = V.P.map((_, i) => i).sort((a, b) => V.P[b].pts - V.P[a].pts || V.P[a].cards.length - V.P[b].cards.length);
  const again = mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn main" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>';
  openSheet(`<h2>${won ? '이겼어요!' : '이번엔 졌어요'}</h2><p>${V.round}라운드 만에 끝났어요.${mode === 'solo' && V.level ? ` 난이도: ${LEVELS[V.level]}` : ''}</p><div class="res">${order.map((i) => { const p = V.P[i]; return `<div class="${V.winner.includes(i) ? 'w' : ''}"><b>${esc(p.name)}</b><small>카드 ${p.cards.length}장 · 귀족 ${p.nob.length}명</small><em>${p.pts}</em></div>`; }).join('')}</div>${again}<button class="btn line" data-do="close">판 보기</button>`);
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
    try { if (navigator.share) await navigator.share({ title: '스플렌더', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet, noble: nobleSheet,
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  clear() { sel = []; render(); }, take() { reply({ type: 'take', g: sel }); }, drop() { reply({ g: sel }); }, pass() { reply({ type: 'pass' }); },
};
function pickToken(i) { // 고를 때마다 규칙에 맞는 조합만 남긴다
  if (!mine('play')) return;
  if (i === 5) return toast('황금은 카드를 예약할 때만 받아요.');
  if (!V.bank[i]) return toast('남은 토큰이 없어요.');
  const has = sel.filter((x) => x === i).length;
  if (sel.length === 1 && has) { if (V.bank[i] >= 4) sel = [i, i]; else { sel = []; toast('같은 색 2개는 4개 이상 남았을 때만 돼요.'); } }
  else if (has) sel = sel.filter((x) => x !== i);
  else if (sel.length === 2 && sel[0] === sel[1]) sel = [i];
  else if (sel.length < 3) sel = [...sel, i];
  render();
}
document.addEventListener('click', (e) => {
  if (e.target === sheet) { if (!mine('noble')) closeSheet(); return; }
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.size) { if (mode === 'net') return send({ t: 'size', n: +d.size }); size = +d.size; store.set('size', size); document.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.level) { if (mode === 'net') return send({ t: 'level', l: d.level }); level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.tok) return pickToken(+d.tok);
  if (d.mine) { const i = +d.mine; if (mine('drop') && sel.length < V.ask.n && sel.filter((x) => x === i).length < V.P[V.me].tok[i]) { sel = [...sel, i]; render(); } return; }
  if (d.buy) return reply({ type: 'buy', card: +d.buy });
  if (d.res) return reply({ type: 'res', card: +d.res });
  if (d.resdeck) return reply({ type: 'res', lv: +d.resdeck });
  if (d.noble) { if (mine('noble') && V.ask.list.includes(+d.noble)) return reply({ noble: +d.noble }); if (sheet.hidden) openSheet(`<h2>귀족</h2><p>차례가 끝났을 때 아래만큼 <b>카드</b>를 모았으면 찾아와 3점을 줘요.</p><div class="chips">${list(NOBLES[+d.noble])}</div>${closeBtn}`); return; }
  if (d.who) return whoSheet(+d.who);
  if (d.card && sheet.hidden) return cardSheet(+d.card);
  if (d.deck) { if (mine('play')) deckSheet(+d.deck); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(V && mine('noble'))) closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
