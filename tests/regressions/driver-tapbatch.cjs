require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin.handlers;
  await h['hooks.enabled']();
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  await h['config.set']({ settings: base });

  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({
    payload: { type: 'pet.pos', pos: { x: 10, y: 200, width: 71, height: 69 }, edge: null, restored: true }
  });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(5200);

  const pos = { x: 10, y: 200, width: 71, height: 69 };
  const shows = () => g.__bubbles.filter((b) => b.type === 'bubble.show');
  let mark = shows().length;

  // 单击：240ms 合并窗口内不应出现气泡
  await h['overlay.message']({ payload: { type: 'pet.tap', pos, edge: null } });
  await sleep(120);
  const singleEarly = shows().length - mark;
  await sleep(1100);
  const single = shows().length - mark;
  const singleText = shows()[shows().length - 1].text;

  // 等上一句结束，避免 sayUntil 干扰
  await sleep(3600);
  mark = shows().length;
  const during = [];
  for (let i = 0; i < 4; i += 1) {
    await h['overlay.message']({ payload: { type: 'pet.tap', pos, edge: null } });
    await sleep(90);
    during.push(shows().length - mark);
  }
  await sleep(120);
  const batchMid = shows().length - mark;
  await sleep(1100);
  const batch = shows().length - mark;
  const batchText = shows()[shows().length - 1].text;

  console.log(JSON.stringify({ singleEarly, single, singleText, during, batchMid, batch, batchText }, null, 1));
  process.exit(0);
})();
