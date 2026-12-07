export function createModule(modules) {
  const state = {};
  let self;
  function initializeState() {
  }
  function mount() {
    if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.onMessage === 'function') {
      modules['bridge'].state.overlayApi.onMessage(modules['messages'].handleMessage);
    }
    modules['appearance'].applySettings({
      palette: modules['appearance'].state.state.palette,
      motion: modules['appearance'].state.state.motion,
      blink: modules['appearance'].state.state.blink,
      behavior: modules['appearance'].state.state.behavior,
      work: modules['appearance'].state.state.work,
      performance: modules['appearance'].state.state.performance
    });
    modules['bridge'].addRootClassList('is-enter');
    modules['appearance'].scheduleLook();
    modules['position'].syncLayout();
    modules['position'].syncFromSelf();
    modules['position'].watchScreen();
    modules['position'].assignScreenWatchTimer(setInterval(modules['position'].watchScreen, 800));
    window.addEventListener('resize', modules['position'].syncLayout);
    if (window.visualViewport)
      window.visualViewport.addEventListener('resize', modules['position'].syncLayout);
    const poseObserver = new MutationObserver(() => {
      modules['position'].syncDragRegion();
      modules['position'].reportBubbleAnchor();
    });
    poseObserver.observe(modules['bridge'].state.root, {attributes:true,attributeFilter:['class','data-edge','data-body']});
    const reportPose = event => {
      if (event.target !== modules['bridge'].state.art || event.propertyName !== 'transform') return;
      modules['position'].syncDragRegion();
      modules['position'].reportBubbleAnchor();
    };
    modules['bridge'].state.root.addEventListener('transitionend', reportPose);
    window.addEventListener('beforeunload', function () {
      poseObserver.disconnect();
      modules['bridge'].state.root.removeEventListener('transitionend', reportPose);
      modules['bridge'].assignDisposed(true);
      if (modules['appearance'].state.blinkTimer !== null)
        clearTimeout(modules['appearance'].state.blinkTimer);
      if (modules['appearance'].state.blinkOffTimer !== null)
        clearTimeout(modules['appearance'].state.blinkOffTimer);
      if (modules['appearance'].state.lookTimer !== null)
        clearTimeout(modules['appearance'].state.lookTimer);
      if (modules['idle'].state.hideTimer !== null)
        clearTimeout(modules['idle'].state.hideTimer);
      if (modules['idle'].state.lowPowerTimer !== null)
        clearTimeout(modules['idle'].state.lowPowerTimer);
      if (modules['appearance'].state.alertTimer !== null)
        clearTimeout(modules['appearance'].state.alertTimer);
      if (modules['position'].state.screenWatchTimer !== null)
        clearInterval(modules['position'].state.screenWatchTimer);
      modules['gestures'].stopFling();
    });
    modules['bridge'].post({
      type: 'pet.ready',
      v: modules['bridge'].state.VERSION,
      fling: true
    });
    setTimeout(modules['position'].initPosition, 300);
  }
  self = {
    state,
    initializeState,
    mount
  };
  return self;
}
