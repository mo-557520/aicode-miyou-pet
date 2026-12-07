require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin.handlers;
  await h['hooks.enabled']();
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.behavior.clickSpeak = true;
  await h['config.set']({ settings: base });

  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(5200);

  const shown = () => {
    const list = g.__bubbles.filter((b) => b.type === 'bubble.show');
    return list.length ? list[list.length - 1] : null;
  };

  await h['overlay.message']({
    payload: { type: 'pet.pos', pos: { x: 10, y: 200, width: 71, height: 69 }, edge: null, restored: true }
  });
  await h['overlay.message']({ payload: { type: 'pet.tap' } });
  await sleep(300);
  const atA = shown();

  await h['overlay.message']({
    payload: { type: 'pet.pos', pos: { x: 0, y: 520, width: 71, height: 69 }, edge: 'left', restored: false }
  });
  await sleep(100);
  await h['overlay.message']({ payload: { type: 'pet.tap' } });
  await sleep(300);
  const atB = shown();

  await sleep(3400);
  const hideCalls = g.__calls.filter((c) => c.method === 'host.overlay.postMessage' && c.args.payload && c.args.payload.type === 'bubble.hide').length;
  await h['overlay.message']({ payload: { type: 'pet.tap' } });
  await sleep(300);
  const atB2 = shown();

  const visibilityCalls = g.__calls
    .filter((c) => c.method === 'host.overlay.update' && c.args && c.args.visible !== undefined)
    .map((c) => c.args.visible);

  console.log(JSON.stringify({
    atA: atA && { pos: atA.pos, tail: atA.tail, anchor: atA.anchor },
    atB: atB && { pos: atB.pos, tail: atB.tail, anchor: atB.anchor },
    atB2: atB2 && { pos: atB2.pos, tail: atB2.tail, anchor: atB2.anchor },
    hideCalls,
    visibilityCalls
  }, null, 1));
  process.exit(0);
})();
