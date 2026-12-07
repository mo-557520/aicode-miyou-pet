// 验证 rc.56 的两份完整配置迁移到「共享 + 个体」结构
require(process.env.MIYOU_TEST_BUNDLE);
const g = globalThis;
g.__fs['data://settings.json'] = JSON.stringify({
  body: 'paimon',
  profiles: {
    fairy: {
      body: 'fairy',
      sizePct: 100,
      palette: 'sakura',
      motion: { bobPx: 2, bobSec: 2, tilt: 3 },
      blink: { sec: 3, jitterPct: 10, doubleChance: 0.1 },
      behavior: { clickSpeak: false, statusBubble: true, edgeHide: true, fling: false, lines: ['精灵旧台词'] },
      bubble: { sizePct: 80, fontPx: 12, durationSec: 2, bold: false, transparency: 10 },
      sleep: { enabled: true, afterMin: 5 },
      whisper: { enabled: false, intervalSec: 30 },
      greet: { enabled: true },
      work: { halfEye: true, scan: true, holdMs: 1000 },
      performance: { grain: true, glow: false, glitch: true },
      lineSets: { tap: ['旧精灵台词'] },
      toolLabels: { readFile: '读' }
    },
    paimon: {
      body: 'paimon',
      sizePct: 60,
      palette: 'amber',
      behavior: { lines: ['旧派蒙台词'] },
      bubble: { sizePct: 120, fontPx: 14, durationSec: 4, bold: true, transparency: 40 },
      sleep: { enabled: false, afterMin: 20 },
      work: { halfEye: false, scan: false, holdMs: 2000 },
      performance: { grain: false, glow: true, glitch: false }
    }
  }
});

(async () => {
  const h = g.__plugin.handlers;
  const paimon = (await h['config.get']()).settings;
  const fairy = (await h['config.body']({ body: 'fairy' })).settings;
  const backPaimon = (await h['config.body']({ body: 'paimon' })).settings;
  const saved = JSON.parse(g.__fs['data://settings.json']);

  const result = {
    paimon: {
      sizePct: paimon.sizePct,
      palette: paimon.palette,
      line: paimon.behavior.lines[0],
      bubbleSizePct: paimon.bubble.sizePct,
      sleepAfterMin: paimon.sleep.afterMin,
      sleepEnabled: paimon.sleep.enabled,
      holdMs: paimon.work.holdMs
    },
    fairy: {
      sizePct: fairy.sizePct,
      palette: fairy.palette,
      bobPx: fairy.motion.bobPx,
      blinkSec: fairy.blink.sec,
      lineSetsTap: fairy.lineSets.tap,
      bubbleSizePct: fairy.bubble.sizePct,
      sleepAfterMin: fairy.sleep.afterMin,
      toolLabel: fairy.toolLabels.readFile,
      fling: fairy.behavior.fling
    },
    backPaimonSize: backPaimon.sizePct,
    savedShape: {
      hasShared: typeof saved.shared === 'object' && saved.shared !== null,
      hasProfiles: typeof saved.profiles === 'object' && saved.profiles !== null,
      sharedBubbleSize: saved.shared ? saved.shared.bubble.sizePct : null,
      fairySize: saved.profiles && saved.profiles.fairy ? saved.profiles.fairy.sizePct : null
    }
  };
  const ok =
    result.paimon.sizePct === 60 &&
    result.paimon.palette === 'amber' &&
    result.paimon.line === '旧派蒙台词' &&
    result.paimon.bubbleSizePct === 120 &&
    result.paimon.sleepAfterMin === 20 &&
    result.paimon.sleepEnabled === false &&
    result.paimon.holdMs === 2000 &&
    result.fairy.sizePct === 100 &&
    result.fairy.palette === 'sakura' &&
    result.fairy.bobPx === 2 &&
    result.fairy.blinkSec === 3 &&
    result.fairy.lineSetsTap[0] === '旧精灵台词' &&
    // 共享项取迁移时当前本体（派蒙）的旧配置
    result.fairy.bubbleSizePct === 120 &&
    result.fairy.sleepAfterMin === 20 &&
    result.fairy.toolLabel === undefined &&
    result.fairy.fling === true &&
    result.backPaimonSize === 60 &&
    result.savedShape.hasShared &&
    result.savedShape.hasProfiles &&
    result.savedShape.sharedBubbleSize === 120 &&
    result.savedShape.fairySize === 100;
  result.ok = ok;
  console.log(JSON.stringify(result, null, 2));
  process.exit(ok ? 0 : 1);
})();
