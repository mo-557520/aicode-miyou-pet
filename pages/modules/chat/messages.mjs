export function createModule(modules) {
  const state = {};
  let self;
  function applyState(message) {
    if (message.settings !== undefined && message.settings !== null)
      modules['views'].assignSettings(message.settings);
    if (message.run !== undefined && message.run !== null)
      modules['views'].assignRun(message.run);
    if (typeof message.version === 'string')
      modules['views'].assignVersion(message.version);
    if (message.settings !== undefined && message.settings !== null && typeof message.settings.body === 'string') {
      modules['views'].assignCurrentBody(message.settings.body === 'paimon' ? 'paimon' : 'fairy');
    }
    if (typeof message.petVisible === 'boolean')
      modules['views'].assignPetVisible(message.petVisible);
    if (message.pos !== undefined)
      modules['views'].assignPetPos(message.pos);
    if (message.edge !== undefined)
      modules['views'].assignPetEdge(message.edge);
    if (typeof message.snaps === 'number')
      modules['views'].assignSnapCount(message.snaps);
    if (message.timerActive === true) {
      var minutes = Number(message.timerMinutes) > 0 ? Number(message.timerMinutes) : modules['timer'].state.timerSeconds / 60;
      var leftMs = minutes * 60 * 1000;
      modules['timer'].assignTimerRunning(true);
      modules['timer'].assignTimerTotalMs(Math.max(modules['timer'].state.timerTotalMs, leftMs));
      if (message.timerPaused === true) {
        modules['timer'].assignTimerPaused(true);
        modules['timer'].assignTimerPausedMs(leftMs);
        modules['timer'].assignTimerEnd(0);
      } else {
        modules['timer'].assignTimerPaused(false);
        modules['timer'].assignTimerPausedMs(0);
        if (Number.isFinite(message.timerEndsAt) && message.timerEndsAt > 0) modules['timer'].assignTimerEnd(message.timerEndsAt);
        else if (modules['timer'].state.timerEnd === 0) modules['timer'].assignTimerEnd(Date.now() + leftMs);
      }
      modules['timer'].setTimerMode('run');
      modules['timer'].renderPauseButton();
      modules['timer'].tick();
    } else if (message.timerActive === false) {
      modules['timer'].assignTimerEnd(0);
      modules['timer'].assignTimerRunning(false);
      modules['timer'].assignTimerPaused(false);
      modules['timer'].assignTimerPausedMs(0);
      modules['timer'].assignTimerTotalMs(0);
      modules['timer'].setTimerMode('picker');
      modules['timer'].tick();
    }
    modules['views'].renderAll();
  }
  function handleMessage(message) {
    if (message === null || typeof message !== 'object')
      return;
    switch (message.type) {
    case 'tool.state':
      self.applyState(message);
      break;
    case 'tool.run':
      if (message.run) {
        modules['views'].assignRun(message.run);
        modules['views'].renderRun();
      }
      break;
    case 'tool.toast':
      if (typeof message.text === 'string')
        modules['views'].setStatus(message.text);
      break;
    case 'chat.open':
      modules['views'].assignChatVisible(true);
      document.body.classList.remove('is-pending');
      modules['views'].setView('main');
      break;
    case 'chat.hide':
      modules['views'].assignChatVisible(false);
      modules['timer'].syncTick();
      document.body.classList.add('is-pending');
      break;
    case 'resize':
      modules['window'].syncDragRegion();
      break;
    default:
      break;
    }
  }
  function initializeState() {
  }
  function mount() {
    if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.onMessage === 'function') {
      modules['bridge'].state.overlayApi.onMessage(self.handleMessage);
    }
  }
  self = {
    state,
    applyState,
    handleMessage,
    initializeState,
    mount
  };
  return self;
}
