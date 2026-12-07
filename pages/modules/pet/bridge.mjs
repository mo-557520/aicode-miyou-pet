export function createModule(modules) {
  const state = {};
  let self;
  function post(payload) {
    if (self.state.overlayApi === null)
      return;
    try {
      self.state.overlayApi.postMessage(payload);
    } catch (error) {
    }
  }
  function initializeState() {
    state.VERSION = '0.13.3';
    state.wrap = document.getElementById('wrap');
    state.root = document.getElementById('fairy');
    state.art = self.state.root.querySelector('.art');
    state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
    state.clickCount = 0;
    state.disposed = false;
  }
  function mount() {
  }
  function assignClickCount(value) { state.clickCount = value; return value; }
  function assignDisposed(value) { state.disposed = value; return value; }
  function addRootClassList(...args) { return state.root.classList.add(...args); }
  self = {
    addRootClassList,
    assignClickCount,
    assignDisposed,

    state,
    post,
    initializeState,
    mount
  };
  return self;
}
