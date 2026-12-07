import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createModule as createText} from '../pages/modules/bubble/text.mjs';
import {createModule as createTimer} from '../pages/modules/chat/timer.mjs';
function element(){const classes=new Set();return {textContent:'',className:'',children:[],style:{},appendChild(child){this.children.push(child);return child;},classList:{add:n=>classes.add(n),contains:n=>classes.has(n),toggle:(n,on)=>on?classes.add(n):classes.delete(n)}};}
globalThis.document={createElement:element,createTextNode:text=>({textContent:text})};
const host=element();const modules={bridge:{state:{sayText:host}}};modules.text=createText(modules);modules.text.initializeState();modules.text.assignApprovalLine('等待确认');
modules.text.renderStatusCard({mode:'Auto（自动模式）',elapsed:'总用时 12 秒',tools:'调用工具 8 次',current:'正在读取自定义文件',history:['思考完成 · 3秒']});
assert.equal(host.children[0].textContent,'Auto（自动模式）');assert.equal(host.children[1].children[0].textContent,'总用时 12 秒');assert.equal(host.children[1].children[1].textContent,'调用工具 8 次');assert.equal(host.children[2].textContent,'正在读取自定义文件');assert.equal(host.children[3].children[1].textContent,'思考完成 · 3秒');
modules.text.renderStatusCard({mode:'Plan（计划模式）',elapsed:'总用时 2 秒',tools:'调用工具 0 次',current:'等待确认',history:[]});assert.ok(host.children.at(-1).classList.contains('say-approval'));
const modeCss=fs.readFileSync(new URL('../pages/styles/bubble.css',import.meta.url),'utf8');
const layoutCss=fs.readFileSync(new URL('../pages/styles/bubble-layout.css',import.meta.url),'utf8');
assert.match(modeCss, /padding: 9px 12px/);
assert.match(modeCss, /--bubble-border: color-mix/);
assert.match(modeCss, /\.say\.state\s*\{[^}]*border-radius: 15px/);
assert.match(modeCss, /\.say\.is-timer-alert\s*\{[^}]*--bubble-border: var\(--fairy-body\)/);
assert.match(layoutCss, /font-variant-numeric: tabular-nums/);
assert.match(layoutCss, /prefers-reduced-motion/);
assert.doesNotMatch(layoutCss, /animation:/);
for (const [selector, polygon] of [
  ['.say .tail', '100% 0, 100% 100%, 0 100%'],
  ['.say.tail-top .tail', '0 0, 100% 0, 0 100%'],
  ['.say.tail-left .tail', '0 0, 0 100%, 100% 100%'],
  ['.say.tail-right .tail', '0 0, 100% 0, 100% 100%']
]) {
  const rule = modeCss.slice(modeCss.indexOf(selector + ' {')).split('}')[0];
  assert.ok(rule.includes('clip-path: polygon(' + polygon + ')'), selector);
}
for (const [name,color] of [['Build','#2e9e5b'],['Plan','#e08a1e'],['Auto','#e02b3c']]) {
  const lower=name.toLowerCase();
  modules.text.renderStatusCard({mode:name+'（模式）',elapsed:'总用时 1 秒',tools:'调用工具 0 次',current:'动作',history:[]});
  assert.ok(host.children.at(-3).classList.contains('mode-'+lower));
  assert.match(modeCss,new RegExp('\\.say-mode\\.mode-'+lower+'\\s*\\{\\s*color:\\s*'+color));
}
const controls=new Map();for(const id of ['timer-start','timer-reset','timer-pause','timer-close','timer-extend','timer-due'])controls.set(id,{textContent:'',addEventListener(type,fn){this.fn=fn;}});
const calls=[];const timerModules={bridge:{state:{el:id=>controls.get(id)},post:payload=>calls.push(payload)}};
const timer=createTimer(timerModules);timer.initializeState();timer.mount();timer.tick=()=>{};timer.renderPauseButton=()=>{};timer.state.timerRunning=true;timer.state.timerPaused=true;timer.state.timerPausedMs=10000;
controls.get('timer-due').fn();assert.equal(calls.length,0);assert.equal(controls.get('timer-due').textContent,'再点确认结束');controls.get('timer-due').fn();assert.equal(calls.at(-1).action,'due');assert.equal(timer.state.timerPaused,false);assert.equal(controls.get('timer-due').textContent,'立即结束');
controls.get('timer-due').fn();timer.disarmFinish();assert.equal(controls.get('timer-due').textContent,'立即结束');
console.log('PASS bubble/panel: all state metadata retained, current/history hierarchy, custom text, approval class and finish confirmation');
