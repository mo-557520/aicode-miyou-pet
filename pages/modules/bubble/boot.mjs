export function createModule(modules) {
  const state = {};
  let self;
  function initializeState() {
  }
  function mount() {
    if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.onMessage === 'function') {
      modules['bridge'].state.overlayApi.onMessage(modules['messages'].handleMessage);
    }
    modules['window'].syncScale();
    window.addEventListener('resize', modules['window'].syncScale);
    window.addEventListener('beforeunload', function () {
      modules['bridge'].assignDisposed(true);
      modules['text'].stopTyping();
      if (modules['window'].state.hideTimer !== null)
        clearTimeout(modules['window'].state.hideTimer);
    });
    modules['bridge'].post({ type: 'bubble.ready' });
  }
  self = {
    state,
    initializeState,
    mount
  };
  return self;
}
