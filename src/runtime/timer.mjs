import { hostCall } from '@jieapi/plugin-sdk';
import { createTimerStore } from '../timer-store.mjs';
import { read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const timerStore = createTimerStore(hostCall);
  let restorePromise = null;
  let restored = false;
  let operationQueue = Promise.resolve();
  function queueOperation(run) {
    const next = operationQueue.then(async () => { await restoreTimer(); return run(); });
    operationQueue = next.catch(() => {});
    return next;
  }
  function snapshot() {
    if (state.alertPending) return { rev: 1, phase: 'alert' };
    if (state.toolTimerPaused) return { rev: 1, phase: 'paused', remainingMs: state.toolTimerRemainingMs };
    if (state.toolTimerEndsAt > 0) return { rev: 1, phase: 'running', endsAt: state.toolTimerEndsAt };
    return { rev: 1, phase: 'idle' };
  }
  async function persistTimer() {
    try { await timerStore.save(snapshot()); }
    catch (error) {
      modules['diagnostics'].logStatus('timer.persistFailed', { error: String(error.code || error.message || error) });
      await modules['chat'].pushToolState('计时状态保存失败，重载后可能无法正确恢复');
      throw error;
    }
  }
  async function restoreTimer() {
    if (restorePromise !== null) return restorePromise;
    if (restored) return;
    restorePromise = (async () => {
      const record = await timerStore.load();
      restored = true;
      if (!record || record.phase === 'idle') return;
      if (record.phase === 'paused') {
        state.toolTimerPaused = true;
        state.toolTimerRemainingMs = record.remainingMs;
        state.toolTimerMinutes = record.remainingMs / 60000;
      } else if (record.phase === 'running' && record.endsAt > Date.now()) {
        armToolTimer(record.endsAt - Date.now());
      } else {
        state.alertPending = true;
        await timerStore.save({ rev: 1, phase: 'alert' });
        await presentTimerDone();
      }
      if (record.phase === 'paused' || record.phase === 'running' && record.endsAt > Date.now()) await self.syncTimerBubble();
    })().finally(() => { restorePromise = null; });
    return restorePromise;
  }
  function timerText(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor(total % 3600 / 60);
    const s = total % 60;
    const mm = (m < 10 ? '0' : '') + m;
    const ss = (s < 10 ? '0' : '') + s;
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }
  function clearTimerBubbleTick() {
    if (self.state.timerBubbleTimer !== null) {
      clearInterval(self.state.timerBubbleTimer);
      self.state.timerBubbleTimer = null;
    }
  }
  async function hideTimerBubble() {
    self.clearTimerBubbleTick();
    if (!self.state.timerBubbleShowing)
      return;
    self.state.timerBubbleShowing = false;
    if (modules['bubble'].state.statusShownText.indexOf(modules['run-status'].state.voice().countdown.split('{time}')[0]) === 0)
      await modules['bubble'].hideBubble();
  }
  async function paintTimerBubble() {
    if (self.state.toolTimerEndsAt <= 0)
      return;
    const left = self.state.toolTimerEndsAt - Date.now();
    if (left <= 0)
      return;
    self.state.timerBubbleShowing = true;
    await modules['bubble'].showStatusBubble(modules['run-status'].state.voice().countdown.replace('{time}', self.timerText(left)), 0);
  }
  async function syncTimerBubble() {
    self.clearTimerBubbleTick();
    const settings = await read();
    const active = self.state.toolTimerEndsAt > 0 || self.state.toolTimerPaused && self.state.toolTimerRemainingMs > 0;
    const enabled = settings.behavior.timerBubble === true && settings.behavior.statusBubble !== false && active;
    if (!enabled) {
      await self.hideTimerBubble();
      return;
    }
    if (self.state.toolTimerPaused) {
      self.state.timerBubbleShowing = true;
      await modules['bubble'].showStatusBubble(modules['run-status'].state.voice().countdownPaused.replace('{time}', self.timerText(self.state.toolTimerRemainingMs)), 0);
      return;
    }
    await self.paintTimerBubble();
    self.state.timerBubbleTimer = setInterval(() => {
      void self.paintTimerBubble();
    }, 1000);
  }
  function clearToolTimer() {
    if (self.state.toolTimer !== null) {
      clearTimeout(self.state.toolTimer);
      self.state.toolTimer = null;
    }
    self.state.toolTimerMinutes = 0;
    self.state.toolTimerEndsAt = 0;
    self.state.toolTimerPaused = false;
    self.state.toolTimerRemainingMs = 0;
    self.clearTimerBubbleTick();
    void self.hideTimerBubble();
  }
  async function completeTimer() {
    if (state.toolTimerEndsAt <= 0 && !state.toolTimerPaused) return;
    clearToolTimer();
    state.alertPending = true;
    try { await persistTimer(); } finally { await presentTimerDone(); }
  }
  function onToolTimerDone(expectedEndsAt) {
    return queueOperation(async () => {
      if (typeof expectedEndsAt === 'number' && (state.toolTimerPaused || state.toolTimerEndsAt !== expectedEndsAt)) return;
      await completeTimer();
    });
  }
  async function presentTimerDone() {
    if (modules['behavior'].state.sleeping) await modules['behavior'].setSleeping(false, true);
    await self.setTimerAlert(true);
    const settings = await read();
    const line = modules['line-pool'].pickFor('timer_done', settings);
    await modules['chat'].pushToolState(modules['run-status'].state.voice().timerDone);
    if (settings.behavior.statusBubble !== false) {
      await modules['bubble'].showSayLine(line + '\n点击桌宠确认', 0, 'say');
      await modules['appearance'].postBubbleTheme(settings, true);
      await overlay.post({ type: 'bubble.alert', on: true }, 'bubble');
    }
  }
  async function setTimerAlert(on, scheduleIdle = true) {
    if (self.state.timerAlertActive === on)
      return;
    self.state.timerAlertActive = on;
    await modules['appearance'].applyPetPalette();
    await overlay.post(on ? {
      type: 'alert',
      ms: 0
    } : {
      type: 'alert',
      active: false
    });
    await overlay.post({
      type: 'bubble.alert',
      on
    }, 'bubble');
    if (!on && scheduleIdle)
      void modules['behavior'].scheduleSleep();
  }
  async function clearTimerAlertInternal(scheduleIdle = true) {
    const wasActive = self.state.timerAlertActive;
    self.state.alertPending = false;
    await persistTimer();
    await self.setTimerAlert(false, scheduleIdle);
    if (wasActive)
      await modules['bubble'].hideBubble();
  }
  async function setTaskAlert(kind, on) {
    if (on) {
      self.state.taskAlertActive = true;
      self.state.taskAlertKind = kind;
      if (kind === 'error') {
        await overlay.post({
          type: 'alert',
          ms: 0
        });
        await overlay.post({
          type: 'bubble.alert',
          on: true
        }, 'bubble');
      } else {
        await overlay.post({
          type: 'alert',
          ms: 3000
        });
      }
    } else {
      self.state.taskAlertActive = false;
      self.state.taskAlertKind = '';
      await overlay.post({
        type: 'alert',
        active: false
      });
      await overlay.post({
        type: 'bubble.alert',
        on: false
      }, 'bubble');
    }
  }
  async function clearTaskAlert() {
    if (!self.state.taskAlertActive)
      return;
    await self.setTaskAlert('', false);
  }
  function armToolTimer(ms) {
    const duration = Math.max(0, Number(ms) || 0);
    self.state.toolTimerPaused = false;
    self.state.toolTimerRemainingMs = 0;
    self.state.toolTimerEndsAt = Date.now() + duration;
    self.state.toolTimerMinutes = duration / 60000;
    const expectedEndsAt = self.state.toolTimerEndsAt;
    self.state.toolTimer = setTimeout(() => { void self.onToolTimerDone(expectedEndsAt).catch(() => {}); }, duration);
  }
  async function pauseToolTimerInternal() {
    if (self.state.toolTimer === null || self.state.toolTimerEndsAt <= 0)
      return;
    const left = Math.max(0, self.state.toolTimerEndsAt - Date.now());
    if (left === 0) { await completeTimer(); return; }
    clearTimeout(self.state.toolTimer);
    self.state.toolTimer = null;
    self.state.toolTimerPaused = true;
    self.state.toolTimerRemainingMs = left;
    self.state.toolTimerEndsAt = 0;
    self.state.toolTimerMinutes = left / 60000;
    self.clearTimerBubbleTick();
    if (self.state.timerBubbleShowing) {
      await modules['bubble'].showStatusBubble(modules['run-status'].state.voice().countdownPaused.replace('{time}', self.timerText(left)), 0);
    }
    await persistTimer();
    await modules['chat'].postToolState();
  }
  async function resumeToolTimerInternal() {
    if (!self.state.toolTimerPaused || self.state.toolTimerRemainingMs <= 0)
      return;
    self.armToolTimer(self.state.toolTimerRemainingMs);
    await persistTimer();
    await self.syncTimerBubble();
    await modules['chat'].postToolState();
  }
  async function startToolTimerInternal(seconds) {
    self.clearToolTimer();
    await clearTimerAlertInternal();
    if (!(seconds > 0)) {
      await modules['chat'].pushToolState(modules['run-status'].state.voice().timerCancelled);
      return;
    }
    self.armToolTimer(seconds * 1000);
    await persistTimer();
    const label = seconds >= 3600 ? Math.floor(seconds / 3600) + ' 小时 ' + Math.round(seconds % 3600 / 60) + ' 分钟' : seconds >= 60 ? Math.round(seconds / 60) + ' 分钟' : seconds + ' 秒';
    await modules['chat'].pushToolState(modules['run-status'].state.voice().timerStarted.replace('{label}', label));
    await self.syncTimerBubble();
  }
  function pauseToolTimer() { return queueOperation(pauseToolTimerInternal); }
  function resumeToolTimer() { return queueOperation(resumeToolTimerInternal); }
  function startToolTimer(seconds) { return queueOperation(() => startToolTimerInternal(seconds)); }
  function clearTimerAlert() { return queueOperation(clearTimerAlertInternal); }
  function cancelTimer(scheduleIdle = true) {
    const next = operationQueue.then(async () => {
      if (restorePromise !== null) await restorePromise.catch(() => {});
      restored = true;
      clearToolTimer();
      await clearTimerAlertInternal(scheduleIdle);
      await persistTimer();
    });
    operationQueue = next.catch(() => {});
    return next;
  }
  function extendTimer(seconds) {
    return queueOperation(async () => {
      if (state.toolTimerPaused && state.toolTimerRemainingMs > 0) state.toolTimerRemainingMs += seconds * 1000;
      else if (state.toolTimerEndsAt > 0) {
        const end = state.toolTimerEndsAt + seconds * 1000;
        if (state.toolTimer !== null) clearTimeout(state.toolTimer);
        armToolTimer(Math.max(0, end - Date.now()));
      } else return;
      await persistTimer();
      await syncTimerBubble();
      await modules['chat'].postToolState();
    });
  }
  function initializeState() {
    state.toolTimer = null;
    state.toolTimerMinutes = 0;
    state.toolTimerEndsAt = 0;
    state.toolTimerPaused = false;
    state.toolTimerRemainingMs = 0;
    state.timerBubbleTimer = null;
    state.timerBubbleShowing = false;
    state.alertPending = false;
    state.timerAlertActive = false;
    state.taskAlertActive = false;
    state.taskAlertKind = '';
  }
  function mount() {
  }
  function assignToolTimerRemainingMs(value) { state.toolTimerRemainingMs = value; return value; }
  function assignToolTimerEndsAt(value) { state.toolTimerEndsAt = value; return value; }
  function assignToolTimer(value) { state.toolTimer = value; return value; }
  self = {
    restoreTimer,
    cancelTimer,
    extendTimer,
    assignToolTimerRemainingMs,
    assignToolTimerEndsAt,
    assignToolTimer,

    state,
    timerText,
    clearTimerBubbleTick,
    hideTimerBubble,
    paintTimerBubble,
    syncTimerBubble,
    clearToolTimer,
    onToolTimerDone,
    setTimerAlert,
    clearTimerAlert,
    setTaskAlert,
    clearTaskAlert,
    armToolTimer,
    pauseToolTimer,
    resumeToolTimer,
    startToolTimer,
    initializeState,
    mount
  };
  return self;
}
