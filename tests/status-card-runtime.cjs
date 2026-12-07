const assert=require('node:assert/strict');
require(process.env.MIYOU_TEST_BUNDLE);
(async()=>{
 const api=require(process.env.MIYOU_TEST_BUNDLE).runtimeModules;
 const settings=(await global.__plugin.handlers['config.get']()).settings;
 api['run-status'].assignRunStartedAt(Date.now()-12000);
 api['run-status'].noteRunContext({mode:'AUTO',sessionId:'test'});
 api['run-status'].assignRunToolCount(8);
 const text=api['run-status'].runStateLine(settings);
 const card=api['run-status'].state.statusPresentation;
 assert.equal(card.sourceText,text);assert.equal(card.mode,'Auto（自动模式）');assert.equal(card.tools,'调用工具 8 次');assert.match(card.elapsed,/总用时/);assert.ok(card.current.length>0);
 await global.__plugin.handlers['overlay.message']({payload:{type:'pet.pos',pos:{x:100,y:300,width:71,height:69},edge:null}});
 await global.__plugin.handlers['overlay.message']({payload:{type:'bubble.ready'}});
 await api.bubble.pushStatus(text,0);
 const last=global.__bubbles.filter(message=>message.type==='bubble.show').at(-1);
 assert.equal(last.statusPresentation.tools,'调用工具 8 次');
 console.log('PASS structured status payload: mode, elapsed, tool count and action reach bubble together');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
