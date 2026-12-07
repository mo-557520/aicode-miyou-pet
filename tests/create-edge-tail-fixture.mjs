import fs from 'node:fs/promises';
const output = new URL('../pages/test-edge-tail.html', import.meta.url);
await fs.writeFile(output, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="styles/bubble.css?edge=2"><link rel="stylesheet" href="styles/bubble-layout.css?edge=2">
<style>body{background:#8897ad}#wrap{width:156px;height:400px}.tail{pointer-events:auto!important}</style>
<div id="wrap"><div id="bubble"><div class="say on"><span class="say-warn"></span><span class="say-text"></span><i class="tail"></i></div></div></div>
<script type="module">
import {createModule as bridge} from './modules/bubble/bridge.mjs';
import {createModule as text} from './modules/bubble/text.mjs';
import {createModule as layout} from './modules/bubble/window.mjs';
const modules={};modules.bridge=bridge(modules);modules.text=text(modules);modules.window=layout(modules);
Object.values(modules).forEach(m=>m.initializeState());
modules.window.waitForWindowSize=()=>Promise.resolve();modules.window.settleWindow=()=>Promise.resolve();
const sleep=()=>new Promise(r=>setTimeout(r,20));
window.runMatrix=async()=>{
 const say=document.querySelector('.say'),tip=document.querySelector('.tail');let count=0;const errors=[];
 for(const initial of ['bottom','top','left','right'])for(const dir of ['left','right','top','bottom'])for(const mode of ['state','say']){
  say.className='say on tail-'+initial;
  modules.window.show({text:'贴边测试',mode,tail:dir,fontPx:11.5,sizePct:100,holdMs:0,pos:{x:0,y:0}});
  await sleep();
  if(getComputedStyle(say).overflowY!=='visible')errors.push({initial,dir,mode,problem:'尾巴触发滚动裁切'});
  count++;
 }
 modules.window.show({text:'很长的正文'.repeat(300),mode:'state',tail:'left',fontPx:16,sizePct:100,holdMs:0,pos:{x:0,y:0}});
 await sleep();const longTextScrollable=getComputedStyle(say).overflowY==='auto';
 window.edgeTailResult={count,errors,longTextScrollable};return window.edgeTailResult;
};
window.edgeTailResult=await window.runMatrix();
</script>`);
console.log(output.pathname);
