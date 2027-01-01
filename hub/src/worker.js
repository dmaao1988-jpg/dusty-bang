// 게임 고르는 화면 + /<게임>/ 주소를 각 게임 서버로 넘겨주는 문지기
// 게임 추가: wrangler.jsonc의 services에 연결을 넣고(이름은 주소를 대문자로), public/index.html 목록에 한 줄 추가
export default {
  async fetch(req, env) {
    const url = new URL(req.url), [, slug, rest] = url.pathname.match(/^\/([a-z0-9]+)(\/.*)?$/) || [];
    const game = slug && env[slug.toUpperCase()];
    if (game?.fetch) {
      if (!rest) { url.pathname += '/'; return Response.redirect(url, 302); }
      url.pathname = rest; return game.fetch(new Request(url, req));
    }
    if (env.ASSETS) return env.ASSETS.fetch(req);
    const file = url.pathname === '/' ? '/index.html' : url.pathname, type = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp' }[file.split('.').pop()];
    if (!type || !/^\/(emo\/)?\w+\.\w+$/.test(file)) return new Response('없는 주소예요.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    // API로 직접 배포하면 정적 파일이 함께 올라가지 않아, 공개 저장소의 고정된 커밋에서 읽어 온다
    const r = await fetch(`https://cdn.jsdelivr.net/gh/${env.REPO}@${env.REV}/hub/public${file}`, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 2592000, '400-599': 0 } } });
    return r.ok ? new Response(r.body, { headers: { 'content-type': type, 'cache-control': `public, max-age=${type === 'image/webp' ? 86400 : 0}` } }) : new Response('잠시 후 다시 열어 주세요.', { status: 502 });
  },
};
