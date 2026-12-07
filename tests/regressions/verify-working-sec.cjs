// 工作陪聊间隔：60 保留、0 关闭、15 夹到 30
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;

(async () => {
  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  const setVal = async (v) => {
    base.behavior = Object.assign({}, base.behavior || {}, { workingSec: v });
    await h['config.set']({ settings: base });
    return (await h['config.get']()).settings.behavior.workingSec;
  };
  const got60 = await setVal(60);
  const got0 = await setVal(0);
  const got15 = await setVal(15);
  const checks = { keep60: got60 === 60, keep0: got0 === 0, clamp15: got15 === 30 };
  console.log(JSON.stringify({ got60, got0, got15, checks }, null, 2));
  process.exit(checks.keep60 && checks.keep0 && checks.clamp15 ? 0 : 1);
})();
