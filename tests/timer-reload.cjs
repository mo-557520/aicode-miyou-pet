const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(process.env.MIYOU_TEST_BUNDLE,'utf8');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function instance(record){
  const timers=new Set(), intervals=new Set();
  const context={module:{exports:{}},exports:{},console,require,process,
    setTimeout:(fn,ms)=>{const id=setTimeout(fn,ms);timers.add(id);return id;},clearTimeout:id=>{clearTimeout(id);timers.delete(id);},
    setInterval:(fn,ms)=>{const id=setInterval(fn,ms);intervals.add(id);return id;},clearInterval:id=>{clearInterval(id);intervals.delete(id);}};
  vm.runInNewContext(code,context);
  context.__fs['data://timer-state.json']=JSON.stringify(record);
  await context.__plugin.handlers['config.get']();
  await sleep(40);
  return {context,api:context.module.exports.runtimeModules.timer,stop:()=>{for(const id of timers)clearTimeout(id);for(const id of intervals)clearInterval(id);}};
}
(async()=>{
  let test=await instance({rev:1,phase:'running',endsAt:Date.now()+60000});
  try{assert.ok(test.api.state.toolTimerEndsAt>Date.now());await test.context.__plugin.handlers['hooks.disabled']();assert.equal(JSON.parse(test.context.__fs['data://timer-state.json']).phase,'idle');}finally{test.stop();}
  test=await instance({rev:1,phase:'paused',remainingMs:45000});
  try{assert.equal(test.api.state.toolTimerPaused,true);assert.equal(test.api.state.toolTimerRemainingMs,45000);await test.context.__plugin.handlers['overlay.message']({payload:{type:'tool.timerControl',action:'resume'}});assert.equal(test.api.state.toolTimerPaused,false);}finally{test.stop();}
  test=await instance({rev:1,phase:'running',endsAt:Date.now()-1000});
  try{assert.equal(test.api.state.alertPending,true);assert.equal(test.api.state.timerAlertActive,true);assert.equal(JSON.parse(test.context.__fs['data://timer-state.json']).phase,'alert');await test.context.__plugin.handlers['hooks.disabled']();assert.equal(JSON.parse(test.context.__fs['data://timer-state.json']).phase,'idle');assert.equal(test.context.module.exports.runtimeModules.behavior.state.sleepTimer,null);}finally{test.stop();}
  console.log('PASS isolated runtime restart: lazy initialization restores running/paused/overdue state, stop clears persistence and resume uses handler');
})().catch(error=>{console.error(error);process.exitCode=1;});
