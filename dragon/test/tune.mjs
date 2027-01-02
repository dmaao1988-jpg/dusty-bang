// 컴퓨터끼리 붙여 W를 고른다: node test/tune.mjs 초 씨앗
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { W, newGame, act, decide, view } from '../public/engine.js';
const base = { ...W };
function duel(A, B, n, seed) { // 같은 패로 자리를 바꿔 두 번. A 팀의 판당 점수 차
  let d = 0, x = seed; const R = Math.random;
  for (let i = 0; i < n; i++) for (const t of [0, 1]) {
    x = seed * 7919 + i; Math.random = () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
    const S = newGame([0, 1, 2, 3].map((k) => ({ name: 'P' + k, ai: true })), 1000);
    while (!S.hist.length) { const p = S.ask.p; Object.assign(W, p % 2 === t ? A : B); act(S, p, decide(view(S, p), 0)); }
    d += S.hist[0].g[t] - S.hist[0].g[1 - t];
  }
  Math.random = R; return d / n / 2;
}
if (!isMainThread) parentPort.on('message', ({ id, A, B, n, seed }) => parentPort.postMessage({ id, v: duel(A, B, n, seed) }));
else {
  const K = os.cpus().length, ws = Array.from({ length: K }, () => new Worker(new URL(import.meta.url))), cb = new Map(); let id = 0; ws.forEach((w) => w.on('message', (m) => { cb.get(m.id)(m.v); cb.delete(m.id); }));
  const run = async (A, B, n, seed) => { const v = await Promise.all(ws.map((w, i) => new Promise((r) => { cb.set(++id, r); w.postMessage({ id, A, B, n: Math.ceil(n / K), seed: seed + i * 1000 }); }))); return v.reduce((a, b) => a + b) / K; };
  const end = Date.now() + 1000 * (+process.argv[2] || 60); let cur = { ...base }, step = 0, seed = +(process.argv[3] || 1);
  while (Date.now() < end) { const A = { ...cur }; for (const k in A) if (Math.random() < 0.25) A[k] += (Math.abs(base[k]) * 0.35 + 0.03) * (Math.random() * 2 - 1); seed += 100000; const a = await run(A, cur, 500, seed); step++; if (a > 5) { const b = await run(A, cur, 1500, seed + 50000); if (b > 2.5) { cur = A; console.log(step, a.toFixed(1), b.toFixed(1), 'base 대비', (await run(cur, base, 1500, 77)).toFixed(1)); } } }
  console.log(step, K, JSON.stringify(Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, +v.toFixed(3)])))); process.exit(0);
}
