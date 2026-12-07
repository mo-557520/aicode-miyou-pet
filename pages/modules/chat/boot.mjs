export function createModule(modules) {
  const state = {};
  let self;
  function initializeState() {
  }
  function mount() {
    modules['views'].renderAll();
    modules['timer'].tick();
    modules['window'].syncDragRegion();
    modules['views'].setView('main');
    document.addEventListener('visibilitychange', function () {
      if (document.hidden)
        modules['timer'].stopTick();
      else
        modules['timer'].tick();
    });
    window.addEventListener('beforeunload', modules['timer'].stopTick);
    window.addEventListener('resize', function () {
      modules['window'].syncDragRegion();
      requestAnimationFrame(function () {
        [
          modules['wheels'].state.wheelHour,
          modules['wheels'].state.wheelMinute,
          modules['wheels'].state.wheelSecond
        ].forEach(function (wheel) {
          if (wheel === null)
            return;
          var index = typeof wheel._index === 'number' ? wheel._index : 0;
          wheel.scrollTop = index * modules['wheels'].wheelRow();
          modules['wheels'].markWheel(wheel);
        });
        modules['wheels'].syncTimerFromWheels();
      });
    });
    modules['bridge'].post({ type: 'chat.ready' });
  }
  self = {
    state,
    initializeState,
    mount
  };
  return self;
}
