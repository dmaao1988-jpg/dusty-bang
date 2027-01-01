import * as emo from '../emote.js';
import { TILES, SEGS, MEN, KIND, ROLE, SLIP, newGame, act, decide, view, spots, area, owners, worth, cities } from './engine.js';

const $ = (s) => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem('cs-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('cs-' + k) : localStorage.setItem('cs-' + k, v); } catch {} } };
const BOTS = ['기욤', '엘로이즈', '마르셀'];

let mode = null, S = null, V = null;        // V: 내가 보는 상태 (싱글·온라인 공통)
let ghost = null, pick = null, lastFx = 0, lastAsk = '', timer = 0, moved = false;
let ws = null, room = null, net = null, due = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); };

/* ---------- 첫 화면 ---------- */
let size = +store.get('size') || 2, level = SLIP[store.get('level')] === undefined ? 'mid' : store.get('level');
const LEVELS = { easy: '쉬움', mid: '보통', hard: '어려움' };
const levels = (v) => `<div class="seg" role="group" aria-label="난이도">${Object.entries(LEVELS).map(([k, n]) => `<button data-level="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
const seg = (n, min = 2) => `<div class="seg" role="group" aria-label="인원">${[2, 3, 4].map((i) => `<button data-size="${i}" aria-pressed="${i === n}" ${i < min ? 'disabled' : ''}>${i}명</button>`).join('')}</div>`;
function home() {
  mode = null; V = null; clearTimeout(timer); closeSheet();
  const code = new URLSearchParams(location.search).get('room') || '';
  app.innerHTML = `<div class="home">
    <div class="poster">${location.pathname === '/' ? '' : '<a class="hub" href="../">‹ 목록</a>'}<h1>께르께성</h1></div>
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
function soloStep() {
  store.set('solo', S.winner ? null : JSON.stringify(S));
  if (hurry !== S.turn) hurry = -1;
  V = view(S, 0); render(); clearTimeout(timer);
  if (S.ask && S.ask.p !== 0) timer = setTimeout(() => { act(S, S.ask.p, decide(view(S, S.ask.p), SLIP[S.level] ?? 0)); soloStep(); }, hurry === S.turn ? 150 : S.ask.kind === 'place' ? 1100 : 650);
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
  ghost = null; pick = null; closeSheet();
  if (mode === 'solo') { if (act(S, 0, a)) soloStep(); else render(); }
  else { send({ t: 'act', a }); V = { ...V, ask: null }; render(); } // 두 번 눌려도 한 번만 전송
};

/* ---------- 지도 움직이기: 한 칸은 100, 화면에는 cam만큼 옮기고 키워서 보여 준다 ---------- */
const cam = { x: 0, y: 0, z: 1 }, touch = new Map();
let drag = 0;
const apply = (smooth) => { const w = $('#world'); if (!w) return; w.classList.toggle('glide', !!smooth); w.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`; w.style.setProperty('--k', 1 / cam.z); };
const zoomAt = (z, px, py) => { z = Math.min(3.4, Math.max(0.22, z)); cam.x = px - (px - cam.x) * z / cam.z; cam.y = py - (py - cam.y) * z / cam.z; cam.z = z; };
function look(x, y, z) { const r = $('#land').getBoundingClientRect(); cam.z = z; cam.x = r.width / 2 - x * z; cam.y = r.height / 2 - y * z; apply(true); }
function fit() { // 놓인 타일과 놓을 수 있는 곳이 모두 보이게
  const r = $('#land').getBoundingClientRect(), L = [...V.tiles, ...(mine('place') ? spots(V) : [])], xs = L.map((t) => t.x), ys = L.map((t) => t.y);
  const a = Math.min(...xs), b = Math.max(...xs) + 1, c = Math.min(...ys), d = Math.max(...ys) + 1;
  look((a + b) * 50, (c + d) * 50, Math.min(1.5, r.width / ((b - a) * 100 + 30), r.height / ((d - c) * 100 + 60)));
}
function near() { // 방금 놓은 타일이 화면 밖이면 전체를 보여 준다
  const r = $('#land').getBoundingClientRect(), t = V.tiles[V.tiles.length - 1], x = cam.x + (t.x * 100 + 50) * cam.z, y = cam.y + (t.y * 100 + 50) * cam.z;
  if (!moved || x < 20 || y < 20 || x > r.width - 20 || y > r.height - 20) { moved = false; fit(); }
}
function bindLand(land) {
  const at = (e) => { const r = land.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  land.addEventListener('pointerdown', (e) => { if (!touch.size) drag = 0; touch.set(e.pointerId, at(e)); });
  land.addEventListener('pointermove', (e) => {
    const o = touch.get(e.pointerId); if (!o) return; const n = at(e), other = [...touch].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const d0 = Math.hypot(o[0] - other[0], o[1] - other[1]), d1 = Math.hypot(n[0] - other[0], n[1] - other[1]), mx = (n[0] + other[0]) / 2, my = (n[1] + other[1]) / 2; cam.x += (n[0] - o[0]) / 2; cam.y += (n[1] - o[1]) / 2; if (d0 > 0) zoomAt(cam.z * d1 / d0, mx, my); drag = 99; }
    else { drag += Math.hypot(n[0] - o[0], n[1] - o[1]); if (drag > 8) { cam.x += n[0] - o[0]; cam.y += n[1] - o[1]; } }
    touch.set(e.pointerId, n); if (drag > 8) { moved = true; if (!land.hasPointerCapture(e.pointerId)) land.setPointerCapture(e.pointerId); apply(); }
  });
  for (const k of ['pointerup', 'pointercancel']) land.addEventListener(k, (e) => touch.delete(e.pointerId));
  land.addEventListener('click', (e) => { if (drag > 8) { e.stopPropagation(); e.preventDefault(); } drag = 0; }, true); // 끌다가 놓은 것은 누른 게 아니다
  land.addEventListener('wheel', (e) => { e.preventDefault(); moved = true; zoomAt(cam.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), ...at(e)); apply(); }, { passive: false });
}

