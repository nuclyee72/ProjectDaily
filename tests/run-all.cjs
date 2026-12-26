// 테스트 전부 차례로 — 하나라도 실패하면 종료 코드 1
const { spawnSync } = require('child_process');
const path = require('path');

// 공통 파일 검사는 scripts/sync-common.mjs --check, 농장 규칙 테스트는 서브모듈(DailyFarmingGame)에 있다
const TESTS = [
  ['../scripts/sync-common.mjs', '--check'], '../DailyFarmingGame/tests/engine.test.cjs',
  'farm.test.cjs', 'hub.test.cjs', 'stats.test.cjs', 'layout.test.cjs',
].map((t) => (Array.isArray(t) ? t : [t]));
let failed = 0;
for (const [t, ...args] of TESTS) {
  console.log(`\n━━━ ${[t, ...args].join(' ')} ━━━`);
  const r = spawnSync(process.execPath, [path.join(__dirname, t), ...args], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed}개 테스트 파일 실패` : '\n전체 통과');
process.exitCode = failed ? 1 : 0;
