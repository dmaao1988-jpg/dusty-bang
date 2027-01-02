# 뱅!

서부 정체 숨기기 카드게임. 혼자 하기(AI 상대)와 온라인 방(4~7명, 빈자리는 AI).

## 배포 (PC, Node.js 22 이상)

    npm install
    npx wrangler login
    npm run deploy

끝나면 `https://dusty-bang.<내 계정>.workers.dev` 주소가 나옵니다.
주소를 바꾸려면 `wrangler.jsonc`의 `name`을 고치세요.

## 그 밖의 명령

    npm run dev    # 내 PC에서 실행 (http://localhost:8787)
    npm test       # AI끼리 자동 대전으로 규칙 점검

## 파일

- `public/engine.js` 규칙과 AI (브라우저와 서버가 함께 사용)
- `public/app.js`, `style.css` 화면
- `src/worker.js` 온라인 방 (Durable Objects)
- `public/img/` 카드 그림. 같은 이름으로 바꾸면 교체됩니다.
- `tools/slice.py` 마젠타 격자 시트를 자르는 도구

## 스플렌더

`splendor/` 폴더에 같은 구조로 들어 있습니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 호수의 왕국

`kingdom/` 폴더에 같은 구조로 들어 있습니다. 육각형 땅 23칸에 길을 잇고 집과 성을 세우는 독자 규칙의 개척 게임입니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 께르께성

`castle/` 폴더에 같은 구조로 들어 있습니다. 타일을 이어 길·성·수도원·들판을 차지하는 게임입니다. 타일 구성과 그림은 `tools/`의 자료로 만들었습니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 왕과 거지

`beggar/` 폴더에 같은 구조로 들어 있습니다. 신분을 걸고 먼저 손을 비우는 4~8인 카드게임입니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 용과 봉황

`dragon/` 폴더에 같은 구조로 들어 있습니다. 둘씩 편을 먹고 카드 조합으로 겨루는 4인 카드게임입니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 오목

`omok/` 폴더에 같은 구조로 들어 있습니다. 15×15 판에서 정확히 다섯 개를 먼저 잇는 2인 게임입니다(삼삼은 흑백 모두 금지). 규칙은 `public/engine.js`, 컴퓨터는 `public/ai.js`에 있습니다. 배포는 그 폴더에서 `npx wrangler deploy`, 점검은 `node test/sim.mjs`.

## 통합 사이트 (게임 고르기)

`hub/` 가 첫 화면이고, `/bang/`, `/splendor/`, `/kingdom/`, `/castle/`, `/beggar/`, `/dragon/`, `/omok/` 주소를 각 게임 서버로 넘겨줍니다.
게임을 추가하려면 `hub/wrangler.jsonc`의 `services`에 서버를 연결하고, `hub/public/index.html`의 `GAMES`에 한 줄, `hub/public/`에 상자 그림 `box_<id>.webp`(3:4)를 넣으세요.
