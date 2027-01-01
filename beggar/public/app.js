import * as emo from '../emote.js';
import { NAMES, JK, ROUNDS, SLIP, newGame, act, decide, view, options, title, count } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem('bg-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('bg-' + k) : localStorage.setItem('bg-' + k, v); } catch {} } };
const BOTS = ['롤로', '마틸다', '휴고', '아델', '피핀', '게르다', '오토'];

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let sel = null, give = null, lastFx = 0, lastAsk = '', timer = 0;
let ws = null, room = null, net = null, due = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let size = +store.get('size') || 5, rounds = +store.get('rounds') || 3, level = SLIP[store.get('level')] === undefined ? 'mid' : store.get('level');
const LEVELS = { easy: '쉬움', mid: '보통', hard: '어려움' };
const levels = (v) => `<div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, n]) => `<button data-level="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const lens = (v) => `<div class="seg" role="group" aria-label="판 수">${ROUNDS.map((n) => `<button data-len="${n}" aria-pressed="${n === v}">${n}판</button>`).join('')}</div>`;
const seg = (n, min = 4) => `<div class="seg" role="group" aria-label="인원">${[4, 5, 6, 7, 8].map((i) => `<button data-size="${i}" aria-pressed="${i === n}" ${i < min ? 'disabled' : ''}>${i}명</button>`).join('')}</div>`;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>왕과 거지</h1></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="나그네" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${seg(size)}${lens(rounds)}${levels(level)}
        <div class="row2">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn main" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row2"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법</button>
    </div></div>`;
}
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '나그네'; };

/* ---------- 싱글 ---------- */
function solo(saved) {
  S = saved || newGame([{ name: myName() }, ...BOTS.slice(0, size - 1).map((name) => ({ name, ai: true }))], rounds);
  if (!saved) S.level = level;
  mode = 'solo'; start(S.fx.n); soloStep();
}
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.round) hurry = -1;
  V = view(S, 0); render(); clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) {
    const go = decide(view(S, S.ask.p), SLIP[S.level] ?? 0), out = !S.P[0].cn && !count(S.P[0].h);
    timer = setTimeout(() => { act(S, S.ask.p, go); soloStep(); }, hurry === S.round || out ? 170 : go.pass ? 480 : S.ask.kind === 'play' ? 950 : 700);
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
    ${host ? seg(net.size, net.seats.length) + '<p>컴퓨터 난이도</p>' + levels(net.level) + '<p>판 수</p>' + lens(net.rounds) + '<button class="btn main" data-do="begin">게임 시작</button>' : `<p>컴퓨터 난이도: ${LEVELS[net.level]} · ${net.rounds}판</p><p>방장이 시작하기를 기다리고 있어요.</p>`}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}
const reply = (a) => {
  sel = null; give = null; closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); }
  else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 게임판 ---------- */
function start(n) { sel = null; give = null; lastFx = n; lastAsk = ''; app.innerHTML = ''; closeSheet(); }
const mine = (k) => !!V.ask && V.ask.p === V.me && !V.winner && (!k || V.ask.kind === k);
const H = () => V.P[V.me].h, n = () => V.P.length;
const rank = (i) => (V.round === 1 && !V.done.length ? '' : title(V.order.indexOf(i), n())); // 첫 판에는 신분이 없다
const face = (i) => { const r = rank(i); return `img/c${{ 왕: 1, 귀족: 3, 시민: 9, 농노: 11, 거지: 12 }[r]}.webp`.replace('cundefined', 'back'); };
const card = (r, cls = '') => `<div class="card ${cls}" style="background-image:url(img/c${r}.webp)"><b>${r === JK ? '★' : r}</b><i>${NAMES[r]}</i></div>`;
const list = (g) => `<div class="cards">${g.map((r) => card(r)).join('')}</div>`;

function render() {
  const ask = JSON.stringify([V.ask, V.round, V.fx.n, net?.step]), fresh = ask !== lastAsk, q = V.ask;
  if (fresh) { lastAsk = ask; sel = null; give = null; if (sheet.dataset.kind === 'ask') closeSheet(); }
  const at = V.order.indexOf(V.me), foes = V.order.slice(at + 1).concat(V.order.slice(0, at));
  app.innerHTML = `<div class="game"><div class="bar"><b>${mode === 'net' ? '방 ' + esc(room) : '왕과 거지'}</b><span>${V.round}/${V.rounds}판</span><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}</div>
    <div class="foes f${foes.length}">${foes.map(foe).join('')}</div>
    <div class="table">${center()}</div>${prompt()}${self()}<div class="hand">${hand()}</div></div>`;
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (fresh && mine('play') && V.top && !options(H(), V.top).length) { const k = lastAsk; setTimeout(() => lastAsk === k && mine('play') && reply({ pass: true }), 1000); } // 낼 게 없으면 저절로 넘긴다
  if (fresh && mine('revolt')) revoltSheet();
  if (fresh && (V.winner || q?.kind === 'next')) setTimeout(() => (V?.winner || V?.ask?.kind === 'next') && sheet.hidden && result(), 1100);
}
const spot = (i) => V.done.indexOf(i);
function foe(i) {
  const p = V.P[i], off = mode === 'net' && net.seats[i] && !net.seats[i].on, out = spot(i);
  return `<button class="foe ${V.ask?.p === i ? 'on' : ''} ${out >= 0 ? 'out' : ''}" data-who="${i}" id="p${i}"><img src="${face(i)}" alt=""><span class="nm">${esc(p.name)}</span><small>${off ? '끊김' : V.pass.includes(i) ? '<u>패스</u>' : rank(i) || '첫 판'}</small><em>${out >= 0 ? out + 1 + '등' : p.cn + '장'}</em></button>`;
}
function center() {
  const t = V.top; if (!t) return `<p class="say">${esc(V.log.at(-1))}</p>`;
  const L = [...Array(t.r === JK ? 0 : t.c - t.j).fill(t.r), ...Array(t.j).fill(JK)], k = L.length;
  return `<div class="pile" style="--n:${k}">${L.map((r) => card(r)).join('')}</div><p class="say"><b>${t.p === V.me ? '나' : esc(V.P[t.p].name)}</b> ${NAMES[t.r]} ${t.c}장</p>`;
}
function self() {
  const p = V.P[V.me], out = spot(V.me);
  return `<button class="self ${V.ask?.p === V.me ? 'on' : ''}" data-who="${V.me}" id="p${V.me}"><img src="${face(V.me)}" alt=""><b>${esc(p.name)}</b><span>${rank(V.me) || '첫 판'} · ${p.pts}점</span><em>${out >= 0 ? out + 1 + '등으로 끝!' : p.cn + '장'}</em></button>`;
}
function hand() { // 같은 숫자끼리 한 묶음으로 보여 준다
  const h = H(), L = []; for (let r = 1; r <= JK; r++) if (h[r]) L.push(r);
  const can = mine('play') ? options(h, V.top) : [], one = L.length <= 6;
  return `<div class="stacks ${one ? 'one' : ''}" style="--c:${one ? Math.max(4, L.length) : Math.ceil(L.length / 2)}">${L.map((r) => {
    const on = give ? give.filter((x) => x === r).length : sel ? (r === sel.r && r !== JK ? sel.n : r === JK ? sel.j : 0) : 0;
    const ok = mine('give') || can.includes(r) || (r === JK && mine('play') && (sel || !V.top));
    return `<button class="stack ${mine() ? (ok ? 'ok' : 'off') : ''} ${on ? 'sel' : ''}" data-r="${r}" aria-label="${NAMES[r]} ${h[r]}장" style="--k:${Math.min(3, h[r] - 1)}">${card(r)}<span class="cnt">${on ? `${on}/${h[r]}` : '×' + h[r]}</span></button>`; }).join('')}</div>`;
}
function prompt() {
  const wrap = (t, d, b = '', my = true) => `<div class="ask ${my ? 'my' : ''}"><p><b>${t}</b>${d}${my && mode === 'net' && due ? ' <span id="left"></span>' : ''}</p>${b ? `<div class="btns">${b}</div>` : ''}</div>`;
  const btn = (d, t, c = '', dis) => `<button class="btn ${c}" data-do="${d}" ${dis ? 'disabled' : ''}>${t}</button>`, q = V.ask, h = H();
  if (V.winner) return wrap('게임 끝', '', btn('result', '결과', 'main'), false);
  if (q?.kind === 'next') return wrap(`${V.round}번째 판이 끝났어요`, '', btn('result', '순위 보기', 'main'));
  if (!mine()) return wrap(!q ? '기다리는 중' : q.p < 0 ? '카드를 살펴보는 중' : `${esc(V.P[q.p].name)} ${q.kind === 'give' ? '카드 고르는 중' : '차례'}`, V.top ? esc(V.log.at(-1)) : '', '', false);
  if (q.kind === 'revolt') return wrap('광대가 2장 모였어요!', '혁명을 일으킬 수 있어요.', btn('revolt', '정하기', 'main'));
  if (q.kind === 'give') { const t = V.tax.find((x) => x.to === V.me), g = give || []; return wrap(`받은 카드: ${t.cards.map((r) => NAMES[r]).join(', ')}`, `${esc(V.P[t.from].name)}에게 돌려줄 카드 ${q.n}장을 고르세요.`, (g.length ? btn('clear', '다시', 'line') : '') + btn('give', `${g.length}/${q.n} 주기`, 'main', g.length !== q.n)); }
  const can = options(h, V.top);
  if (V.top && !can.length) return wrap('낼 카드가 없어요', '이번에는 넘어갈게요.');
  if (sel) { const c = sel.n + sel.j; return wrap(`${NAMES[sel.r]} ${c}장`, sel.r === JK ? '광대만 내면 가장 약한 13이에요.' : sel.j ? `광대 ${sel.j}장이 섞였어요.` : V.top ? '' : '장수를 바꿀 수 있어요.', (V.top ? '' : btn('less', '−', 'line sq', sel.r === JK ? sel.j < 2 : sel.n < 2 && !sel.j) + btn('more', '+', 'line sq', sel.r === JK ? sel.j >= h[JK] : sel.n >= h[sel.r] && sel.j >= h[JK])) + btn('play', '내기', 'main') ); }
  return V.top ? wrap('내 차례예요', `${V.top.r}보다 낮은 숫자를 ${V.top.c}장 내세요.`, btn('pass', '패스')) : wrap('내가 먼저 내요', '낼 카드를 누르세요. 같은 숫자를 여러 장 낼 수 있어요.');
}

/* ---------- 연출 ---------- */
function animate(f) {
  if (f.kind === 'play') { $('.pile')?.classList.add('drop'); if (f.out) $('#p' + f.p)?.classList.add('hit'); }
  if (f.kind === 'revolt') { const d = document.createElement('div'); d.className = 'pop'; d.innerHTML = `<img src="img/revolt.webp" alt=""><b>${f.big ? '대혁명!' : '혁명!'}</b>`; document.body.append(d); setTimeout(() => d.remove(), 2400); }
  if (f.kind === 'tax') { const t = V.tax.find((x) => x.from === V.me); if (t?.cards) openSheet(`<h2>세금을 냈어요</h2><p>${title(V.order.indexOf(t.to), n())} ${esc(V.P[t.to].name)}에게 가장 좋은 카드를 바쳤어요.</p>${list(t.cards)}${closeBtn}`); }
}

/* ---------- 이모티콘 ---------- */
let hurry = -1;
emo.init((e) => { // 내가 이모티콘을 골랐을 때
  if (!V) return;
  if (mode === 'net') return send({ t: 'emo', e });
  emo.show(V.me, e, true);
  const bots = V.P.flatMap((p, i) => (i !== V.me && p.ai ? [i] : [])), who = V.ask && bots.includes(V.ask.p) ? V.ask.p : bots[Math.floor(Math.random() * bots.length)];
  if (e === emo.E.hurry && V.ask && V.ask.p !== V.me) { hurry = V.round; soloStep(); } // 재촉하면 그 판은 빨리 둔다
  if (who !== undefined) emo.answer(who, e);
});
function mood(f) { // AI가 상황에 맞게 가끔 표정을 짓는다
  const { good, tease, laugh, smug, cry, wow, angry } = emo.E, o = [], add = (i, p, l) => { if (V.P[i].ai) o.push([i, p, l]); };
  if (V.winner) V.P.forEach((_, i) => add(i, 0.7, V.winner.includes(i) ? [laugh, smug] : [good, cry]));
  else if (f.kind === 'round') { add(f.p, 0.8, [laugh, smug]); add(f.last, 0.8, [cry, angry]); }
  else if (f.kind === 'revolt') V.order.forEach((i, k) => add(i, 0.5, i === f.p ? [laugh, tease] : f.big && k > n() / 2 ? [angry, cry] : [wow]));
  else if (f.kind === 'play' && f.out === 1) add(f.p, 0.5, [smug, tease]);
  emo.react([V.log.at(-1), f.n, V.round].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
function revoltSheet() {
  const big = V.order.at(-1) === V.me;
  openSheet(`<div class="end"><img src="img/revolt.webp" alt=""><div><h2>혁명을 일으킬까요?</h2><p>광대 2장이 모두 나에게 왔어요. ${big ? '거지의 <b>대혁명</b>이라 신분이 모두 뒤집히고 내가 왕이 돼요.' : '이번 판은 아무도 세금을 내지 않아요.'}</p></div></div><p>내 신분: ${title(V.order.indexOf(V.me), n())}</p><div class="btns"><button class="btn line" data-do="calm">참기</button><button class="btn main" data-do="rise">혁명!</button></div>`, 'ask');
}
function whoSheet(i) {
  const p = V.P[i], t = V.tax.filter((x) => x.cards && x.from !== undefined && (x.from === i || x.to === i) && (x.from === V.me || x.to === V.me));
  openSheet(`<h2>${esc(p.name)} · ${p.pts}점</h2><p>${rank(i) ? '이번 판 신분: ' + rank(i) : '첫 판은 신분이 없어요.'}</p><p>남은 카드 ${p.cn}장</p>${t.map((x) => `<p>${x.from === V.me ? '내가 바친 카드' : '나에게 바친 카드'}</p>${list(x.cards)}${x.back ? `<p>돌려준 카드</p>${list(x.back)}` : ''}`).join('')}${closeBtn}`);
}
function rules() {
  openSheet(`<h2>게임 방법</h2><p>손에 든 카드를 <b>가장 먼저 다 내면</b> 1등이에요. 숫자가 <b>낮을수록 세요.</b> 1은 1장, 2는 2장, 12는 12장 있어요.</p>
    <p><b>내는 법</b><br>처음 내는 사람은 같은 숫자를 몇 장이든 내요. 다음 사람은 <b>같은 장수로 더 낮은 숫자</b>를 내거나 패스해요. 패스해도 다음 차례에 다시 낼 수 있어요. 모두 패스하면 마지막에 낸 사람이 새로 내요.</p>
    <p><b>광대</b><br>다른 카드와 섞으면 그 숫자로 쳐요. 광대만 내면 가장 약한 13이에요.</p>
    <p><b>신분과 세금</b><br>끝낸 순서대로 다음 판의 왕, 귀족, 시민, 농노, 거지가 돼요. 거지는 왕에게 가장 좋은 카드 2장, 농노는 귀족에게 1장을 바쳐요. 왕과 귀족은 아무 카드나 같은 수로 돌려줘요. 왕이 먼저 내요.</p>
    <p><b>혁명</b><br>광대 2장이 한 사람에게 모이면 혁명을 일으켜 세금을 없앨 수 있어요. 거지가 일으키면 대혁명이 되어 신분이 모두 뒤집혀요.</p>
    <p><b>점수</b><br>판마다 내 뒤에 남은 사람 수만큼 점수를 받아요. 정한 판이 끝났을 때 점수가 가장 높은 사람이 이겨요.</p>${closeBtn}`);
}
function result() {
  const end = !!V.winner, won = end && V.winner.includes(V.me), L = end ? V.P.map((_, i) => i).sort((a, b) => V.P[b].pts - V.P[a].pts) : V.done, me = V.done.indexOf(V.me);
  const again = end ? (mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn main" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>') : V.ask.p === V.me ? '<button class="btn main" data-do="next">다음 판</button>' : `<p>${esc(V.P[V.ask.p].name)}이(가) 다음 판을 시작해요.</p>`;
  openSheet(`<div class="end"><img src="img/c${end ? (won ? 1 : 12) : { 왕: 1, 귀족: 3, 시민: 9, 농노: 11, 거지: 12 }[title(me, n())]}.webp" alt=""><div><h2>${end ? (won ? (V.winner.length > 1 ? '공동 우승이에요!' : '우승이에요!') : '이번엔 졌어요') : `다음 판 내 신분은 ${title(me, n())}`}</h2><p>${end ? `${V.rounds}판 · 난이도 ${LEVELS[mode === 'solo' ? V.level : net.level]}` : `${V.round}/${V.rounds}판 끝`}</p></div></div>
    <div class="rank">${L.map((i, k) => `<div class="${end ? (V.winner.includes(i) ? 'w' : '') : i === V.me ? 'w' : ''}"><b>${k + 1}. ${esc(V.P[i].name)}</b><small>${end ? '' : title(k, n())}</small><em>${end ? '' : `<s>+${n() - 1 - k}</s>`}${V.P[i].pts}</em></div>`).join('')}</div>${again}<button class="btn line" data-do="close">닫기</button>`, end ? 'info' : 'ask');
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
    try { if (navigator.share) await navigator.share({ title: '왕과 거지', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet,
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  next() { reply({}); }, revolt: revoltSheet, rise() { reply({ yes: true }); }, calm() { reply({ yes: false }); },
  clear() { give = null; render(); }, give() { reply({ g: give }); }, pass() { reply({ pass: true }); }, play() { reply({ ...sel }); },
  less() { if (sel.j) sel.j--; else sel.n--; render(); }, more() { if (sel.r !== JK && sel.n < H()[sel.r]) sel.n++; else sel.j++; render(); },
};
function tap(r) { // 손패 묶음을 눌렀을 때
  const h = H(), c = V.top?.c;
  if (mine('give')) { const g = give || [], k = g.filter((x) => x === r).length; if (k && (k >= h[r] || g.length >= V.ask.n)) give = g.filter((x) => x !== r); else if (g.length < V.ask.n) give = [...g, r]; else return toast(`${V.ask.n}장만 돌려줘요. 바꾸려면 '다시'를 누르세요.`); return render(); }
  if (!mine('play')) return;
  if (r === JK && sel && sel.r !== JK) { // 광대 섞기
    if (c) { if (sel.n > 1 && sel.j < h[JK]) { sel.n--; sel.j++; } else { const x = Math.min(h[sel.r], c); sel = { r: sel.r, n: x, j: c - x }; } } else sel.j = (sel.j + 1) % (h[JK] + 1);
    return render();
  }
  if (!options(h, V.top).includes(r)) return toast(r === JK ? '광대는 다른 카드를 먼저 고른 뒤 섞으세요.' : r >= V.top.r ? `${V.top.r}보다 낮은 숫자여야 해요.` : `${c}장이 안 돼요.`);
  if (sel?.r === r) sel = null; else if (r === JK) sel = { r, n: 0, j: 1 }; else { const x = c ? Math.min(h[r], c) : h[r]; sel = { r, n: x, j: c ? c - x : 0 }; }
  render();
}
document.addEventListener('click', (e) => {
  if (e.target === sheet) return closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.size) { if (mode === 'net') return send({ t: 'size', n: +d.size }); size = +d.size; store.set('size', size); document.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.level) { if (mode === 'net') return send({ t: 'level', l: d.level }); level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.len) { if (mode === 'net') return send({ t: 'len', n: +d.len }); rounds = +d.len; store.set('rounds', rounds); document.querySelectorAll('[data-len]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.r) return tap(+d.r);
  if (d.who) return whoSheet(+d.who);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
