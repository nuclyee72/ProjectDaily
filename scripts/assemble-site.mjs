#!/usr/bin/env node
/**
 * assemble-site.mjs — 허브 + 게임들(서브모듈)을 GitHub Pages에 올릴 한 사이트로 조립한다.
 * 허브는 사이트 루트, 게임은 각자 폴더 (/ProjectDaily/DailySudoku/ 등). 게임 목록 · 게임마다 복사할 파일은 games.json.
 * 배포 워크플로(.github/workflows/pages.yml)와 로컬 테스트(tests/)가 같이 쓴다.
 *
 * 사용: node scripts/assemble-site.mjs <출력 폴더>   (기본: _site)
 */
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] ?? '_site');

const HUB_FILES = [
  'index.html', 'main.js', 'main.css', 'games.json', 'common', 'home.js', 'home.css',
  'about.html', 'privacy.html', 'page.css', '.nojekyll', 'icon.svg', 'manifest.webmanifest',
];
// 게임마다 사이트에 필요한 것만 (scripts · docs · node_modules 등은 제외) — games.json의 files
const games = JSON.parse(readFileSync(path.join(ROOT, 'games.json'), 'utf8'));
const DIRS = [
  ...games.map(({ dir, files }) => [dir, files]),
  ['DailyFarmingGame', ['farm.css', 'src']], // 혼자 도는 페이지 없음 — 허브 index.html이 불러 농장 카드로 만든다
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const f of HUB_FILES) cpSync(path.join(ROOT, f), path.join(OUT, f), { recursive: true });
for (const [dir, files] of DIRS) {
  for (const f of files) cpSync(path.join(ROOT, dir, f), path.join(OUT, dir, f), { recursive: true });
}
console.log(`사이트 조립 완료 → ${OUT}`);
