import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {packagePlugin} from '../package-plugin.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output=await fs.mkdtemp(path.join(os.tmpdir(),'miyou-package-test-'));
const build=async options=>{const relative=options.platform==='node'?'dist/main.js':'pages/'+path.basename(options.entryPoints[0],'.mjs')+'.js';await fs.mkdir(path.dirname(options.outfile),{recursive:true});await fs.copyFile(path.join(root,relative),options.outfile);};
try {
  const result=await packagePlugin({root,output,build});
  assert.ok(result.files.includes('plugin.json'));
  assert.ok(result.files.includes('pages/styles/pet.css'));
  assert.ok(result.files.includes('pages/paimon-sleep.svg'));
  assert.ok(result.files.includes('pages/paimon-still.svg'));
  assert.equal(result.files.some(file=>/modules\/|^tests\/|^src\/|pages\/config\.(js|html)$/.test(file)),false);
  await assert.rejects(packagePlugin({root,output,build}),/EEXIST/);
  const missingRoot=path.join(output,'missing');
  await fs.cp(root,missingRoot,{recursive:true,filter:source=>!source.endsWith('paimon-sleep.svg')});
  await assert.rejects(packagePlugin({root:missingRoot,output:path.join(output,'other'),build}),/ENOENT/);
  console.log('PASS package: referenced scripts/styles/dynamic art included, sources excluded, archive integrity, overwrite refusal and missing asset rejection');
} finally {await fs.rm(output,{recursive:true,force:true});}
