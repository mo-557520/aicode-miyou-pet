require(process.env.MIYOU_TEST_BUNDLE);

(async () => {
  const g = globalThis;
  const h = g.__plugin && g.__plugin.handlers;
  await h['hooks.boot']();
  const before = await h['config.get']();
  const behavior = { ...before.settings.behavior, lockPos: true };
  await h['overlay.message']({ payload: { type: 'tool.set', patch: { behavior } } });
  const after = await h['config.get']();
  const settingsPosts = g.__calls
    .filter((c) => c.method === 'host.overlay.postMessage' && c.args.payload && c.args.payload.type === 'settings')
    .slice(-1)
    .map((c) => ({ surface: c.args.surface, lockPos: c.args.payload.settings.behavior.lockPos }));
  console.log(JSON.stringify({
    beforeLock: before.settings.behavior.lockPos,
    afterLock: after.settings.behavior.lockPos,
    settingsPosts
  }, null, 2));
  process.exit(0);
})();
