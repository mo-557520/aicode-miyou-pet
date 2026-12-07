import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPlugin } from '../build.mjs';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'miyou-tests-'));
const { build } = process.env.MIYOU_ESBUILD ? await import(pathToFileURL(path.resolve(process.env.MIYOU_ESBUILD))) : await import('esbuild');
let failed = 0;
try {
  await buildPlugin({ root, output: temporary, build, sdk: path.join(root,'tests/fixtures/sdk-stub.mjs') });
  await fs.copyFile(path.join(root,'plugin.json'),path.join(temporary,'plugin.json'));
  const bundle = path.join(temporary,'dist/main.js');
  const tests = ['edge-drag-region.mjs','disabled-overlays.cjs','pet-pose-region.mjs','hidden-anchor.mjs','pet-first-frame.mjs','status-switch.cjs','bubble-overflow.mjs','paimon-lines.mjs','theme-transition.mjs','reset-position.mjs','status-card-runtime.cjs','bubble-panel.mjs','build-status.mjs','interaction-chain.cjs','pet-sleep.mjs','wake-timer-failure.cjs','config-ui.mjs','review-fixes.cjs','render-performance.cjs','pet-gestures.mjs','build-protection.mjs','structure.mjs','timer-recovery.cjs','timer-reload.cjs','package-check.mjs','mode-approval.cjs', ...(await fs.readdir(path.join(root,'tests/regressions'))).filter(name=>name.endsWith('.cjs')).map(name=>'regressions/'+name)];
  for (const test of tests) {
    const result = spawnSync(process.execPath,[path.join(root,'tests',test)],{encoding:'utf8',timeout:60000,env:{...process.env,MIYOU_TEST_BUNDLE:bundle,MIYOU_TEST_ROOT:temporary}});
    console.log(`=== ${test}: ${result.status === 0 ? 'PASS' : 'FAIL'} ===`);
    if(result.stdout) console.log(result.stdout.trim());
    if(result.stderr) console.error(result.stderr.trim());
    if(result.status !== 0) failed++;
  }
  console.log(`RESULT ${tests.length-failed}/${tests.length} passed`);
  if(failed) process.exitCode=1;
} finally { await fs.rm(temporary,{recursive:true,force:true}); }
