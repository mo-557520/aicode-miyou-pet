// 计时器 extend 增加剩余、due 立即到点并触发持续 alert + 气泡警示
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const posts = () =>
  g.__calls
    .filter((c) => c.method === 'host.overlay.postMessage' && c.args && c.args.payload)
    .map((c) => c.args.payload);
const timerStates = () => posts().filter((p) => p.type === 'tool.state');
const bubbleTexts = () => g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state').map((b) => String(b.text));
const lastTimer = () => timerStates().filter((p) => p.timerActive === true).slice(-1)[0] || {};
const alerts = () => posts().filter((p) => p.type === 'alert');
const bubbleAlerts = () => posts().filter((p) => p.type === 'bubble.alert');
const seconds = (text) => {
  const m = String(text).match(/倒计时\s+(\d+):(\d+)/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};

(async () => {
  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.sleep = { enabled: false, afterMin: 10 };
  base.behavior.statusBubble = true;
  base.behavior.timerBubble = true;
  await h['config.set']({ settings: base });
  await h['hooks.enabled']();
  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 100, y: 300, width: 71, height: 69 }, edge: null } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(300);

  await h['overlay.message']({ payload: { type: 'tool.timer', seconds: 60 } });
  await sleep(800);
  const beforeText = bubbleTexts().slice(-1)[0] || '';
  const before = seconds(beforeText);

  await h['overlay.message']({ payload: { type: 'tool.timerControl', action: 'extend', seconds: 60 } });
  await sleep(800);
  const afterText = bubbleTexts().slice(-1)[0] || '';
  const after = seconds(afterText);

  await h['overlay.message']({ payload: { type: 'tool.timerControl', action: 'due' } });
  await sleep(400);

  const checks = {
    running: lastTimer().timerActive === true,
    extendIncreases: before > 0 && after >= before + 55,
    dueAlert: alerts().some((a) => a.ms === 0),
    dueBubble: bubbleAlerts().some((a) => a.on === true)
  };
  console.log(JSON.stringify({ beforeText, before, afterText, after, checks }, null, 2));
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