/* ---------- 타일 그리기 ---------- */
const turn = ([x, y], q) => { for (; q > 0; q--) [x, y] = [1 - y, x]; return [x, y]; };
const art = (t, q, v) => `<img class="base" src="img/t${t}${v % TILES[t].v ? 'b' : 'a'}.webp" alt="" style="transform:rotate(${q * 90}deg)">${TILES[t].up.map(([n, x, y, h]) => { const [a, b] = turn([x, y], q); return `<img class="up" src="img/${n}.webp" alt="" style="left:${a * 100}%;top:${b * 100}%;height:${h * 100}%">`; }).join('')}`;
const box = (t, i) => `left:${t.x * 100}px;top:${t.y * 100}px;z-index:${i}`;
const spotAt = (T, s) => { const [x, y] = turn(TILES[T.t].pos[s], T.q); return [(T.x + x) * 100, (T.y + y) * 100]; };
const man = (p, x, y, farm, cls = '') => `<img class="man ${farm ? 'farm' : ''} ${cls}" src="img/k${p}.webp" alt="" style="left:${x}px;top:${y}px;z-index:${500 + Math.round(y)}">`;

/* ---------- 게임판 ---------- */
function start(n) { ghost = null; pick = null; lastFx = n; lastAsk = ''; moved = false; app.innerHTML = ''; closeSheet(); }
const mine = (k) => !!V.ask && V.ask.p === V.me && !V.winner && (!k || V.ask.kind === k);
const last = () => V.tiles.length - 1;
function render() {
  const ask = JSON.stringify([V.ask, V.turn, V.tiles.length, net?.step]), fresh = ask !== lastAsk;
  if (fresh) { lastAsk = ask; ghost = null; pick = null; if (sheet.dataset.kind === 'ask') closeSheet(); }
  if (!$('#land')) {
    app.innerHTML = `<div class="game"><div class="bar" id="bar"></div><div class="seats4" id="seats"></div><div class="wrap"><div id="land"><div id="world"><div id="tiles"></div><div id="over"></div></div></div><button class="fit" data-do="fit">전체 보기</button></div><div id="ask"></div></div>`;
    bindLand($('#land'));
  }
  $('#bar').innerHTML = `<b>${mode === 'net' ? '방 ' + esc(room) : '께르께성'}</b><span>남은 타일 ${V.left}</span><button data-do="log">기록</button><button data-do="rules">방법</button><button data-do="quit">나가기</button>${emo.button}`;
  $('#seats').innerHTML = V.P.map((p, i) => { const off = mode === 'net' && net.seats[i] && !net.seats[i].on;
    return `<button class="seat p${i} ${V.turn === i && !V.winner ? 'on' : ''}" data-who="${i}" id="p${i}"><img src="img/k${i}.webp" alt=""><span class="nm">${i === V.me ? '나' : esc(p.name)}${off ? ' (끊김)' : ''}</span><b>${p.pts}</b><small>말 ${p.men}</small></button>`; }).join('');
  const box0 = $('#tiles'); while (box0.children.length > V.tiles.length) box0.lastChild.remove(); // 놓인 타일은 한 번만 그린다
  for (let i = box0.children.length; i < V.tiles.length; i++) { const t = V.tiles[i]; box0.insertAdjacentHTML('beforeend', `<div class="tile ${i ? 'new' : ''}" style="${box(t, 100 + t.y)}">${art(t.t, t.q, i)}</div>`); }
  overlay(); $('#ask').innerHTML = prompt();
  if (fresh) { if (mine('man')) { const t = V.tiles[last()], r = $('#land').getBoundingClientRect(); look(t.x * 100 + 50, t.y * 100 + 50, Math.min(r.width * 0.72, r.height * 0.66) / 100); moved = false; } else if (mine('place')) { moved = false; fit(); } else near(); }
  if (V.fx.n !== lastFx) { lastFx = V.fx.n; animate(V.fx); mood(V.fx); }
  if (V.winner && fresh) setTimeout(() => V?.winner && sheet.hidden && result(), 900);
}
function overlay() {
  const L = [], t = V.tiles[last()];
  if (last() && t.by !== undefined) L.push(`<div class="mark p${t.by}" style="${box(t, 300)}"></div>`);
  V.men.forEach((m) => { const T = V.tiles[m.i], [x, y] = spotAt(T, m.s); L.push(man(m.p, x, y, SEGS[T.t][m.s].k === 'field')); });
  if (mine('place')) {
    const M = new Map(); for (const z of spots(V)) { const k = z.x + ',' + z.y; M.set(k, [...(M.get(k) || []), z.q]); }
    for (const [k, qs] of M) { const [x, y] = k.split(',').map(Number), on = ghost && ghost.x === x && ghost.y === y;
      L.push(`<button class="cell ${on ? 'ghost p' + V.me : ''}" data-cell="${k}" data-qs="${qs.join('')}" style="${box({ x, y }, on ? 1400 : 400)}" aria-label="놓을 수 있는 곳">${on ? art(V.cur, ghost.q, V.tiles.length) : ''}</button>`); }
  }
  if (mine('man')) {
    if (pick !== null) area(V, last(), pick).tiles.forEach((i) => L.push(`<div class="lit" style="${box(V.tiles[i], 350)}"></div>`));
    for (const s of V.ask.spots) { const [x, y] = spotAt(t, s), k = SEGS[t.t][s].k; L.push(`<button class="stand p${V.me} ${pick === s ? 'on' : ''}" data-stand="${s}" style="left:${x}px;top:${y}px"><img src="img/k${V.me}.webp" alt="" class="${k === 'field' ? 'farm' : ''}"><small>${ROLE[k]}</small></button>`); }
  }
  $('#over').innerHTML = L.join('');
}
function about(s) { // 고른 자리의 설명
  const a = area(V, last(), s), n = a.tiles.size;
  if (a.k === 'city') return a.open ? `${n}칸짜리 성${a.flags ? `, 깃발 ${a.flags}개` : ''}. 완성하면 지금 크기로 ${worth(a, true)}점, 못 하면 ${worth(a, false)}점` : `성 완성! 바로 ${worth(a, true)}점을 받고 말도 돌아와요`;
  if (a.k === 'road') return a.open ? `${n}칸짜리 길. 지금 크기로 ${n}점` : `길 완성! 바로 ${n}점을 받고 말도 돌아와요`;
  if (a.k === 'abbey') return `둘레 8칸이 다 차면 9점. 지금 ${9 - a.open}점`;
  const C = cities(V, a); return `게임이 끝나면 들판에 닿은 완성된 성마다 3점. 지금 성 ${C.length}채 중 ${C.filter((c) => !c.open).length}채 완성. 말은 끝까지 안 돌아와요`;
}
function prompt() {
  const wrap = (pic, t, d, b = '', my = true) => `<div class="ask ${my ? 'my' : ''}"><div class="hold">${pic}</div><p><b>${t}</b>${d}${my && mode === 'net' && due ? ' <span id="left"></span>' : ''}</p><div class="btns">${b}</div></div>`;
  const btn = (d, t, c = '') => `<button class="btn ${c}" data-do="${d}">${t}</button>`, log = esc(V.log[V.log.length - 1]);
  const back = '<img class="base" src="img/back.webp" alt="">', cur = V.cur === null ? back : art(V.cur, ghost?.q || 0, V.tiles.length);
  if (V.winner) return wrap(back, '게임 끝', log, btn('result', '결과', 'main'), false);
  if (!mine()) return wrap(V.ask?.kind === 'man' ? back : cur, V.ask ? `${esc(V.P[V.ask.p].name)} 차례` : '기다리는 중', log, '', false);
  if (V.ask.kind === 'man') return pick === null ? wrap(`<img class="me" src="img/k${V.me}.webp" alt="">`, '말을 놓을까요?', `남은 말 ${V.P[V.me].men}개. 놓을 자리를 누르세요.`, btn('undo', '타일 다시', 'line') + btn('skip', '안 놓기'))
    : wrap(`<img class="me" src="img/k${V.me}.webp" alt="">`, `${KIND[SEGS[V.tiles[last()].t][pick].k]}에 ${ROLE[SEGS[V.tiles[last()].t][pick].k]}`, about(pick), btn('skip', '안 놓기', 'line') + btn('stand', '놓기', 'main'));
  if (!ghost) return wrap(cur, '내 차례예요', '이 타일을 놓을 곳을 누르세요.');
  return wrap(cur, '여기에 놓을까요?', ghost.qs.length > 1 ? '돌려서 방향을 바꿀 수 있어요.' : '이 방향으로만 놓을 수 있어요.', (ghost.qs.length > 1 ? btn('turn', '돌리기') : '') + btn('place', '놓기', 'main'));
}

