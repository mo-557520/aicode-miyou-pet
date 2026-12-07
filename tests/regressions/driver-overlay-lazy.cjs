require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  if (!h) { console.log('NO HANDLERS'); process.exit(1); }

  // 宿主按需重启进程后不会发 app.started：只走页面入口
  const startedAt = Date.now();
  const data = await h['config.get']();
  const getMs = Date.now() - startedAt;
  await sleep(1500);

  const status = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');
  const creates = g.__calls.filter((c) => c.method === 'host.overlay.create').length;
  const after = await h['config.get']();

  console.log(JSON.stringify({
    getMs,
    firstPetId: data && data.overlay && data.overlay.petId,
    creates,
    status,
    secondPetId: after && after.overlay && after.overlay.petId
  }, null, 2));
  process.exit(0);
})();
