// BUILD 模式出现授权弹窗时，等待确认的时间不应算进思考耗时
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.sleep = { enabled: false, afterMin: 10 };
  base.behavior.statusBubble = true;
  await h['config.set']({ settings: base });
  await h['hooks.enabled']();
  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 100, y: 300, width: 71, height: 69 }, edge: null } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(300);

  const ctx = { scope: 'main', sessionId: 's-wait', mode: 'BUILD' };
  await h['hooks.runStarted'](Object.assign({ runId: 'r1' }, ctx));
  await h['hooks.requestStarted'](Object.assign({ requestId: 'q1' }, ctx));
  await sleep(1300);

  g.__approvals = { tool: { id: 't1' } };
  await sleep(1600);

  const list1 = g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state');
  const text1 = String((list1.slice(-1)[0] || {}).text || '');
  const lastLine1 = text1.split('\n').pop() || '';
  const m1 = lastLine1.match(/([\d.]+)\s*秒/);
  const thinkingDuringWait = m1 ? parseFloat(m1[1]) : -1;

  g.__approvals = {};
  await sleep(1300);
  await h['hooks.requestFinished'](Object.assign({ requestId: 'q1', status: 'success' }, ctx));
  await sleep(400);

  const list2 = g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state');
  const doneText = String((list2.slice(-1)[0] || {}).text || '');
  const m2 = doneText.match(/思考完成 · 用时 ([\d.]+)/);
  const doneElapsed = m2 ? parseFloat(m2[1]) : -1;

  const checks = {
    doneShown: doneElapsed > 0,
    doneExcludesWait: doneElapsed >= 1.5 && doneElapsed <= 3.3
  };
  console.log(JSON.stringify({ thinkingDuringWait, doneElapsed, lastLine1, doneText, checks }, null, 2));
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
