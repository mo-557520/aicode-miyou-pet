export function createModule(modules) {
  const state = {};
  let self;
  function atSideEdge() {
    return ['left', 'right', 'top', 'bottom'].includes(modules['bridge'].state.root.dataset.edge);
  }
  function clearLowPower() {
    if (self.state.lowPowerTimer !== null) {
      clearTimeout(self.state.lowPowerTimer);
      self.state.lowPowerTimer = null;
    }
    modules['bridge'].state.root.classList.remove('is-low-power');
  }
  function scheduleLowPower() {
    self.clearLowPower();
    self.state.lowPowerTimer = setTimeout(function () {
      self.state.lowPowerTimer = null;
      if (!modules['bridge'].state.root.classList.contains('is-sleeping') || modules['bridge'].state.root.classList.contains('is-thinking'))
        return;
      modules['bridge'].addRootClassList('is-low-power');
    }, self.state.LOW_POWER_DELAY);
  }
  function clearHide() {
    if (self.state.hideTimer !== null) {
      clearTimeout(self.state.hideTimer);
      self.state.hideTimer = null;
    }
    modules['bridge'].state.root.classList.remove('is-hiding');
  }
  function scheduleHide() {
    self.clearHide();
    if (modules['appearance'].state.state.behavior && modules['appearance'].state.state.behavior.edgeHide === false)
      return;
    self.state.hideTimer = setTimeout(function () {
      self.state.hideTimer = null;
      if (self.atSideEdge() && !modules['bridge'].state.root.classList.contains('is-thinking') && !modules['bridge'].state.root.classList.contains('is-alert')) {
        modules['bridge'].addRootClassList('is-hiding');
      }
    }, self.state.HIDE_DELAY);
  }
  function syncIdlePose() {
    if (modules['appearance'].state.state.behavior && modules['appearance'].state.state.behavior.edgeHide === false) {
      self.clearHide();
      return;
    }
    if (modules['bridge'].state.root.classList.contains('is-thinking') || modules['bridge'].state.root.classList.contains('is-alert')) {
      self.clearHide();
      return;
    }
    if (modules['bridge'].state.root.classList.contains('is-sleeping')) {
      if (self.state.hideTimer !== null) {
        clearTimeout(self.state.hideTimer);
        self.state.hideTimer = null;
      }
      if (self.atSideEdge())
        modules['bridge'].addRootClassList('is-hiding');
      else
        self.clearHide();
      return;
    }
    if (self.atSideEdge())
      self.scheduleHide();
    else
      self.clearHide();
  }
  function initializeState() {
    state.hideTimer = null;
    state.lowPowerTimer = null;
    state.HIDE_DELAY = 15000;
    state.LOW_POWER_DELAY = 30000;
  }
  function mount() {
  }
  self = {
    state,
    atSideEdge,
    clearLowPower,
    scheduleLowPower,
    clearHide,
    scheduleHide,
    syncIdlePose,
    initializeState,
    mount
  };
  return self;
}
