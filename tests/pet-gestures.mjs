import assert from 'node:assert/strict';
import { createModule } from '../pages/modules/pet/gestures.mjs';
let now = 1000;
let position = { x: 5, y: 300 };
let hostPositionAvailable = true;
const messages = [];
const moves = [];
const intervals = new Map();
const original = { window: globalThis.window, document: globalThis.document, performance: globalThis.performance, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval, dateNow: Date.now };
globalThis.window = { screen: { width: 400, height: 800 } };
globalThis.document = { documentElement: { clientWidth: 70, clientHeight: 70 } };
Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
globalThis.setInterval = (fn, ms) => { intervals.set(fn, ms); return fn; };
globalThis.clearInterval = fn => intervals.delete(fn);
Date.now = () => now;
const root = { dataset: {} };
const modules = {
  bridge: { state: { root, overlayApi: { self: async () => { if (!hostPositionAvailable) throw new Error('host position unavailable'); return position; }, moveBy: (x, y) => { moves.push({x,y}); position = {x:position.x+x,y:position.y+y}; } } }, post: value => messages.push(value) },
  appearance: { state: { state: { behavior: { lockPos: false, edgeSnap: true, fling: true } } } },
  position: { savePos() {}, moveTo: (x,y) => { position={x,y}; }, syncScale() {}, syncDragRegion() {}, readSavedPos: () => null },
  idle: { syncIdlePose() {}, clearHide() {} }
};
modules.gestures = createModule(modules);
const api = modules.gestures;
api.initializeState();
const drain = async () => { for (let i=0;i<12;i++) await Promise.resolve(); };
try {
  api.endDrag({x:5,y:300});
  await drain();
  assert.equal(root.dataset.edge, 'left');
  assert.equal(position.x, 0);
  assert.equal(messages.at(-1).type, 'pet.pos');
  assert.equal(messages.at(-1).edge, 'left');
  position={x:200,y:300}; now=1200;
  api.state.posSamples=[{x:80,y:300,at:1000},{x:140,y:300,at:1100}];
  api.state.dragPath=120;
  api.endDrag({x:200,y:300});
  await drain();
  assert.ok(api.state.flingTimer !== null);
  let frames=0;
  while(api.state.flingTimer!==null && frames<250){now+=16;api.state.flingTimer();await drain();frames++;}
  assert.ok(moves.length>0, 'fling must move the host overlay');
  assert.equal(api.state.flingTimer,null);
  assert.ok(messages.some(message=>message.type==='pet.fling'));
  hostPositionAvailable=false;position={x:200,y:300};
  api.endDrag({x:328,y:300});await drain();
  assert.equal(root.dataset.edge,'right');
  assert.equal(position.x,330);
  modules.appearance.state.state.body='paimon';
  for (const [far,near,edge] of [
    [{x:8,y:300},{x:4,y:300},'left'],
    [{x:322,y:300},{x:326,y:300},'right'],
    [{x:200,y:8},{x:200,y:4},'top'],
    [{x:200,y:722},{x:200,y:726},'bottom']
  ]) {
    api.settleDrag(far,false);assert.equal(root.dataset.edge,undefined,'Paimon should not snap at 8px');
    api.settleDrag(near,false);assert.equal(root.dataset.edge,edge,'Paimon should snap at 4px');
  }
  modules.appearance.state.state.body='fairy';
  api.settleDrag({x:8,y:300},false);assert.equal(root.dataset.edge,'left','Fairy keeps 13px snap');
  console.log('PASS gestures: release-to-edge, sampled fling with movement and termination, host-position fallback');
} finally {
  Date.now=original.dateNow;
  globalThis.window=original.window;globalThis.document=original.document;
  Object.defineProperty(globalThis,'performance',{configurable:true,value:original.performance});
  globalThis.setInterval=original.setInterval;globalThis.clearInterval=original.clearInterval;
}
