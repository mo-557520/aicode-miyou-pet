require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  if (!h) { console.log('NO HANDLERS'); process.exit(1); }
  let result = null;
  try {
    result = await h['hooks.boot']();
  } catch (e) {
    console.log('ENABLED THREW', e && e.stack || String(e));
    process.exit(1);
  }
  await sleep(100);
  const before = { bubbles: g.__bubbles.length, creates: g.__calls.filter((c) => c.method === 'host.overlay.create').map((c) => c.args) };
  try {
    await h['overlay.message']({ payload: { type: 'pet.ready' } });
  } catch (e) { console.log('READY THREW', e && e.stack || String(e)); }
  try {
    await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 0, y: 120, width: 112, height: 108 }, edge: 'left', restored: true } });
  } catch (e) { console.log('POS THREW', e && e.stack || String(e)); }
  try {
    await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  } catch (e) { console.log('BREADY THREW', e && e.stack || String(e)); }
  await sleep(1600);
  console.log(JSON.stringify({
    enabled: result,
    before,
    bubbles: g.__bubbles,
    creates: g.__calls.filter((c) => c.method === 'host.overlay.create').map((c) => c.args)
  }, null, 2));
  process.exit(0);
})();
