export function createModule(modules) {
  const state = {};
  let self;
  function setView(name) {
    self.state.currentView = name;
    modules['timer'].disarmFinish();
    modules['timer'].syncTick();
    [
      'main',
      'timer',
      'appearance',
      'more'
    ].forEach(function (view) {
      var node = modules['bridge'].state.el('view-' + view);
      if (node !== null)
        node.classList.toggle('hidden', view !== name);
    });
    if (name !== 'more')
      self.disarmReset();
    if (name === 'timer') {
      modules['timer'].tick();
      requestAnimationFrame(function () {
        requestAnimationFrame(modules['wheels'].restoreWheels);
      });
    }
    modules['window'].syncDragRegion();
  }
  function setStatus(text) {
    if (typeof text !== 'string' || text.length === 0)
      return;
    modules['bridge'].state.status.textContent = text;
    modules['bridge'].addStatusClassList('on');
    if (self.state.statusTimer !== null)
      clearTimeout(self.state.statusTimer);
    self.state.statusTimer = setTimeout(function () {
      self.state.statusTimer = null;
      modules['bridge'].state.status.classList.remove('on');
    }, 3000);
  }
  function formatElapsed(sec) {
    var total = Math.max(0, Math.round(Number(sec) || 0));
    if (total < 60)
      return total + ' 秒';
    var m = Math.floor(total / 60);
    var s = total % 60;
    return s === 0 ? m + ' 分' : m + ' 分 ' + s + ' 秒';
  }
  function phaseText() {
    if (self.state.run.sleeping)
      return '睡眠中';
    if (!self.state.run.running)
      return '空闲';
    if (self.state.run.phase === 'waiting')
      return self.state.run.action || '等待您的选择';
    if (self.state.run.phase === 'tool')
      return self.state.run.action || '正在调用工具';
    if (self.state.run.phase === 'retry')
      return '服务端错误\uFF0C正在重试';
    if (self.state.run.phase === 'done')
      return '思考完成';
    return '正在思考';
  }
  function renderRun() {
    var state = modules['bridge'].state.el('run-state');
    state.textContent = self.bodyName() + ' · ' + self.phaseText();
    state.classList.toggle('is-error', self.state.run.running && self.state.run.phase === 'retry');
    modules['bridge'].state.el('run-meta').textContent = self.state.run.running ? '总用时 ' + self.formatElapsed(self.state.run.elapsedSec) + ' \xB7 工具 ' + self.state.run.tools + ' 次' : '长按打开\uFF0C点一下或拖动我';
    modules['bridge'].state.el('btn-stop').hidden = !self.state.run.running;
  }
  function isOn(key) {
    if (self.state.settings === null)
      return false;
    var behavior = self.state.settings.behavior || {};
    if (key === 'clickSpeak')
      return behavior.clickSpeak !== false;
    if (key === 'statusBubble')
      return behavior.statusBubble !== false;
    if (key === 'timerBubble')
      return behavior.timerBubble === true;
    if (key === 'edgeHide')
      return behavior.edgeHide !== false;
    if (key === 'fling')
      return behavior.fling !== false;
    if (key === 'lockPos')
      return behavior.lockPos === true;
    if (key === 'whisper')
      return self.state.settings.whisper ? self.state.settings.whisper.enabled === true : false;
    if (key === 'sleep')
      return self.state.settings.sleep ? self.state.settings.sleep.enabled !== false : false;
    return false;
  }
  function togglePatch(key) {
    if (self.state.settings === null)
      return null;
    var behavior = self.state.settings.behavior || {};
    var on = self.isOn(key);
    if (key === 'clickSpeak' || key === 'statusBubble' || key === 'timerBubble' || key === 'edgeHide' || key === 'fling' || key === 'lockPos') {
      var next = {};
      next[key] = !on;
      return { behavior: Object.assign({}, behavior, next) };
    }
    if (key === 'whisper') {
      return { whisper: Object.assign({}, self.state.settings.whisper, { enabled: !on }) };
    }
    if (key === 'sleep') {
      return { sleep: Object.assign({}, self.state.settings.sleep, { enabled: !on }) };
    }
    return null;
  }
  function patchSettings(part) {
    if (part !== null)
      modules['bridge'].post({
        type: 'tool.set',
        patch: part
      });
  }
  function renderSwitches() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-key]'), function (btn) {
      const enabled = self.isOn(btn.getAttribute('data-key'));
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      const indicator = btn.querySelector('.switch-state');
      if (indicator) indicator.textContent = enabled ? '开' : '关';
    });
  }
  function renderBodies() {
    if (self.state.bodyList !== null) {
      self.state.bodyList.textContent = '';
      self.state.BODIES.forEach(function (body) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', body.id === self.state.currentBody ? 'true' : 'false');
        var img = document.createElement('img');
        img.src = body.icon;
        img.alt = body.name;
        var label = document.createElement('span');
        label.textContent = body.name;
        btn.appendChild(img);
        btn.appendChild(label);
        btn.addEventListener('click', function () {
          modules['bridge'].post({
            type: 'tool.body',
            body: body.id
          });
        });
        self.state.bodyList.appendChild(btn);
      });
    }
    if (self.state.bodyTile !== null)
      self.state.bodyTile.textContent = self.state.currentBody === 'paimon' ? '切换到 Fairy' : '切换到派蒙';
  }
  function renderAppearance() {
    if (self.state.settings === null)
      return;
    var bubble = self.state.settings.bubble || {
      sizePct: 70,
      fontPx: 11.5
    };
    var art = self.state.settings.art || { opacity: 1 };
    modules['bridge'].state.el('set-size').value = String(Number(self.state.settings.sizePct) || 35);
    modules['bridge'].state.el('set-size-val').textContent = (Number(self.state.settings.sizePct) || 35) + '%';
    modules['bridge'].state.el('set-bubble-size').value = String(Number(bubble.sizePct) || 70);
    modules['bridge'].state.el('set-bubble-size-val').textContent = (Number(bubble.sizePct) || 70) + '%';
    modules['bridge'].state.el('set-bubble-font').value = String(Number(bubble.fontPx) || 11.5);
    modules['bridge'].state.el('set-bubble-font-val').textContent = String(Number(bubble.fontPx) || 11.5);
    var opacity = Math.round((Number(art.opacity) || 1) * 100);
    modules['bridge'].state.el('set-art-opacity').value = String(opacity);
    modules['bridge'].state.el('set-art-opacity-val').textContent = opacity + '%';
  }
  function renderPetButton() {
    if (self.state.petBtn !== null)
      self.state.petBtn.textContent = self.state.petVisible ? '隐藏桌宠' : '显示桌宠';
  }
  function renderFooter() {
    modules['bridge'].state.el('version').textContent = self.state.version ? 'v' + self.state.version : '';
    modules['bridge'].state.el('about-info').textContent = '米游桌宠 \xB7 ' + (self.state.version ? 'v' + self.state.version : '\u2014');
  }
  function renderPos() {
    var node = modules['bridge'].state.el('pos-info');
    if (node === null)
      return;
    if (self.state.petPos === null || typeof self.state.petPos !== 'object') {
      node.textContent = '位置\uFF1A未获取';
      return;
    }
    var edgeText = self.state.petEdge && self.state.EDGE_LABELS[self.state.petEdge] ? ' \xB7 贴' + self.state.EDGE_LABELS[self.state.petEdge] : '';
    var snapText = self.state.snapCount > 0 ? ' \xB7 吸附 ' + self.state.snapCount + ' 次' : '';
    node.textContent = '位置\uFF1A' + Math.round(Number(self.state.petPos.x) || 0) + ', ' + Math.round(Number(self.state.petPos.y) || 0) + edgeText + snapText;
  }
  function bodyName() {
    return self.state.currentBody === 'paimon' ? '派蒙' : 'Fairy';
  }
  function renderMore() {
    if (self.state.moreHeadline !== null) {
      var size = self.state.settings === null ? 0 : Math.round(Number(self.state.settings.sizePct) || 0);
      self.state.moreHeadline.textContent = self.bodyName() + (size > 0 ? ' \xB7 ' + size + '%' : '');
    }
    if (self.state.moreLockMeta !== null)
      self.state.moreLockMeta.textContent = self.isOn('lockPos') ? '已锁定\uFF0C禁止拖动' : '未锁定';
  }
  function disarmReset() {
    self.state.resetArmed = false;
    if (self.state.resetTimer !== null) {
      clearTimeout(self.state.resetTimer);
      self.state.resetTimer = null;
    }
    if (self.state.moreResetTitle !== null)
      self.state.moreResetTitle.textContent = '恢复默认设置';
  }
  function armReset() {
    self.state.resetArmed = true;
    if (self.state.moreResetTitle !== null)
      self.state.moreResetTitle.textContent = '再点一次确认';
    if (self.state.resetTimer !== null)
      clearTimeout(self.state.resetTimer);
    self.state.resetTimer = setTimeout(self.disarmReset, 5000);
  }
  function renderAll() {
    self.renderRun();
    self.renderSwitches();
    self.renderAppearance();
    self.renderBodies();
    self.renderPetButton();
    self.renderFooter();
    self.renderPos();
    self.renderMore();
  }
  function bindSlider(id, labelId, format, apply) {
    var input = modules['bridge'].state.el(id);
    var label = modules['bridge'].state.el(labelId);
    input.addEventListener('input', function () {
      label.textContent = format(Number(input.value));
    });
    input.addEventListener('change', function () {
      self.patchSettings(apply(Number(input.value)));
    });
  }
  function initializeState() {
    state.BODIES = [
      {
        id: 'fairy',
        name: 'Fairy',
        icon: './body-fairy.svg'
      },
      {
        id: 'paimon',
        name: '派蒙',
        icon: './paimon-still.svg'
      }
    ];
    state.EDGE_LABELS = {
      left: '左边',
      right: '右边',
      top: '顶部',
      bottom: '底部'
    };
    state.bodyList = modules['bridge'].state.el('body-list');
    state.bodyTile = modules['bridge'].state.el('tile-body');
    state.petBtn = modules['bridge'].state.el('toggle-pet');
    state.moreHeadline = modules['bridge'].state.el('more-headline');
    state.moreLockMeta = modules['bridge'].state.el('more-lock-meta');
    state.moreResetTitle = modules['bridge'].state.el('more-reset-title');
    state.settings = null;
    state.run = {
      running: false,
      phase: '',
      action: '',
      elapsedSec: 0,
      tools: 0,
      sleeping: false
    };
    state.version = function () {
      try {
        var ctx = window.aicode && typeof window.aicode.context === 'function' ? window.aicode.context() : null;
        return ctx && typeof ctx.version === 'string' ? ctx.version : '';
      } catch (error) {
        return '';
      }
    }();
    state.petPos = null;
    state.petEdge = null;
    state.snapCount = 0;
    state.petVisible = true;
    state.currentBody = 'fairy';
    state.resetArmed = false;
    state.resetTimer = null;
    state.currentView = 'main';
    state.chatVisible = false;
    state.statusTimer = null;
  }
  function mount() {
    document.querySelectorAll('.switch-grid [data-key]').forEach(function (button) {
      const indicator = document.createElement('span'); indicator.className = 'switch-state'; button.appendChild(indicator);
    });
    document.querySelectorAll('input[type="range"]').forEach(function (range) {
      let startX = 0, startY = 0, original = '', vertical = false;
      range.addEventListener('touchstart', function (event) { const touch = event.touches[0]; if (!touch) return; startX = touch.clientX; startY = touch.clientY; original = range.value; vertical = false; }, {passive:true});
      range.addEventListener('touchmove', function (event) { const touch = event.touches[0]; if (!touch) return; if (Math.abs(touch.clientY-startY) > Math.max(6,Math.abs(touch.clientX-startX))) vertical = true; if (vertical) range.value = original; }, {passive:true});
      range.addEventListener('change', function () { if (vertical) { range.value = original; vertical = false; range.dispatchEvent(new Event('input')); } }, true);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (btn) {
      btn.addEventListener('click', function () {
        self.setView(btn.getAttribute('data-go'));
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (btn) {
      btn.addEventListener('click', function () {
        self.setView(btn.getAttribute('data-back'));
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-act]'), function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        if (act === 'say')
          modules['bridge'].post({ type: 'tool.say' });
        else if (act === 'body')
          modules['bridge'].post({ type: 'tool.body' });
        else if (act === 'resetpos')
          modules['bridge'].post({ type: 'tool.resetpos' });
        else if (act === 'reset') {
          if (self.state.resetArmed) {
            self.disarmReset();
            modules['bridge'].post({ type: 'tool.reset' });
          } else {
            self.armReset();
          }
        }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-key]'), function (btn) {
      btn.addEventListener('click', function () {
        self.patchSettings(self.togglePatch(btn.getAttribute('data-key')));
      });
    });
    modules['bridge'].state.el('btn-stop').addEventListener('click', function () {
      modules['bridge'].post({ type: 'tool.stop' });
    });
    modules['bridge'].state.el('open-settings').addEventListener('click', function () {
      self.setStatus('设置 \u2192 插件 \u2192 米游桌宠 \u2192 设置页');
    });
    self.state.petBtn.addEventListener('click', function () {
      modules['bridge'].post({
        type: 'tool.visible',
        visible: !self.state.petVisible
      });
    });
    self.bindSlider('set-size', 'set-size-val', function (value) {
      return value + '%';
    }, function (value) {
      return { sizePct: value };
    });
    self.bindSlider('set-bubble-size', 'set-bubble-size-val', function (value) {
      return value + '%';
    }, function (value) {
      return { bubble: Object.assign({}, self.state.settings ? self.state.settings.bubble : {}, { sizePct: value }) };
    });
    self.bindSlider('set-bubble-font', 'set-bubble-font-val', function (value) {
      return String(value);
    }, function (value) {
      return { bubble: Object.assign({}, self.state.settings ? self.state.settings.bubble : {}, { fontPx: value }) };
    });
    self.bindSlider('set-art-opacity', 'set-art-opacity-val', function (value) {
      return value + '%';
    }, function (value) {
      return { art: Object.assign({}, self.state.settings ? self.state.settings.art : {}, { opacity: value / 100 }) };
    });
    modules['bridge'].state.el('close').addEventListener('click', function () {
      self.state.chatVisible = false;
      modules['timer'].stopTick();
      modules['bridge'].post({ type: 'chat.close' });
    });
  }
  function assignSettings(value) { state.settings = value; return value; }
  function assignRun(value) { state.run = value; return value; }
  function assignVersion(value) { state.version = value; return value; }
  function assignCurrentBody(value) { state.currentBody = value; return value; }
  function assignPetVisible(value) { state.petVisible = value; return value; }
  function assignPetPos(value) { state.petPos = value; return value; }
  function assignPetEdge(value) { state.petEdge = value; return value; }
  function assignSnapCount(value) { state.snapCount = value; return value; }
  function assignChatVisible(value) { state.chatVisible = value; return value; }
  self = {
    assignSettings,
    assignRun,
    assignVersion,
    assignCurrentBody,
    assignPetVisible,
    assignPetPos,
    assignPetEdge,
    assignSnapCount,
    assignChatVisible,

    state,
    setView,
    setStatus,
    formatElapsed,
    phaseText,
    renderRun,
    isOn,
    togglePatch,
    patchSettings,
    renderSwitches,
    renderBodies,
    renderAppearance,
    renderPetButton,
    renderFooter,
    renderPos,
    bodyName,
    renderMore,
    disarmReset,
    armReset,
    renderAll,
    bindSlider,
    initializeState,
    mount
  };
  return self;
}
