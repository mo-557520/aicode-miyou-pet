import assert from 'node:assert/strict';
import {createModule as createIdle} from '../pages/modules/pet/idle.mjs';
import {createModule as createAppearance} from '../pages/modules/pet/appearance.mjs';
import {createModule as createMessages} from '../pages/modules/pet/messages.mjs';
import {createTimerStore} from '../src/timer-store.mjs';
const classes=new Set(), timers=new Map();let serial=0, taps=0,regions=0;
const old={setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
globalThis.setTimeout=(fn,ms)=>{timers.set(++serial,{fn,ms});return serial;};globalThis.clearTimeout=id=>timers.delete(id);
const root={dataset:{},classList:{contains:name=>classes.has(name),add:name=>classes.add(name),remove:name=>classes.delete(name),toggle:(name,on)=>on?classes.add(name):classes.delete(name)}};
const modules={bridge:{state:{root,clickCount:0},post:()=>{},assignClickCount:()=>{},addRootClassList:name=>classes.add(name)},position:{syncDragRegion:()=>regions++,reportSelfThen:fn=>fn(null),onTap:()=>taps++},appearance:null,idle:null};
modules.idle=createIdle(modules);modules.appearance=createAppearance(modules);modules.messages=createMessages(modules);modules.idle.initializeState();modules.appearance.initializeState();modules.messages.initializeState();modules.appearance.applyPaimonArt=()=>{};
try {
 modules.messages.handleMessage({type:'sleep',sleeping:true});const id=modules.idle.state.lowPowerTimer;assert.ok(id);assert.equal(timers.get(id).ms,30000);
 modules.messages.handleMessage({type:'state',busy:false,sleeping:true});assert.equal(modules.idle.state.lowPowerTimer,id,'repeated status must not restart low power deadline');
 timers.get(id).fn();assert.ok(classes.has('is-low-power'));
 modules.messages.handleMessage({type:'state',busy:true,sleeping:true});assert.equal(classes.has('is-low-power'),false);
 modules.messages.handleMessage({type:'state',busy:false,sleeping:true});assert.ok(modules.idle.state.lowPowerTimer);timers.get(modules.idle.state.lowPowerTimer).fn();assert.ok(classes.has('is-low-power'));
 modules.messages.handleMessage({type:'click'});assert.equal(taps,1);modules.messages.handleMessage({type:'state',busy:false,sleeping:false});assert.equal(classes.has('is-sleeping'),false);assert.equal(classes.has('is-low-power'),false);assert.ok(regions>0);
 modules.messages.handleMessage({type:'sleep',sleeping:true});modules.messages.handleMessage({type:'state',busy:false,sleeping:false});assert.equal(classes.has('is-sleeping'),false,'runtime state must correct stale sleeping visuals');
 let reads=0;const store=createTimerStore(async method=>{if(method==='host.fs.stat')return {exists:false};reads++;throw Error('HOST_ERROR');});assert.equal(await store.load(),null);assert.equal(reads,0);
 const denied=createTimerStore(async()=>{throw Object.assign(Error('HOST_ERROR'),{code:'HOST_ERROR'});});await assert.rejects(denied.load(),/HOST_ERROR/);
 console.log('PASS sleep page: low power deadline, working interruption/rearm, click dispatch, stale-state correction and missing timer record');
}finally{globalThis.setTimeout=old.setTimeout;globalThis.clearTimeout=old.clearTimeout;}
