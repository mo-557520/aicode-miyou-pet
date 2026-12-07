const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, [path.join(__dirname,'modular-behavior.mjs')], { stdio: 'inherit' });
process.exitCode = result.status === 0 ? 0 : 1;
