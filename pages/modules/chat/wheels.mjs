export function createModule(modules) {
  const state = {};
  let self;
  function wheelRow() {
    var probe = self.state.wheelHour === null ? null : self.state.wheelHour.querySelector('.wheel-item');
    var height = probe === null ? 0 : probe.getBoundingClientRect().height;
    return height > 0 ? height : 34;
  }
  function wheelKey(wheel) {
    if (wheel === self.state.wheelHour)
      return 'hour';
    if (wheel === self.state.wheelMinute)
      return 'minute';
    return 'second';
  }
  function applyWheel(wheel, index) {
    if (wheel === null)
      return;
    var max = Number(wheel.getAttribute('data-max'));
    var value = Math.max(0, Math.min(max, Number(index) || 0));
    wheel.scrollTop = value * self.wheelRow();
    self.markWheel(wheel);
  }
  function restoreWheels() {
    self.state.wheelRestoring = true;
    self.applyWheel(self.state.wheelHour, self.state.wheelSelection.hour);
    self.applyWheel(self.state.wheelMinute, self.state.wheelSelection.minute);
    self.applyWheel(self.state.wheelSecond, self.state.wheelSelection.second);
    setTimeout(function () {
      self.state.wheelRestoring = false;
      self.syncTimerFromWheels();
    }, 160);
  }
  function wheelValue(wheel) {
    if (wheel === null)
      return 0;
    var max = Number(wheel.getAttribute('data-max'));
    var index = Math.round(wheel.scrollTop / self.wheelRow());
    if (!isFinite(index))
      index = 0;
    return Math.max(0, Math.min(max, index));
  }
  function syncTimerFromWheels() {
    modules['timer'].assignTimerSeconds(self.state.wheelSelection.hour * 3600 + self.state.wheelSelection.minute * 60 + self.state.wheelSelection.second);
    if (modules['timer'].state.timerEnd === 0)
      modules['timer'].tick();
  }
  function markWheel(wheel) {
    if (wheel === null)
      return;
    var index = self.wheelValue(wheel);
    wheel._index = index;
    var items = wheel.querySelectorAll('.wheel-item');
    Array.prototype.forEach.call(items, function (node, i) {
      node.classList.toggle('is-sel', i === index);
    });
  }
  function buildWheel(wheel) {
    if (wheel === null)
      return;
    var max = Number(wheel.getAttribute('data-max'));
    var top = document.createElement('div');
    top.className = 'wheel-spacer';
    wheel.appendChild(top);
    for (var i = 0; i <= max; i += 1) {
      var item = document.createElement('div');
      item.className = 'wheel-item';
      item.textContent = (i < 10 ? '0' : '') + i;
      wheel.appendChild(item);
    }
    var bottom = document.createElement('div');
    bottom.className = 'wheel-spacer';
    wheel.appendChild(bottom);
    var pending = false;
    wheel.addEventListener('pointerdown', function () {
      self.state.wheelTouched = true;
    });
    wheel.addEventListener('touchstart', function () {
      self.state.wheelTouched = true;
    }, { passive: true });
    wheel.addEventListener('scroll', function () {
      if (pending)
        return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        self.markWheel(wheel);
        if (self.state.wheelTouched && !self.state.wheelRestoring)
          self.state.wheelSelection[self.wheelKey(wheel)] = self.wheelValue(wheel);
        self.syncTimerFromWheels();
      });
    }, { passive: true });
    self.markWheel(wheel);
  }
  function setWheel(wheel, value) {
    if (wheel === null)
      return;
    var max = Number(wheel.getAttribute('data-max'));
    var index = Math.max(0, Math.min(max, Number(value) || 0));
    self.state.wheelSelection[self.wheelKey(wheel)] = index;
    wheel.scrollTop = index * self.wheelRow();
    self.markWheel(wheel);
  }
  function initializeState() {
    state.wheelHour = modules['bridge'].state.el('wheel-hour');
    state.wheelMinute = modules['bridge'].state.el('wheel-minute');
    state.wheelSecond = modules['bridge'].state.el('wheel-second');
    state.wheelSelection = {
      hour: 0,
      minute: 10,
      second: 0
    };
    state.wheelRestoring = false;
    state.wheelTouched = false;
  }
  function mount() {
    self.buildWheel(self.state.wheelHour);
    self.buildWheel(self.state.wheelMinute);
    self.buildWheel(self.state.wheelSecond);
    self.state.wheelRestoring = true;
    self.setWheel(self.state.wheelHour, 0);
    self.setWheel(self.state.wheelMinute, 10);
    self.setWheel(self.state.wheelSecond, 0);
    modules['timer'].assignTimerSeconds(600);
    modules['timer'].tick();
    setTimeout(function () {
      self.state.wheelRestoring = false;
      self.restoreWheels();
    }, 200);
  }
  self = {
    state,
    wheelRow,
    wheelKey,
    applyWheel,
    restoreWheels,
    wheelValue,
    syncTimerFromWheels,
    markWheel,
    buildWheel,
    setWheel,
    initializeState,
    mount
  };
  return self;
}
