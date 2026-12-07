require(process.env.MIYOU_TEST_BUNDLE);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  if (!h) { console.log('NO HANDLERS'); process.exit(1); }
  g.__failPetCreates = 99;

  const boot = await h['hooks.boot']();
  const createsBeforeDisable = g.__calls.filter((c) => c.method === 'host.overlay.create').length;
  const disabled = await h['hooks.disabled']();
  await sleep(1500);
  const createsAfterDisable = g.__calls.filter((c) => c.method === 'host.overlay.create').length;
  const status = JSON.parse(g.__fs['data://overlay-status.json'] || 'null');

  console.log(JSON.stringify({
    boot,
    disabled,
    createsBeforeDisable,
    createsAfterDisable,
    status
  }, null, 2));
  process.exit(0);
})();