/* ---------- 연출 ---------- */
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function animate(f) {
  if (f.kind !== 'done') return;
  f.got.forEach((g, n) => { const T = V.tiles[g.i], [x, y] = spotAt(T, g.s); g.w.forEach((p, j) => { const e = document.createElement('div'); e.className = `gain p${p}`; e.textContent = '+' + g.n; e.style.cssText = `left:${x}px;top:${y - j * 30}px;animation-delay:${n * 0.25}s`; $('#world').append(e); setTimeout(() => e.remove(), still ? 1500 : 2200 + n * 250); }); g.w.forEach((p) => $('#p' + p)?.classList.add('hit')); });
}

/* ---------- 이모티콘 ---------- */
let hurry = -1;
emo.init((e) => { // 내가 이모티콘을 골랐을 때
  if (!V) return;
  if (mode === 'net') return send({ t: 'emo', e });
  emo.show(V.me, e, true);
  const bots = V.P.flatMap((p, i) => (i !== V.me && p.ai ? [i] : [])), who = V.ask && bots.includes(V.ask.p) ? V.ask.p : bots[Math.floor(Math.random() * bots.length)];
  if (e === emo.E.hurry && V.ask && V.ask.p !== V.me) { hurry = V.turn; soloStep(); } // 재촉하면 그 차례는 빨리 둔다
  if (who !== undefined) emo.answer(who, e);
});
function mood(f) { // AI가 상황에 맞게 가끔 표정을 짓는다
  const { good, tease, laugh, smug, cry, wow } = emo.E, o = [], add = (i, p, list) => { if (V.P[i].ai) o.push([i, p, list]); };
  if (V.winner) V.P.forEach((_, i) => add(i, 0.8, V.winner.includes(i) ? [laugh, smug] : [good, cry]));
  else if (f.kind === 'done') for (const g of f.got) if (g.n >= 8) V.P.forEach((_, i) => (g.w.includes(i) ? add(i, 0.6, [laugh, smug, tease]) : add(i, 0.3, [wow, good, cry])));
  emo.react([V.log[V.log.length - 1], f.n, V.left].join(), o);
}

