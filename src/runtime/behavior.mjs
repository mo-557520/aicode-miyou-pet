import { read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function touch() {
    self.state.lastActivity = Date.now();
    self.queueSleepSchedule();
  }
  function queueSleepSchedule() {
    const now = Date.now();
    if (now - self.state.sleepQueueAt < 1000)
      return;
    self.state.sleepQueueAt = now;
    void self.scheduleSleep();
  }
  function cancelSleepSchedule() {
    state.sleepSeq += 1;
    if (state.sleepTimer !== null) clearTimeout(state.sleepTimer);
    state.sleepTimer = null;
  }
  async function scheduleSleep() {
    const seq = self.state.sleepSeq += 1;
    if (self.state.sleepTimer !== null) {
      clearTimeout(self.state.sleepTimer);
      self.state.sleepTimer = null;
    }
    const settings = await read();
    if (seq !== self.state.sleepSeq || !settings.sleep.enabled)
      return;
    const wait = settings.sleep.afterMin * 60 * 1000 - (Date.now() - self.state.lastActivity);
    if (wait <= 0) {
      void self.trySleep();
      return;
    }
    self.state.sleepTimer = setTimeout(() => {
      self.state.sleepTimer = null;
      void self.trySleep();
    }, wait);
  }
  async function trySleep() {
    if (self.state.sleeping)
      return;
    if (modules['timer'].state.timerAlertActive)
      return;
    if (modules['run-status'].state.busy || modules['run-status'].state.runStartedAt > 0)
      return;
    const settings = await read();
    if (!settings.enabled || !settings.sleep.enabled)
      return;
    if (Date.now() - self.state.lastActivity < settings.sleep.afterMin * 60 * 1000) {
      void self.scheduleSleep();
      return;
    }
    modules['diagnostics'].logStatus('idle.sleep', {
      afterMin: settings.sleep.afterMin,
      idleSec: Math.round((Date.now() - self.state.lastActivity) / 1000)
    });
    await self.setSleeping(true);
  }
  async function sayFromPool(category, holdMs) {
    if (modules['timer'].state.timerAlertActive)
      return false;
    if (self.state.sleeping && category !== 'sleep' && category !== 'wake')
      return false;
    if (self.state.CASUAL_LINE_CATEGORIES.has(category) && (modules['run-status'].state.busy || modules['run-status'].state.runStartedAt > 0 || modules['bubble'].statusBubbleShowing()))
      return false;
    const settings = await read();
    return modules['bubble'].showSayLine(modules['line-pool'].pickFor(category, settings), holdMs || 3000, 'say', category);
  }
  function sayFling() {
    const now = Date.now();
    if (now - self.state.lastFlingAt < 1500)
      return;
    self.state.lastFlingAt = now;
    void self.sayFromPool('fling', 3000);
  }
  function sayBootLine() {
    const now = Date.now();
    if (now - self.state.lastBootSayAt < 5000)
      return;
    self.state.lastBootSayAt = now;
    void self.sayFromPool('boot', 3000);
  }
  async function setSleeping(on, silent) {
    if (self.state.sleeping === on)
      return;
    self.state.sleeping = on;
    if (self.state.sleepTimer !== null) {
      clearTimeout(self.state.sleepTimer);
      self.state.sleepTimer = null;
    }
    self.state.sleepSeq += 1;
    if (!on) modules['position'].updateVisualRect(null, null);
    const settings = await read();
    if (!settings.enabled) return;
    if (overlay.status().petId === null)
      await overlay.ensure(settings);
    let posted = await overlay.post({
      type: 'sleep',
      sleeping: on
    });
    if (!posted) {
      await overlay.ensure(settings);
      posted = await overlay.post({
        type: 'sleep',
        sleeping: on
      });
    }
    modules['diagnostics'].logStatus('sleep', {
      on,
      posted,
      petId: overlay.status().petId
    });
    if (!on)
      void self.scheduleSleep();
    if (silent)
      return;
    if (settings.behavior.statusBubble === false)
      return;
    await self.sayFromPool(on ? 'sleep' : 'wake', 2600);
  }
  async function wakeForTool() {
    if (self.state.sleeping)
      await self.setSleeping(false, true);
  }
  async function syncWhisper() {
    if (self.state.whisperTimer !== null) {
      clearInterval(self.state.whisperTimer);
      self.state.whisperTimer = null;
    }
    const settings = await read();
    const whisper = settings.whisper || {};
    if (!whisper.enabled)
      return;
    const seconds = Number(whisper.intervalSec) > 0 ? Number(whisper.intervalSec) : self.state.WHISPER_SECONDS_DEFAULT;
    const intervalMs = seconds * 1000;
    self.state.whisperTimer = setInterval(() => {
      const now = Date.now();
      if (modules['run-status'].state.busy || modules['run-status'].state.runStartedAt > 0 || modules['bubble'].statusBubbleShowing())
        return;
      if (now - self.state.lastActivity < intervalMs)
        return;
      if (now - self.state.lastWhisperAt < intervalMs)
        return;
      self.state.lastWhisperAt = now;
      void self.sayFromPool('random', 3000);
    }, Math.max(1000, Math.round(intervalMs / 2)));
  }
  async function startWorkingLoop() {
    self.stopWorkingLoop();
    const settings = await read();
    const sec = Number(settings.behavior ? settings.behavior.workingSec : 0);
    if (!(sec > 0))
      return;
    self.state.workingTimer = setInterval(() => {
      if (!modules['run-status'].state.busy)
        return;
      void self.sayFromPool('working', 3000);
    }, sec * 1000);
  }
  function stopWorkingLoop() {
    if (self.state.workingTimer !== null) {
      clearInterval(self.state.workingTimer);
      self.state.workingTimer = null;
    }
  }
  function startIdleLoop() {
    if (self.state.idleTimer !== null)
      return;
    self.state.idleTimer = setInterval(() => {
      const now = Date.now();
      void (async () => {
        const settings = await read();
        modules['diagnostics'].logStatus('idle.tick', {
          idleSec: Math.round((now - self.state.lastActivity) / 1000),
          afterMin: settings.sleep.afterMin,
          sleeping: self.state.sleeping,
          enabled: settings.sleep.enabled
        });
        if (settings.sleep.enabled && !modules['timer'].state.timerAlertActive && !modules['run-status'].state.busy && modules['run-status'].state.runStartedAt <= 0 && !self.state.sleeping && now - self.state.lastActivity >= settings.sleep.afterMin * 60 * 1000) {
          await self.setSleeping(true);
          return;
        }
        if (self.state.sleeping)
          return;
        if (modules['run-status'].state.busy || modules['run-status'].state.runStartedAt > 0 || modules['bubble'].statusBubbleShowing())
          return;
        if (now - self.state.lastActivity < self.state.IDLE_MINUTES * 60 * 1000)
          return;
        if (now - self.state.lastIdleAt < self.state.IDLE_MINUTES * 60 * 1000)
          return;
        self.state.lastIdleAt = now;
        await self.sayFromPool(modules['line-pool'].hourCategory(), 3000);
      })();
    }, 10 * 1000);
  }
  function stopIdleLoop() {
    if (self.state.idleTimer !== null) {
      clearInterval(self.state.idleTimer);
      self.state.idleTimer = null;
    }
  }
  function queueTapBubbles() {
    self.state.tapBatchCount += 1;
    if (self.state.tapBatchTimer !== null)
      clearTimeout(self.state.tapBatchTimer);
    self.state.tapBatchTimer = setTimeout(() => {
      self.state.tapBatchTimer = null;
      void self.flushTapBubbles();
    }, self.state.TAP_MERGE_MS);
  }
  async function flushTapBubbles() {
    const count = self.state.tapBatchCount;
    self.state.tapBatchCount = 0;
    modules['diagnostics'].logStatus('tap.flush', { count });
    if (count <= 0)
      return;
    if (count >= 2) {
      await self.sayFromPool('tap_many', 3000);
      return;
    }
    const settings = await read();
    if (settings.behavior.clickSpeak === false)
      return;
    await modules['bubble'].showSayLine(modules['line-pool'].randomLine(settings), 3000, 'say', 'tap');
  }
  function cancelTapBubbles() {
    if (self.state.tapBatchTimer !== null) {
      clearTimeout(self.state.tapBatchTimer);
      self.state.tapBatchTimer = null;
    }
    self.state.tapBatchCount = 0;
  }
  function initializeState() {
    state.WORK_WARNING_MS = 3000;
    state.TYPE_MS_PER_CHAR = 45;
    state.TAP_MERGE_MS = 240;
    state.GREET_COOLDOWN_MS = 30 * 1000;
    state.IDLE_MINUTES = 30;
    state.WHISPER_SECONDS_DEFAULT = 60;
    state.CASUAL_LINE_CATEGORIES = new Set([
      'random',
      'morning',
      'evening',
      'late_night'
    ]);
    state.lastActivity = Date.now();
    state.tapBatchCount = 0;
    state.tapBatchTimer = null;
    state.workingTimer = null;
    state.idleTimer = null;
    state.sleepTimer = null;
    state.sleepSeq = 0;
    state.sleepQueueAt = 0;
    state.whisperTimer = null;
    state.lastIdleAt = 0;
    state.sleeping = false;
    state.lastGreetAt = 0;
    state.lastWhisperAt = 0;
    state.lastFlingAt = 0;
    state.lastBootSayAt = 0;
  }
  function mount() {
  }
  function assignSleepTimer(value) { state.sleepTimer = value; return value; }
  function assignWhisperTimer(value) { state.whisperTimer = value; return value; }
  function assignSleeping(value) { state.sleeping = value; return value; }
  function assignLastBootSayAt(value) { state.lastBootSayAt = value; return value; }
  function assignLastGreetAt(value) { state.lastGreetAt = value; return value; }
  self = {
    cancelSleepSchedule,
    assignSleepTimer,
    assignWhisperTimer,
    assignSleeping,
    assignLastBootSayAt,
    assignLastGreetAt,

    state,
    touch,
    queueSleepSchedule,
    scheduleSleep,
    trySleep,
    sayFromPool,
    sayFling,
    sayBootLine,
    setSleeping,
    wakeForTool,
    syncWhisper,
    startWorkingLoop,
    stopWorkingLoop,
    startIdleLoop,
    stopIdleLoop,
    queueTapBubbles,
    flushTapBubbles,
    cancelTapBubbles,
    initializeState,
    mount
  };
  return self;
}
