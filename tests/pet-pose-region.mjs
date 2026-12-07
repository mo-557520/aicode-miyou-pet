import assert from 'node:assert/strict';
import {createModule} from '../pages/modules/pet/boot.mjs';
let observer,regions=0,anchors=0;const listeners={};const art={};
globalThis.MutationObserver=class {constructor(fn){observer=fn;}observe(){}disconnect(){}};
globalThis.window={addEventListener(){}};
const root={addEventListener:(type,fn)=>listeners[type]=fn,removeEventListener(){}};
const modules={bridge:{state:{root,art,overlayApi:null},addRootClassList(){},post(){}},appearance:{state:{state:{}},applySettings(){},scheduleLook(){}},position:{syncLayout(){},syncFromSelf(){},watchScreen(){},assignScreenWatchTimer(){},initPosition(){},syncDragRegion(){regions++},reportBubbleAnchor(){anchors++}},messages:{}};
const oldInterval=globalThis.setInterval,oldTimeout=globalThis.setTimeout;
globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;
try{
 const boot=createModule(modules);boot.mount();
 observer();assert.equal(regions,1);assert.equal(anchors,1);
 listeners.transitionend({target:art,propertyName:'transform'});assert.equal(regions,2);assert.equal(anchors,2);
 listeners.transitionend({target:{},propertyName:'opacity'});assert.equal(regions,2);
 console.log('PASS pose region: posture mutation and art transform completion refresh drag hit area');
}finally{globalThis.setInterval=oldInterval;globalThis.setTimeout=oldTimeout;}
