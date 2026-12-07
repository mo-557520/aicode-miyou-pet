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
    state.el = function (id) {
      return document.getElementById(id);
    };
    state.dragbar = self.state.el('dragbar');
    state.status = self.state.el('status');
    state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
  }
  function mount() {
  }
  function addStatusClassList(...args) { return state.status.classList.add(...args); }
  self = {
    addStatusClassList,
    state,
    post,
    initializeState,
    mount
  };
  return self;
}
