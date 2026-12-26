# ProjectDaily — 데일리 퍼즐

하루 한 판 퍼즐 네 개를 한 사이트에서.

- **메인(허브):** https://nuclyee72.github.io/ProjectDaily/ — 홈 카드에서 시작해 좌우로 넘긴다 (왼쪽 농장 · 오른쪽 게임 카드)
- **게임:** `/ProjectDaily/DailySudoku/` · `/ProjectDaily/DailyTrilateral/` · `/ProjectDaily/DailyWordship/` · `/ProjectDaily/DailyBWSweeper/`

## 구조

```
ProjectDaily/                  ← 이 레포 (허브)
├─ index.html                  ← 메인 화면 뼈대 (다크 모드 먼저 적용 + 스크립트 · 스타일 불러오기)
├─ main.js · main.css          ← 슬라이드 · 게임 카드 · 카드 안의 지난 퍼즐 · 자유 연습 모드 · 통계
├─ games.json                  ← 게임 목록 (슬러그 · 폴더 · 사이트에 복사할 파일) — 허브 카드 순서도 이 순서
├─ common/                     ← 게임 공통 파일 원본 (hub.js · dateUtil.js) — 허브도 같이 쓴다
├─ home.js · home.css          ← 홈 카드(#home): 프로필(아바타·닉네임·전체 기록) · 데일리 바로 시작 · 플레이 비율 · 최근 1주
├─ about.html · privacy.html   ← 소개 · 개인정보처리방침 (허브 카드 아래 링크, 공용 스타일 page.css)
├─ scripts/assemble-site.mjs   ← 허브 + 게임들을 배포용 사이트 하나로 조립
├─ scripts/sync-common.mjs     ← common/ 을 각 게임에 복사 (--check: 같은지만 검사)
├─ tests/                      ← 브라우저 자동 테스트 (Playwright)
├─ .github/workflows/pages.yml ← 배포
├─ DailySudoku/                ← 서브모듈 → nuclyee72/DailySudoku
├─ DailyTrilateral/            ← 서브모듈 → nuclyee72/DailyTrilateral
├─ DailyWordship/              ← 서브모듈 → nuclyee72/DailyWordship
├─ DailyBWSweeper/             ← 서브모듈 → nuclyee72/DailyBWSweeper (흑백 지뢰찾기)
└─ DailyFarmingGame/           ← 서브모듈 → nuclyee72/DailyFarmingGame (데일리 농장 카드 #farm, 홈 왼쪽)
```

게임 코드와 매일 퍼즐 생성(cron)은 각 게임 레포에 그대로 있다. 이 레포는 허브 페이지와 배포만 맡는다.
흑백 지뢰찾기는 퍼즐 파일 없이 날짜를 시드로 브라우저에서 판을 만든다 (cron · `daily/` 폴더 없음).

## 데일리 농장 (서브모듈 `DailyFarmingGame/`)

