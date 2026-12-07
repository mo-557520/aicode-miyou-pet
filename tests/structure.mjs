import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkStateOwnership } from './ownership.mjs';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const groups = JSON.parse(fs.readFileSync(path.join(root, 'module-map.json'), 'utf8'));
let checked = 0;
for (const group of groups) {
  for (const mod of group.modules) {
    const text = fs.readFileSync(path.join(root, mod.path), 'utf8');
    assert.match(text, /export function createModule\(modules\)/, mod.path);
    assert.ok(text.split('\n').length <= 850, mod.path + ' exceeds module size budget; review responsibility boundaries');
    assert.doesNotMatch(text, /modules\[['"][^'"]+['"]\]\.state\.\w+\s*(?:=(?!=)|\+=|-=|\+\+|--)/, mod.path + ' writes another module state');
    checkStateOwnership(text, mod.path);
    const ownPrefix = path.dirname(mod.path) + '/';
    for (const match of text.matchAll(/from ['"]([^'"]+)['"]/g)) {
      assert.ok(!match[1].startsWith('./'), mod.path + ' must receive peer services through composition');
      if (match[1].startsWith('.')) assert.ok(fs.existsSync(path.resolve(root, path.dirname(mod.path), match[1])), mod.path + ' missing import');
    }
    checked++;
  }
}
const registered = groups.flatMap(group => group.modules.map(mod => mod.path)).sort();
assert.equal(new Set(registered).size, registered.length, 'duplicate module registration');
const actual = [];
function scan(directory) {
  for (const name of fs.readdirSync(path.join(root, directory))) {
    const relative = directory + '/' + name;
    if (fs.statSync(path.join(root, relative)).isDirectory()) scan(relative);
    else if (name.endsWith('.mjs')) actual.push(relative);
  }
}
scan('src/runtime');
for (const page of ['config2', 'pet', 'chat', 'bubble']) scan('pages/modules/' + page);
assert.deepEqual(actual.sort(), registered, 'every module must be registered, with no stale entries');
const main = fs.readFileSync(path.join(root, 'src/main.mjs'), 'utf8');
assert.ok(main.split('\n').length < 120, 'runtime entry must remain composition only');
assert.doesNotMatch(main, /hostCall\(|setTimeout\(|setInterval\(/);
for (const page of ['config2', 'pet', 'chat', 'bubble']) {
  const entry = fs.readFileSync(path.join(root, 'pages/modules', page + '.mjs'), 'utf8');
  assert.ok(entry.split('\n').length < 100, page + ' entry must remain composition only');
  const html = fs.readFileSync(path.join(root, 'pages', page + '.html'), 'utf8');
  assert.doesNotMatch(html, /<style>/, page + ' styles belong in pages/styles');
  assert.match(html, new RegExp('styles/' + page + '\\.css'));
  assert.ok(fs.existsSync(path.join(root,'pages/styles',page+'.css')));
}
console.log('PASS structure: ' + checked + ' responsibility modules, entry budgets, owner state interfaces and page styles');
