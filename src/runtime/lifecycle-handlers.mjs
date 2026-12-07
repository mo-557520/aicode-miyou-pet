import { read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'hooks.boot': async args => {
      const appVersion = args && typeof args.appVersion === 'string' ? args.appVersion : null;
      modules['lifecycle'].assignInitialized(true);
      modules['diagnostics'].logStatus('boot', {
        enabled: true,
        appVersion
      });
      const settings = await read();
      if (!settings.enabled) {
        modules['diagnostics'].writeStatusFile({
          sizePct: settings.sizePct,
          appVersion
        });
        return { logs: ['fairy disabled in settings'] };
      }
      await overlay.closeSurface('chat');
      await overlay.closeSurface('bubble');
      modules['bubble'].assignBubbleReady(false);
      modules['bubble'].assignBubbleVisible(false);
      modules['chat'].assignChatVisible(false);
      await modules['timer'].restoreTimer();
      const result = await overlay.ensure(settings);
      modules['diagnostics'].writeStatusFile({
        sizePct: settings.sizePct,
        bootAt: Date.now(),
        appVersion
      });
      if (result.ok)
        modules['lifecycle'].cancelPetRetry();
      else
        modules['lifecycle'].schedulePetRetry(true, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
      setTimeout(() => {
        if (!modules['chat'].state.chatVisible)
          void overlay.closeSurface('chat');
      }, 2500);
      modules['behavior'].startIdleLoop();
      await modules['behavior'].syncWhisper();
      void modules['behavior'].scheduleSleep();
      if (result.ok)
        modules['behavior'].sayBootLine();
      return { logs: [result.ok ? 'overlay created' : `overlay failed: ${ result.error }`] };
    },
    'hooks.enabled': async () => {
      await modules['timer'].restoreTimer();
      const result = await modules['lifecycle'].syncEnabled();
      modules['behavior'].startIdleLoop();
      await modules['behavior'].syncWhisper();
      void modules['behavior'].scheduleSleep();
      if (result.ok)
        modules['behavior'].sayBootLine();
      return result;
    },
    'hooks.disabled': async () => {
      modules['lifecycle'].cancelPetRetry();
      modules['lifecycle'].clearHold();
      modules['bubble'].clearSayTimer();
      modules['behavior'].cancelTapBubbles();
      modules['run-status'].stopStatusTicker();
      void modules['appearance'].setRetryPalette(false);
      if (modules['behavior'].state.sleepTimer !== null) {
        clearTimeout(modules['behavior'].state.sleepTimer);
        modules['behavior'].assignSleepTimer(null);
      }
      modules['run-status'].assignRunPhase('');
      modules['run-status'].assignRunStartedAt(0);
      modules['run-status'].assignRequestStartedAt(0);
      modules['run-status'].assignRunToolCount(0);
      modules['run-status'].clearActiveTools();
      modules['behavior'].stopWorkingLoop();
      modules['behavior'].stopIdleLoop();
      if (modules['behavior'].state.whisperTimer !== null) {
        clearInterval(modules['behavior'].state.whisperTimer);
        modules['behavior'].assignWhisperTimer(null);
      }
      if (modules['lifecycle'].state.statusTimer !== null) {
        clearTimeout(modules['lifecycle'].state.statusTimer);
        modules['lifecycle'].assignStatusTimer(null);
      }
      modules['behavior'].assignSleeping(false);
      await modules['timer'].cancelTimer(false);
      modules['behavior'].cancelSleepSchedule();
      await modules['bubble'].hideBubble();
      await overlay.closeAll();
      modules['bubble'].assignBubbleReady(false);
      modules['diagnostics'].writeStatusFile({});
      await modules['diagnostics'].flushStatusLog();
      return { ok: true };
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
