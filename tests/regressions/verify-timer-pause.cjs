require(process.env.MIYOU_TEST_BUNDLE);
const fs = require('fs');
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pluginVersion = JSON.parse(fs.readFileSync(require('node:path').join(process.env.MIYOU_TEST_ROOT, "plugin.json"), 'utf8')).version;

const bubbleTexts = () => g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state').map((b) => String(b.text));
const timerStates = () =>
  g.__calls
    .filter((c) => c.method === 'host.overlay.postMessage' && c.args && c.args.payload && c.args.payload.type === 'tool.state')
    .map((c) => c.args.payload);
const lastTimer = () => timerStates().filter((p) => p.timerActive === true).slice(-1)[0] || {};
const minutes = (text) => {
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
  await h['chat.open']();
  await h['overlay.message']({ payload: { type: 'chat.ready' } });
  await sleep(200);

  await h['overlay.message']({ payload: { type: 'tool.timer', seconds: 65 } });
  await sleep(1200);
  const runText = bubbleTexts().slice(-1)[0] || '';
  const runState = lastTimer();

  await h['overlay.message']({ payload: { type: 'tool.timerControl', action: 'pause' } });
  await sleep(400);
  const pausedState = lastTimer();
  const pausedText = bubbleTexts().slice(-1)[0] || '';
  const pausedSec = minutes(pausedText);
  await sleep(1500);
  const stillPausedText = bubbleTexts().slice(-1)[0] || '';

  await h['overlay.message']({ payload: { type: 'tool.timerControl', action: 'resume' } });
  await sleep(400);
  const resumedState = lastTimer();
  await sleep(1400);
  const resumedText = bubbleTexts().slice(-1)[0] || '';
  const resumeSec = minutes(resumedText);

  await h['overlay.message']({ payload: { type: 'tool.timerControl', action: 'cancel' } });
  await sleep(400);
  const cancelState = timerStates().slice(-1)[0] || {};

  const checks = {
    runActive: runState.timerActive === true && minutes(runText) > 0,
    pausedFlag: pausedState.timerPaused === true,
    pausedText: pausedText.indexOf('已暂停') > 0,
    frozen: pausedSec > 0 && minutes(stillPausedText) === pausedSec,
    resumedFlag: resumedState.timerPaused === false,
    resumedRuns: resumeSec > 0 && resumeSec <= pausedSec,
    cancelled: cancelState.timerActive !== true,
    versionOk: runState.version === pluginVersion
  };

  console.log(
    JSON.stringify({
      runText,
      pausedText,
      stillPausedText,
      resumedText,
      pausedFlag: pausedState.timerPaused,
      resumedFlag: resumedState.timerPaused,
      cancelActive: cancelState.timerActive,
      pluginVersion,
      checks
    })
  );
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
