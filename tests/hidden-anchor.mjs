import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const runtime=require(process.env.MIYOU_TEST_BUNDLE).runtimeModules;
import {createModule as bubble} from '../pages/modules/bubble/window.mjs';
import {createModule as petPosition} from '../pages/modules/pet/position.mjs';
const base={x:100,y:200,width:100,height:100};
for(const edge of ['left','right','top','bottom']){
 const p=runtime.position;runtime.bubble.assignPetPos(base);runtime.bubble.assignPetEdge(edge);
 const r={x:edge==='right'?.6:0,y:edge==='bottom'?.6:0,width:['left','right'].includes(edge)?.4:1,height:['top','bottom'].includes(edge)?.4:1};
 p.updateVisualRect(r,edge);assert.deepEqual(p.petVisualRect(),{x:base.x+r.x*100,y:base.y+r.y*100,width:r.width*100,height:r.height*100});
 p.updateVisualRect(null,edge);assert.ok(p.petVisualRect().width>0);
}
globalThis.document={documentElement:{clientWidth:100,clientHeight:100}};
for(const body of ['fairy','paimon'])for(const edge of ['left','right','top','bottom']){
 const boxes={left:{left:-50,top:10,right:40,bottom:90},right:{left:60,top:10,right:150,bottom:90},top:{left:10,top:-50,right:90,bottom:40},bottom:{left:10,top:60,right:90,bottom:150}};
 let payload;const m={bridge:{state:{root:{dataset:{edge,body},classList:{contains:()=>true},querySelector:()=>({getBoundingClientRect:()=>boxes[edge]})}},post:p=>payload=p}};
 const p=petPosition(m);p.reportBubbleAnchor();assert.equal(payload.type,'pet.visual');assert.equal(payload.rect.width,['left','right'].includes(edge)?.4:.8);assert.equal(payload.rect.height,['top','bottom'].includes(edge)?.4:.8);
}
globalThis.window={screen:{width:400,height:800}};
const moves=[];const say={classList:{contains:()=>true,toggle(){}},style:{setProperty(){}}};
const b=bubble({bridge:{state:{say}}});b.initializeState();b.state.lastLayout={w:100,h:60,x:0,y:0};b.settleWindow=(x,y)=>moves.push({x,y});
const anchor={x:10,y:20,width:30,height:40};
for(const tail of ['left','right','top','bottom'])b.updateAnchor({anchor,tail,pos:{x:50,y:30}});
assert.deepEqual(moves,[{x:50,y:10},{x:50,y:10},{x:50,y:60},{x:50,y:0}]);
runtime.bubble.assignPetPos(base);runtime.bubble.assignPetEdge('left');runtime.bubble.assignBubbleVisible(true);
await globalThis.__plugin.handlers['overlay.message']({payload:{type:'pet.visual',edge:'left',rect:{x:0,y:0,width:.3,height:1}}});
assert.equal(runtime.position.petVisualRect().width,30);
assert.ok(globalThis.__bubbles.some(message=>message.type==='bubble.anchor'));
for(const edge of ['left','right','top','bottom']) {
 let restoring=true,payload;
 const root={dataset:{body:'paimon',edge},classList:{contains:()=>false},querySelector:()=>({getBoundingClientRect:()=>({left:0,top:0,right:30,bottom:40})})};
 const p=petPosition({bridge:{state:{root,art:{getAnimations:()=>restoring?[{transitionProperty:'transform',playState:'running'}]:[]}},post:value=>payload=value}});
 p.reportBubbleAnchor();assert.equal(payload.rect,null,'return animation must not reuse half-hidden bounds');
 restoring=false;p.reportBubbleAnchor();assert.equal(payload.rect.width,.3);
 runtime.position.updateVisualRect({x:0,y:0,width:.2,height:.2},edge);
 runtime.behavior.assignSleeping(true);
 await runtime.behavior.setSleeping(false,true);
 assert.equal(runtime.position.state.visualRect,null,'wake must invalidate cached hidden anchor before greeting');
}
console.log('PASS hidden anchor: both bodies/four edges clipped to viewport, wake invalidation and return-transition anchor protection');
process.exit(0);
