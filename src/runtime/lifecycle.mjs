import { patch, read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  let lastStateKey = '';
  let lastStateTarget = null;
  async function pushState(force = false) {
    const message = {
      type: 'state',
      busy: self.state.busyNow() || modules['bubble'].statusBubbleShowing(),
      sleeping: modules['behavior'].state.sleeping
    };
    const target = overlay.status().petId;
    const key = JSON.stringify(message);
    if (!force && target !== null && target === lastStateTarget && key === lastStateKey) return;
    const posted = await overlay.post(message);
    if (posted && target !== null) { lastStateTarget = target; lastStateKey = key; }
    else { lastStateTarget = null; lastStateKey = ''; }
  }
  async function pushSettings() {
    const settings = await read();
    await overlay.postSettings(settings);
    await modules['appearance'].postBubbleTheme(settings, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
    return settings;
  }
  function clearHold() {
    if (self.state.holdTimer !== null) {
      clearTimeout(self.state.holdTimer);
      self.state.holdTimer = null;
    }
  }
  async function scheduleHold() {
    self.clearHold();
    const settings = await read();
    if (settings.work.holdMs <= 0) {
      modules['run-status'].assignBusy(false);
      await self.pushState();
      modules['behavior'].touch();
      return;
    }
    self.state.holdTimer = setTimeout(() => {
      self.state.holdTimer = null;
      modules['run-status'].assignBusy(false);
      void self.pushState();
      modules['behavior'].touch();
    }, settings.work.holdMs);
  }
  async function syncEnabled() {
    const settings = await read();
    if (!settings.enabled) {
      self.cancelPetRetry();
      await modules['bubble'].hideBubble();
      await overlay.closeAll();
      modules['diagnostics'].writeStatusFile({ sizePct: settings.sizePct });
      return {
        ok: true,
        visible: false
      };
    }
    const result = await overlay.ensure(settings);
    modules['diagnostics'].writeStatusFile({ sizePct: settings.sizePct });
    if (result.ok)
      self.cancelPetRetry();
    else
      self.schedulePetRetry(true, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
    return {
      ok: result.ok,
      visible: result.ok,
      error: result.error
    };
  }
  async function applyVisibility(next) {
    await patch({ enabled: next });
    return self.syncEnabled();
  }
  function cancelPetRetry() {
    if (self.state.petRetryTimer !== null) {
      clearTimeout(self.state.petRetryTimer);
      self.state.petRetryTimer = null;
    }
    self.state.petRetryCount = 0;
    self.state.petRetryGreet = false;
  }
  function schedulePetRetry(greet, minDelay) {
    if (self.state.petRetryTimer !== null)
      return;
    if (greet)
      self.state.petRetryGreet = true;
    const base = self.state.PET_RETRY_DELAYS[Math.min(self.state.petRetryCount, self.state.PET_RETRY_DELAYS.length - 1)];
    const delay = Math.max(base, minDelay || 0);
    self.state.petRetryTimer = setTimeout(() => {
      self.state.petRetryTimer = null;
      void self.retryPetOverlay();
    }, delay);
  }
  async function retryPetOverlay() {
    if (self.state.petRetryRunning)
      return;
    self.state.petRetryRunning = true;
    try {
      const settings = await read();
      if (!settings.enabled) {
        self.cancelPetRetry();
        modules['diagnostics'].writeStatusFile({ sizePct: settings.sizePct });
        return;
      }
      if (overlay.status().petId !== null) {
        self.cancelPetRetry();
        return;
      }
      self.state.petRetryCount += 1;
      const result = await overlay.ensure(settings);
      modules['diagnostics'].logStatus('overlay.retry', {
        attempt: self.state.petRetryCount,
        ok: result.ok,
        error: result.error || null
      });
      modules['diagnostics'].writeStatusFile({
        sizePct: settings.sizePct,
        retry: self.state.petRetryCount
      });
      if (!result.ok) {
        self.schedulePetRetry(false, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
        return;
      }
      const greet = self.state.petRetryGreet;
      self.cancelPetRetry();
      await overlay.postSettings(settings);
      await modules['appearance'].applyPetPalette();
      await self.pushState();
      if (greet)
        modules['behavior'].sayBootLine();
    } finally {
      self.state.petRetryRunning = false;
    }
  }
  async function initialize() {
    try { await modules['timer'].restoreTimer(); }
    catch (error) { modules['diagnostics'].logStatus('timer.restoreFailed', { error: String(error.code || error.message || error) }); }
    if (self.state.initialized)
      return;
    self.state.initialized = true;
    modules['behavior'].startIdleLoop();
    await modules['behavior'].syncWhisper();
    void modules['behavior'].scheduleSleep();
    const settings = await read();
    await overlay.postSettings(settings);
    if (settings.enabled && overlay.status().petId === null)
      self.schedulePetRetry(false);
  }
  function initializeState() {
    state.holdTimer = null;
    state.previewUntil = 0;
    state.previewTimer = null;
    state.statusTimer = null;
    state.busyNow = () => modules['run-status'].state.busy || Date.now() < self.state.previewUntil;
    state.PET_RETRY_DELAYS = [
      800,
      1600,
      3200,
      6400,
      12000,
      20000,
      30000
    ];
    state.petRetryTimer = null;
    state.petRetryCount = 0;
    state.petRetryGreet = false;
    state.petRetryRunning = false;
    state.initialized = false;
  }
  function mount() {
  }
  function assignInitialized(value) { state.initialized = value; return value; }
  function assignStatusTimer(value) { state.statusTimer = value; return value; }
  function assignPreviewUntil(value) { state.previewUntil = value; return value; }
  function assignPreviewTimer(value) { state.previewTimer = value; return value; }
  self = {
    assignInitialized,
    assignStatusTimer,
    assignPreviewUntil,
    assignPreviewTimer,

    state,
    pushState,
    pushSettings,
    clearHold,
    scheduleHold,
    syncEnabled,
    applyVisibility,
    cancelPetRetry,
    schedulePetRetry,
    retryPetOverlay,
    initialize,
    initializeState,
    mount
  };
  return self;
}
