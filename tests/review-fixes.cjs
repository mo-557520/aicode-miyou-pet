const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const copy = (value) => JSON.parse(JSON.stringify(value));
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const turn = () => new Promise((resolve) => setImmediate(resolve));

async function settingsCheck() {
  const { linesFor, LINES } = await import(pathToFileURL(path.join(root, 'src/lines.mjs')));
  const { DEFAULT_TOOL_LABELS } = await import(pathToFileURL(path.join(root, 'src/toolLabels.mjs')));
  const { LEGACY_TAP } = await import(pathToFileURL(path.join(root, 'src/legacyLines.mjs')));
  let disk = null;
  let fail = false;
  let gate = null;
  let active = 0;
  let maxActive = 0;
  const context = vm.createContext({ linesFor, LINES, DEFAULT_TOOL_LABELS, LEGACY_TAP, hostCall: async (method, args) => {
    if (method === 'host.fs.read') return { content: JSON.stringify(disk) };
    active += 1;
    maxActive = Math.max(maxActive, active);
    try {
      if (gate) await gate.promise;
      if (fail) throw new Error('disk full');
      disk = JSON.parse(args.content);
    } finally { active -= 1; }
  } });
  vm.runInContext(source('src/settings.mjs').replace(/^import .*;\n/gm, '').replace(/\bexport /g, '') + '\nglobalThis.api = { read, write, patch, setBody, resetAll };', context);
  const api = context.api;
  const initial = copy(await api.read());
  fail = true;
  await assert.rejects(api.patch({ palette: 'sakura' }), /disk full/);
  assert.deepEqual(copy(await api.read()), initial);
  fail = false;
  gate = deferred();
  const first = api.patch({ palette: 'sakura' });
  const second = api.patch({ sizePct: 80 });
  await turn();
  assert.equal((await api.read()).palette, initial.palette);
  gate.resolve();
  await Promise.all([first, second]);
  gate = null;
  assert.equal(maxActive, 1);
  assert.equal((await api.read()).palette, 'sakura');
  assert.equal((await api.read()).sizePct, 80);
  await Promise.all([api.setBody('paimon'), api.patch({ sizePct: 65 })]);
  assert.equal(disk.profiles.fairy.sizePct, 80);
  assert.equal(disk.profiles.paimon.sizePct, 65);
  console.log('PASS settings: failed write, committed cache, serialized patches and body switch');
}

async function overlayCheck() {
  const events = [];
  let serial = 0;
  const context = vm.createContext({
    hostCall: async (method, args) => {
      events.push({ method, args });
      if (method === 'host.overlay.create') return { overlayId: 'pet-' + ++serial, x: 0, y: 0 };
      return {};
    },
    read: async () => ({enabled:true}),
    CHAT_SIZE: { width: 300, height: 300 }, dimsFor: (pct) => ({ width: pct, height: pct }), bubbleDims: () => ({}),
    setTimeout: (fn) => setTimeout(fn, 0), clearTimeout, Promise, JSON
  });
  vm.runInContext(source('src/overlay.mjs').replace(/^import .*;\n/gm, '').replace(/\bexport /g, '') + '\nglobalThis.api = { recreate };', context);
  const a = context.api.recreate({ enabled:true, sizePct: 35 });
  const b = context.api.recreate({ enabled:true, sizePct: 35 });
  assert.equal(a, b);
  await Promise.all([a, b]);
  assert.equal(serial, 1);
  const c = context.api.recreate({ enabled:true, sizePct: 50 });
  const d = context.api.recreate({ enabled:true, sizePct: 80 });
  await Promise.all([c, d]);
  assert.equal(serial, 3);
  assert.deepEqual(events.filter((event) => event.method === 'host.overlay.create').map((event) => event.args.width), [35, 50, 80]);
  console.log('PASS overlay: duplicate coalescing and ordered different-size rebuilds');
}

async function logCheck() {
  const timers=new Set(); const writes=[]; let gate=deferred(); let fail=false; let active=0; let max=0;
  const context={Promise,Date,JSON,setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),hostCall:async(method,args)=>{active++;max=Math.max(max,active);try{if(gate)await gate.promise;if(fail)throw Error('disk');writes.push(JSON.parse(args.content));}finally{active--;}}};
  const file=source('src/runtime/diagnostics.mjs').replace(/^import[\s\S]*?;\n/gm,'').replace('export function createModule','function createModule');
  vm.runInNewContext(file+'\nglobalThis.factory=createModule;',context);
  const modules={}; modules.diagnostics=context.factory(modules); const api=modules.diagnostics;api.initializeState();
  for(let i=0;i<100;i++)api.logStatus('event',{index:i});assert.equal(timers.size,1);const flush=api.flushStatusLog();api.logStatus('during-write',{});assert.equal(api.flushStatusLog(),flush);gate.resolve();await flush;gate=null;assert.equal(writes.length,2);assert.equal(max,1);fail=true;api.logStatus('retry',{});await api.flushStatusLog();fail=false;await api.flushStatusLog();assert.equal(writes.at(-1).at(-1).kind,'retry');for(let i=0;i<350;i++)api.logStatus('bounded',{index:i});await api.flushStatusLog();assert.equal(writes.at(-1).length,300);assert.equal(timers.size,0);console.log('PASS diagnostics module: batching, serialization, failure recovery and bounded history');
}
(async()=>{await settingsCheck();await overlayCheck();await logCheck();})().catch(error=>{console.error(error);process.exitCode=1;});