/* ---------- 시트 ---------- */
function openSheet(html, kind = 'info') { sheet.innerHTML = `<div class="pan" role="dialog" aria-modal="true">${html}</div>`; sheet.dataset.kind = kind; sheet.hidden = false; }
function closeSheet() { sheet.hidden = true; sheet.dataset.kind = ''; }
const closeBtn = '<button class="btn line" data-do="close">닫기</button>';
const facts = (p) => `<div class="facts">${Object.entries(KIND).map(([k, n]) => `<span>${n}<b>${p.by[k]}</b></span>`).join('')}</div>`;
function whoSheet(i) {
  const p = V.P[i], L = V.men.filter((m) => m.p === i), seen = new Set();
  const rows = L.flatMap((m) => { const a = area(V, m.i, m.s), id = Math.min(...a.segs) + a.k; if (seen.has(id)) return []; seen.add(id); const w = owners(V, a.men), n = a.k === 'field' ? 3 * cities(V, a).filter((c) => !c.open).length : worth(a, false);
    return [`<p>${KIND[a.k]} ${a.k === 'abbey' ? '' : a.tiles.size + '칸'}: 지금 끝나면 ${w.includes(i) ? `${n}점${w.length > 1 ? ' (함께 차지)' : ''}` : '말이 적어 0점'}</p>`]; });
  openSheet(`<h2>${esc(p.name)} · ${p.pts}점</h2><p>남은 말 ${p.men}개 (모두 ${MEN}개)</p>${facts(p)}<p><b>지도에 나가 있는 말</b></p>${rows.join('') || '<p>없어요.</p>'}${closeBtn}`);
}
function rules() {
  openSheet(`<h2>게임 방법</h2><p>타일을 한 장씩 이어 붙여 땅을 넓히고, 말을 세워 점수를 모아요. 타일 84장을 다 쓰면 끝나고, 점수가 가장 높은 사람이 이겨요.</p>
    <p><b>내 차례에 하는 일</b><br>1. 뽑은 타일을 놓아요. 맞닿는 모서리가 길은 길끼리, 성은 성끼리, 들판은 들판끼리 이어져야 해요.<br>2. 방금 놓은 타일에 말 1개를 세울 수 있어요. 이미 이어진 곳에 다른 말이 있으면 못 세워요.<br>3. 완성된 곳은 바로 점수를 받고 말이 돌아와요.</p>
    <div class="rule"><b>길 · 도둑</b><span>양 끝이 막히면 완성. 타일마다 1점</span></div>
    <div class="rule"><b>성 · 기병</b><span>성벽이 빈틈없이 닫히면 완성. 타일마다 2점, 깃발 탑마다 2점 더</span></div>
    <div class="rule"><b>수도원 · 수도사</b><span>둘레 8칸이 모두 차면 완성. 9점</span></div>
    <div class="rule"><b>들판 · 농부</b><span>게임이 끝날 때, 들판에 닿은 완성된 성마다 3점. 말은 끝까지 누워 있어요</span></div>
    <p><b>나눠 갖기와 빼앗기:</b> 따로 시작한 두 곳이 이어지면 말이 더 많은 사람이 점수를 다 받아요. 같으면 둘 다 받아요.</p>
    <p><b>강:</b> 처음 12장은 강이에요. 샘에서 시작해 호수까지 이어요. 같은 쪽으로 두 번 연달아 꺾을 수는 없어요.</p>
    <p><b>끝날 때:</b> 완성 못 한 길은 타일마다 1점, 성은 타일과 깃발마다 1점, 수도원은 채운 칸마다 1점이에요.</p>
    <p><b>지도:</b> 한 손가락으로 끌면 움직이고, 두 손가락으로 벌리면 커져요.</p>${closeBtn}`);
}
function result() {
  const won = V.winner.includes(V.me), order = V.P.map((_, i) => i).sort((a, b) => V.P[b].pts - V.P[a].pts);
  const again = mode === 'solo' ? '<button class="btn main" data-do="solo">한 판 더</button>' : net.me === net.host ? '<button class="btn main" data-do="lobby">대기실로</button>' : '<p>방장이 다음 판을 준비하면 넘어가요.</p>';
  openSheet(`<h2>${won ? (V.winner.length > 1 ? '공동 승리예요!' : '이겼어요!') : '이번엔 졌어요'}</h2><p>컴퓨터 난이도: ${LEVELS[mode === 'solo' ? V.level : net.level]}</p><div class="rank">${order.map((i) => { const p = V.P[i]; return `<div class="p${i} ${V.winner.includes(i) ? 'w' : ''}"><img src="img/k${i}.webp" alt=""><b>${esc(p.name)}</b><small>${Object.entries(KIND).map(([k, n]) => `${n} ${p.by[k]}`).join(' · ')}</small><em>${p.pts}</em></div>`; }).join('')}</div>${again}<button class="btn line" data-do="close">지도 보기</button>`);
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
    try { if (navigator.share) await navigator.share({ title: '께르께성', text: `방 코드 ${room}`, url }); else { await navigator.clipboard.writeText(url); toast('링크를 복사했어요.'); } }
    catch (e) { if (e.name !== 'AbortError') toast(url); }
  },
  begin() { send({ t: 'start' }); }, lobby() { send({ t: 'lobby' }); },
  rules, result, close: closeSheet, fit() { moved = false; fit(); },
  log() { openSheet(`<h2>기록</h2><div class="log">${[...V.log].reverse().map((l) => `<p>${esc(l)}</p>`).join('')}</div>${closeBtn}`); },
  turn() { ghost.q = ghost.qs[(ghost.qs.indexOf(ghost.q) + 1) % ghost.qs.length]; render(); },
  place() { const { x, y, q } = ghost; reply({ x, y, q }); }, undo() { reply({ back: true }); }, skip() { reply({ s: null }); }, stand() { reply({ s: pick }); },
};
document.addEventListener('click', (e) => {
  if (e.target === sheet) return closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) return DO[d.do]();
  if (d.size) { if (mode === 'net') return send({ t: 'size', n: +d.size }); size = +d.size; store.set('size', size); document.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.level) { if (mode === 'net') return send({ t: 'level', l: d.level }); level = d.level; store.set('level', level); document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.cell) {
    const [x, y] = d.cell.split(',').map(Number), qs = [...d.qs].map(Number);
    if (ghost && ghost.x === x && ghost.y === y) return DO.turn();
    ghost = { x, y, q: qs[0], qs }; render(); if (cam.z < 0.75) { look(x * 100 + 50, y * 100 + 50, 0.95); moved = true; } return;
  }
  if (d.stand) { pick = +d.stand; return render(); }
  if (d.who) return whoSheet(+d.who);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'code') DO.join(); });
addEventListener('resize', () => { if ($('#land') && V) { moved = false; fit(); } });

home();
if (new URLSearchParams(location.search).get('room') && store.get('token') && store.get('name')) DO.join();