출석과 데일리 결과로 NP를 모아 한 달 시즌 동안 탐험 → 농사/제작 → 요리 → 도감을 채우는 카드. 코드 · 기획 문서(`docs/farm-plan.md`) · 규칙 테스트는 [`nuclyee72/DailyFarmingGame`](https://github.com/nuclyee72/DailyFarmingGame)에 있다.

- 혼자 도는 페이지는 없다. 허브 `index.html`이 `DailyFarmingGame/farm.css` · `DailyFarmingGame/src/*.js`를 불러 `DailyFarm.build(ctx)`로 카드를 만든다 (조립 때는 `farm.css` · `src`만 복사)
- 숫자는 `src/data.js` 한곳에 모여 있다 (`docs/farm-GDD.xlsx`와 같은 값). 규칙은 `src/engine.js`(DOM 없음, 난수 · 시각을 인자로), 도트는 `src/sprites.js`(16×16 픽셀맵에 음영을 계산해 그림)
- 저장: `daily-farm:state`(이번 시즌, 달이 바뀌면 초기화) · `daily-farm:history`(지난 시즌 도감 기록, 홈 프로필 배지)
- NP는 저장하지 않고 각 게임 통계(`statsKey`)의 이번 달 기록에서 매번 계산한다
- 카드 안은 스크롤하지 않는다: 긴 목록은 쪽(‹ ›), 가방 · 결과 · 고르기 · 도움말(?)은 카드를 덮는 판. 설명 글은 ? 하나에 모은다
- 다크 모드는 허브 설정(`data-theme`)을 따르고, 색은 `farm.css`의 `--farm-*` 토큰을 다크에서 바꿔 쓴다
- 테스트: 서브모듈 `tests/engine.test.cjs`(규칙 · 도트, Node — 허브 `npm test`도 부름) · 이 레포 `tests/farm.test.cjs`(화면, 브라우저) · `layout.test.cjs`(농장 화면 26개 크기 검사)
- 농장 코드는 `DailyFarmingGame/` 안에서 고치고 그 레포에 커밋 · push한다 (push하면 허브 배포가 바로 돈다 — 그 레포에도 시크릿 `HUB_DEPLOY_TOKEN` 필요)

## 허브 ↔ 게임 연결

게임마다 `src/hub.js`(게임 공통 파일)와 `src/hubApi.js`가 있다 (농장은 허브 카드라 해당 없음).

**허브는 게임의 저장 형식(localStorage 키 · 값 모양)을 모른다.** 카드에 필요한 건 전부 그 게임의 `src/hubApi.js`가 내보낸다.
허브는 첫 화면에서 `games.json`을 읽고 게임마다 `hubApi.js`를 불러와 카드를 그린다 (불러오지 못한 게임은 그 판에서만 빠진다).

| `hubApi.js` 내보내기 | 허브가 쓰는 곳 |
|---|---|
| `meta` — 제목 · 아이콘 · 첫 날짜 · 모드 · 데일리 카드(`open` 버튼 id · 설명) · 자유 연습 모드(`free`, 없으면 `freeOpen`) | 게임 카드 · 홈 |
| `statsKey(mode)` — 통계 저장 키 (값은 `{ results: { [날짜]: { status } } }`) | 홈 전체 기록 · 농장 NP |
| `status(date, mode)` → `{ text, kind: 'new'∣'playing'∣'solved'∣'failed' }` | 오늘의 퍼즐 배지 · 홈 동그라미 |
| `calendar(mode)` → `(date) => { val, kind, bg? } ∣ null` | 지난 퍼즐 · 통계 달력 |
| `stats` · `calendarShareText` · `todayShareText` | 통계 숫자 · 분포 · 공유 문구 |

허브가 무거운 모듈까지 첫 화면에서 받지 않도록, `hubApi.js`는 공유 문구에만 필요한 모듈(판 계산 등)을 그 함수 안에서 `import()` 한다.

| 허브에서 | 게임 주소 | 게임이 하는 일 |
|---|---|---|
| 오늘의 퍼즐 카드 · 스도쿠 자유 연습 | `?open=<랜딩 버튼 id>` | 그 버튼을 대신 눌러 바로 시작 |
| 지난 퍼즐 → 날짜 · 모드 → 플레이 | `?archive=YYYY-MM-DD&mode=<모드>` | 그 퍼즐로 바로 시작 |
| 자유 연습 → 모드 (스도쿠 빼고) | `?free=<모드>` | 그 모드로 바로 시작 |
| 통계 | (이동 없음) | 허브가 `hubApi.js`로 게임 통계창과 같은 계산을 해 표시 |

- 허브에서 들어온 탭에서는 게임의 "메인 화면" · 지난 퍼즐 "뒤로" · 자유 연습 모드 취소가 허브로 돌아간다. 이때 방문 기록을 쌓지 않아서, 휴대폰 "뒤로"가 방금 나온 게임으로 되돌아가지 않는다.
- 게임 주소로 직접 들어오면 스도쿠·삼각관계·흑백 지뢰찾기는 예전처럼 게임 자체 랜딩을 쓴다(왼쪽 위 "‹ 뒤로"는 허브로).
  워드십은 메인 화면이 허브 카드 하나 — 게임 주소로 바로 오면(허브의 `?open`·`?archive`·`?free` 없이) 허브 `#wordship`으로 보낸다. 게임 자체 랜딩은 로컬 개발(`npm run dev`)에서만.
- 다크 모드는 허브·모든 게임이 같이 쓴다. 어디서 바꾸든 전부 같이 바뀐다 (`common/hub.js`의 `saveDarkMode`, 허브도 이걸 부른다).
- 플레이 기록(localStorage)은 도메인 단위라, 게임 레포의 예전 주소(`/DailySudoku/` 등)와 새 주소가 같이 쓴다.

### 게임 공통 파일 (`common/`)

`src/hub.js` · `src/daily/dateUtil.js`는 모든 게임이 같은 파일을 쓴다. **원본은 이 레포의 `common/`** 하나이고, 게임 쪽은 사본이다.

1. `common/` 의 파일을 고친다
2. `node scripts/sync-common.mjs` — 모든 게임에 복사
3. 바뀐 게임 레포마다 커밋 · push, 이 레포도 커밋 · push

`npm test`가 맨 먼저 `sync-common.mjs --check`로 사본이 원본과 같은지 본다 (줄바꿈 차이는 무시). 다르면 배포되지 않는다.

### 게임을 하나 더 넣을 때

1. 서브모듈로 추가 (`git submodule add -b main <url>`)
2. `games.json`에 `{ slug, dir, files }` 한 줄
3. 게임에 `src/hubApi.js`(위 표의 모양 그대로) · `node scripts/sync-common.mjs`로 공통 파일
4. 새 게임의 다크 모드 키가 있으면 `common/hub.js`의 `DARK_KEYS`에 추가하고 다시 sync
5. 게임 레포에 `notify-hub` (게임 배포 직후 허브 배포) + 시크릿 `HUB_DEPLOY_TOKEN`
6. 테스트(`tests/`)의 게임 목록 · README

카드 · 홈 · 농장 NP · 조립 · 통계는 위 목록에서 자동으로 따라온다.

**순서 주의:** 배포는 게임 레포 main 최신을 받아 쓰므로, 허브가 `hubApi.js`의 새 내보내기를 쓰게 바꿀 때는 **게임 레포를 먼저 push**한다. 순서가 바뀌면 테스트가 실패해 배포가 멈춘다 (사이트는 그대로).

## 배포

`pages.yml`이 배포 때마다 서브모듈을 각 게임 레포 `main` 최신으로 받아 **테스트(`npm test`)를 돌리고, 모두 통과해야** 조립 · 배포한다. 그래서 이 레포에 기록된 서브모듈 커밋이 오래돼도 사이트는 항상 최신이고, 게임 쪽 변경이 허브와 안 맞으면 배포가 멈춰 사이트는 그 전 상태로 남는다 (퍼즐은 게임 레포가 며칠치를 미리 만들어 둔다). 실패하면 Actions 로그에서 `FAIL` 줄을 본다.

배포가 도는 때:
- **이 레포에 push**
- **게임 레포 배포 직후 (즉시)** — 게임 레포의 `pages.yml` 끝 `notify-hub` 단계가 이 레포의 배포를 실행한다. 코드 push와 매일 퍼즐 커밋 둘 다.
- **6시간마다** — 위가 실패해도 따라잡는 예비용
- **수동:** `gh workflow run "Deploy Pages" -R nuclyee72/ProjectDaily`

### 즉시 반영용 토큰 (`HUB_DEPLOY_TOKEN`)

게임 레포가 다른 레포(이 레포)의 워크플로를 실행하려면 토큰이 필요하다. 게임 레포들에 시크릿 `HUB_DEPLOY_TOKEN`으로 들어 있다 (`DailyFarmingGame` · `DailyBWSweeper`는 따로 배포하지 않아서 `notify-hub.yml`만 있고, 같은 시크릿을 쓴다).

- 종류: fine-grained PAT · 저장소 `nuclyee72/ProjectDaily` 하나 · 권한 **Actions: Read and write**
- 만료되면: 게임 배포 로그에 경고가 뜨고 허브는 6시간마다만 반영된다. 새로 만들어 각 레포에 다시 넣는다:
  - 발급: https://github.com/settings/personal-access-tokens/new
  - 등록: 각 게임 레포 Settings → Secrets and variables → Actions → `HUB_DEPLOY_TOKEN`

## 광고 · 도메인 루트 (`nuclyee72/nuclyee72.github.io`)

광고 인증 파일 `ads.txt`는 도메인 루트(`https://nuclyee72.github.io/ads.txt`)에만 둘 수 있어서, 사용자 사이트 레포 [`nuclyee72/nuclyee72.github.io`](https://github.com/nuclyee72/nuclyee72.github.io)에 따로 있다. 루트 `index.html`은 `/ProjectDaily/`로 보낸다.

- AdSense 게시자 ID가 생기면 그 레포의 `ads.txt` 주석 줄을 실제 ID로 바꾼다.
- 광고 서비스를 바꾸거나 추가하면 `privacy.html` 3항도 같이 고친다.

## 로컬 작업

```bash
git clone --recurse-submodules https://github.com/nuclyee72/ProjectDaily.git
cd ProjectDaily
npm install          # 테스트용 Playwright
npm run build        # _site/ 에 배포와 같은 사이트 조립
npm test             # 조립 → /ProjectDaily/ 경로로 로컬 서빙 → 브라우저 테스트
```

게임 코드는 각 게임 폴더(= 게임 레포)에서 고치고 그 레포에 커밋·push한다. 허브는 자동으로 다시 배포된다.

실제 사이트를 테스트하려면: `BASE=https://nuclyee72.github.io/ProjectDaily/ npm test`

### 테스트가 확인하는 것

허브는 `games.json` · 게임 `hubApi.js`를 불러온 뒤에 카드를 그려서 load 이벤트보다 늦을 수 있다 (다 그리면 `<html data-hub-ready>`).
테스트에서 허브 주소로 `goto` · `reload` 한 뒤엔 늘 `await hubReady(page)` (`tests/lib.cjs`).

- `scripts/sync-common.mjs --check` — 게임마다 공통 파일 사본이 `common/` 원본과 같은지

- `hub.test.cjs` — 스와이프 · 딥링크 · 지난 퍼즐(카드 안) → 게임 · "메인 화면" → 허브 · 뒤로가기 · 다크 모드 공유 · 직접 접속 · 아침 6시 날짜 갱신 · 소개/개인정보처리방침 링크
- `stats.test.cjs` — 허브 통계가 게임 통계창과 같은지 (숫자 · 분포 · 달력 공유 문구 · 오늘 결과 공유 문구), 자유 연습 모드 고르기
- `layout.test.cjs` — 홈 · 메인·모든 하위 화면이 320×480 ~ 1280×720에서 카드 폭 그대로 · 스크롤 없이 들어가는지 (6줄 달 기준)
