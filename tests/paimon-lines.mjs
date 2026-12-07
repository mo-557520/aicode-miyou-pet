import assert from 'node:assert/strict';
import {LINES_PAIMON} from '../src/lines/paimon.mjs';
const templates = {ws_thinking:['唔…让派蒙想想…{elapsed}'],ws_result:['想好啦 · 用了 {elapsed}'],ws_working:['{action}'],ws_waiting:['{action}'],ws_retry:['{error}，派蒙再试一次'],ws_success:['搞定啦！用了 {elapsed}，快夸派蒙！'],ws_error:['呜……出错了，用了 {elapsed}']};
for (const [key, lines] of Object.entries(LINES_PAIMON)) {
  assert.ok(lines.length > 0 && lines.length <= 200, key);
  assert.equal(new Set(lines).size, lines.length, key + ' duplicate');
  for (const line of lines) {
    assert.ok(line.length <= 200 && line.trim() === line, key);
    assert.doesNotMatch(line, /^(话说|对了|那个|听我说|说起来|欸|睡吧)，/);
  }
  if (key.startsWith('ws_')) {
    assert.deepEqual(lines, templates[key], key + ' unchanged');
  }
}
assert.equal(LINES_PAIMON.boot.length, 40);
assert.equal(LINES_PAIMON.sleep.length, 39);
assert.equal(LINES_PAIMON.wake.length, 38);
assert.ok(LINES_PAIMON.boot.includes('诶嘿，派蒙今天状态超好！'));
console.log('PASS paimon lines: natural openings, unique entries, preserved status templates and greetings');
