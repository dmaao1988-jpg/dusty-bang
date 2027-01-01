// 모든 게임이 함께 쓰는 이모티콘. 게임 쪽에서는 init으로 연결하고, 화면에 id="p<자리>"와 <button data-emo>만 두면 된다.
export const WORDS = ['안녕!', '고마워', '미안', '잘했어', '빨리해!', '메롱~', '하하하', '덤벼봐', '너무해…', '화났다!', '헉!', '음…'];
export const E = { hi: 0, thanks: 1, sorry: 2, good: 3, hurry: 4, tease: 5, laugh: 6, smug: 7, cry: 8, angry: 9, wow: 10, hmm: 11 };
const GAP = 3000, AIGAP = 5000, dir = new URL('emo/', import.meta.url).href;
const pic = (e) => `<img src="${dir}${e}.webp" alt="">`;
const off = { get() { try { return localStorage.getItem('emo-off') === '1'; } catch { return false; } }, set(v) { try { localStorage.setItem('emo-off', v ? '1' : '0'); } catch {} } };

document.head.insertAdjacentHTML('beforeend', `<style>
.emobtn{flex:none;width:36px;height:36px;padding:0!important;min-height:0!important;border-radius:50%;overflow:hidden;box-shadow:inset 0 0 0 2px #fff8}.emobtn img{width:100%;height:100%;object-fit:cover}
#emo{position:fixed;inset:0;z-index:45;display:flex;align-items:flex-end;justify-content:center;background:#0006}#emo[hidden]{display:none}
#emo>div{width:100%;max-width:520px;padding:14px 12px calc(14px + env(safe-area-inset-bottom));border-radius:18px 18px 0 0;background:#fff7e6;color:#2a1a14;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 8px}
#emo .e{display:grid;gap:3px;justify-items:center;font-size:14px;font-weight:700;color:inherit}#emo .e img{width:min(100%,76px);aspect-ratio:1;height:auto;border-radius:50%}#emo .e:active img{transform:scale(.92)}
#emo .off{grid-column:1/-1;min-height:44px;border-radius:10px;background:#0001;color:inherit;font-size:14px;font-weight:700}
.emosay{position:fixed;z-index:44;left:0;top:0;width:92px;pointer-events:none;display:grid;justify-items:center;animation:emo 2.8s both}
.emosay img{width:74px;height:74px;border-radius:50%;border:3px solid #fff;box-shadow:0 5px 16px #000a}.emosay b{margin-top:-13px;padding:1px 10px 2px;border-radius:12px;background:#fff;color:#2a1a14;font-size:14px;white-space:nowrap;box-shadow:0 2px 6px #0007}
@keyframes emo{0%{opacity:0;scale:.3}8%{opacity:1;scale:1.15}14%{scale:1}20%{rotate:-5deg}28%{rotate:5deg}36%{rotate:0deg}88%{opacity:1;scale:1}100%{opacity:0;scale:.9}}
@media(prefers-reduced-motion:reduce){.emosay{animation:none}}</style>`);
const box = document.createElement('div'); box.id = 'emo'; box.hidden = true; document.body.append(box);
const draw = () => { box.innerHTML = `<div role="dialog" aria-label="이모티콘">${WORDS.map((w, i) => `<button class="e" data-e="${i}">${pic(i)}${w}</button>`).join('')}<button class="off" data-off>${off.get() ? '남의 이모티콘 다시 보기' : '남의 이모티콘 숨기기'}</button></div>`; };

let cb = null, last = 0, lastAi = 0;
export function init(send) { cb = send; }                       // send(번호): 내가 골랐을 때
export const button = `<button class="emobtn" data-emo aria-label="이모티콘">${pic(E.laugh)}</button>`;
export function show(seat, e, mine) {
  const at = document.getElementById('p' + seat); if (!at || !WORDS[e] || (!mine && off.get())) return;
  document.querySelector(`.emosay[data-s="${seat}"]`)?.remove();
  const r = at.getBoundingClientRect(), d = document.createElement('div'); d.className = 'emosay'; d.dataset.s = seat; d.innerHTML = `${pic(e)}<b>${WORDS[e]}</b>`;
  d.style.left = Math.max(4, Math.min(innerWidth - 96, r.left + r.width / 2 - 46)) + 'px'; d.style.top = Math.max(4, Math.min(innerHeight - 100, r.top + r.height / 2 - 48)) + 'px';
  document.body.append(d); setTimeout(() => d.remove(), 2800);
}
// AI 반응. options: [자리, 확률, [표정들]]을 앞에서부터 따져 하나만 쓴다. seed가 같으면 결과도 같아 온라인에서 모두 같은 걸 본다
export function react(seed, options) {
  let h = 2166136261; const roll = () => { for (const c of seed + '#') h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  if (Date.now() - lastAi < AIGAP) return;
  for (const [seat, p, list] of options) if (roll() < p) { lastAi = Date.now(); const e = list[Math.floor(roll() * list.length)]; setTimeout(() => show(seat, e), 500); return; }
}
// 혼자 할 때 내 이모티콘에 대한 AI의 대답
const ANSWER = [[0], [3, 0], [3, 9], [1, 7], [2, 11], [9, 5], [9, 8], [7, 6], [5, 2], [5, 2, 10], [6, 11], [4, 11]];
export function answer(seat, e) { if (Math.random() < 0.75) { lastAi = Date.now(); setTimeout(() => show(seat, ANSWER[e][Math.floor(Math.random() * ANSWER[e].length)]), 1000); } }

addEventListener('click', (ev) => { // 게임의 클릭 처리보다 먼저 받는다
  const b = ev.target.closest?.('[data-emo],#emo'); if (!b) return;
  ev.stopPropagation();
  if (b.id !== 'emo') { draw(); box.hidden = false; return; }
  const t = ev.target.closest('button');
  if (t?.dataset.off !== undefined) { off.set(!off.get()); return draw(); }
  if (!t) { if (ev.target === box) box.hidden = true; return; }
  const left = GAP - (Date.now() - last); box.hidden = true;
  if (left <= 0) { last = Date.now(); cb?.(+t.dataset.e); }
}, true);
addEventListener('keydown', (ev) => { if (ev.key === 'Escape') box.hidden = true; });
