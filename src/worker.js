import { DurableObject } from 'cloudflare:workers';
import { newGame, dealRoles, dealChars, act, decide, view } from '../public/engine.js';

const IDLE = 24 * 3600e3;      // 아무도 없는 방은 하루 뒤 삭제
const THINK = 90e3;            // 접속 중인 사람의 제한 시간
const CHOOSE = 30e3;           // 캐릭터를 고르는 시간
const GONE = 15e3;             // 접속이 끊긴 사람은 AI가 대신 결정
const BOTS = ['먼지 톰', '버드', '루시', '홀리데이', '카심', '비다'];

export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/ws\/([A-Z0-9]{4})$/);
    if (!m) return env.ASSETS ? env.ASSETS.fetch(req) : fromRepo(req, env);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

// API로 직접 배포하면 정적 파일이 함께 올라가지 않아, 공개 저장소의 고정된 커밋에서 읽어 온다
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
async function fromRepo(req, env) {
  const p = new URL(req.url).pathname, f = p === '/' ? '/index.html' : p, type = TYPE[f.split('.').pop()];
  if (!/^\/(img\/)?\w+\.\w+$/.test(f) || !type) return new Response('not found', { status: 404 });
  const r = await fetch(`https://cdn.jsdelivr.net/gh/${env.REPO}@${env.REV}/public${f}`, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 2592000, '400-599': 0 } } });
  if (!r.ok) return new Response('잠시 후 다시 열어 주세요.', { status: 502 });
  return new Response(r.body, { headers: { 'content-type': type + (type.startsWith('image') ? '' : '; charset=utf-8'), 'cache-control': `public, max-age=${type.startsWith('image') ? 86400 : 0}` } });
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.R = (await ctx.storage.get('R')) || null; });
  }

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  online(skip) { return new Set(this.ctx.getWebSockets().filter((w) => w !== skip && w.readyState === 1).map((w) => w.deserializeAttachment()).filter(Boolean)); }

  async webSocketMessage(ws, raw) {
    let m; try { if (raw.length > 2000) return; m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const err = (e) => ws.send(JSON.stringify({ t: 'err', m: e }));
    if (m.t === 'ping') return ws.send('{"t":"pong"}');

    if (m.t === 'hello') {
      if (typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 64) return;
      const name = String(m.name || '').trim().slice(0, 10) || '총잡이';
      if (!this.R) { if (!m.create) return err('없는 방이에요. 코드를 다시 확인해 주세요.'); this.R = { seats: [], size: 5, G: null, due: null, step: 0 }; }
      const R = this.R, s = R.seats.find((x) => x.token === m.token);
      if (s) { if (!R.G && !R.draft) s.name = name; }
      else if (R.G || R.draft) return err('이미 게임이 시작된 방이에요.');
      else {
        const on = this.online(); R.seats = R.seats.filter((x) => on.has(x.token)); // 나간 사람 자리는 비운다
        if (R.seats.length >= 7) return err('방이 가득 찼어요.');
        R.seats.push({ token: m.token, name }); R.size = Math.max(R.size, R.seats.length);
      }
      ws.serializeAttachment(m.token);
      return this.sync(true);
    }

    const R = this.R, token = ws.deserializeAttachment();
    if (!R || !token) return;
    const me = R.seats.findIndex((x) => x.token === token), host = me >= 0 && me === this.host();
    if (me < 0) return;
    if (m.t === 'emo' && R.G) { // 이모티콘은 저장하지 않고 바로 나눠 준다. 한 사람당 2.5초에 한 번
      const at = (this.emoAt ??= {}), now = Date.now();
      if (!Number.isInteger(m.e) || m.e < 0 || m.e > 11 || now - (at[me] || 0) < 2500) return;
      at[me] = now;
      for (const w of this.ctx.getWebSockets()) if (w.readyState === 1 && w.deserializeAttachment()) w.send(JSON.stringify({ t: 'emo', p: me, e: m.e }));
      return;
    }
    if (m.t === 'act' && R.G) return act(R.G, me, m.a) ? this.stepped() : this.sync();
    if (m.t === 'size' && host && !R.G && !R.draft && [4, 5, 6, 7].includes(m.n) && m.n >= R.seats.length) { R.size = m.n; return this.sync(); }
    if (m.t === 'start' && host && !R.G && !R.draft) { // 역할과 캐릭터 후보 2명씩을 나눠 주고 고르기를 기다린다
      const on = this.online(); R.seats = R.seats.filter((x) => on.has(x.token));
      R.draft = { roles: dealRoles(R.size), chars: dealChars(), picks: R.seats.map(() => null), due: Date.now() + CHOOSE };
      return this.sync(true);
    }
    if (m.t === 'char' && R.draft && (m.i === 0 || m.i === 1) && R.draft.picks[me] === null) { R.draft.picks[me] = m.i; return this.chosen() ? this.begin() : this.sync(); }
    if (m.t === 'lobby' && host && R.G?.winner) { R.G = null; R.due = null; return this.sync(); }
  }

  host() { const on = this.online(); return this.R.seats.findIndex((x) => on.has(x.token)); }

  // 접속 중인 사람이 모두 골랐나
  chosen(skip) { const on = this.online(skip), d = this.R?.draft; return !!d && on.size > 0 && this.R.seats.every((x, i) => d.picks[i] !== null || !on.has(x.token)); }
  begin(skip) { // 안 고른 사람은 첫 번째 후보로 시작
    const R = this.R, { roles, chars, picks } = R.draft;
    R.G = newGame([...R.seats.map(({ name }) => ({ name })), ...BOTS.slice(0, R.size - R.seats.length).map((name) => ({ name, ai: true }))], roles, roles.map((_, i) => chars[2 * i + (picks[i] || 0)]));
    R.draft = null; return this.stepped(skip);
  }

  webSocketClose(ws) { return this.chosen(ws) ? this.begin(ws) : this.sync(true, ws); }
  webSocketError(ws) { return this.webSocketClose(ws); }

  stepped(skip) { this.R.step++; return this.sync(true, skip); }

  // 저장 → 다음 알람 예약 → 모두에게 각자의 시점만 전송
  async sync(timer, skip) {
    const R = this.R; if (!R) return;
    const on = this.online(skip), G = R.G, now = Date.now();
    if (timer) {
      R.due = null;
      if (G?.ask && on.size) R.due = now + (G.P[G.ask.p].ai ? (G.ask.kind === 'play' ? 1300 : 900) : on.has(R.seats[G.ask.p].token) ? THINK : GONE);
      if (R.draft && on.size) R.due = R.draft.due;
      R.idle = on.size ? null : now + IDLE;
      const at = R.due ?? R.idle;
      if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
    }
    await this.ctx.storage.put('R', R);
    const host = R.seats.findIndex((x) => on.has(x.token));
    const seats = R.seats.map((x) => ({ name: x.name, on: on.has(x.token) }));
    for (const w of this.ctx.getWebSockets()) {
      if (w === skip || w.readyState !== 1) continue;
      const me = R.seats.findIndex((x) => x.token === w.deserializeAttachment());
      if (me >= 0) w.send(JSON.stringify({ t: 'state', me, host, seats, size: R.size, left: R.due && R.due - now, step: R.step, draft: R.draft && { role: R.draft.roles[me], chars: R.draft.chars.slice(2 * me, 2 * me + 2), pick: R.draft.picks[me], done: R.draft.picks.map((x) => x !== null) }, V: G && view(G, me) }));
    }
  }

  async alarm() {
    const R = this.R; if (!R) return;
    if (!this.online().size) {
      if (R.idle && Date.now() >= R.idle - 1000) { this.R = null; await this.ctx.storage.deleteAll(); } else await this.sync(true);
      return;
    }
    if (R.draft) { if (Date.now() >= R.draft.due - 500) await this.begin(); else await this.sync(true); return; }
    if (R.G?.ask && R.due) { const p = R.G.ask.p; act(R.G, p, decide(view(R.G, p))); await this.stepped(); }
  }
}
