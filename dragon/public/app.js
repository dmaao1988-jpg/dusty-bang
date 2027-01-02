import * as emo from '../emote.js';
import { MAG, BOAT, PHX, DRG, GOALS, KIND, SUITS, SPECIAL, SLIP, newGame, act, decide, view, rank, suit, face, combo, beats, isBomb, moves, legal } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem('dr-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('dr-' + k) : localStorage.setItem('dr-' + k, v); } catch {} } };
const BOTS = ['청하', '월향', '도윤'];

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let sel = [], give = [null, null, null], lastFx = 0, lastAsk = '', timer = 0;
let ws = null, room = null, net = null, due = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let goal = +store.get('goal') || 500, level = SLIP[store.get('level')] === undefined ? 'mid' : store.get('level');
const LEVELS = { easy: '쉬움', mid: '보통', hard: '어려움' };
const levels = (v) => `<div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, n]) => `<button data-level="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const goals = (v) => `<div class="seg" role="group" aria-label="목표 점수">${GOALS.map((n) => `<button data-goal="${n}" aria-pressed="${n === v}">${n}점</button>`).join('')}</div>`;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>용과 봉황</h1></div>
    <div class="menu">
      <label>내 이름<input id="name" maxlength="10" value="${esc(store.get('name') || '')}" placeholder="협객" autocomplete="off"></label>
      <section class="box"><h2>혼자 하기</h2>${goals(goal)}${levels(level)}
        <div class="row2">${store.get('solo') ? '<button class="btn line" data-do="resume">이어 하기</button>' : ''}<button class="btn main" data-do="solo">새 게임</button></div></section>
      <section class="box"><h2>친구와 온라인</h2>
        <div class="row2"><input id="code" maxlength="4" value="${esc(code)}" placeholder="방 코드 4자리" autocapitalize="characters" autocomplete="off" aria-label="방 코드"><button class="btn" data-do="join">입장</button></div>
        <button class="btn line" data-do="make">새 방 만들기</button></section>
      <button class="btn line" data-do="rules">게임 방법</button>
    </div></div>`;
}
const myName = () => { const v = ($('#name')?.value || '').trim(); if ($('#name')) store.set('name', v); return v || store.get('name') || '협객'; };

/* ---------- 싱글 ---------- */
function solo(saved) {
  S = saved || newGame([{ name: myName() }, ...BOTS.map((name) => ({ name, ai: true }))], goal);
  if (!saved) S.level = level;
  mode = 'solo'; start(S.fx.n); soloStep();
}
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.round) hurry = -1;
  V = view(S, 0); render(); clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) {
    const go = decide(view(S, S.ask.p), SLIP[S.level] ?? 0), k = S.ask.kind, out = k === 'play' && !S.P[0].h.length;
    timer = setTimeout(() => { act(S, S.ask.p, go); soloStep(); }, k === 'grand' || k === 'swap' ? 60 : hurry === S.round || out ? 220 : go.pass ? 650 : 1150);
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
  const host = net.me === net.host, n = net.seats.length, side = (i) => (i === net.host || i === net.mate ? '청룡 편' : '봉황 편');
  app.innerHTML = `<div class="home"><div class="menu">
    <h1 style="font-size:30px;text-align:center">방 코드</h1><div class="code">${esc(room)}</div>
    <button class="btn" data-do="share">초대 링크 보내기</button>
    <section class="box"><h2>참가자</h2><ul class="seats">${net.seats.map((s, i) => `<li><b>${esc(s.name)}${i === net.me ? ' (나)' : ''}</b><span>${s.on ? side(i) : '연결 끊김'}</span></li>`).join('')}${n < 4 ? `<li class="bot"><b>빈자리 ${4 - n}개</b><span>AI가 채워요</span></li>` : ''}</ul>
    ${host ? `<p>내 짝</p><div class="seg" role="group" aria-label="내 짝">${net.seats.map((s, i) => (i === net.me ? '' : `<button data-mate="${i}" aria-pressed="${i === net.mate}">${esc(s.name)}</button>`)).join('')}${n < 4 ? `<button data-mate="-1" aria-pressed="${net.mate < 0}">컴퓨터</button>` : ''}</div><p>목표 점수</p>${goals(net.goal)}<p>컴퓨터 난이도</p>${levels(net.level)}<button class="btn main" data-do="begin">게임 시작</button>` : `<p>${net.goal}점 · 컴퓨터 난이도 ${LEVELS[net.level]}</p><p>방장이 시작하기를 기다리고 있어요.</p>`}</section>
    <button class="btn line" data-do="home">나가기</button></div></div>`;
}
const reply = (a) => {
  sel = []; give = [null, null, null]; closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); }
  else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 게임판 ---------- */
function start(n) { sel = []; give = [null, null, null]; lastFx = n; lastAsk = ''; app.innerHTML = ''; closeSheet(); }
const mine = (k) => !!V.ask && V.ask.p === V.me && !V.winner && (!k || V.ask.kind === k);
const H = () => V.P[V.me].h, seat = (d) => (V.me + d) % 4, name = (i) => (i === V.me ? '나' : esc(V.P[i].name));
const CALL = ['', '승천', '대승천'];
const label = (c) => SPECIAL[c] || face(rank(c));
const card = (c, cls = '', tag = 'div', attr = '') => { // 숫자 카드는 무늬, 나머지는 그림
  const r = rank(c), pic = c > 51 ? 'c' + c : r > 10 ? face(r) : '';
  return `<${tag} class="card ${pic ? 'pic' : 'num'} s${suit(c)} ${cls}" ${attr} ${pic ? `style="background-image:url(img/${pic}.webp)"` : ''} aria-label="${c < 52 ? SUITS[suit(c)] + ' ' : ''}${label(c)}">${c < 52 ? `<b>${face(r)}</b><img src="img/s${suit(c)}.webp" alt="">` : `<i>${SPECIAL[c]}</i>`}</${tag}>`;
};
const what = (c, cs) => (c.k === 'one' ? label(cs[0]) : c.k === 'boat' ? '나룻배' : `${KIND[c.k]} ${face(c.r)}${['run', 'pairs', 'flush'].includes(c.k) ? ` (${c.n}장)` : ''}`);

function render() {
  const ask = JSON.stringify([V.ask, V.round, V.fx.n, net?.step]), fresh = ask !== lastAsk;
  if (fresh) { lastAsk = ask; sel = sel.filter((c) => H().includes(c)); if (V.ask?.kind !== 'swap') give = [null, null, null]; if (sheet.dataset.kind === 'ask') closeSheet(); }
  const us = V.me % 2;
  app.innerHTML = `<div class="game"><div class="bar"><b>${mode === 'net' ? '방 ' + esc(room) : '용과 봉황'}</b><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}</div>
    <button class="score" data-do="scores"><span>우리 편<b>${V.score[us]}</b></span><small>${V.round}번째 판<br>${V.goal}점까지</small><span><b>${V.score[1 - us]}</b>상대 편</span></button>
    <div class="foes">${foe(seat(3), '왼쪽')}${foe(seat(2), '내 짝')}${foe(seat(1), '오른쪽')}</div>
    <div class="table">${center()}</div>${prompt()}${self()}<div class="hand">${hand()}</div></div>`;
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (fresh && mine('play') && V.top && !legal(V, H()).length) { const k = lastAsk; setTimeout(() => lastAsk === k && mine('play') && reply({ pass: true }), 1100); } // 낼 게 없으면 저절로 넘긴다
  if (fresh && mine('dragon')) dragonSheet();
  if (fresh && (V.winner || V.ask?.kind === 'next')) setTimeout(() => (V?.winner || V?.ask?.kind === 'next') && sheet.hidden && result(), 1300);
}
const call = (i) => (V.P[i].call ? `<u class="c${V.P[i].call}">${CALL[V.P[i].call]}</u>` : '');
function foe(i, where) {
  const p = V.P[i], off = mode === 'net' && net.seats[i] && !net.seats[i].on, out = V.done.indexOf(i), wait = V.wait?.left.includes(i);
  return `<button class="foe t${(i - V.me + 4) % 2} ${V.ask?.p === i && !V.wait ? 'on' : ''} ${out >= 0 ? 'out' : ''}" data-who="${i}" id="p${i}"><span class="nm">${esc(p.name)}</span><small>${off ? '끊김' : where}</small><em>${out >= 0 ? out + 1 + '등' : p.cn + '장'}</em><span class="st">${V.top?.p === i ? '<u class="top">냈어요</u>' : V.pass.includes(i) ? '<u>패스</u>' : wait ? '<u>고르는 중</u>' : ''}${call(i)}</span></button>`;
}
function center() {
  const wish = V.wish ? `<p class="wish">까치의 소원: <b>${face(V.wish)}</b></p>` : '', t = V.top;
  if (!t) return `<p class="say">${V.wait?.kind === 'swap' ? '14장을 다 받았어요. 상대 둘과 짝에게 한 장씩 줘요.' : esc(V.log.at(-1))}</p>${wish}`;
  return `<div class="pile" style="--n:${t.cards.length}">${t.cards.map((c) => card(c)).join('')}</div><p class="say"><b>${name(t.p)}</b> ${what(t.c, t.cards)}${V.pts ? ` · 쌓인 점수 ${V.pts}` : ''}</p>${wish}`;
}
function self() {
  const p = V.P[V.me], out = V.done.indexOf(V.me), can = !p.call && p.fresh && p.h.length === 14 && ['swap', 'play'].includes(V.ask?.kind);
  return `<div class="self ${mine() ? 'on' : ''}" id="p${V.me}"><b>${esc(p.name)}</b>${call(V.me)}<span>딴 점수 ${p.pts}</span>${can ? '<button class="btn line call" data-do="callask">승천 선언</button>' : ''}<em>${out >= 0 ? out + 1 + '등!' : p.cn + '장'}</em></div>`;
}
const bombs = () => (V.ask?.kind === 'play' && V.top && V.top.p !== V.me ? moves(H(), V.top.c).filter((m) => isBomb(combo(m))) : []);
function hand() {
  const h = H(), my = mine('play'), M = my ? legal(V, h) : [], lit = new Set(M.flatMap((m) => (isBomb(combo(m)) ? m : m.flatMap((c) => (c < 53 ? h.filter((x) => x < 53 && rank(x) === rank(c)) : [c]))))), sw = mine('swap');
  return `<div class="grid">${h.map((c) => { const g = give.indexOf(c); return card(c, `${sel.includes(c) || g >= 0 ? 'sel' : ''} ${my ? (lit.has(c) ? 'ok' : 'off') : ''}`, 'button', `data-c="${c}"`).replace('</button>', `${sw && g >= 0 ? `<s>${['오른쪽', '짝', '왼쪽'][g]}</s>` : ''}</button>`); }).join('')}</div>`;
}
function prompt() {
  const wrap = (t, d, b = '', my = true) => `<div class="ask ${my ? 'my' : ''}"><p><b>${t}</b>${d}${my && mode === 'net' && due ? ' <span id="left"></span>' : ''}</p>${b ? `<div class="btns">${b}</div>` : ''}</div>`;
  const btn = (d, t, c = '', dis) => `<button class="btn ${c}" data-do="${d}" ${dis ? 'disabled' : ''}>${t}</button>`, q = V.ask, c = combo(sel), B = bombs();
  if (V.winner) return wrap('게임 끝', '', btn('result', '결과', 'main'), false);
  if (!q) return wrap('기다리는 중', '', '', false);
  if (q.kind === 'next') return wrap(`${V.round}번째 판이 끝났어요`, '', btn('result', '점수 보기', 'main'));
  if (mine('grand')) return wrap('대승천을 선언할까요?', '8장만 보고 정해요. 1등이면 +200, 아니면 −200점이에요.', btn('grand', '선언', 'line') + btn('calm', '안 해요', 'main'));
  if (mine('swap')) { const k = give.filter((x) => x !== null).length; return wrap('한 장씩 나눠 주세요', give.includes(null) ? `<em>${['오른쪽 상대', '내 짝', '왼쪽 상대'][give.indexOf(null)]}</em>에게 줄 카드를 누르세요.` : '이대로 줄까요?', (k ? btn('clear', '다시', 'line') : '') + btn('give', '주기', 'main', k < 3)); }
  if (V.wait) return wrap('다른 사람을 기다리는 중', V.wait.kind === 'grand' ? '대승천을 선언할지 정하고 있어요.' : '줄 카드를 고르고 있어요.', '', false);
  if (mine('dragon')) return wrap('용으로 이겼어요', '딴 카드를 상대 한 명에게 줘야 해요.', btn('dragon', '고르기', 'main'));
  if (!mine('play')) { const go = isBomb(c) && B.length && beats(c, V.top.c); return B.length ? wrap('폭탄이 있어요!', go ? '지금 바로 낼 수 있어요.' : '차례가 아니어도 낼 수 있어요.', go ? btn('play', '폭탄!', 'main') : btn('bomb', '고르기')) : wrap(`${name(q.p)} ${q.kind === 'dragon' ? '용 점수를 줄 사람 고르는 중' : '차례'}`, '', '', false); }
  const M = legal(V, H()), hit = (m) => m.some((x) => x < 52 && rank(x) === V.wish), must = V.wish && M.length && M.every(hit), ok = c && beats(c, V.top?.c) && !(c.k === 'boat' && V.top) && !(must && !hit(sel));
  const pass = V.top && !must ? btn('pass', '패스', sel.length ? 'line' : '') : '';
  if (V.top && !M.length) return wrap('낼 카드가 없어요', '이번에는 넘어갈게요.');
  if (sel.length) return wrap(c ? what(c, sel) : '조합이 안 돼요', ok ? (c.k === 'boat' ? '차례를 짝에게 넘겨요.' : isBomb(c) ? '폭탄이에요!' : '') : c ? (must && !hit(sel) ? `소원 카드 ${face(V.wish)}도 함께 내야 해요.` : V.top && (c.k !== V.top.c.k || c.n !== V.top.c.n) ? `앞 사람과 같은 조합(${KIND[V.top.c.k]} ${V.top.c.n}장)이어야 해요.` : '앞 사람보다 세야 해요.') : '카드를 더 고르거나 빼 보세요.', pass + btn('play', '내기', 'main', !ok));
  return V.top ? wrap('내 차례예요', must ? `소원 카드 ${face(V.wish)}, 낼 수 있으니 꼭 내야 해요.` : V.top.p === seat(2) ? '짝이 이기고 있어요. 보통은 패스해요.' : `${KIND[V.top.c.k]}${V.top.c.n > 3 ? ` ${V.top.c.n}장` : ''}, 더 세게 내세요.`, pass) : wrap('내가 먼저 내요', must ? `소원 카드 ${face(V.wish)}, 꼭 넣어서 내야 해요.` : '낼 카드를 누르세요. 어떤 조합이든 돼요.');
}

/* ---------- 연출 ---------- */
function animate(f) {
  const pop = (img, t) => { const d = document.createElement('div'); d.className = 'pop'; d.innerHTML = `<img src="img/${img}.webp" alt=""><b>${t}</b>`; document.body.append(d); setTimeout(() => d.remove(), 1900); };
  if (f.kind === 'play' || f.kind === 'bomb') $('.pile')?.classList.add('drop');
  if (f.kind === 'bomb') pop('rise', '폭탄!');
  if (f.kind === 'call') pop(f.n === 2 ? 'rise' : 'c55', `${name(f.p)}: ${CALL[f.n]}!`);
  if ((f.kind === 'play' || f.kind === 'bomb') && f.out) $('#p' + f.p)?.classList.add('hit');
  if (f.kind === 'sweep' && f.pts) toast(`${name(f.p)} ${f.pts > 0 ? '+' : ''}${f.pts}점`);
  if (f.kind === 'swap' && V.got) openSheet(`<h2>받은 카드</h2><div class="got">${[['왼쪽', V.got[2]], ['내 짝', V.got[1]], ['오른쪽', V.got[0]]].map(([t, c]) => `<div>${card(c)}<small>${t}</small></div>`).join('')}</div>${closeBtn}`);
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
  const { good, tease, laugh, smug, cry, wow, angry, thanks } = emo.E, o = [], add = (i, p, l) => { if (V.P[i].ai) o.push([i, p, l]); }, all = (g) => V.P.forEach((_, i) => g(i));
  if (V.winner) all((i) => add(i, 0.7, V.winner.includes(i) ? [laugh, smug] : [good, cry]));
  else if (f.kind === 'bomb') all((i) => add(i, 0.5, i === f.p ? [tease, smug] : (i - f.p) % 2 ? [angry, cry] : [wow, good]));
  else if (f.kind === 'call') all((i) => add(i, 0.35, i === f.p ? [smug] : (i - f.p) % 2 ? [wow, tease] : [good]));
  else if (f.kind === 'boat') add((f.p + 2) % 4, 0.6, [thanks]);
  else if (f.kind === 'play' && f.out === 1) add(f.p, 0.5, [laugh, smug]);
  emo.react([V.log.at(-1), f.n, V.round].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
function dragonSheet() {
  openSheet(`<h2>용으로 딴 카드 ${V.pts}점</h2><p>상대 편 한 명에게 줘야 해요. 꼴찌가 딴 카드는 1등에게 넘어가니, 꼴찌가 될 것 같은 사람에게 주는 게 좋아요.</p><div class="btns">${[3, 1].map((d) => `<button class="btn" data-to="${seat(d)}">${name(seat(d))} (${V.P[seat(d)].cn}장)</button>`).join('')}</div>`, 'ask');
}
function wishSheet() {
  openSheet(`<h2>까치의 소원</h2><p>고른 숫자를 가진 사람은 낼 수 있을 때 꼭 내야 해요.</p><div class="ranks">${Array.from({ length: 13 }, (_, i) => `<button class="btn" data-wish="${i + 2}">${face(i + 2)}</button>`).join('')}</div><button class="btn line" data-wish="0">소원 없이 내기</button>`, 'ask');
}
function whoSheet(i) {
  const p = V.P[i];
  openSheet(`<h2>${esc(p.name)}</h2><p>${i === seat(2) ? '내 짝' : '상대 편'} · 남은 카드 ${p.cn}장 · 딴 점수 ${p.pts}</p>${p.call ? `<p>${CALL[p.call]}을 선언했어요. 1등이면 +${p.call * 100}, 아니면 −${p.call * 100}점이에요.</p>` : ''}${closeBtn}`);
}
const called = (x) => x.calls.map((c) => `${name(c.p)} ${Math.abs(c.v) === 200 ? '대승천' : '승천'} ${c.v > 0 ? '성공 +' : '실패 −'}${Math.abs(c.v)}`);
function scores() {
  const us = V.me % 2, out = (c) => !V.gone.includes(c) && !H().includes(c), left = [DRG, PHX, BOAT, MAG].filter(out), A = [0, 1, 2, 3].filter((s) => out(s * 13 + 12)).length;
  openSheet(`<h2>점수표</h2><div class="rank">${V.hist.map((x, i) => `<div><b>${i + 1}번째 판</b><small>${[...(x.two ? ['1·2등 독차지'] : []), ...called(x)].join(' · ')}</small><em>${x.g[us]} : ${x.g[1 - us]}</em></div>`).join('') || '<p>아직 끝난 판이 없어요.</p>'}</div><p><b>아직 안 나온 센 카드</b><br>${[...left.map((c) => SPECIAL[c]), ...(A ? [`A ${A}장`] : [])].join(', ') || '없어요.'}</p>${closeBtn}`);
}
function rules() {
  openSheet(`<h2>게임 방법</h2><p>마주 앉은 둘이 한편이에요. 점수 카드를 모으고 짝과 함께 먼저 손을 비워서, 정한 점수에 먼저 닿으면 이겨요.</p>
    <p><b>1. 시작</b><br>8장을 보고 대승천을 정한 뒤 14장을 다 받아요. 상대 둘과 짝에게 한 장씩 줘요. 까치를 가진 사람이 먼저 내요.</p>
    <p><b>2. 내는 법</b><br>먼저 낸 것과 같은 조합, 같은 장수로 더 세게 내요. 모두 패스하면 마지막에 낸 사람이 쌓인 카드를 갖고 새로 내요.</p>
    <p><b>조합</b><br>한 장 · 페어 · 트리플 · 풀하우스(3장+2장) · 연속 페어(4,4,5,5) · 스트레이트(이어진 5장 이상)</p>
    <p><b>폭탄</b><br>같은 숫자 4장, 또는 같은 무늬로 이어진 5장 이상. 차례가 아니어도 낼 수 있고, 더 센 폭탄만 이길 수 있어요.</p>
    <p><b>특수 카드</b><br>까치: 1로 쳐요. 숫자 하나를 소원으로 빌면, 가진 사람은 낼 수 있을 때 꼭 내야 해요.<br>나룻배: 먼저 낼 때만 내고, 차례를 짝에게 넘겨요.<br>봉황: 한 장이면 앞 카드보다 반 끗 높고(용은 못 이겨요), 조합에서는 아무 숫자나 돼요. −25점.<br>용: 가장 센 한 장이에요. +25점이지만 딴 카드를 상대에게 줘야 해요.</p>
    <p><b>점수</b><br>5는 5점, 10과 K는 10점. 한편이 1·2등을 하면 카드 점수 대신 200점을 받아요. 꼴찌의 손패는 상대 편에게, 꼴찌가 딴 카드는 1등에게 가요.</p>
    <p><b>승천</b><br>첫 카드를 내기 전에 1등을 하겠다고 선언해요. 성공하면 +100, 실패하면 −100. 대승천은 200점이에요.</p>${closeBtn}`);
}
function result() {
  const end = !!V.winner, us = V.me % 2, x = V.hist.at(-1), won = end ? V.winner.includes(V.me) : x.g[us] > x.g[1 - us];
  const again = end ? (mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn main" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>') : V.ask.p === V.me ? '<button class="btn main" data-do="next">다음 판</button>' : `<p>${esc(V.P[V.ask.p].name)} 님이 다음 판을 시작하면 넘어가요.</p>`;
  openSheet(`<div class="end"><img src="img/${end ? (won ? 'duel' : 'c53') : won ? 'c55' : 'c54'}.webp" alt=""><div><h2>${end ? (won ? '이겼어요!' : '이번엔 졌어요') : `이번 판 ${x.g[us]} : ${x.g[1 - us]}`}</h2><p>지금까지 우리 <b>${V.score[us]}</b> : 상대 <b>${V.score[1 - us]}</b></p><p>${end ? `난이도 ${LEVELS[mode === 'solo' ? V.level : net.level]}` : `${V.goal}점까지`}</p></div></div>
    <div class="rank">${x.done.map((i, k) => `<div class="${(i - V.me) % 2 ? '' : 'w'}"><b>${k + 1}등 ${name(i)}</b><small>${(i - V.me) % 2 ? '상대 편' : '우리 편'}</small></div>`).join('')}</div>
    <p>${[x.two ? '한편이 1·2등을 해서 200점을 받았어요.' : `카드 점수: 우리 ${x.cards[us]}, 상대 ${x.cards[1 - us]}`, ...called(x)].join('<br>')}</p>${again}<button class="btn line" data-do="close">닫기</button>`, end ? 'info' : 'ask');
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
    try { if (navigator.share) await navigator.share({ title: '용과 봉황', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet,
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  next() { reply({}); }, scores, dragon: dragonSheet, grand() { reply({ yes: true }); }, calm() { reply({ yes: false }); },
  clear() { give = [null, null, null]; render(); }, give() { reply({ g: give }); }, pass() { reply({ pass: true }); },
  play() { if (sel.includes(MAG)) return wishSheet(); reply({ cards: sel }); }, bomb() { sel = [...bombs()[0]]; render(); },
  callask() { openSheet(`<h2>승천을 선언할까요?</h2><p>이번 판에서 내가 1등으로 손을 비우면 +100점, 못 하면 −100점이에요.</p><div class="btns"><button class="btn line" data-do="close">안 해요</button><button class="btn main" data-do="call">선언!</button></div>`, 'ask'); },
  call() { closeSheet(); if (mode === 'solo') { if (act(S, 0, { call: true })) soloStep(); } else send({ t: 'act', a: { call: true } }); },
};
function tap(c) { // 손패를 눌렀을 때
  if (mine('swap')) { const i = give.indexOf(c), e = give.indexOf(null); if (i >= 0) give[i] = null; else if (e >= 0) give[e] = c; else return toast('바꾸려면 고른 카드를 다시 누르세요.'); return render(); }
  if (V.ask?.kind !== 'play') return;
  sel = sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]; render();
}
document.addEventListener('click', (e) => {
  if (e.target === sheet) return closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.level) { if (mode === 'net') return send({ t: 'level', l: d.level }); level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.goal) { if (mode === 'net') return send({ t: 'goal', n: +d.goal }); goal = +d.goal; store.set('goal', goal); document.querySelectorAll('[data-goal]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.mate) return send({ t: 'mate', i: +d.mate });
  if (d.wish) return reply({ cards: sel, wish: +d.wish });
  if (d.to) return reply({ to: +d.to });
  if (d.c) return tap(+d.c);
  if (d.who) return whoSheet(+d.who);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
