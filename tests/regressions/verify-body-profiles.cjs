// 验证本体隔离：个体项按本体分开保存，共享项两个本体共用，切换不互相覆盖
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;

(async () => {
  const h = g.__plugin.handlers;
  await h['hooks.enabled']();
  const base = (await h['config.get']()).settings;

  const fairy = JSON.parse(JSON.stringify(base));
  fairy.sizePct = 90;
  fairy.behavior.lines = ['精灵专用台词'];
  fairy.performance = { grain: true, glow: true, glitch: true };
  fairy.bubble.sizePct = 115;
  fairy.sleep.afterMin = 2;
  fairy.whisper = { enabled: true, intervalSec: 5 };
  fairy.greet = { enabled: false };
  fairy.toolLabels = { readFile: '读文件' };
  await h['config.set']({ settings: fairy });

  const toPaimon = await h['config.body']({ body: 'paimon' });
  const p = toPaimon.settings;

  const paimonEdited = JSON.parse(JSON.stringify(p));
  paimonEdited.sizePct = 70;
  paimonEdited.behavior.lines = ['派蒙专用台词'];
  paimonEdited.bubble.sizePct = 95;
  paimonEdited.sleep.afterMin = 3;
  await h['config.set']({ settings: paimonEdited });

  const backFairy = await h['config.body']({ body: 'fairy' });
  const againPaimon = await h['config.body']({ body: 'paimon' });

  const result = {
    paimonDefaults: {
      body: p.body,
      sizePct: p.sizePct,
      line: p.behavior.lines[0],
      glitch: p.performance.glitch,
      scan: p.work.scan
    },
    paimonShared: {
      bubbleSizePct: p.bubble.sizePct,
      sleepAfterMin: p.sleep.afterMin,
      whisperEnabled: p.whisper.enabled,
      greet: p.greet.enabled,
      toolLabel: p.toolLabels.readFile
    },
    paimonTapDefault: toPaimon.lineDefaults.tap[0],
    fairyAfter: {
      sizePct: backFairy.settings.sizePct,
      line: backFairy.settings.behavior.lines[0],
      glitch: backFairy.settings.performance.glitch,
      bubbleSizePct: backFairy.settings.bubble.sizePct,
      sleepAfterMin: backFairy.settings.sleep.afterMin,
      toolLabel: backFairy.settings.toolLabels.readFile
    },
    paimonAfter: {
      sizePct: againPaimon.settings.sizePct,
      line: againPaimon.settings.behavior.lines[0]
    },
    sentBody: g.__settingsSent.length ? g.__settingsSent[g.__settingsSent.length - 1].settings.body : null
  };
  const ok =
    result.paimonDefaults.body === 'paimon' &&
    result.paimonDefaults.sizePct === 50 &&
    result.paimonDefaults.line.indexOf('派蒙') >= 0 &&
    result.paimonDefaults.glitch === false &&
    result.paimonDefaults.scan === false &&
    // 共享项跟随精灵刚改过的值，不因切本体回默认
    result.paimonShared.bubbleSizePct === 115 &&
    result.paimonShared.sleepAfterMin === 2 &&
    result.paimonShared.whisperEnabled === true &&
    result.paimonShared.greet === false &&
    result.paimonShared.toolLabel === '读文件' &&
    result.paimonTapDefault.indexOf('派蒙') >= 0 &&
    // 个体项各存各的
    result.fairyAfter.sizePct === 90 &&
    result.fairyAfter.line === '精灵专用台词' &&
    result.fairyAfter.glitch === true &&
    result.paimonAfter.sizePct === 70 &&
    result.paimonAfter.line === '派蒙专用台词' &&
    // 派蒙改的共享项同样作用于精灵
    result.fairyAfter.bubbleSizePct === 95 &&
    result.fairyAfter.sleepAfterMin === 3 &&
    result.fairyAfter.toolLabel === '读文件' &&
    result.sentBody === 'paimon';
  result.ok = ok;
  console.log(JSON.stringify(result, null, 2));
  process.exit(ok ? 0 : 1);
})();
