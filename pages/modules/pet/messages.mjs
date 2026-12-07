export function createModule(modules) {
  const state = {};
  let self;
  function applySleep(sleeping) {
    const root = modules['bridge'].state.root;
    const changed = root.classList.contains('is-sleeping') !== sleeping;
    root.classList.toggle('is-sleeping', sleeping);
    if (sleeping) {
      if (changed || (modules['idle'].state.lowPowerTimer === null && !root.classList.contains('is-low-power') && !root.classList.contains('is-thinking'))) modules['idle'].scheduleLowPower();
    } else modules['idle'].clearLowPower();
    modules['appearance'].applyPaimonArt();
    modules['idle'].syncIdlePose();
    modules['position'].syncDragRegion();
  }
  function handleMessage(message) {
    if (message === null || typeof message !== 'object')
      return;
    switch (message.type) {
    case 'state':
      modules['appearance'].setThinking(message.busy === true);
      if (typeof message.sleeping === 'boolean') applySleep(message.sleeping);
      break;
    case 'settings':
      modules['position'].setHostSize(message.size, 'settings');
      modules['appearance'].applySettings(message.settings);
      if (message.settings && (message.settings.body === 'fairy' || message.settings.body === 'paimon'))
        modules['bridge'].state.root.classList.remove('is-awaiting-settings');
      break;
    case 'palette':
      modules['appearance'].applyPalette(message.name);
      var bodyNode = modules['bridge'].state.root.querySelector('.fairy-body');
      modules['bridge'].post({
        type: 'pet.paletteApplied',
        name: message.name,
        fill: bodyNode ? getComputedStyle(bodyNode).fill : ''
      });
      break;
    case 'click':
      modules['bridge'].assignClickCount(modules['bridge'].state.clickCount + (1));
      modules['bridge'].post({
        type: 'pet.diag',
        diag: {
          phase: 'click',
          n: modules['bridge'].state.clickCount,
          x: message.x,
          y: message.y,
          keys: Object.keys(message).join('|')
        }
      });
      modules['idle'].clearLowPower();
      modules['idle'].clearHide();
      modules['position'].reportSelfThen(modules['position'].onTap);
      break;
    case 'longPress':
      modules['position'].reportSelfThen(function (pos) {
        modules['bridge'].post({
          type: 'pet.tool',
          pos: pos || null,
          edge: pos ? pos.edge : null
        });
      });
      break;
    case 'snap':
      if (modules['gestures'].positionLocked()) {
        modules['gestures'].pinToAnchor();
        break;
      }
      modules['bridge'].state.root.dataset.edge = message.edge;
      modules['position'].syncScale();
      modules['position'].syncDragRegion();
      modules['position'].reportPosition(message);
      modules['idle'].syncIdlePose();
      break;
    case 'dragStart':
      if (modules['gestures'].positionLocked()) {
        modules['gestures'].stopFling();
        modules['gestures'].stopDragPoll();
        modules['gestures'].assignPosSamples([]);
        modules['gestures'].assignDragPath(0);
        modules['gestures'].assignLockMoves(0);
        if (modules['gestures'].state.lockAnchor === null)
          modules['gestures'].captureLockAnchor();
        modules['gestures'].startLockPin();
        modules['bridge'].post({ type: 'pet.wake' });
        break;
      }
      modules['gestures'].stopFling();
      modules['gestures'].stopDragPoll();
      modules['gestures'].assignPosSamples([]);
      modules['gestures'].assignDragPath(0);
      delete modules['bridge'].state.root.dataset.edge;
      modules['position'].syncScale();
      modules['position'].syncDragRegion();
      modules['idle'].clearLowPower();
      modules['idle'].clearHide();
      modules['gestures'].pushSample(modules['gestures'].dragPoint(message));
      if (modules['gestures'].state.posSamples.length === 0)
        modules['gestures'].selfPos().then(modules['gestures'].pushSample);
      modules['gestures'].startDragPoll();
      var startHasMsg = Number.isFinite(Number(message && message.x)) && Number.isFinite(Number(message && message.y));
      modules['gestures'].selfPos().then(function (sp) {
        modules['bridge'].post({
          type: 'pet.diag',
          diag: {
            phase: 'dragStart',
            self: sp,
            hasMsg: startHasMsg,
            msgX: startHasMsg ? Number(message.x) : null,
            saved: modules['position'].readSavedPos(),
            screen: modules['gestures'].screenSize()
          }
        });
      });
      modules['bridge'].post({ type: 'pet.wake' });
      modules['bridge'].post({
        type: 'pet.edge',
        edge: null
      });
      break;
    case 'dragEnd':
      modules['gestures'].endDrag(message);
      break;
    case 'resize':
      modules['position'].setHostSize({
        width: message.width,
        height: message.height
      }, 'resize');
      modules['position'].syncLayout();
      modules['position'].syncFromSelf();
      break;
    case 'alert':
      if (message.active === false) {
        if (modules['appearance'].state.alertTimer !== null)
          clearTimeout(modules['appearance'].state.alertTimer);
        modules['appearance'].assignAlertTimer(null);
        modules['bridge'].state.root.classList.remove('is-alert');
        modules['idle'].syncIdlePose();
        break;
      }
      modules['bridge'].addRootClassList('is-alert');
      modules['idle'].clearHide();
      if (modules['appearance'].state.alertTimer !== null)
        clearTimeout(modules['appearance'].state.alertTimer);
      modules['appearance'].assignAlertTimer(null);
      if (Number(message.ms) !== 0) {
        modules['appearance'].assignAlertTimer(setTimeout(function () {
          modules['appearance'].assignAlertTimer(null);
          modules['bridge'].state.root.classList.remove('is-alert');
          modules['idle'].syncIdlePose();
        }, Number(message.ms) > 0 ? Number(message.ms) : 3000));
      }
      break;
    case 'resetpos':
      modules['gestures'].stopFling();
      modules['gestures'].stopDragPoll();
      modules['gestures'].stopLockPin();
      modules['idle'].clearHide();
      delete modules['bridge'].state.root.dataset.edge;
      try {
        localStorage.removeItem(modules['position'].state.POS_KEY);
      } catch (error) {
      }
      modules['position'].initPosition();
      modules['position'].syncScale();
      modules['position'].syncDragRegion();
      if (modules['gestures'].positionLocked()) {
        modules['gestures'].assignLockAnchor(null);
        setTimeout(modules['gestures'].captureLockAnchor, 350);
      }
      break;
    case 'sleep':
      var sleepOn = message.sleeping === true;
      applySleep(sleepOn);
      modules['bridge'].post({
        type: 'pet.sleepApplied',
        sleeping: sleepOn
      });
      break;
    case 'appState':
      modules['bridge'].post({
        type: 'pet.appstate',
        foreground: message.foreground === true,
        visuals: modules['appearance'].glowVisuals()
      });
      break;
    default:
      break;
    }
  }
  function initializeState() {
  }
  function mount() {
  }
  self = {
    state,
    handleMessage,
    initializeState,
    mount
  };
  return self;
}
