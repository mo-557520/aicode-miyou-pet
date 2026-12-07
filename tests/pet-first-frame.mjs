import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createModule} from '../pages/modules/pet/messages.mjs';
const html=fs.readFileSync(new URL('../pages/pet.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../pages/styles/pet.css',import.meta.url),'utf8');
assert.match(html,/<div id="fairy" class="is-awaiting-settings"/);
assert.match(css,/#fairy\.is-awaiting-settings\s*\{\s*visibility: hidden/);
for(const body of ['paimon','fairy']){
 const classes=new Set(['is-awaiting-settings']);
 const root={dataset:{},classList:{remove(name){if(name==='is-awaiting-settings')assert.equal(root.dataset.body,body);classes.delete(name);}}};
 const modules={bridge:{state:{root}},position:{setHostSize(){}},appearance:{applySettings(settings){if(settings?.body)root.dataset.body=settings.body;}}};
 const messages=createModule(modules);messages.initializeState();
 messages.handleMessage({type:'settings',settings:null});
 assert.ok(classes.has('is-awaiting-settings'));
 messages.handleMessage({type:'settings',settings:{palette:'gem'}});
 assert.ok(classes.has('is-awaiting-settings'));
 messages.handleMessage({type:'settings',settings:{body}});
 assert.equal(classes.has('is-awaiting-settings'),false);
 assert.equal(root.dataset.body,body);
}
assert.match(css, /#fairy\[data-body="paimon"\] \.art\s*\{[^}]*transform-origin: 50% 50%;[^}]*transition: transform 460ms/);
assert.doesNotMatch(css, /#fairy\[data-body="paimon"\]\[data-edge\]\.is-hiding \.art\s*\{[^}]*transform-origin/);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
console.log('PASS first frame: hidden until valid body settings applied; Fairy and Paimon reveal in order');
