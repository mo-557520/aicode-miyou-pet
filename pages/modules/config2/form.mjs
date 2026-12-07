export function createModule(modules) {
  const state = {};
  let self;
  function syncRangeLabel(id) {
    var label = modules['bridge'].state.el(id + '-value');
    var format = self.state.RANGE_LABELS[id];
    if (label === null || format === undefined)
      return;
    label.textContent = format(modules['bridge'].state.el(id).value);
  }
  function renderSwatches(hostId, items, current, onPick) {
    var host = modules['bridge'].state.el(hostId);
    if (host === null)
      return;
    host.textContent = '';
    items.forEach(function (preset) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-id', preset.id);
      button.setAttribute('aria-pressed', preset.id === current ? 'true' : 'false');
      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = preset.colors ? 'linear-gradient(135deg, ' + preset.colors[0] + ', ' + preset.colors[1] + ')' : preset.color;
      button.appendChild(dot);
      button.appendChild(document.createTextNode(preset.name));
      button.addEventListener('click', function () {
        onPick(preset.id);
        Array.prototype.forEach.call(host.querySelectorAll('button'), function (node) {
          node.setAttribute('aria-pressed', node.getAttribute('data-id') === preset.id ? 'true' : 'false');
        });
        modules['persistence'].scheduleSave();
      });
      host.appendChild(button);
    });
  }
  function renderPalettes() {
    self.renderSwatches('palettes', self.state.PALETTES, self.state.currentPalette, function (id) {
      self.state.currentPalette = id;
    });
    self.renderSwatches('alert-palettes', self.state.PALETTES, self.state.currentAlertPalette, function (id) {
      self.state.currentAlertPalette = id;
    });
    self.renderSwatches('bubble-colors', self.state.PALETTES, self.state.currentBubbleColor, function (id) {
      self.state.currentBubbleColor = id;
    });
    self.renderSwatches('bubble-alert-colors', self.state.PALETTES, self.state.currentBubbleAlert, function (id) {
      self.state.currentBubbleAlert = id;
    });
    self.renderSwatches('bubble-text-colors', self.state.TEXT_COLORS, self.state.currentTextColor, function (id) {
      self.state.currentTextColor = id;
    });
  }
  function renderBodies() {
    var host = modules['bridge'].state.el('bodies');
    if (host === null)
      return;
    host.textContent = '';
    self.state.BODIES.forEach(function (body) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-body', body.id);
      button.setAttribute('aria-pressed', body.id === self.state.currentBody ? 'true' : 'false');
      var thumb = document.createElement('img');
      thumb.className = 'body-thumb';
      thumb.src = body.thumb;
      thumb.alt = '';
      var name = document.createElement('span');
      name.className = 'body-name';
      name.textContent = body.name;
      button.appendChild(thumb);
      button.appendChild(name);
      button.addEventListener('click', function () {
        void modules['persistence'].switchBody(body.id);
      });
      host.appendChild(button);
    });
  }
  function applyBodyVisibility() {
    var paimon = self.state.currentBody === 'paimon';
    Array.prototype.forEach.call(document.querySelectorAll('[data-fairy-only]'), function (node) {
      node.hidden = paimon;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-paimon-only]'), function (node) {
      node.hidden = !paimon;
    });
  }
  function syncDependencies() {
    const el = modules['bridge'].state.el;
    const rules = [['whisper-sec', 'whisper-enabled'], ['sleep-min', 'sleep-enabled'], ['status-lines', 'status-bubble']];
    rules.forEach(function (pair) {
      const control = el(pair[0]);
      const inactive = !el(pair[1]).checked;
      control.disabled = inactive || modules['persistence'].state.formOperation;
      control.closest('.row').classList.toggle('is-dependent-off', inactive);
    });
    const bodyName = self.state.currentBody === 'paimon' ? '派蒙' : 'Fairy';
    const editing = el('editing-body');
    if (editing) editing.textContent = '正在编辑：' + bodyName;
    document.querySelectorAll('[data-body-scope]').forEach(function (node) { node.textContent = bodyName + ' 独立'; });
  }
  function readForm() {
    return {
      enabled: modules['bridge'].state.el('en-enabled').checked,
      visibilityPolicy: modules['bridge'].state.el('vis-policy').value,
      sizePct: Number(modules['bridge'].state.el('size-pct').value),
      palette: self.state.currentPalette,
      body: self.state.currentBody,
      bubble: {
        sizePct: Number(modules['bridge'].state.el('bubble-size').value),
        fontPx: Number(modules['bridge'].state.el('bubble-font').value),
        durationSec: Number(modules['bridge'].state.el('bubble-duration').value),
        bold: modules['bridge'].state.el('bubble-bold').checked,
        transparency: 100 - Number(modules['bridge'].state.el('bubble-transparency').value),
        color: self.state.currentBubbleColor,
        alertColor: self.state.currentBubbleAlert,
        textColor: self.state.currentTextColor,
        outline: modules['bridge'].state.el('bubble-outline').checked
      },
      motion: {
        bobPx: Number(modules['bridge'].state.el('bob-px').value),
        bobSec: Number(modules['bridge'].state.el('bob-sec').value),
        tilt: Number(modules['bridge'].state.el('tilt').value)
      },
      blink: {
        sec: Number(modules['bridge'].state.el('blink-sec').value),
        jitterPct: Number(modules['bridge'].state.el('blink-jitter').value),
        doubleChance: Number(modules['bridge'].state.el('blink-double').value) / 100
      },
      behavior: {
        clickSpeak: modules['bridge'].state.el('click-speak').checked,
        statusBubble: modules['bridge'].state.el('status-bubble').checked,
        statusLines: Number(modules['bridge'].state.el('status-lines').value),
        workingSec: Number(modules['bridge'].state.el('working-sec').value),
        timerBubble: self.state.currentSettings && self.state.currentSettings.behavior ? self.state.currentSettings.behavior.timerBubble === true : false,
        edgeHide: modules['bridge'].state.el('edge-hide').checked,
        edgeSnap: modules['bridge'].state.el('edge-snap').checked,
        fling: modules['bridge'].state.el('fling-enabled').checked,
        taskAlert: modules['bridge'].state.el('task-alert').checked,
        lockPos: self.state.currentSettings && self.state.currentSettings.behavior ? self.state.currentSettings.behavior.lockPos === true : false
      },
      lineSets: modules['lines'].collectLineSets(),
      lineStyles: modules['lines'].collectLineStyles(),
      toolLabels: modules['lines'].collectToolLabels(),
      work: {
        halfEye: modules['bridge'].state.el('half-eye').checked,
        scan: modules['bridge'].state.el('scan').checked,
        holdMs: Number(modules['bridge'].state.el('hold-ms').value)
      },
      whisper: {
        enabled: modules['bridge'].state.el('whisper-enabled').checked,
        intervalSec: Number(modules['bridge'].state.el('whisper-sec').value)
      },
      sleep: {
        enabled: modules['bridge'].state.el('sleep-enabled').checked,
        afterMin: self.state.SLEEP_STEPS[Number(modules['bridge'].state.el('sleep-min').value)] || 10
      },
      greet: { enabled: modules['bridge'].state.el('greet-enabled').checked },
      art: {
        opacity: Number(modules['bridge'].state.el('art-opacity').value) / 100,
        outline: modules['bridge'].state.el('outline-enabled').checked
      },
      cape: { enabled: modules['bridge'].state.el('cape-enabled').checked },
      alertPalette: self.state.currentAlertPalette,
      performance: {
        grain: modules['bridge'].state.el('perf-grain').checked,
        glow: modules['bridge'].state.el('perf-glow').checked,
        glitch: modules['bridge'].state.el('perf-glitch').checked
      }
    };
  }
  function fill(settings, opts) {
    self.state.currentSettings = settings;
    modules['lines'].assignCurrentLineStyles(settings.lineStyles || {});
    self.state.currentPalette = settings.palette;
    self.state.currentAlertPalette = settings.alertPalette || 'crimson';
    self.state.currentBubbleColor = settings.bubble.color || 'gem';
    self.state.currentBubbleAlert = settings.bubble.alertColor || 'crimson';
    self.state.currentTextColor = settings.bubble.textColor || 'ink';
    self.state.currentBody = settings.body === 'paimon' ? 'paimon' : 'fairy';
    self.state.lastSizePct = settings.sizePct;
    modules['bridge'].state.el('diag-size').textContent = Math.round(self.state.SIZE_BASE.width * settings.sizePct / 100) + '\xD7' + Math.round(self.state.SIZE_BASE.height * settings.sizePct / 100) + '\uFF08' + settings.sizePct + '%\uFF09';
    modules['bridge'].state.el('diag-bubble-size').textContent = Math.round(self.state.BUBBLE_BASE.width * settings.bubble.sizePct / 100) + '\xD7' + Math.round(self.state.BUBBLE_BASE.height * settings.bubble.sizePct / 100) + '\uFF08' + settings.bubble.sizePct + '%\uFF09';
    modules['bridge'].state.el('en-enabled').checked = settings.enabled === true;
    modules['bridge'].state.el('vis-policy').value = settings.visibilityPolicy;
    modules['bridge'].state.el('size-pct').value = String(settings.sizePct);
    var artOpacity = Math.round((Number(settings.art && settings.art.opacity) || 1) * 100);
    modules['bridge'].state.el('art-opacity').value = String(Math.max(30, Math.min(100, artOpacity)));
    modules['bridge'].state.el('bob-px').value = String(settings.motion.bobPx);
    modules['bridge'].state.el('bob-sec').value = String(settings.motion.bobSec);
    modules['bridge'].state.el('tilt').value = String(settings.motion.tilt);
    modules['bridge'].state.el('bubble-size').value = String(settings.bubble.sizePct);
    modules['bridge'].state.el('bubble-font').value = String(settings.bubble.fontPx);
    modules['bridge'].state.el('bubble-duration').value = String(settings.bubble.durationSec);
    modules['bridge'].state.el('bubble-transparency').value = String(100 - settings.bubble.transparency);
    modules['bridge'].state.el('bubble-bold').checked = settings.bubble.bold === true;
    modules['bridge'].state.el('bubble-outline').checked = settings.bubble.outline === true;
    modules['bridge'].state.el('blink-sec').value = String(settings.blink.sec);
    modules['bridge'].state.el('blink-jitter').value = String(settings.blink.jitterPct);
    modules['bridge'].state.el('blink-double').value = String(Math.round(settings.blink.doubleChance * 100));
    modules['bridge'].state.el('click-speak').checked = settings.behavior.clickSpeak === true;
    modules['bridge'].state.el('status-bubble').checked = settings.behavior.statusBubble !== false;
    modules['bridge'].state.el('status-lines').value = String(settings.behavior.statusLines || 2);
    modules['bridge'].state.el('working-sec').value = String(settings.behavior.workingSec === 0 ? 0 : settings.behavior.workingSec || 300);
    modules['bridge'].state.el('edge-hide').checked = settings.behavior.edgeHide !== false;
    modules['bridge'].state.el('edge-snap').checked = settings.behavior.edgeSnap !== false;
    modules['bridge'].state.el('fling-enabled').checked = settings.behavior.fling !== false;
    modules['bridge'].state.el('task-alert').checked = settings.behavior.taskAlert === true;
    modules['bridge'].state.el('outline-enabled').checked = !!(settings.art && settings.art.outline);
    modules['bridge'].state.el('cape-enabled').checked = !(settings.cape && settings.cape.enabled === false);
    var custom = {};
    var sets = settings.lineSets || {};
    Object.keys(sets).forEach(function (key) {
      custom[key] = sets[key];
    });
    if (!custom.tap) {
      var legacy = settings.behavior ? settings.behavior.lines : null;
      var defTap = modules['lines'].state.lineDefaults.tap || [];
      var sameAsDefault = Array.isArray(legacy) && legacy.length === defTap.length && legacy.every(function (line, index) {
        return line === defTap[index];
      });
      if (Array.isArray(legacy) && legacy.length > 0 && !sameAsDefault)
        custom.tap = legacy;
    }
    if (!(opts && opts.keepLines === true))
      modules['lines'].buildLineSets(null, custom, settings.toolLabels || {});
    modules['bridge'].state.el('half-eye').checked = settings.work.halfEye === true;
    modules['bridge'].state.el('scan').checked = settings.work.scan === true;
    modules['bridge'].state.el('hold-ms').value = String(settings.work.holdMs);
    modules['bridge'].state.el('whisper-enabled').checked = settings.whisper ? settings.whisper.enabled === true : false;
    var whisperChoices = [
      1,
      5,
      10,
      30,
      60
    ];
    var whisperSec = Number(settings.whisper ? settings.whisper.intervalSec : 60);
    var nearest = whisperChoices[0];
    var bestDist = Infinity;
    whisperChoices.forEach(function (choice) {
      var dist = Math.abs(choice - whisperSec);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = choice;
      }
    });
    modules['bridge'].state.el('whisper-sec').value = String(nearest);
    modules['bridge'].state.el('sleep-enabled').checked = settings.sleep ? settings.sleep.enabled !== false : true;
    var sleepMinutes = settings.sleep ? settings.sleep.afterMin : 10;
    var sleepIndex = 0;
    var sleepBest = Infinity;
    self.state.SLEEP_STEPS.forEach(function (step, index) {
      var diff = Math.abs(step - sleepMinutes);
      if (diff < sleepBest) {
        sleepBest = diff;
        sleepIndex = index;
      }
    });
    modules['bridge'].state.el('sleep-min').value = String(sleepIndex);
    modules['bridge'].state.el('greet-enabled').checked = settings.greet ? settings.greet.enabled !== false : true;
    modules['bridge'].state.el('perf-grain').checked = settings.performance.grain === true;
    modules['bridge'].state.el('perf-glow').checked = settings.performance.glow === true;
    modules['bridge'].state.el('perf-glitch').checked = settings.performance.glitch === true;
    Object.keys(self.state.RANGE_LABELS).forEach(self.syncRangeLabel);
    self.renderPalettes();
    self.renderBodies();
    self.applyBodyVisibility();
    self.syncDependencies();
    modules['bridge'].state.el('config-error').hidden = true;
    modules['persistence'].assignSavedForm(JSON.stringify(self.readForm()));
    if (modules['persistence'].state.formOperation)
      modules['persistence'].lockFormControls();
  }
  function initializeState() {
    state.currentSettings = null;
    state.PALETTES = [
      {
        id: 'gem',
        name: '宝石蓝',
        colors: [
          '#2b46c8',
          '#3481cd'
        ]
      },
      {
        id: 'sakura',
        name: '樱粉',
        colors: [
          '#cf6b93',
          '#e081a6'
        ]
      },
      {
        id: 'celadon',
        name: '青瓷',
        colors: [
          '#6fa495',
          '#7fb3a4'
        ]
      },
      {
        id: 'amber',
        name: '琥珀金',
        colors: [
          '#d99b22',
          '#e6ac3c'
        ]
      },
      {
        id: 'mono',
        name: '灰白',
        colors: [
          '#8a93a3',
          '#9aa4b5'
        ]
      },
      {
        id: 'crimson',
        name: '绯红',
        colors: [
          '#c22f3b',
          '#d94a56'
        ]
      }
    ];
    state.BODIES = [
      {
        id: 'fairy',
        name: 'Fairy',
        thumb: './body-fairy.svg'
      },
      {
        id: 'paimon',
        name: '派蒙',
        thumb: './paimon.webp'
      }
    ];
    state.TEXT_COLORS = [
      {
        id: 'ink',
        name: '深灰',
        color: '#2b3348'
      },
      {
        id: 'blue',
        name: '蓝',
        color: '#2f5bd3'
      },
      {
        id: 'violet',
        name: '紫',
        color: '#7a4bd6'
      },
      {
        id: 'green',
        name: '绿',
        color: '#2e8b57'
      },
      {
        id: 'orange',
        name: '橙',
        color: '#d1791c'
      },
      {
        id: 'red',
        name: '红',
        color: '#c22f3b'
      }
    ];
    state.currentPalette = 'gem';
    state.currentAlertPalette = 'crimson';
    state.currentBubbleColor = 'gem';
    state.currentBubbleAlert = 'crimson';
    state.currentTextColor = 'ink';
    state.currentBody = 'fairy';
    state.lastSizePct = null;
    state.SIZE_BASE = {
      width: 204,
      height: 196
    };
    state.BUBBLE_BASE = {
      width: 156,
      height: 94
    };
    state.SLEEP_STEPS = [
      0.5,
      1,
      1.5,
      2,
      3,
      5,
      10,
      20,
      30
    ];
    state.RANGE_LABELS = {
      'size-pct': function (value) {
        var pct = Number(value);
        return pct + '%\n' + Math.round(self.state.SIZE_BASE.width * pct / 100) + ' \xD7 ' + Math.round(self.state.SIZE_BASE.height * pct / 100);
      },
      'bubble-size': function (value) {
        return value + '%';
      },
      'bubble-font': function (value) {
        return value + 'px';
      },
      'bubble-duration': function (value) {
        return Number(value).toFixed(1) + ' 秒';
      },
      'bubble-transparency': function (value) {
        return value + '%';
      },
      'art-opacity': function (value) {
        return value + '%';
      },
      'bob-px': function (value) {
        return value + 'px';
      },
      'bob-sec': function (value) {
        return value + ' 秒';
      },
      tilt: function (value) {
        return value + '\xB0';
      },
      'blink-sec': function (value) {
        return value + ' 秒';
      },
      'blink-jitter': function (value) {
        return value + '%';
      },
      'blink-double': function (value) {
        return value + '%';
      },
      'hold-ms': function (value) {
        return (Number(value) / 1000) + ' 秒';
      },
      'sleep-min': function (value) {
        var minutes = self.state.SLEEP_STEPS[Number(value)];
        if (!(minutes > 0))
          return '';
        if (minutes < 1)
          return Math.round(minutes * 60) + ' 秒';
        if (minutes === 1)
          return '1 分钟';
        if (minutes === 1.5)
          return '1 分 30 秒';
        return minutes + ' 分钟';
      },
      'whisper-sec': function (value) {
        var sec = Number(value);
        return sec < 60 ? sec + ' 秒' : '1 分钟';
      },
      'status-lines': function (value) {
        return value === '1' ? '1 行\uFF08仅当前\uFF09' : value + ' 行';
      },
      'working-sec': function (value) {
        var sec = Number(value);
        if (!(sec > 0))
          return '关闭';
        return sec >= 60 ? sec / 60 + ' 分钟' : sec + ' 秒';
      }
    };
  }
  function mount() {
    ['whisper-enabled', 'sleep-enabled', 'status-bubble'].forEach(function (id) { modules['bridge'].state.el(id).addEventListener('change', self.syncDependencies); });
    Object.keys(self.state.RANGE_LABELS).forEach(function (id) {
      var input = modules['bridge'].state.el(id);
      input.addEventListener('input', function () {
        self.syncRangeLabel(id);
        modules['persistence'].scheduleSave();
      });
    });
    [
      'en-enabled',
      'vis-policy',
      'click-speak',
      'status-bubble',
      'edge-hide',
      'edge-snap',
      'fling-enabled',
      'task-alert',
      'whisper-enabled',
      'whisper-sec',
      'sleep-enabled',
      'greet-enabled',
      'outline-enabled',
      'cape-enabled',
      'half-eye',
      'scan',
      'perf-grain',
      'perf-glow',
      'perf-glitch',
      'bubble-bold',
      'bubble-outline'
    ].forEach(function (id) {
      modules['bridge'].state.el(id).addEventListener('change', modules['persistence'].scheduleSave);
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[type="range"]'), function (range) {
      var startX = 0;
      var startY = 0;
      var startValue = '';
      var axis = null;
      range.addEventListener('touchstart', function (event) {
        var touch = event.touches[0];
        if (!touch)
          return;
        startX = touch.clientX;
        startY = touch.clientY;
        startValue = range.value;
        axis = null;
      }, { passive: true });
      range.addEventListener('touchmove', function (event) {
        var touch = event.touches[0];
        if (!touch || axis === 'x')
          return;
        var dx = Math.abs(touch.clientX - startX);
        var dy = Math.abs(touch.clientY - startY);
        if (axis === null) {
          if (dx < 6 && dy < 6)
            return;
          axis = dy > dx ? 'y' : 'x';
        }
        if (axis === 'y')
          range.value = startValue;
      }, { passive: true });
    });
  }
  function assignCurrentBody(value) { state.currentBody = value; return value; }
  function assignCurrentPalette(value) { state.currentPalette = value; return value; }
  function assignCurrentAlertPalette(value) { state.currentAlertPalette = value; return value; }
  function assignCurrentBubbleColor(value) { state.currentBubbleColor = value; return value; }
  function assignCurrentBubbleAlert(value) { state.currentBubbleAlert = value; return value; }
  function assignCurrentTextColor(value) { state.currentTextColor = value; return value; }
  self = {
    syncDependencies,
    assignCurrentBody,
    assignCurrentPalette,
    assignCurrentAlertPalette,
    assignCurrentBubbleColor,
    assignCurrentBubbleAlert,
    assignCurrentTextColor,

    state,
    syncRangeLabel,
    renderSwatches,
    renderPalettes,
    renderBodies,
    applyBodyVisibility,
    readForm,
    fill,
    initializeState,
    mount
  };
  return self;
}
