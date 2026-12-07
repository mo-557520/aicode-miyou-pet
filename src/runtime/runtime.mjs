import manifest from '../../plugin.json';
export function createModule(modules) {
  const state = {};
  let self;
  function pluginError(code, message) {
    const error = new Error(message || code);
    error.code = code;
    return error;
  }
  function initializeState() {
    state.PLUGIN_VERSION = manifest.version;
    state.BUILD_ID = typeof __MIYOU_BUILD__ === 'string' ? __MIYOU_BUILD__ : 'unknown';
  }
  function mount() {
  }
  self = {
    state,
    pluginError,
    initializeState,
    mount
  };
  return self;
}
