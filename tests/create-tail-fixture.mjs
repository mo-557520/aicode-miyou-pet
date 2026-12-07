import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const output = new URL('../pages/test-tail.html', import.meta.url);
await fs.writeFile(output, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="styles/bubble.css"><link rel="stylesheet" href="styles/bubble-layout.css">
<style>body{background:#8897ad}#wrap{width:300px;height:400px}.say{top:70px!important;bottom:auto!important;height:100px}.tail{pointer-events:auto!important}pre{position:absolute;top:450px;white-space:pre-wrap}</style>
<div id="wrap"><div id="bubble"><div class="say on"><span class="say-text">尾巴方向检查</span><i class="tail"></i></div></div></div><pre id="result"></pre>
<script>
window.onload=()=>{
 const say=document.querySelector('.say'),tail=document.querySelector('.tail'),errors=[];let count=0;
 for(const kind of ['', 'state', 'is-timer-alert'])for(const alpha of [.3,.7,1])for(const dir of ['bottom','top','left','right','bottom']){
  say.className='say on '+kind+' tail-'+dir;say.style.setProperty('--glass-alpha',alpha);
  const r=tail.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
  const [dx,dy]=({bottom:[0,1],top:[0,-1],left:[-1,0],right:[1,0]})[dir];
  const hit=(x,y)=>document.elementsFromPoint(x,y).includes(tail);
  if(!hit(cx+dx*4,cy+dy*4)||hit(cx-dx*4,cy-dy*4))errors.push({kind,alpha,dir});count++;
 }
 window.tailResult={count,errors};document.querySelector('#result').textContent=JSON.stringify(window.tailResult,null,2);
};
</script>`);
console.log(fileURLToPath(output));
