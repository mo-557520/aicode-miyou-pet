const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
(async()=>{
  const {createTimerStore,TIMER_PATH}=await import(pathToFileURL(path.join(root,'src/timer-store.mjs')));
  let disk=null, now=100000,fail=false,serial=0;
  const timers=new Map(),events=[];
  const settings={behavior:{timerBubble:false,statusBubble:false}};
  const hostCall=async(method,args)=>{
    if(method==='host.fs.stat') return {exists:disk!==null};
    if(method==='host.fs.read'){if(disk===null)throw Object.assign(Error('ENOENT'),{code:'ENOENT'});return {content:disk};}
    if(fail)throw Error('disk full');disk=args.content;return {ok:true};
  };
  const make=()=>{
    const modules={
      diagnostics:{logStatus:(kind)=>events.push(kind)},
      behavior:{state:{sleeping:false},scheduleSleep:async()=>{},setSleeping:async()=>{}},
      bubble:{state:{statusShownText:''},hideBubble:async()=>{},showStatusBubble:async()=>{},showSayLine:async()=>true},
      appearance:{applyPetPalette:async()=>{},postBubbleTheme:async()=>{}},
      chat:{pushToolState:async(text)=>events.push(text),postToolState:async()=>{}},
      'line-pool':{pickFor:()=> '到点'},
      'run-status':{state:{voice:()=>({countdown:'倒计时 {time}',countdownPaused:'暂停 {time}',timerDone:'计时到点',timerCancelled:'取消',timerStarted:'开始 {label}'})}}
    };
    const context={createTimerStore,hostCall,read:async()=>settings,overlay:{post:async()=>true},Date:{now:()=>now},setTimeout:(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),setInterval:()=>++serial,clearInterval:()=>{},Promise,Math,Number,String,Error};
    const code=fs.readFileSync(path.join(root,'src/runtime/timer.mjs'),'utf8').replace(/^import[\s\S]*?;\n/gm,'').replace('export function createModule','function createModule');
    vm.runInNewContext(code+'\nglobalThis.factory=createModule;',context);
    const api=context.factory(modules);modules.timer=api;api.initializeState();return api;
  };
  let api=make();await api.startToolTimer(60);assert.equal(JSON.parse(disk).endsAt,160000);
  now+=10000;api=make();await Promise.all([api.restoreTimer(),api.restoreTimer()]);assert.equal(api.state.toolTimerEndsAt,160000);
  await api.pauseToolTimer();assert.equal(JSON.parse(disk).phase,'paused');assert.equal(api.state.toolTimerRemainingMs,50000);
  now+=20000;api=make();await api.restoreTimer();assert.equal(api.state.toolTimerPaused,true);assert.equal(api.state.toolTimerRemainingMs,50000);
  await api.resumeToolTimer();assert.equal(api.state.toolTimerEndsAt,180000);
  const staleDeadline=api.state.toolTimerEndsAt;
  await Promise.all([api.extendTimer(60),api.extendTimer(60)]);assert.equal(JSON.parse(disk).endsAt,300000);
  await api.onToolTimerDone(staleDeadline);assert.equal(api.state.alertPending,false);assert.equal(api.state.toolTimerEndsAt,300000);
  now=310000;api=make();await api.restoreTimer();assert.equal(api.state.alertPending,true);assert.equal(JSON.parse(disk).phase,'alert');assert.ok(events.includes('计时到点'));
  const before=events.filter(x=>x==='计时到点').length;await api.restoreTimer();assert.equal(events.filter(x=>x==='计时到点').length,before);
  await api.clearTimerAlert();assert.equal(JSON.parse(disk).phase,'idle');api=make();await api.restoreTimer();assert.equal(api.state.alertPending,false);
  await api.startToolTimer(10);await api.cancelTimer();api=make();await api.restoreTimer();assert.equal(api.state.toolTimerEndsAt,0);
  disk='{bad JSON';api=make();await api.restoreTimer();assert.equal(api.state.toolTimerEndsAt,0);
  await api.startToolTimer(1);now+=2000;await api.pauseToolTimer();assert.equal(api.state.alertPending,true);assert.equal(JSON.parse(disk).phase,'alert');
  await api.cancelTimer(false);assert.equal(JSON.parse(disk).phase,'idle');
  fail=true;await assert.rejects(api.startToolTimer(10),/disk full/);assert.ok(events.includes('timer.persistFailed'));fail=false;
  const store=createTimerStore(hostCall);await store.save({rev:1,phase:'idle'});assert.equal((await store.load()).phase,'idle');
  console.log('PASS timer recovery: running, paused, resume, queued extensions, overdue alert, confirmation, cancel, corruption and write failure');
})().catch(error=>{console.error(error);process.exitCode=1;});
