export function createModule(modules) {
  const state = {};
  let self;
  function resetGroup(key) {
    if (key === 'lines') {
      modules['lines'].resetAllLineSets();
      return;
    }
    const el = modules['bridge'].state.el;
    const values = {
      appearance: { 'en-enabled': true, 'vis-policy': 'always', 'size-pct': modules['form'].state.currentBody === 'paimon' ? 50 : 35, 'art-opacity': 100 },
      interaction: { 'bob-px': 6, 'bob-sec': 3.6, tilt: 0, 'blink-sec': 5.2, 'blink-jitter': 40, 'blink-double': 22, 'cape-enabled': true, 'click-speak': true, 'fling-enabled': true, 'edge-snap': true, 'edge-hide': true },
      speech: { 'bubble-size': 70, 'bubble-transparency': 70, 'bubble-font': 11.5, 'bubble-bold': true, 'bubble-duration': 5, 'whisper-enabled': false, 'whisper-sec': 60, 'greet-enabled': true },
      ai: { 'status-bubble': true, 'status-lines': 2, 'working-sec': 300, 'half-eye': modules['form'].state.currentBody !== 'paimon', scan: modules['form'].state.currentBody !== 'paimon', 'hold-ms': 2600, 'task-alert': false },
      sleep: { 'sleep-enabled': true, 'sleep-min': 6, 'perf-grain': modules['form'].state.currentBody !== 'paimon', 'perf-glow': true, 'perf-glitch': modules['form'].state.currentBody !== 'paimon' }
    }[key];
    if (!values) return;
    Object.keys(values).forEach(function (id) { if (typeof values[id] === 'boolean') el(id).checked = values[id]; else el(id).value = String(values[id]); });
    if (key === 'appearance') { modules['form'].assignCurrentPalette('gem'); modules['form'].assignCurrentAlertPalette('crimson'); }
    if (key === 'speech') { modules['form'].assignCurrentBubbleColor('gem'); modules['form'].assignCurrentBubbleAlert('crimson'); modules['form'].assignCurrentTextColor('ink'); }
    modules['form'].renderPalettes();
    Object.keys(modules['form'].state.RANGE_LABELS).forEach(modules['form'].syncRangeLabel);
    modules['form'].syncDependencies();
    void modules['persistence'].save();
  }
  function confirmDanger(button, armedText, run) {
    if (button._dangerArmed === true) {
      button._dangerArmed = false;
      if (button._dangerTimer !== null) {
        clearTimeout(button._dangerTimer);
        button._dangerTimer = null;
      }
      button.classList.remove('danger-armed');
      button.textContent = button._dangerLabel;
      run();
      return;
    }
    button._dangerArmed = true;
    button._dangerLabel = button.textContent;
    button.classList.add('danger-armed');
    button.textContent = armedText;
    if (button._dangerTimer !== null)
      clearTimeout(button._dangerTimer);
    button._dangerTimer = setTimeout(function () {
      button._dangerTimer = null;
      if (button._dangerArmed !== true)
        return;
      button._dangerArmed = false;
      button.classList.remove('danger-armed');
      button.textContent = button._dangerLabel;
    }, 4000);
  }
  function disarmReset() {
    self.state.resetArmed = false;
    if (self.state.resetTimer !== null) {
      clearTimeout(self.state.resetTimer);
      self.state.resetTimer = null;
    }
    var button = modules['bridge'].state.el('btn-reset');
    button.classList.remove('danger-armed');
    button.textContent = '重置全部数据';
  }
  function initializeState() {
    state.resetArmed = false;
    state.resetTimer = null;
  }
  function mount() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-reset]'), function (button) {
      button.addEventListener('click', function () {
        self.confirmDanger(button, '再点一次确认', function () {
          self.resetGroup(button.getAttribute('data-reset'));
        });
      });
    });
    modules['bridge'].state.el('btn-reset').addEventListener('click', async function () {
      var button = modules['bridge'].state.el('btn-reset');
      if (!self.state.resetArmed) {
        self.state.resetArmed = true;
        button.classList.add('danger-armed');
        button.textContent = '再点一次确认\uFF1A重置全部数据';
        self.state.resetTimer = setTimeout(self.disarmReset, 4000);
        return;
      }
      self.disarmReset();
      await modules['persistence'].runFormOperation(async function () {
        var result = await modules['bridge'].state.api.invoke('config.reset', {});
        if (result && result.settings)
          modules['form'].fill(result.settings);
        modules['diagnostics'].renderDiag(result ? result.overlay : null, result ? result.metrics : null, result ? result.bubbleBox : null);
        modules['diagnostics'].renderPos(result ? result.petPos : null, result ? result.petBox : null, result ? result.petEdge : null, result ? result.snapCount : 0);
        modules['feedback'].flash(result && result.ok ? '已重置全部数据' : '已重置\uFF0C窗口待重建');
      }, '重置失败');
    });
    modules['bridge'].state.el('btn-refresh').addEventListener('click', async function () {
      await modules['persistence'].runFormOperation(async function () {
        var data = await modules['bridge'].state.api.invoke('config.get', {});
        if (data && data.settings)
          modules['form'].fill(data.settings);
        modules['diagnostics'].renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
        modules['diagnostics'].renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
        modules['diagnostics'].renderTimeline(data ? data.statusLog : null);
        modules['feedback'].flash('已刷新');
      }, '刷新失败');
    });
    modules['bridge'].state.el('btn-recreate').addEventListener('click', async function () {
      await modules['persistence'].runFormOperation(async function () {
        var rebuilt = await modules['bridge'].state.api.invoke('overlay.recreate', {});
        var data = await modules['bridge'].state.api.invoke('config.get', {});
        if (data && data.settings)
          modules['form'].fill(data.settings);
        modules['diagnostics'].renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
        modules['diagnostics'].renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
        modules['diagnostics'].renderTimeline(data ? data.statusLog : null);
        modules['feedback'].flash(rebuilt && rebuilt.ok ? '已重建悬浮窗' : '重建失败');
      }, '重建失败');
    });
  }
  self = {
    state,
    resetGroup,
    confirmDanger,
    disarmReset,
    initializeState,
    mount
  };
  return self;
}
