import assert from 'node:assert/strict';
import {createModule} from '../pages/modules/pet/position.mjs';
globalThis.document={documentElement:{clientWidth:102,clientHeight:98}};
const root={dataset:{},classList:{contains:()=>hiding}};
let hiding=false,region;
const modules={bridge:{state:{root,art:{getBoundingClientRect:()=>({left:30,top:20,right:60,bottom:65})},overlayApi:{setDragRegion:r=>region=r}}}};
const p=createModule(modules);
for(const body of ['fairy','paimon'])for(const edge of ['left','right','top','bottom'])for(const hide of [false,true]){
 root.dataset={body,edge};hiding=hide;p.syncDragRegion();
 assert.deepEqual(region,{left:0,top:0,width:102,height:98});
}
root.dataset={body:'paimon'};hiding=true;p.syncDragRegion();assert.equal(region.width,102);
hiding=false;p.syncDragRegion();assert.deepEqual(region,{left:30,top:20,width:30,height:45});
console.log('PASS edge drag region: both bodies/four edges/hidden poses keep stable window hit area; free position restores artwork bounds');
