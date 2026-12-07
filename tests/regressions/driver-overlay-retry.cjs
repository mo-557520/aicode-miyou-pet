require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  if (!h) { console.log('NO HANDLERS'); process.exit(1); }
  g.__failPetCreates = 2;

  const startedAt = Date.now();
  const bootResult = await h['hooks.boot']();
  const bootMs = Date.now() - startedAt;
  const createsAfterBoot = g.__calls.filter((c) => c.method === 'host.overlay.create').length;
  const statusAfterBoot = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');

  await sleep(3000);

  const creates = g.__calls.filter((c) => c.method === 'host.overlay.create');
  const status = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');
  const retryLogs = (JSON.parse(g.__fs['data://status-log.json'] || '[]')).filter((l) => l.kind === 'overlay.retry');

  console.log(JSON.stringify({
    bootMs,
    bootResult,
    createsAfterBoot,
    createsDuring3s: creates.length,
    retryLogs,
    statusAfterBoot,
    status,
    states: g.__states.length,
    settingsSent: g.__settingsSent.length
  }, null, 2));
  process.exit(0);
})();
