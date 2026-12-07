export function createModule(modules) {
  const state = {};
  let self;
  let progressRequest = null;
  async function refreshProgress() {
    if (progressRequest !== null) return progressRequest;
    if (modules['theme'].state.themeSwitching || document.hidden) return;
    if (!modules['bridge'].state.api || typeof modules['bridge'].state.api.invoke !== 'function') return;
    progressRequest = modules['bridge'].state.api.invoke('config.progress', {}).then(function (res) {
      if (modules['theme'].state.themeSwitching || document.hidden || !res || !res.lineProgress) return;
      modules['lines'].assignCurrentLineProgress(res.lineProgress);
      document.querySelectorAll('#line-sets details[data-category]').forEach(function (details) {
        const node = details.querySelector('.line-progress');
        if (node === null) return;
        const info = res.lineProgress[details.getAttribute('data-category')];
        node.textContent = (info && typeof info.seen === 'number' ? info.seen : 0) + '/' + modules['lines'].lineValues(details).length;
      });
    }).catch(function () {}).finally(function () { progressRequest = null; });
    return progressRequest;
  }
  function initializeState() {
  }
  function mount() {
    (async function boot() {
      if (modules['bridge'].state.api === undefined || typeof modules['bridge'].state.api.invoke !== 'function') {
        modules['diagnostics'].showConfigError('页面桥不可用');
        return;
      }
      try {
        var data = await modules['bridge'].state.api.invoke('config.get', {});
        modules['bridge'].showBuildStatus(data);
        modules['lines'].assignToolDefaults(data.toolDefaults || {});
        modules['lines'].assignToolItems(Array.isArray(data.toolItems) ? data.toolItems : []);
        modules['lines'].assignCurrentLineProgress(data.lineProgress || {});
        modules['lines'].assignLineDefaults(data.lineDefaults || {});
        modules['form'].fill(data.settings);
        modules['diagnostics'].renderDiag(data.overlay, data.metrics, data.bubbleBox);
        modules['diagnostics'].renderPos(data.petPos, data.petBox, data.petEdge, data.snapCount);
        modules['diagnostics'].renderTimeline(data.statusLog);
      } catch (error) {
        var reason = '';
        if (typeof error === 'string')
          reason = error;
        else if (error !== null && typeof error === 'object')
          reason = String(error.code || error.message || '');
        var hint = modules['diagnostics'].state.READ_ERROR_HINTS[reason];
        modules['diagnostics'].showConfigError(hint !== undefined ? hint + '\uFF08' + reason + '\uFF09' : reason.length > 0 ? '无法读取设置\uFF1A' + reason.slice(0, 60) : '无法读取设置');
      }
    }());
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && modules['bridge'].state.api && typeof modules['bridge'].state.api.invoke === 'function') {
        modules['bridge'].state.api.invoke('config.build', {}).then(modules['bridge'].showBuildStatus).catch(function () {});
      }
    });
    setInterval(() => { void self.refreshProgress(); }, 2500);}
  self = {
    refreshProgress,
    state,
    initializeState,
    mount
  };
  return self;
}
