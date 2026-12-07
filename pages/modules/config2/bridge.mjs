export function createModule(modules) {
  const state = {};
  let self;
  function versionTag(version) {
    if (typeof version !== 'string' || version.length === 0)
      return 'unknown';
    var match = version.match(/(?:^|-)(rc\.\d+)$/);
    return match ? match[1] : version;
  }
  function applyPageVersion(version) {
    if (typeof version !== 'string' || version.length === 0)
      return;
    self.state.PAGE_VERSION = version;
    document.documentElement.setAttribute('data-version', version);
    var label = document.querySelector('.ver');
    if (label !== null)
      label.textContent = self.versionTag(version);
  }
  function showBuildStatus(data) {
    const node = self.state.el('build-status');
    if (!node) return;
    const pageBuild = typeof __MIYOU_BUILD__ === 'string' ? __MIYOU_BUILD__ : 'unknown';
    const backendBuild = data && data.buildId || 'unknown';
    const mismatch = pageBuild !== backendBuild;
    node.textContent = '页面 ' + pageBuild + ' · 后台 ' + backendBuild + (mismatch ? ' · 未同步' : ' · 已同步');
    node.dataset.mismatch = String(mismatch);
    const notice = self.state.el('build-notice');
    if (notice) {
      notice.textContent = mismatch ? '页面已更新，请关闭设置页后重新打开。' : '';
      notice.hidden = !mismatch;
    }
  }
  function debugLog(event, detail) {
    if (self.state.api === undefined || typeof self.state.api.invoke !== 'function')
      return;
    try {
      var payload = {
        event: event,
        v: self.state.PAGE_VERSION
      };
      if (detail) {
        Object.keys(detail).forEach(function (key) {
          payload[key] = detail[key];
        });
      }
      void self.state.api.invoke('config.debug', payload);
    } catch (error) {
    }
  }
  function initializeState() {
    state.api = window.aicode;
    state.PAGE_VERSION = document.documentElement.getAttribute('data-version') || 'unknown';
    state.headerNode = document.querySelector('header');
    state.el = function (id) {
      return document.getElementById(id);
    };
  }
  function mount() {
    if (self.state.api !== undefined && typeof self.state.api.context === 'function') {
      Promise.resolve(self.state.api.context()).then(function (context) {
        if (context && typeof context.version === 'string')
          self.applyPageVersion(context.version);
      }).catch(function () {
      });
    }
    if (self.state.headerNode !== null && getComputedStyle(self.state.headerNode).position === 'static') {
      self.state.headerNode.style.position = 'relative';
    }
    self.debugLog('page.ready', {
      href: location.href.slice(-36),
      html: document.documentElement.getAttribute('data-version'),
      toggle: modules['search'].state.searchToggle !== null,
      bar: modules['search'].state.searchBar !== null,
      clear: modules['search'].state.searchClear !== null,
      input: modules['search'].state.settingsSearchInput !== null,
      bridge: self.state.api !== undefined && typeof self.state.api.invoke === 'function'
    });
  }
  self = {
    state,
    versionTag,
    applyPageVersion,
    showBuildStatus,
    debugLog,
    initializeState,
    mount
  };
  return self;
}
