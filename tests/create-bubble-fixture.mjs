import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output = path.join(root, 'pages/test-bubble-ui.html');
await fs.writeFile(output, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>气泡样式模拟检查</title>
<style>body{margin:24px;background:#e9edf4;font:14px system-ui;color:#26324f}iframe{border:0;width:240px;height:500px;background:linear-gradient(135deg,#fff,#c5d6ef)}pre{white-space:pre-wrap}button{padding:10px}</style>
<h1>气泡样式模拟检查</h1><p>仅使用页面渲染模块，不调用真实宿主。</p><button id="run">运行矩阵</button><pre id="result">准备中</pre><iframe id="frame"></iframe>
<script type="module">
const frame=document.querySelector('iframe');
frame.srcdoc=\`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="./styles/bubble.css"><link rel="stylesheet" href="./styles/bubble-layout.css"><style>#wrap{width:100%;height:100%}.say{top:18px!important;bottom:auto!important}</style><div id="wrap"><div id="bubble"><div class="say on"><span class="say-warn"></span><span class="say-text"></span><i class="tail"></i></div></div></div><script type="module">
import {createModule} from './modules/bubble/text.mjs';
const host=document.querySelector('.say-text');const modules={bridge:{state:{sayText:host}}};const text=createModule(modules);text.initializeState();text.assignApprovalLine('等待确认');
window.render=(kind,tail,font)=>{const say=document.querySelector('.say');say.className='say on tail-'+tail+(kind==='status'||kind==='approval'?' state':'')+(kind==='timer'?' is-timer-alert':'');say.style.setProperty('--say-font',font+'px');say.style.setProperty('--glass-alpha','.8');text.assignStateStyle(kind==='status'?{color:'purple',bold:true}:null);if(kind==='status'||kind==='approval'){text.renderStatusCard({mode:kind==='approval'?'Plan（计划模式）':'Build（构建模式）',elapsed:'总用时 123.4 秒',tools:'调用工具 18 次',current:kind==='approval'?'等待确认':'正在检查自定义配置与很长的文件名abcdefghijk'.repeat(2),history:['已完成读取设置','正在核对布局与颜色']});}else{text.renderSayText(kind==='timer'?'计时到点了，点击桌宠确认':'今天也一起加油吧！\\\\n连续文本abcdefghijk'.repeat(4));}};window.ready=true;
<\\/script>\`;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(){while(!frame.contentWindow.ready)await delay(30);let count=0;const errors=[];for(const width of [156,240])for(const font of [11.5,16])for(const tail of ['top','bottom','left','right'])for(const kind of ['normal','status','approval','timer']){frame.style.width=width+'px';frame.contentWindow.render(kind,tail,font);await delay(20);const doc=frame.contentDocument,say=doc.querySelector('.say'),cs=frame.contentWindow.getComputedStyle(say),tip=frame.contentWindow.getComputedStyle(doc.querySelector('.tail'));if(doc.querySelector('.say-text').getBoundingClientRect().right>say.getBoundingClientRect().right-10)errors.push([width,font,tail,kind,'横向溢出']);if(cs.borderBottomColor!==tip.borderBottomColor&&['bottom','left'].includes(tail))errors.push([width,font,tail,kind,'描边不一致']);if(cs.backgroundColor!==tip.backgroundColor)errors.push([width,font,tail,kind,'底色不一致']);if(!doc.querySelector('.say-text').textContent)errors.push([width,font,tail,kind,'文字为空']);if(kind==='status'){if(doc.querySelector('.status-current').style.color!=='rgb(122, 75, 214)')errors.push(['自定义颜色']);if(frame.contentWindow.getComputedStyle(doc.querySelector('.say-mode')).color!=='rgb(46, 158, 91)')errors.push(['模式颜色']);}count++;}frame.style.width='240px';frame.contentWindow.render('status','bottom',16);window.matrixResult={count,errors,colorMix:CSS.supports('color','color-mix(in srgb, blue 32%, transparent)')};document.querySelector('#result').textContent=JSON.stringify(window.matrixResult,null,2);}
document.querySelector('#run').onclick=run;run();
</script></html>`);
console.log(output);
