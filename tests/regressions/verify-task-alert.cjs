// 完成 / 出错强提醒：done 短闪 ms=3000，error 持续 ms=0 + 气泡警示，点击本体解除
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const posts = () =>
  g.__calls
    .filter((c) => c.method === 'host.overlay.postMessage' && c.args && c.args.payload)
    .map((c) => c.args.payload);
const alerts = () => posts().filter((p) => p.type === 'alert');
const bubbleAlerts = () => posts().filter((p) => p.type === 'bubble.alert');
const bubbleShows = () => g.__bubbles.filter((b) => b.type === 'bubble.show');

(async () => {
  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.sleep = { enabled: false, afterMin: 10 };
  base.behavior.statusBubble = true;
  base.behavior.taskAlert = true;
  await h['config.set']({ settings: base });
  await h['hooks.enabled']();
  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 100, y: 300, width: 71, height: 69 }, edge: null } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(300);

  const ctx = { scope: 'main', sessionId: 's-ta' };

  // 完成：短闪 ms=3000
  await h['hooks.runStarted'](Object.assign({ runId: 'r1', mode: 'BUILD' }, ctx));
  await h['hooks.runFinished'](Object.assign({ status: 'done' }, ctx));
  await sleep(120);
  const doneAlert = alerts().filter((a) => a.ms === 3000).slice(-1)[0];

  // 出错：持续 ms=0 + 气泡警示
  await h['hooks.runStarted'](Object.assign({ runId: 'r2', mode: 'BUILD' }, ctx));
  await h['hooks.runFinished'](Object.assign({ status: 'error' }, ctx));
  await sleep(120);
  const errAlert = alerts().filter((a) => a.ms === 0).slice(-1)[0];
  const errBubble = bubbleAlerts().filter((a) => a.on === true).slice(-1)[0];

  // 点击本体解除
  await h['overlay.message']({ payload: { type: 'pet.tap' } });
  await sleep(150);
  const cleared = alerts().filter((a) => a.active === false).slice(-1)[0];
  const said = bubbleShows().slice(-1)[0];

  const checks = {
    doneShortFlash: !!doneAlert,
    errorPersist: !!errAlert,
    errorBubble: !!errBubble,
    clearedOnTap: !!cleared,
    saidCleared: !!said && String(said.text).indexOf('看过了') >= 0
  };
  console.log(
    JSON.stringify(
      {
        doneAlert: !!doneAlert,
        errAlert: !!errAlert,
        errBubble: !!errBubble,
        cleared: !!cleared,
        saidText: said ? said.text : null,
        checks
      },
      null,
      2
    )
  );
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
