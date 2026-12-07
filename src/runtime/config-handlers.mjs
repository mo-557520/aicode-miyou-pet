import { hostCall } from "@jieapi/plugin-sdk";
import { PALETTE_IDS, SIZE_BASE, SIZE_RANGE, bubbleDims, dimsFor, read, resetAll, setBody, write, BUBBLE_BASE } from "../settings.mjs";
import {
  DEFAULT_TOOL_LABELS,
  TOOL_LABEL_ITEMS
} from '../toolLabels.mjs';
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'config.debug': async args => {
      modules['diagnostics'].logStatus('config.debug', args && typeof args === 'object' ? args : {});
      return { ok: true };
    },
    'config.build': async () => ({ version: modules['runtime'].state.PLUGIN_VERSION, buildId: modules['runtime'].state.BUILD_ID }),
    'config.get': async () => {
      void modules['lifecycle'].initialize();
      const settings = await read();
      if (settings.enabled && overlay.status().petId === null)
        modules['lifecycle'].schedulePetRetry(false);
      void hostCall('host.fs.write', {
        path: 'data://overlay-status.json',
        content: JSON.stringify({
          status: overlay.status(),
          metrics: modules['diagnostics'].state.metrics,
          at: Date.now(),
          sizePct: settings.sizePct,
          petPos: modules['bubble'].state.petPos,
          petBox: overlay.boxOf('pet'),
          petEdge: modules['bubble'].state.petEdge,
          snapCount: modules['bubble'].state.snapCount,
          lastSnap: modules['bubble'].state.lastSnap
        }, null, 2)
      }).catch(() => {
      });
      return {
        version: modules['runtime'].state.PLUGIN_VERSION,
        buildId: modules['runtime'].state.BUILD_ID,
        settings,
        overlay: overlay.status(),
        size: {
          base: SIZE_BASE,
          min: SIZE_RANGE.min,
          max: SIZE_RANGE.max,
          current: dimsFor(settings.sizePct)
        },
        bubbleSize: {
          base: BUBBLE_BASE,
          current: bubbleDims(settings.bubble.sizePct)
        },
        bubbleBox: modules['bubble'].state.bubbleBoxReport || overlay.boxOf('bubble'),
        palettes: PALETTE_IDS,
        lineDefaults: modules['line-pool'].state.lineDefaultsFor(settings),
        lineProgress: modules['line-pool'].lineProgressFor(settings),
        toolDefaults: DEFAULT_TOOL_LABELS,
        toolItems: TOOL_LABEL_ITEMS,
        metrics: modules['diagnostics'].state.metrics,
        petPos: modules['bubble'].state.petPos,
        petBox: overlay.boxOf('pet'),
        petEdge: modules['bubble'].state.petEdge,
        snapCount: modules['bubble'].state.snapCount,
        lastSnap: modules['bubble'].state.lastSnap,
        statusLog: modules['diagnostics'].state.statusLog.slice(-50),
        metricsLog: modules['diagnostics'].state.metricsLog.slice(-20)
      };
    },
    'config.progress': async () => {
      const settings = await read();
      return { lineProgress: modules['line-pool'].lineProgressFor(settings) };
    },
    'config.body': async args => {
      const previous = await read();
      const settings = await setBody(args && typeof args.body === 'string' ? args.body : '');
      modules['behavior'].touch();
      if (modules['behavior'].state.sleeping)
        await modules['behavior'].setSleeping(false, true);
      if (settings.sizePct !== previous.sizePct) {
        const rebuilt = await overlay.recreate(settings);
        if (!rebuilt.ok)
          await overlay.applySettings(settings);
      } else
        await overlay.applySettings(settings);
      if (settings.bubble.sizePct !== previous.bubble.sizePct) {
        await overlay.close('bubble');
        modules['bubble'].assignBubbleVisible(false);
      }
      await overlay.postSettings(settings);
      await modules['appearance'].postBubbleTheme(settings, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
      await modules['appearance'].applyPetPalette();
      if (settings.enabled && settings.body !== previous.body) {
        const greeted = await modules['behavior'].sayFromPool('boot', 3000);
        if (greeted)
          modules['behavior'].assignLastBootSayAt(Date.now());
      }
      modules['diagnostics'].logStatus('body.switched', {
        body: settings.body,
        petId: overlay.status().petId
      });
      return {
        ok: true,
        settings,
        lineDefaults: modules['line-pool'].state.lineDefaultsFor(settings),
        lineProgress: modules['line-pool'].lineProgressFor(settings),
        toolDefaults: DEFAULT_TOOL_LABELS,
        toolItems: TOOL_LABEL_ITEMS,
        overlay: overlay.status(),
        bubbleSize: {
          base: BUBBLE_BASE,
          current: bubbleDims(settings.bubble.sizePct)
        },
        bubbleBox: modules['bubble'].state.bubbleBoxReport || overlay.boxOf('bubble'),
        metrics: modules['diagnostics'].state.metrics,
        petPos: modules['bubble'].state.petPos,
        petBox: overlay.boxOf('pet'),
        petEdge: modules['bubble'].state.petEdge,
        snapCount: modules['bubble'].state.snapCount
      };
    },
    'config.set': async args => {
      const previous = await read();
      const settings = await write(args && typeof args.settings === 'object' ? args.settings : null);
      const sizeChanged = settings.sizePct !== previous.sizePct;
      const bubbleSizeChanged = settings.bubble.sizePct !== previous.bubble.sizePct;
      if (!settings.enabled) {
        await modules['bubble'].hideBubble();
        await overlay.closeAll();
      } else if (!previous.enabled) {
        await overlay.ensure(settings);
      } else if (sizeChanged) {
        const rebuilt = await overlay.recreate(settings);
        if (!rebuilt.ok)
          await overlay.applySettings(settings);
      } else
        await overlay.applySettings(settings);
      if (bubbleSizeChanged) {
        await overlay.close('bubble');
        modules['bubble'].assignBubbleVisible(false);
      }
      await overlay.postSettings(settings);
      modules['diagnostics'].logStatus('settings.posted', {
        fling: settings.behavior.fling,
        petId: overlay.status().petId
      });
      await modules['appearance'].postBubbleTheme(settings, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
      if (settings.palette !== previous.palette) {
        void modules['bubble'].showSayLine(modules['run-status'].state.voice().palette.replace('{name}', modules['appearance'].state.PALETTE_NAMES[settings.palette]), 2000, 'state');
      }
      if (!settings.behavior.statusBubble) {
        modules['bubble'].assignPendingStatus('');
        modules['bubble'].assignPendingStatusHold(0);
        await modules['bubble'].hideBubble();
      }
      await modules['behavior'].syncWhisper();
      if (settings.behavior.timerBubble !== previous.behavior.timerBubble || settings.behavior.statusBubble !== previous.behavior.statusBubble)
        await modules['timer'].syncTimerBubble();
      void modules['behavior'].scheduleSleep();
      return {
        ok: true,
        settings,
        overlay: overlay.status(),
        bubbleSize: {
          base: BUBBLE_BASE,
          current: bubbleDims(settings.bubble.sizePct)
        },
        bubbleBox: modules['bubble'].state.bubbleBoxReport || overlay.boxOf('bubble'),
        petPos: modules['bubble'].state.petPos,
        petBox: overlay.boxOf('pet'),
        petEdge: modules['bubble'].state.petEdge,
        snapCount: modules['bubble'].state.snapCount
      };
    },
    'config.reset': async () => {
      const settings = await resetAll();
      await overlay.close('bubble');
      modules['bubble'].assignBubbleVisible(false);
      const rebuilt = await overlay.recreate(settings);
      if (!rebuilt.ok)
        await overlay.applySettings(settings);
      await overlay.postSettings(settings);
      await modules['appearance'].postBubbleTheme(settings, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
      modules['bubble'].assignPendingStatus('');
      await modules['bubble'].hideBubble();
      modules['diagnostics'].writeStatusFile({
        sizePct: settings.sizePct,
        resetAt: Date.now()
      });
      return {
        ok: rebuilt.ok,
        settings,
        overlay: overlay.status(),
        bubbleSize: {
          base: BUBBLE_BASE,
          current: bubbleDims(settings.bubble.sizePct)
        },
        bubbleBox: modules['bubble'].state.bubbleBoxReport || overlay.boxOf('bubble'),
        petPos: modules['bubble'].state.petPos,
        petBox: overlay.boxOf('pet'),
        petEdge: modules['bubble'].state.petEdge,
        snapCount: modules['bubble'].state.snapCount,
        error: rebuilt.error
      };
    },
    'overlay.recreate': async () => {
      const settings = await read();
      const result = await overlay.recreate(settings);
      await overlay.postSettings(settings);
      await modules['lifecycle'].pushState();
      modules['diagnostics'].writeStatusFile({ sizePct: settings.sizePct });
      return {
        ok: result.ok,
        overlay: overlay.status(),
        petPos: modules['bubble'].state.petPos,
        petBox: overlay.boxOf('pet'),
        petEdge: modules['bubble'].state.petEdge,
        snapCount: modules['bubble'].state.snapCount,
        error: result.error
      };
    }
  };
  function initializeState() {
  }
  function mount() {
  }
  self = {
    state,
    handlers,
    initializeState,
    mount
  };
  return self;
}
