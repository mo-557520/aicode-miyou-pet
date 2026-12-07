import assert from 'node:assert/strict';
import {createModule as createMessages} from '../pages/modules/pet/messages.mjs';
import {createModule as createPosition} from '../pages/modules/pet/position.mjs';
import {createModule as createIdle} from '../pages/modules/pet/idle.mjs';
const classes=new Set();const data=new Map();const posted=[];const scheduled=new Map();let sequence=0,locked=false,stopped=0,scaled=0,regions=0,moved;
const original={window:globalThis.window,document:globalThis.document,storage:globalThis.localStorage,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
globalThis.window={screen:{width:400,height:800}};
globalThis.document={documentElement:{clientWidth:70,clientHeight:70}};
globalThis.localStorage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
globalThis.setTimeout=(fn,ms)=>{scheduled.set(++sequence,{fn,ms});return sequence;};globalThis.clearTimeout=id=>scheduled.delete(id);
const root={dataset:{},classList:{contains:n=>classes.has(n),add:n=>classes.add(n),remove:n=>classes.delete(n)}};
const modules={bridge:{state:{root},post:message=>posted.push(message),addRootClassList:n=>classes.add(n)},appearance:{state:{state:{behavior:{edgeHide:true}}}},gestures:{stopFling:()=>stopped++,stopDragPoll:()=>stopped++,stopLockPin:()=>stopped++,positionLocked:()=>locked,assignLockAnchor:value=>{modules.gestures.anchor=value;},captureLockAnchor:()=>{modules.gestures.anchor=moved;}}};
modules.idle=createIdle(modules);modules.idle.initializeState();modules.position=createPosition(modules);modules.position.initializeState();modules.position.moveTo=(x,y)=>{moved={x,y};};modules.position.syncScale=()=>scaled++;modules.position.syncDragRegion=()=>regions++;modules.messages=createMessages(modules);modules.messages.initializeState();
try {
 for(const body of ['fairy','paimon'])for(const edge of ['left','right','top','bottom'])for(const lock of [false,true]){
  locked=lock;root.dataset.body=body;root.dataset.edge=edge;classes.add('is-hiding');data.set(modules.position.state.POS_KEY,JSON.stringify({x:0,y:100}));modules.idle.scheduleHide();classes.add('is-hiding');
  const hideTimer=modules.idle.state.hideTimer;const before=stopped;
  modules.messages.handleMessage({type:'resetpos'});
  assert.equal(root.dataset.edge,undefined);assert.equal(classes.has('is-hiding'),false);assert.equal(modules.idle.state.hideTimer,null);assert.equal(scheduled.has(hideTimer),false);assert.equal(stopped,before+3);
  assert.deepEqual(moved,{x:314,y:610});assert.equal(posted.at(-1).edge,null);assert.deepEqual(JSON.parse(data.get(modules.position.state.POS_KEY)),moved);
  if(lock){const capture=[...scheduled.values()].find(task=>task.ms===350);capture.fn();assert.deepEqual(modules.gestures.anchor,moved);scheduled.clear();}
 }
 assert.ok(scaled>=16);assert.ok(regions>=16);
 console.log('PASS reset position: both bodies, four edges, locked/unlocked, hide timer cancelled, default coordinate/edge report and lock anchor refreshed');
}finally{globalThis.window=original.window;globalThis.document=original.document;globalThis.localStorage=original.storage;globalThis.setTimeout=original.setTimeout;globalThis.clearTimeout=original.clearTimeout;}
