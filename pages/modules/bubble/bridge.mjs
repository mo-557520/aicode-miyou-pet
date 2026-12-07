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
    state.wrap = document.getElementById('wrap');
    state.root = document.getElementById('bubble');
    state.say = self.state.root.querySelector('.say');
    state.sayText = self.state.root.querySelector('.say-text');
    state.sayWarn = self.state.root.querySelector('.say-warn');
    state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
    state.disposed = false;
  }
  function mount() {
  }
  function assignDisposed(value) { state.disposed = value; return value; }
  function addSayClassList(...args) { return state.say.classList.add(...args); }
  self = {
    addSayClassList,
    assignDisposed,

    state,
    post,
    initializeState,
    mount
  };
  return self;
}
