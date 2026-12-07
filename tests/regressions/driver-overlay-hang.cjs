require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  if (!h) { console.log('NO HANDLERS'); process.exit(1); }

  // 宿主 create 一直不返回，模拟新宿主浮层服务无响应
  g.__hangPetCreates = 1;

  const bootStartedAt = Date.now();
  const bootPromise = h['hooks.boot']();
  await sleep(100);

  const getStartedAt = Date.now();
  const data = await h['config.get']();
  const getMs = Date.now() - getStartedAt;
  const statusAfterGet = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');

  // 让后续 create 正常，等补建兜底成功
  g.__hangPetCreates = 0;
  const closed = await bootPromise;
  const bootMs = Date.now() - bootStartedAt;

  await sleep(7000);

  const status = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');
  const creates = g.__calls.filter((c) => c.method === 'host.overlay.create').length;
  const closes = g.__calls.filter((c) => c.method === 'host.overlay.close');

  console.log(JSON.stringify({
    getMs,
    getHasSettings: !!(data && data.settings),
    getOverlay: data && data.overlay,
    statusAfterGet,
    bootMs,
    bootClosed: closed,
    creates,
    closes,
    status
  }, null, 2));
  process.exit(0);
})();
