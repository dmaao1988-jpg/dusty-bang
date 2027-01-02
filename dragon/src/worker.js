import { DurableObject } from 'cloudflare:workers';
import { newGame, act, decide, view, SLIP, GOALS } from '../public/engine.js';

const IDLE = 24 * 3600e3;      // 아무도 없는 방은 하루 뒤 삭제
const THINK = 90e3;            // 접속 중인 사람의 제한 시간
const GONE = 15e3;             // 접속이 끊긴 사람은 AI가 대신 결정
const BOTS = ['청하', '월향', '도윤'];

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
  const r = await fetch(`https://cdn.jsdelivr.net/gh/${env.REPO}@${env.REV}/dragon/public${f}`, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 2592000, '400-599': 0 } } });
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
      const name = String(m.name || '').trim().slice(0, 10) || '협객';
      if (!this.R) { if (!m.create) return err('없는 방이에요. 코드를 다시 확인해 주세요.'); this.R = { seats: [], goal: 500, G: null, due: null, step: 0, level: 'mid' }; }
      const R = this.R, s = R.seats.find((x) => x.token === m.token);
      if (s) { if (!R.G) s.name = name; }
      else if (R.G) return err('이미 게임이 시작된 방이에요.');
      else {
        const on = this.online(); R.seats = R.seats.filter((x) => on.has(x.token)); // 나간 사람 자리는 비운다
        if (R.seats.length >= 4) return err('방이 가득 찼어요.');
        R.seats.push({ token: m.token, name });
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
    if (m.t === 'level' && host && !R.G && Object.hasOwn(SLIP, m.l)) { R.level = m.l; return this.sync(); }
    if (m.t === 'goal' && host && !R.G && GOALS.includes(m.n)) { R.goal = m.n; return this.sync(); }
    if (m.t === 'mate' && host && !R.G && (m.i === -1 || (R.seats[m.i] && m.i !== me))) { R.mate = m.i < 0 ? 'bot' : R.seats[m.i].token; return this.sync(); }
    if (m.t === 'start' && host && !R.G) {
      const on = this.online(); R.seats = R.seats.filter((x) => on.has(x.token));
      const A = R.seats[this.host()], M = R.seats[this.mate()], rest = R.seats.filter((x) => x !== A && x !== M), bots = BOTS.map((name) => ({ token: 'bot:' + name, name, ai: true })), one = (x) => x || bots.shift();
      R.seats = [A, one(rest[0]), one(M), one(rest[1])]; // 마주 앉은 둘이 한편
      R.G = newGame(R.seats.map(({ name, ai }) => ({ name, ai })), R.goal);
      return this.stepped();
    }
    if (m.t === 'lobby' && host && R.G?.winner) { R.G = null; R.due = null; R.seats = R.seats.filter((x) => !x.ai); return this.sync(); }
  }

  mate() { // 방장의 짝. 안 고르면 먼저 들어온 친구, 없으면 -1(컴퓨터)
    const R = this.R, h = this.host(); if (R.mate === 'bot') return -1;
    const i = R.seats.findIndex((x, k) => k !== h && x.token === R.mate); return i >= 0 ? i : R.seats.findIndex((x, k) => k !== h && !x.ai);
  }
  host() { const on = this.online(); return this.R.seats.findIndex((x) => on.has(x.token)); }

  webSocketClose(ws) { return this.sync(true, ws); }
  webSocketError(ws) { return this.sync(true, ws); }

  stepped() { this.R.step++; return this.sync(true); }

  // 저장 → 다음 알람 예약 → 모두에게 각자의 시점만 전송
  async sync(timer, skip) {
    const R = this.R; if (!R) return;
    const on = this.online(skip), G = R.G, now = Date.now();
    if (timer) {
      R.due = null;
      if (G?.ask && on.size) R.due = now + (G.P[G.ask.p].ai ? ({ grand: 200, swap: 200, play: 1100 }[G.ask.kind] || 900) : on.has(R.seats[G.ask.p].token) ? (G.ask.kind === 'next' ? 25e3 : THINK) : GONE);
      R.idle = on.size ? null : now + IDLE;
      const at = R.due ?? R.idle;
      if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
    }
    await this.ctx.storage.put('R', R);
    const host = R.seats.findIndex((x) => on.has(x.token));
    const seats = R.seats.map((x) => ({ name: x.name, on: !!x.ai || on.has(x.token) }));
    for (const w of this.ctx.getWebSockets()) {
      if (w === skip || w.readyState !== 1) continue;
      const me = R.seats.findIndex((x) => x.token === w.deserializeAttachment());
      if (me >= 0) w.send(JSON.stringify({ t: 'state', me, host, seats, goal: R.goal, mate: this.mate(), level: R.level || 'mid', left: R.due && R.due - now, step: R.step, V: G && view(G, me) }));
    }
  }

  async alarm() {
    const R = this.R; if (!R) return;
    if (!this.online().size) {
      if (R.idle && Date.now() >= R.idle - 1000) { this.R = null; await this.ctx.storage.deleteAll(); } else await this.sync(true);
      return;
    }
    if (R.G?.ask && R.due) { const p = R.G.ask.p; act(R.G, p, decide(view(R.G, p), SLIP[R.level || 'mid'])); await this.stepped(); }
  }
}
