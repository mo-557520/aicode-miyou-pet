const assert=require('node:assert/strict');
require(process.env.MIYOU_TEST_BUNDLE);
(async()=>{
 const modules=global.__plugin;
 global.__failTimerStat=true;
 const api=require(process.env.MIYOU_TEST_BUNDLE).runtimeModules;
 api.behavior.assignSleeping(true);
 await modules.handlers['overlay.message']({payload:{type:'pet.tap'}});
 assert.equal(api.behavior.state.sleeping,false);
 assert.ok(global.__calls.some(call=>call.method==='host.overlay.postMessage'&&call.args.payload.type==='sleep'&&call.args.payload.sleeping===false));
 console.log('PASS runtime click wakes sleeping pet even when timer restore fails');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
