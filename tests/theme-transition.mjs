import assert from 'node:assert/strict';
import {createModule} from '../pages/modules/config2/theme.mjs';
import {createModule as createBoot} from '../pages/modules/config2/boot.mjs';
const attrs=new Map([['data-theme','dark']]),classes=new Set(),props=new Map(),timers=new Map();let serial=0,refreshes=0,reduced=false,handler,transition;
const root={getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),style:{setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}};
const button={setAttribute(){},getBoundingClientRect:()=>({left:10,top:10,width:40,height:40}),addEventListener:(type,fn)=>handler=fn};
globalThis.window={innerWidth:400,innerHeight:800,localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:reduced}),addEventListener(){},removeEventListener(){}};
globalThis.document={documentElement:root,getElementById:()=>button,hidden:false};
const original={setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};globalThis.setTimeout=(fn,ms)=>{timers.set(++serial,{fn,ms});return serial;};globalThis.clearTimeout=id=>timers.delete(id);
const modules={boot:{refreshProgress:async()=>refreshes++},bridge:{debugLog(){}}};modules.theme=createModule(modules);modules.theme.initializeState();modules.theme.mount();
try {
 let resolve,reject;document.startViewTransition=callback=>{callback();transition={finished:new Promise((yes,no)=>{resolve=yes;reject=no;}),skipTransition(){}};return transition;};
 const first=modules.theme.revealTheme('light');assert.equal(classes.has('theme-switching'),true);assert.equal(modules.theme.state.themeSwitching,true);resolve();await first;assert.equal(modules.theme.state.themeSwitching,false);assert.equal(classes.size,0);assert.equal(timers.size,0);assert.equal(props.size,0);
 const failure=modules.theme.revealTheme('dark');reject(Error('cancel'));await failure;assert.equal(classes.size,0);assert.equal(modules.theme.state.themeSwitching,false);
 const stalled=modules.theme.revealTheme('light');[...timers.values()][0].fn();assert.equal(modules.theme.state.themeSwitching,false);resolve();await stalled;
 reduced=true;await modules.theme.revealTheme('dark');assert.equal(attrs.get('data-theme'),'dark');assert.equal(timers.size,0);
 document.startViewTransition=()=>{throw Error('unsupported')};reduced=false;await modules.theme.revealTheme('light');assert.equal(classes.size,0);assert.equal(props.size,0);
 let queried=0,apply=0,finish;modules.bridge.state={api:{invoke:()=>{queried++;return new Promise(r=>finish=r);}}};modules.lines={assignCurrentLineProgress:()=>apply++};document.querySelectorAll=()=>[];modules.boot=createBoot(modules);
 modules.theme.state.themeSwitching=true;await modules.boot.refreshProgress();assert.equal(queried,0);modules.theme.state.themeSwitching=false;const request=modules.boot.refreshProgress();modules.theme.state.themeSwitching=true;finish({lineProgress:{}});await request;assert.equal(apply,0);modules.theme.state.themeSwitching=false;const after=modules.boot.refreshProgress();finish({lineProgress:{}});await after;assert.equal(apply,1);
 console.log('PASS theme: finish/cancel/error/watchdog/reduced-motion cleanup and transition-aware progress refresh');
}finally{globalThis.setTimeout=original.setTimeout;globalThis.clearTimeout=original.clearTimeout;}
