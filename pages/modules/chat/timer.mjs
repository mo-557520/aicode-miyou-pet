export function createModule(modules) {
  const state = {};
  let self;
  function formatClock(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    var h = Math.floor(total / 3600);
    var m = Math.floor(total % 3600 / 60);
    var s = total % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var ss = (s < 10 ? '0' : '') + s;
    return h > 0 ? (h < 10 ? '0' : '') + h + ':' + mm + ':' + ss : mm + ':' + ss;
  }
  function setTimerMode(mode) {
    if (self.state.timerPicker !== null)
      self.state.timerPicker.classList.toggle('hidden', mode !== 'picker');
    if (self.state.timerRun !== null)
      self.state.timerRun.classList.toggle('hidden', mode !== 'run');
    if (mode === 'picker') {
      requestAnimationFrame(function () {
        requestAnimationFrame(modules['wheels'].restoreWheels);
      });
    }
  }
  function renderPauseButton() {
    if (self.state.pauseBtn !== null)
      self.state.pauseBtn.textContent = self.state.timerPaused ? '继续' : '暂停';
  }
  function timerLeft() {
    if (!self.state.timerRunning)
      return self.state.timerSeconds * 1000;
    if (self.state.timerPaused)
      return self.state.timerPausedMs;
    return Math.max(0, self.state.timerEnd - Date.now());
  }
  function renderRing(left) {
    if (self.state.ringTime !== null)
      self.state.ringTime.textContent = self.formatClock(left);
    if (self.state.ringLabel !== null)
      self.state.ringLabel.textContent = self.state.timerPaused ? '已暂停' : '倒计时';
    if (self.state.timerRun !== null)
      self.state.timerRun.classList.toggle('paused', self.state.timerPaused);
    if (self.state.ringProgress !== null) {
      var total = self.state.timerTotalMs > 0 ? self.state.timerTotalMs : left;
      var fraction = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
      var circumference = 2 * Math.PI * 52;
      self.state.ringProgress.style.strokeDashoffset = String(circumference * (1 - fraction));
    }
  }
  function tick() {
    var left = self.timerLeft();
    self.state.clock.textContent = self.formatClock(left);
    if (self.state.timerRunning)
      self.renderRing(left);
    self.syncTick();
  }
  function stopTick() {
    if (self.state.tickTimer === null)
      return;
    clearInterval(self.state.tickTimer);
    self.state.tickTimer = null;
  }
  function syncTick() {
    var needed = modules['views'].state.chatVisible && !document.hidden && modules['views'].state.currentView === 'timer' && self.state.timerRunning && !self.state.timerPaused && self.state.timerEnd > Date.now();
    if (!needed) {
      self.stopTick();
      return;
    }
    if (self.state.tickTimer === null)
      self.state.tickTimer = setInterval(self.tick, 500);
  }
  function initializeState() {
    state.clock = modules['bridge'].state.el('clock');
    state.timerPicker = modules['bridge'].state.el('timer-picker');
    state.timerRun = modules['bridge'].state.el('timer-run');
    state.ringProgress = modules['bridge'].state.el('ring-progress');
    state.ringTime = modules['bridge'].state.el('ring-time');
    state.ringLabel = modules['bridge'].state.el('ring-label');
    state.pauseBtn = modules['bridge'].state.el('timer-pause');
    state.timerSeconds = 600;
    state.timerEnd = 0;
    state.timerRunning = false;
    state.timerPaused = false;
    state.timerPausedMs = 0;
    state.timerTotalMs = 0;
    state.tickTimer = null;
  }
  let finishTimer = null;
  let finishArmed = false;
  function disarmFinish() {
    finishArmed = false;
    if (finishTimer !== null) clearTimeout(finishTimer);
    finishTimer = null;
    const button = modules['bridge'].state.el('timer-due');
    if (button) button.textContent = '立即结束';
  }
  function mount() {
    modules['bridge'].state.el('timer-start').addEventListener('click', function () {
      modules['wheels'].syncTimerFromWheels();
      if (self.state.timerSeconds <= 0) {
        modules['views'].setStatus('先把时间拨到 0 以上');
        return;
      }
      self.state.timerTotalMs = self.state.timerSeconds * 1000;
      self.state.timerRunning = true;
      self.state.timerPaused = false;
      self.state.timerPausedMs = 0;
      self.state.timerEnd = Date.now() + self.state.timerTotalMs;
      self.setTimerMode('run');
      self.renderPauseButton();
      self.tick();
      modules['bridge'].post({
        type: 'tool.timer',
        seconds: self.state.timerSeconds
      });
    });
    modules['bridge'].state.el('timer-reset').addEventListener('click', function () {
      modules['wheels'].setWheel(modules['wheels'].state.wheelHour, 0);
      modules['wheels'].setWheel(modules['wheels'].state.wheelMinute, 0);
      modules['wheels'].setWheel(modules['wheels'].state.wheelSecond, 0);
      self.state.timerSeconds = 0;
      self.tick();
    });
    modules['bridge'].state.el('timer-pause').addEventListener('click', function () {
      if (!self.state.timerRunning)
        return;
      if (self.state.timerPaused) {
        self.state.timerEnd = Date.now() + self.state.timerPausedMs;
        self.state.timerPaused = false;
        modules['bridge'].post({
          type: 'tool.timerControl',
          action: 'resume'
        });
      } else {
        self.state.timerPausedMs = Math.max(0, self.state.timerEnd - Date.now());
        self.state.timerPaused = true;
        self.state.timerEnd = 0;
        modules['bridge'].post({
          type: 'tool.timerControl',
          action: 'pause'
        });
      }
      self.renderPauseButton();
      self.tick();
    });
    modules['bridge'].state.el('timer-close').addEventListener('click', function () {
      disarmFinish();
      self.state.timerRunning = false;
      self.state.timerPaused = false;
      self.state.timerPausedMs = 0;
      self.state.timerTotalMs = 0;
      self.state.timerEnd = 0;
      self.setTimerMode('picker');
      self.tick();
      modules['bridge'].post({
        type: 'tool.timerControl',
        action: 'cancel'
      });
    });
    modules['bridge'].state.el('timer-extend').addEventListener('click', function () {
      if (!self.state.timerRunning)
        return;
      if (self.state.timerPaused) {
        self.state.timerPausedMs += 60 * 1000;
      } else {
        self.state.timerEnd += 60 * 1000;
      }
      self.state.timerTotalMs += 60 * 1000;
      self.tick();
      modules['bridge'].post({
        type: 'tool.timerControl',
        action: 'extend',
        seconds: 60
      });
    });
    modules['bridge'].state.el('timer-due').addEventListener('click', function () {
      if (!self.state.timerRunning) return;
      if (!finishArmed) {
        finishArmed = true;
        modules['bridge'].state.el('timer-due').textContent = '再点确认结束';
        finishTimer = setTimeout(disarmFinish, 4000);
        return;
      }
      disarmFinish();
      self.state.timerEnd = Date.now();
      if (self.state.timerPaused) {
        self.state.timerPaused = false;
        self.state.timerPausedMs = 0;
        self.renderPauseButton();
      }
      self.tick();
      modules['bridge'].post({
        type: 'tool.timerControl',
        action: 'due'
      });
    });
  }
  function assignTimerSeconds(value) { state.timerSeconds = value; return value; }
  function assignTimerRunning(value) { state.timerRunning = value; return value; }
  function assignTimerTotalMs(value) { state.timerTotalMs = value; return value; }
  function assignTimerPaused(value) { state.timerPaused = value; return value; }
  function assignTimerPausedMs(value) { state.timerPausedMs = value; return value; }
  function assignTimerEnd(value) { state.timerEnd = value; return value; }
  self = {
    disarmFinish,
    assignTimerSeconds,
    assignTimerRunning,
    assignTimerTotalMs,
    assignTimerPaused,
    assignTimerPausedMs,
    assignTimerEnd,

    state,
    formatClock,
    setTimerMode,
    renderPauseButton,
    timerLeft,
    renderRing,
    tick,
    stopTick,
    syncTick,
    initializeState,
    mount
  };
  return self;
}
