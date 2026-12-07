import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin, validateRuntimeSize, RUNTIME_LIMIT, RUNTIME_WARNING } from '../build.mjs';
import { checkStateOwnership } from './ownership.mjs';
const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'miyou-build-test-'));
const files = ['pages/config2.js','pages/pet.js','pages/chat.js','pages/bubble.js','dist/main.js'];
const reset = async () => { for (const file of files) { await fs.mkdir(path.dirname(path.join(directory,file)),{recursive:true}); await fs.writeFile(path.join(directory,file),'old:'+file); } };
const unchanged = async () => { for (const file of files) assert.equal(await fs.readFile(path.join(directory,file),'utf8'),'old:'+file); };
try {
  for (const folder of ['src','pages/modules','pages/styles']) await fs.mkdir(path.join(directory,folder),{recursive:true});
  await fs.writeFile(path.join(directory,'plugin.json'),'{}');
  let warnings=0;
  validateRuntimeSize(RUNTIME_WARNING,()=>warnings++);assert.equal(warnings,1);
  validateRuntimeSize(RUNTIME_LIMIT,()=>{});assert.throws(()=>validateRuntimeSize(RUNTIME_LIMIT+1),/exceeds/);
  await reset();let calls=0;
  await assert.rejects(buildPlugin({root:directory,output:directory,build:async options=>{if(++calls===3)throw Error('compile failed');await fs.mkdir(path.dirname(options.outfile),{recursive:true});await fs.writeFile(options.outfile,'new');}}),/compile failed/);
  await unchanged();
  await assert.rejects(buildPlugin({root:directory,output:directory,build:async options=>{await fs.mkdir(path.dirname(options.outfile),{recursive:true});await fs.writeFile(options.outfile,options.platform==='node'?Buffer.alloc(RUNTIME_LIMIT+1):'new');}}),/exceeds/);
  await unchanged();
  await buildPlugin({root:directory,output:directory,build:async options=>{await fs.mkdir(path.dirname(options.outfile),{recursive:true});await fs.writeFile(options.outfile,'new');}});
  for(const file of files)assert.equal(await fs.readFile(path.join(directory,file),'utf8'),'new');
  for(const text of ["modules['timer'].state.options.enabled = true", "modules['timer'].state.items.push(1)", "delete modules['timer'].state.options.enabled", "const list = modules['timer'].state.items; list.splice(0,1)", "Object.assign(modules['timer'].state.options, {enabled:true})"]){assert.throws(()=>checkStateOwnership(text,'fixture'), undefined, text);}
  checkStateOwnership("const count = modules['timer'].state.count; count = 3;",'primitive');
  console.log('PASS build protections: warning, limit, compilation failure and oversized bundle preserve outputs; successful publish');
  console.log('PASS ownership negative fixtures: nested writes, collection mutation, delete, alias and Object.assign');
} finally { await fs.rm(directory,{recursive:true,force:true}); }
