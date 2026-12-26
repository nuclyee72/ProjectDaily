#!/usr/bin/env node
/**
 * sync-common.mjs — common/ 의 게임 공통 파일을 각 게임(서브모듈)에 복사한다.
 * 원본은 이 레포의 common/ 하나. 게임 쪽 사본은 고치지 말고, 원본을 고친 뒤 이 스크립트를 돌린다.
 * 복사한 뒤엔 바뀐 게임 레포마다 커밋 · push.
 *
 * 사용: node scripts/sync-common.mjs           복사
 *       node scripts/sync-common.mjs --check   복사하지 않고 사본이 원본과 같은지만 (다르면 종료 코드 1 — npm test가 부름)
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

/** 원본(common/ 안) → 게임 폴더 안 사본 경로 */
const COMMON_FILES = {
  'hub.js': 'src/hub.js',
  'dateUtil.js': 'src/daily/dateUtil.js',
};

// 줄바꿈(CRLF/LF) 차이는 무시 — Windows 체크아웃에서도 같은 파일로 본다
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : null);

const games = JSON.parse(readFileSync(path.join(ROOT, 'games.json'), 'utf8'));
let diff = 0;
for (const { dir } of games) {
  for (const [src, dest] of Object.entries(COMMON_FILES)) {
    const from = path.join(ROOT, 'common', src);
    const to = path.join(ROOT, dir, dest);
    if (CHECK) {
      const same = read(from) === read(to);
      console.log(`${same ? 'PASS' : 'FAIL'}  ${dir}/${dest} = common/${src}`);
      if (!same) diff++;
    } else {
      copyFileSync(from, to);
    }
  }
  if (!CHECK) console.log(`${dir}: ${Object.values(COMMON_FILES).join(' · ')}`);
}
if (CHECK) {
  if (diff) console.log(`\n공통 파일 ${diff}개가 원본과 다름 — common/ 을 고쳤다면 node scripts/sync-common.mjs`);
  process.exitCode = diff ? 1 : 0;
} else {
  console.log('복사 완료 — 바뀐 게임 레포마다 커밋 · push 하세요.');
}
