import assert from 'node:assert/strict';
import { createModule as createPersistence } from '../pages/modules/config2/persistence.mjs';
import { createModule as createLines } from '../pages/modules/config2/lines.mjs';
import { createModule as createTimer } from '../pages/modules/chat/timer.mjs';
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
let form = { body: 'fairy', sizePct: 35, lineSets: {}, toolLabels: {} };
let gate = deferred(); let fail = false; let persisted; const calls = [];
globalThis.document = { querySelectorAll: () => [] };
const modules = {
  bridge: { state: { api: { invoke: async (name, args) => { calls.push(name); if (name === 'config.set') { if (gate) await gate.promise; if (fail) throw Error('disk'); persisted = structuredClone(args.settings); return { settings: persisted }; } return { settings: { ...persisted, body: args.body } }; } } } },
  form: { state: { currentBody: 'fairy', currentSettings: form, lastSizePct: 35 }, readForm: () => structuredClone(form), fill: value => { form = structuredClone(value); modules.form.state.currentBody = value.body; modules.persistence.assignSavedForm(JSON.stringify(form)); }, assignCurrentBody(value) { this.state.currentBody = value; } },
  feedback: { flash() {}, showSizeNote() {} }, diagnostics: { renderDiag() {}, renderPos() {} },
  lines: { sameLineSets: (a,b) => JSON.stringify(a) === JSON.stringify(b), sameToolLabels: (a,b) => JSON.stringify(a) === JSON.stringify(b), assignCurrentLineProgress() {} }
};
modules.persistence = createPersistence(modules); modules.persistence.initializeState(); modules.persistence.assignSavedForm(JSON.stringify(form));
form.sizePct = 45; const saving = modules.persistence.save(); form.sizePct = 80; assert.equal(modules.persistence.save(), saving); gate.resolve(); await saving; gate = null;
assert.equal(persisted.sizePct, 80); assert.equal(form.sizePct, 80);
form.sizePct = 90; await modules.persistence.switchBody('paimon'); assert.deepEqual(calls.slice(-2), ['config.set','config.body']); assert.equal(form.body, 'paimon');
fail = true; form.sizePct = 100; await modules.persistence.switchBody('fairy'); assert.equal(form.body, 'paimon'); assert.equal(form.sizePct,100);
console.log('PASS persistence module: pending edits, ordered save and switch failure');
let built = 0; const list = { children: [], appendChild(row) { this.children.push(row); }, set textContent(value) { this.children = []; } };
const details = { open: false, querySelector: selector => selector === '.line-list' ? list : null, querySelectorAll: () => list.children.map(row => ({value: row.value})), getAttribute: () => 'tap' };
const linesModules = { bridge: { state: { el: () => null } }, persistence: { state: { formOperation: false } } }; linesModules.lines = createLines(linesModules); linesModules.lines.initializeState();
linesModules.lines.buildLineRow = (parent, value) => { built++; return {value}; }; linesModules.lines.updateLineTitle = () => {};
const pool = Array.from({length:200},(_,i)=>'台词'+i); linesModules.lines.fillLineList(details,pool); assert.equal(built,0); assert.deepEqual(linesModules.lines.lineValues(details),pool); linesModules.lines.renderLineList(details); linesModules.lines.renderLineList(details); assert.equal(built,200); linesModules.lines.fillLineList(details,['恢复默认']); assert.deepEqual(linesModules.lines.lineValues(details),['恢复默认']);
console.log('PASS lines module: lazy rows and folded values');
const intervals = new Set(); const oldSet=globalThis.setInterval; const oldClear=globalThis.clearInterval;
globalThis.setInterval = fn => {intervals.add(fn);return fn;}; globalThis.clearInterval = fn => intervals.delete(fn);
const clock={textContent:''}; globalThis.document={hidden:false}; const timerModules={views:{state:{chatVisible:false,currentView:'main'}},bridge:{state:{el:()=>null,clock}}}; timerModules.timer=createTimer(timerModules); timerModules.timer.initializeState(); timerModules.timer.state.clock=clock;
timerModules.timer.tick(); assert.equal(intervals.size,0); timerModules.timer.state.timerRunning=true;timerModules.timer.state.timerEnd=Date.now()+60000;timerModules.views.state.chatVisible=true;timerModules.views.state.currentView='timer';timerModules.timer.tick();assert.equal(intervals.size,1);timerModules.timer.state.timerPaused=true;timerModules.timer.tick();assert.equal(intervals.size,0);timerModules.timer.state.timerPaused=false;timerModules.timer.tick();assert.equal(intervals.size,1);document.hidden=true;timerModules.timer.syncTick();assert.equal(intervals.size,0);globalThis.setInterval=oldSet;globalThis.clearInterval=oldClear;
console.log('PASS timer module: conditional ticking');
