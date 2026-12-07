export function createModule(modules) {
  const state = {};
  let self;
  async function switchBody(id) {
    if (id === modules['form'].state.currentBody || self.state.formOperation)
      return;
    await self.runFormOperation(async function () {
      var result = await modules['bridge'].state.api.invoke('config.body', { body: id });
      if (!result || !result.settings) {
        modules['feedback'].flash('切换失败');
        return;
      }
      modules['form'].assignCurrentBody(result.settings.body);
      if (result.lineDefaults)
        modules['lines'].assignLineDefaults(result.lineDefaults);
      if (result.toolDefaults)
        modules['lines'].assignToolDefaults(result.toolDefaults);
      if (Array.isArray(result.toolItems))
        modules['lines'].assignToolItems(result.toolItems);
      modules['lines'].assignCurrentLineProgress(result.lineProgress || {});
      modules['form'].fill(result.settings);
      modules['diagnostics'].renderDiag(result.overlay, result.metrics, result.bubbleBox);
      modules['diagnostics'].renderPos(result.petPos, result.petBox, result.petEdge, result.snapCount);
      modules['feedback'].flash(modules['form'].state.currentBody === 'paimon' ? '已切换到派蒙' : '已切换到 Fairy');
    }, '切换失败');
  }
  function setSaveStatus(kind) {
    const el = modules['bridge'].state.el;
    if (typeof el !== 'function') return;
    const label = el('save-state');
    if (label === null) return;
    const labels = { loading: '正在读取…', pending: '有修改待保存', saving: '正在保存…', saved: '已保存', error: '保存失败，修改已保留' };
    label.textContent = labels[kind] || kind;
    label.dataset.state = kind;
    const retry = el('save-retry');
    if (retry) retry.hidden = kind !== 'error';
  }
  function save() {
    if (self.state.saveTimer !== null) {
      clearTimeout(self.state.saveTimer);
      self.state.saveTimer = null;
    }
    if (self.state.savePromise !== null)
      return self.state.savePromise;
    if (modules['bridge'].state.api === undefined || typeof modules['bridge'].state.api.invoke !== 'function') {
      self.setSaveStatus('error');
      modules['feedback'].flash('页面桥不可用');
      return Promise.resolve(false);
    }
    if (modules['form'].state.currentSettings === null)
      return Promise.resolve(false);
    self.setSaveStatus('saving');
    self.state.savePromise = async function () {
      try {
        while (true) {
          var form = modules['form'].readForm();
          var snapshot = JSON.stringify(form);
          if (snapshot === self.state.savedForm) { self.setSaveStatus('saved'); return true; }
          var beforeSize = modules['form'].state.lastSizePct;
          var result = await modules['bridge'].state.api.invoke('config.set', { settings: form });
          if (!result || !result.settings)
            throw new Error('保存结果缺少设置');
          self.state.savedForm = snapshot;
          if (JSON.stringify(modules['form'].readForm()) !== snapshot)
            continue;
          var keepLines = modules['lines'].sameLineSets(form.lineSets, result.settings.lineSets) && modules['lines'].sameToolLabels(form.toolLabels, result.settings.toolLabels);
          modules['form'].fill(result.settings, { keepLines: keepLines });
          modules['diagnostics'].renderDiag(result.overlay, result.metrics, result.bubbleBox);
          modules['diagnostics'].renderPos(result.petPos, result.petBox, result.petEdge, result.snapCount);
          if (beforeSize !== null && modules['form'].state.lastSizePct !== beforeSize) {
            modules['feedback'].showSizeNote('尺寸已改\uFF0C若窗口没变请点重建');
          }
          self.setSaveStatus('saved');
          return true;
        }
      } catch (error) {
        self.setSaveStatus('error');
        return false;
      }
    }().finally(function () {
      self.state.savePromise = null;
    });
    return self.state.savePromise;
  }
  function lockFormControls() {
    Array.prototype.forEach.call(document.querySelectorAll('input, select, textarea, button'), function (node) {
      if (node.disabled)
        return;
      self.state.lockedControls.push(node);
      node.disabled = true;
    });
  }
  async function runFormOperation(run, failureText) {
    if (self.state.formOperation)
      return;
    self.state.formOperation = true;
    self.lockFormControls();
    try {
      if (modules['form'].state.currentSettings !== null && !await self.save())
        return;
      await run();
    } catch (error) {
      modules['feedback'].flash(failureText);
    } finally {
      self.state.lockedControls.forEach(function (node) {
        node.disabled = false;
      });
      self.state.lockedControls = [];
      self.state.formOperation = false;
      if (modules['form'].syncDependencies) modules['form'].syncDependencies();
    }
  }
  function scheduleSave() {
    self.setSaveStatus('pending');
    if (self.state.saveTimer !== null)
      clearTimeout(self.state.saveTimer);
    self.state.saveTimer = setTimeout(function () {
      self.state.saveTimer = null;
      self.save();
    }, 250);
  }
  function initializeState() {
    state.saveTimer = null;
    state.savePromise = null;
    state.savedForm = null;
    state.formOperation = false;
    state.lockedControls = [];
  }
  function mount() {
    const retry = modules['bridge'].state.el('save-retry');
    if (retry) retry.addEventListener('click', () => { void self.save(); });
  }
  function assignSavedForm(value) { state.savedForm = value; self.setSaveStatus('saved'); return value; }
  self = {
    setSaveStatus,
    assignSavedForm,

    state,
    switchBody,
    save,
    lockFormControls,
    runFormOperation,
    scheduleSave,
    initializeState,
    mount
  };
  return self;
}
