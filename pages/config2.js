(function () {
  'use strict';

  var api = window.aicode;
  var PAGE_VERSION = document.documentElement.getAttribute('data-version') || 'unknown';

  // 版本号以宿主返回的插件版本为准，避免每次发版漏改页面里的静态值
  function versionTag(version) {
    if (typeof version !== 'string' || version.length === 0) return 'unknown';
    var match = version.match(/(?:^|-)(rc\.\d+)$/);
    return match ? match[1] : version;
  }

  function applyPageVersion(version) {
    if (typeof version !== 'string' || version.length === 0) return;
    PAGE_VERSION = version;
    document.documentElement.setAttribute('data-version', version);
    var label = document.querySelector('.ver');
    if (label !== null) label.textContent = versionTag(version);
  }

  if (api !== undefined && typeof api.context === 'function') {
    Promise.resolve(api.context())
      .then(function (context) {
        if (context && typeof context.version === 'string') applyPageVersion(context.version);
      })
      .catch(function () {});
  }

  // 主题：默认黑夜，选择记在本地；白天沿用页面自带的浅色玻璃
  var THEME_KEY = 'miyou-pet-config-theme';
  var themeRoot = document.documentElement;

  function currentTheme() {
    return themeRoot.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function applyTheme(theme) {
    themeRoot.setAttribute('data-theme', theme);
    var toggle = document.getElementById('theme-toggle');
    if (toggle !== null) toggle.setAttribute('aria-label', theme === 'dark' ? '切换到白天' : '切换到黑夜');
  }

  function readStoredTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch (error) {
      return null;
    }
  }

  applyTheme(readStoredTheme() || 'dark');

  // 配置页问题只能间接排查：把关键步骤写进插件日志
  function debugLog(event, detail) {
    if (api === undefined || typeof api.invoke !== 'function') return;
    try {
      var payload = { event: event, v: PAGE_VERSION };
      if (detail) {
        Object.keys(detail).forEach(function (key) {
          payload[key] = detail[key];
        });
      }
      void api.invoke('config.debug', payload);
    } catch (error) {}
  }

  // 搜索浮层依赖 header 作定位父级；旧页面缓存的 HTML 可能没有这条规则，运行时补上
  var headerNode = document.querySelector('header');
  if (headerNode !== null && getComputedStyle(headerNode).position === 'static') {
    headerNode.style.position = 'relative';
  }
  var el = function (id) {
    return document.getElementById(id);
  };

  var currentSettings = null;

  var PALETTES = [
    { id: 'gem', name: '宝石蓝', colors: ['#2b46c8', '#3481cd'] },
    { id: 'sakura', name: '樱粉', colors: ['#cf6b93', '#e081a6'] },
    { id: 'celadon', name: '青瓷', colors: ['#6fa495', '#7fb3a4'] },
    { id: 'amber', name: '琥珀金', colors: ['#d99b22', '#e6ac3c'] },
    { id: 'mono', name: '灰白', colors: ['#8a93a3', '#9aa4b5'] },
    { id: 'crimson', name: '绯红', colors: ['#c22f3b', '#d94a56'] }
  ];

  // 台词按用途分组展示，组内顺序即页面顺序；组本身可折叠
  var LINE_GROUPS = [
    {
      title: '问候类',
      items: [
        ['boot', '开机问候'],
        ['morning', '早上'],
        ['evening', '晚上'],
        ['late_night', '深夜']
      ]
    },
    {
      title: '行为类',
      items: [
        ['tap', '单击'],
        ['tap_many', '连点'],
        ['fling', '被甩动'],
        ['edge', '贴边']
      ]
    },
    {
      title: '闲聊类',
      items: [
        ['idle_long', '久置'],
        ['random', '碎碎念'],
        ['working', '工作陪聊']
      ]
    },
    {
      title: '睡眠类',
      items: [
        ['sleep', '入睡'],
        ['wake', '被叫醒']
      ]
    },
    {
      title: '状态类',
      single: true,
      items: [
        ['ws_thinking', '思考中'],
        ['ws_working', '工具调用'],
        ['ws_waiting', '等待确认'],
        ['ws_retry', '模型重试'],
        ['ws_result', '思考完成'],
        ['ws_success', '完成'],
        ['ws_error', '出错']
      ]
    }
  ];

  // 状态类台词是带占位符的模板，每类只能有一句
  var SINGLE_LINE_KEYS = {};
  LINE_GROUPS.forEach(function (group) {
    if (group.single !== true) return;
    group.items.forEach(function (pair) {
      SINGLE_LINE_KEYS[pair[0]] = true;
    });
  });

  var LINE_CATEGORIES = [];
  LINE_GROUPS.forEach(function (group) {
    group.items.forEach(function (pair) {
      LINE_CATEGORIES.push(pair);
    });
  });

  var lineDefaults = {};
  var toolDefaults = {};
  var toolItems = [];
  var lineGroupOpen = {};

  var LINE_LABELS = {};
  LINE_CATEGORIES.forEach(function (pair) {
    LINE_LABELS[pair[0]] = pair[1];
  });

  function lineValues(details) {
    var out = [];
    Array.prototype.forEach.call(details.querySelectorAll('.line-item input'), function (input) {
      var value = input.value.trim();
      if (value.length > 0) out.push(value);
    });
    return out;
  }

  function updateLineTitle(details) {
    var key = details.getAttribute('data-category');
    var list = details.querySelector('.line-list');
    var title = details.querySelector('.line-title');
    if (list === null || title === null) return;
    var lines = lineValues(details);
    var def = lineDefaults[key] || [];
    var same =
      lines.length === def.length &&
      lines.every(function (line, index) {
        return line === def[index];
      });
    title.textContent = (LINE_LABELS[key] || key) + '（' + lines.length + ' 句' + (same ? '' : '，已自定义') + '）';
    var progressNode = details.querySelector('.line-progress');
    if (progressNode !== null) {
      var info = currentLineProgress[key];
      var seen = info && typeof info.seen === 'number' ? info.seen : 0;
      progressNode.textContent = seen + '/' + lines.length;
    }
    Array.prototype.forEach.call(details.querySelectorAll('.line-item'), function (item, index) {
      var no = item.querySelector('.line-no');
      if (no !== null) no.textContent = String(index + 1);
    });
  }

  function buildLineRow(details, value) {
    var row = document.createElement('div');
    row.className = 'line-item';
    var no = document.createElement('span');
    no.className = 'line-no';
    var input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.maxLength = 200;
    input.spellcheck = false;
    input.addEventListener('input', function () {
      updateLineTitle(details);
      scheduleSave();
    });
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'line-del';
    del.setAttribute('aria-label', '删除这一句');
    del.textContent = '×';
    del.addEventListener('click', function () {
      row.remove();
      updateLineTitle(details);
      scheduleSave();
    });
    row.appendChild(no);
    row.appendChild(input);
    row.appendChild(del);
    var key = details.getAttribute('data-category');
    if (SINGLE_LINE_KEYS[key] === true) {
      row.classList.add('has-style');
      row.appendChild(buildLineStyle(key));
    }
    return row;
  }

  function buildLineStyle(key) {
    var wrap = document.createElement('div');
    wrap.className = 'line-style';
    var dots = document.createElement('span');
    dots.className = 'style-dots';
    var style = currentLineStyles[key] || {};
    // 默认选中优先级：该句显式色 > 状态类默认色 > 全局文字颜色
    var inherited = TEXT_TO_STATE[currentTextColor] || '';
    var shown = style.color || STATE_DEFAULT[key] || inherited;
    STATE_COLORS.forEach(function (preset) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'style-dot';
      dot.setAttribute('data-color', preset.id);
      dot.style.setProperty('--c', preset.color);
      if (shown === preset.id) dot.classList.add('is-on');
      dot.addEventListener('click', function (event) {
        event.preventDefault();
        var cur = currentLineStyles[key] || {};
        var nextColor = cur.color === preset.id ? '' : preset.id;
        currentLineStyles[key] = { color: nextColor, bold: cur.bold === true };
        var after = nextColor || STATE_DEFAULT[key] || inherited;
        Array.prototype.forEach.call(dots.querySelectorAll('.style-dot'), function (node) {
          node.classList.toggle('is-on', node.getAttribute('data-color') === after);
        });
        scheduleSave();
      });
      dots.appendChild(dot);
    });
    var bold = document.createElement('button');
    bold.type = 'button';
    bold.className = 'style-bold';
    bold.textContent = 'B';
    if (style.bold === true) bold.classList.add('is-on');
    bold.addEventListener('click', function (event) {
      event.preventDefault();
      var cur = currentLineStyles[key] || {};
      var nextBold = cur.bold !== true;
      currentLineStyles[key] = { color: cur.color || '', bold: nextBold };
      bold.classList.toggle('is-on', nextBold);
      scheduleSave();
    });
    wrap.appendChild(dots);
    wrap.appendChild(bold);
    return wrap;
  }

  function fillLineList(details, lines) {
    var list = details.querySelector('.line-list');
    if (list === null) return;
    list.textContent = '';
    lines.forEach(function (line) {
      list.appendChild(buildLineRow(details, line));
    });
  }

  // 一类台词一个可折叠大组；组内子目录仍是 details
  function createLineGroup(title) {
    var group = document.createElement('details');
    group.className = 'line-group';
    group.setAttribute('data-line-group', title);
    var summary = document.createElement('summary');
    var name = document.createElement('span');
    name.className = 'line-group-name';
    name.textContent = title;
    var arrow = document.createElement('span');
    arrow.className = 'group-arrow';
    summary.appendChild(name);
    summary.appendChild(arrow);
    var body = document.createElement('div');
    body.className = 'line-group-body';
    group.appendChild(summary);
    group.appendChild(body);
    return { group: group, body: body };
  }

  function buildLineSets(defaults, custom, customTools) {
    if (defaults) lineDefaults = defaults;
    var host = el('line-sets');
    if (host === null) return;
    var openedGroups = {};
    Array.prototype.forEach.call(host.querySelectorAll('details.line-group'), function (group) {
      openedGroups[group.getAttribute('data-line-group')] = group.open === true;
    });
    var opened = {};
    Array.prototype.forEach.call(host.querySelectorAll('details[data-category][open]'), function (details) {
      opened[details.getAttribute('data-category')] = true;
    });
    lineGroupOpen = openedGroups;
    host.textContent = '';
    LINE_GROUPS.forEach(function (group) {
      var node = createLineGroup(group.title);

      group.items.forEach(function (pair) {
        var key = pair[0];
        var single = SINGLE_LINE_KEYS[key] === true;
        var customList = custom && Array.isArray(custom[key]) ? custom[key] : null;
        var list = customList || lineDefaults[key] || [];
        // 状态类只保留第一句
        if (single) list = list.slice(0, 1);
        var details = document.createElement('details');
        details.className = 'line-cat';
        details.setAttribute('data-category', key);

        var summary = document.createElement('summary');
        var title = document.createElement('span');
        title.className = 'line-title';
        var resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'line-reset';
        resetBtn.textContent = '恢复默认';
        summary.appendChild(title);
        if (!single && key !== 'tool-labels') {
          var progress = document.createElement('span');
          progress.className = 'line-progress';
          var info = currentLineProgress[key];
          var seen = info && typeof info.seen === 'number' ? info.seen : 0;
          progress.textContent = seen + '/' + list.length;
          summary.appendChild(progress);
        }

        var listNode = document.createElement('div');
        listNode.className = 'line-list';

        resetBtn.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          confirmDanger(resetBtn, '再点确认', function () {
            var def = lineDefaults[key] || [];
            delete currentLineStyles[key];
            fillLineList(details, single ? def.slice(0, 1) : def);
            updateLineTitle(details);
            scheduleSave();
            flash('已恢复「' + (LINE_LABELS[key] || key) + '」');
          });
        });

        details.appendChild(summary);
        details.appendChild(resetBtn);
        details.appendChild(listNode);
        if (!single) {
          var addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className = 'action line-add';
          addBtn.textContent = '添加一句';
          addBtn.addEventListener('click', function () {
            if (listNode.querySelectorAll('.line-item').length >= 200) {
              flash('每类最多 200 句');
              return;
            }
            var row = buildLineRow(details, '');
            listNode.appendChild(row);
            updateLineTitle(details);
            var input = row.querySelector('input');
            if (input !== null) input.focus();
          });
          details.appendChild(addBtn);
        }
        fillLineList(details, list);
        updateLineTitle(details);
        if (opened[key]) details.setAttribute('open', '');
        node.body.appendChild(details);
      });

      if (openedGroups[group.title] === true) node.group.setAttribute('open', '');
      host.appendChild(node.group);
    });
    buildToolLabels(customTools);
    applyLinesFilter();
  }

  function updateToolTitle(details) {
    var title = details.querySelector('.line-title');
    if (title === null) return;
    var total = 0;
    var changed = 0;
    Array.prototype.forEach.call(details.querySelectorAll('input[data-tool-key]'), function (input) {
      total += 1;
      var key = input.getAttribute('data-tool-key');
      var value = input.value.trim();
      if (value.length > 0 && value !== (toolDefaults[key] || '')) changed += 1;
    });
    title.textContent = changed > 0 ? '工具动作（' + changed + ' / ' + total + ' 项已自定义）' : '工具动作（默认）';
  }

  function resetToolLabels() {
    var details = el('tool-label-group');
    if (details === null) return;
    Array.prototype.forEach.call(details.querySelectorAll('input[data-tool-key]'), function (input) {
      var key = input.getAttribute('data-tool-key');
      input.value = toolDefaults[key] || '';
    });
    updateToolTitle(details);
  }

  function buildToolLabels(customTools) {
    var host = el('line-sets');
    if (host === null || toolItems.length === 0) return;
    var custom = customTools || {};

    var groupNode = createLineGroup('工具调用类');

    var details = document.createElement('details');
    details.id = 'tool-label-group';
    details.className = 'line-cat';
    details.setAttribute('data-category', 'tool-labels');

    var summary = document.createElement('summary');
    var title = document.createElement('span');
    title.className = 'line-title';
    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'line-reset';
    resetBtn.textContent = '全部恢复默认';
    summary.appendChild(title);

    var desc = document.createElement('div');
    desc.className = 'hint';
    desc.textContent = '工具调用时 {action} 的取值；改动即时保存，MCP 与插件用 {name} 占位。';

    var list = document.createElement('div');
    list.className = 'line-list';
    toolItems.forEach(function (pair) {
      var key = pair[0];
      var row = document.createElement('div');
      row.className = 'line-item';
      var label = document.createElement('span');
      label.className = 'line-no tool-no';
      label.textContent = pair[1];
      var input = document.createElement('input');
      input.type = 'text';
      input.value = custom[key] || toolDefaults[key] || '';
      input.maxLength = 60;
      input.spellcheck = false;
      input.setAttribute('data-tool-key', key);
      input.addEventListener('input', function () {
        updateToolTitle(details);
        scheduleSave();
      });
      row.appendChild(label);
      row.appendChild(input);
      list.appendChild(row);
    });

    resetBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      confirmDanger(resetBtn, '再点确认', function () {
        resetToolLabels();
        scheduleSave();
        flash('工具动作已恢复默认');
      });
    });

    details.appendChild(summary);
    details.appendChild(resetBtn);
    details.appendChild(desc);
    details.appendChild(list);
    updateToolTitle(details);
    groupNode.body.appendChild(details);
    if (lineGroupOpen['工具调用类'] === true) groupNode.group.setAttribute('open', '');
    host.appendChild(groupNode.group);
  }

  function resetAllLineSets() {
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      if (details.getAttribute('data-category') === 'tool-labels') return;
      var key = details.getAttribute('data-category');
      fillLineList(details, lineDefaults[key] || []);
      updateLineTitle(details);
    });
    resetToolLabels();
    save();
    flash('台词与工具动作已恢复默认');
  }

  // 保存回包时判断台词区是否被服务端规范化过：只在真的变了（截断、丢弃）才重建，
  // 否则重建 textarea 会丢焦点并收起输入法
  function sameLineSets(left, right) {
    var a = left || {};
    var b = right || {};
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i += 1) {
      var la = a[ka[i]];
      var lb = b[ka[i]];
      if (!Array.isArray(la) || !Array.isArray(lb) || la.length !== lb.length) return false;
      for (var j = 0; j < la.length; j += 1) {
        if (la[j] !== lb[j]) return false;
      }
    }
    return true;
  }

  function sameToolLabels(left, right) {
    var a = left || {};
    var b = right || {};
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i += 1) {
      if (a[ka[i]] !== b[ka[i]]) return false;
    }
    return true;
  }

  function collectToolLabels() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#tool-label-group input[data-tool-key]'), function (input) {
      var key = input.getAttribute('data-tool-key');
      var value = input.value.trim();
      if (value.length === 0 || value === (toolDefaults[key] || '')) return;
      out[key] = value;
    });
    return out;
  }

  function collectLineSets() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      var key = details.getAttribute('data-category');
      if (key === 'tool-labels') return;
      if (details.querySelector('.line-list') === null) return;
      var lines = lineValues(details);
      var def = lineDefaults[key] || [];
      var same =
        lines.length === def.length &&
        lines.every(function (line, index) {
          return line === def[index];
        });
      if (!same) out[key] = lines;
    });
    return out;
  }

  function collectLineStyles() {
    var out = {};
    Object.keys(currentLineStyles).forEach(function (key) {
      var style = currentLineStyles[key];
      if (style && (style.color || style.bold === true)) {
        out[key] = { color: style.color || '', bold: style.bold === true };
      }
    });
    return out;
  }

  var BODIES = [
    { id: 'fairy', name: 'Fairy', thumb: './body-fairy.svg' },
    { id: 'paimon', name: '派蒙', thumb: './paimon.webp' }
  ];

  // 台词文字颜色预设，id 与 settings.mjs 的 TEXT_COLOR_IDS 对应
  var TEXT_COLORS = [
    { id: 'ink', name: '深灰', color: '#2b3348' },
    { id: 'blue', name: '蓝', color: '#2f5bd3' },
    { id: 'violet', name: '紫', color: '#7a4bd6' },
    { id: 'green', name: '绿', color: '#2e8b57' },
    { id: 'orange', name: '橙', color: '#d1791c' },
    { id: 'red', name: '红', color: '#c22f3b' }
  ];

  // 状态类每句可选颜色（红橙黄绿蓝靛紫），仅圆形色块，无文字
  var STATE_COLORS = [
    { id: 'red', color: '#c22f3b' },
    { id: 'orange', color: '#d1791c' },
    { id: 'yellow', color: '#d9a400' },
    { id: 'green', color: '#2e8b57' },
    { id: 'blue', color: '#2f5bd3' },
    { id: 'indigo', color: '#4b3fbf' },
    { id: 'purple', color: '#7a4bd6' }
  ];

  // 全局文字颜色 -> 状态类圆点的默认选中映射（ink 深灰无对应七彩）
  var TEXT_TO_STATE = { blue: 'blue', violet: 'purple', green: 'green', orange: 'orange', red: 'red' };
  // 各状态类默认显示色（与实际气泡默认色一致）：重试=红、等待确认=绿，圆点默认选中
  var STATE_DEFAULT = { ws_retry: 'red', ws_waiting: 'green' };

  var currentPalette = 'gem';
  var currentAlertPalette = 'crimson';
  var currentBubbleColor = 'gem';
  var currentBubbleAlert = 'crimson';
  var currentTextColor = 'ink';
  var currentLineStyles = {};
  var currentLineProgress = {};
  var currentBody = 'fairy';
  var lastSizePct = null;
  var lastChangedEl = null;
  var flashTimer = null;
  var saveTimer = null;

  var SIZE_BASE = { width: 204, height: 196 };
  var BUBBLE_BASE = { width: 156, height: 94 };

  // 入睡闲置时长档位（分钟），滑块 value 是索引 0-8
  var SLEEP_STEPS = [0.5, 1, 1.5, 2, 3, 5, 10, 20, 30];

  var RANGE_LABELS = {
    'size-pct': function (value) {
      var pct = Number(value);
      return (
        pct +
        '%\n' +
        Math.round((SIZE_BASE.width * pct) / 100) +
        ' × ' +
        Math.round((SIZE_BASE.height * pct) / 100)
      );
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
      return value + 's';
    },
    tilt: function (value) {
      return value + '°';
    },
    'blink-sec': function (value) {
      return value + 's';
    },
    'blink-jitter': function (value) {
      return value + '%';
    },
    'blink-double': function (value) {
      return value + '%';
    },
    'hold-ms': function (value) {
      return value + 'ms';
    },
    'sleep-min': function (value) {
      var minutes = SLEEP_STEPS[Number(value)];
      if (!(minutes > 0)) return '';
      if (minutes < 1) return Math.round(minutes * 60) + ' 秒';
      if (minutes === 1) return '1 分钟';
      if (minutes === 1.5) return '1 分 30 秒';
      return minutes + ' 分钟';
    },
    'whisper-sec': function (value) {
      var sec = Number(value);
      return sec < 60 ? sec + ' 秒' : '1 分钟';
    },
    'status-lines': function (value) {
      return value === '1' ? '1 行（仅当前）' : value + ' 行';
    },
    'working-sec': function (value) {
      var sec = Number(value);
      if (!(sec > 0)) return '关闭';
      return sec >= 60 ? (sec / 60) + ' 分钟' : sec + ' 秒';
    }
  };

  function hideFlash() {
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
    var node = el('flash-toast');
    if (node !== null) node.classList.remove('on');
  }

  function placeFlash(node, target) {
    var width = node.offsetWidth;
    var height = node.offsetHeight;
    if (!(width > 0 && height > 0)) return;
    var rect = target && typeof target.getBoundingClientRect === 'function' ? target.getBoundingClientRect() : null;
    var left;
    var top;
    if (rect !== null && rect.width > 0 && rect.height > 0) {
      left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
      top = rect.top - height - 8;
      if (top < 8) top = rect.bottom + 8;
    } else {
      left = Math.max(8, (window.innerWidth - width) / 2);
      top = 72;
    }
    if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
  }

  function flash(text, anchor) {
    var node = el('flash-toast');
    if (node === null) return;
    node.textContent = text;
    node.classList.add('on');
    placeFlash(node, anchor || lastChangedEl);
    if (flashTimer !== null) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      flashTimer = null;
      node.classList.remove('on');
    }, 1800);
  }

  function markChanged(event) {
    var target = event.target;
    if (target === null || typeof target !== 'object') return;
    if (typeof target.closest === 'function' && target.closest('header')) return;
    if (typeof target.matches === 'function' && target.matches('input, select, textarea, button')) {
      lastChangedEl = target;
      return;
    }
    if (typeof target.closest === 'function') {
      var button = target.closest('button');
      if (button !== null) lastChangedEl = button;
    }
  }

  ['input', 'change', 'click'].forEach(function (name) {
    document.addEventListener(name, markChanged, true);
  });
  window.addEventListener('scroll', hideFlash, { passive: true });

  var sizeNoteTimer = null;

  function showSizeNote(text) {
    var node = el('size-note');
    if (node === null) {
      flash(text);
      return;
    }
    node.textContent = text;
    node.hidden = false;
    if (sizeNoteTimer !== null) clearTimeout(sizeNoteTimer);
    sizeNoteTimer = setTimeout(function () {
      sizeNoteTimer = null;
      node.hidden = true;
    }, 4000);
  }

  function syncRangeLabel(id) {
    var label = el(id + '-value');
    var format = RANGE_LABELS[id];
    if (label === null || format === undefined) return;
    label.textContent = format(el(id).value);
  }

  function renderSwatches(hostId, items, current, onPick) {
    var host = el(hostId);
    if (host === null) return;
    host.textContent = '';
    items.forEach(function (preset) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-id', preset.id);
      button.setAttribute('aria-pressed', preset.id === current ? 'true' : 'false');

      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = preset.colors
        ? 'linear-gradient(135deg, ' + preset.colors[0] + ', ' + preset.colors[1] + ')'
        : preset.color;
      button.appendChild(dot);
      button.appendChild(document.createTextNode(preset.name));

      button.addEventListener('click', function () {
        onPick(preset.id);
        Array.prototype.forEach.call(host.querySelectorAll('button'), function (node) {
          node.setAttribute('aria-pressed', node.getAttribute('data-id') === preset.id ? 'true' : 'false');
        });
        scheduleSave();
      });

      host.appendChild(button);
    });
  }

  function renderPalettes() {
    renderSwatches('palettes', PALETTES, currentPalette, function (id) {
      currentPalette = id;
    });
    renderSwatches('alert-palettes', PALETTES, currentAlertPalette, function (id) {
      currentAlertPalette = id;
    });
    renderSwatches('bubble-colors', PALETTES, currentBubbleColor, function (id) {
      currentBubbleColor = id;
    });
    renderSwatches('bubble-alert-colors', PALETTES, currentBubbleAlert, function (id) {
      currentBubbleAlert = id;
    });
    renderSwatches('bubble-text-colors', TEXT_COLORS, currentTextColor, function (id) {
      currentTextColor = id;
    });
  }

  function renderBodies() {
    var host = el('bodies');
    if (host === null) return;
    host.textContent = '';
    BODIES.forEach(function (body) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-body', body.id);
      button.setAttribute('aria-pressed', body.id === currentBody ? 'true' : 'false');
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
        void switchBody(body.id);
      });
      host.appendChild(button);
    });
  }

  // 派蒙没有眼皮、扫描光、噪点与外发光，工作态/性能整组隐藏；披风摆动只对派蒙显示
  function applyBodyVisibility() {
    var paimon = currentBody === 'paimon';
    Array.prototype.forEach.call(document.querySelectorAll('[data-fairy-only]'), function (node) {
      node.hidden = paimon;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-paimon-only]'), function (node) {
      node.hidden = !paimon;
    });
  }

  // 切本体只切当前配置，不把这份设置写进另一份
  async function switchBody(id) {
    if (id === currentBody) return;
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      var result = await api.invoke('config.body', { body: id });
      if (!result || !result.settings) {
        flash('切换失败');
        return;
      }
      currentBody = result.settings.body;
      if (result.lineDefaults) lineDefaults = result.lineDefaults;
      if (result.toolDefaults) toolDefaults = result.toolDefaults;
      if (Array.isArray(result.toolItems)) toolItems = result.toolItems;
      currentLineProgress = result.lineProgress || {};
      buildLineSets(lineDefaults, result.settings.lineSets || {}, result.settings.toolLabels || {});
      fill(result.settings);
      renderDiag(result.overlay, result.metrics, result.bubbleBox);
      renderPos(result.petPos, result.petBox, result.petEdge, result.snapCount);
      flash(currentBody === 'paimon' ? '已切换到派蒙' : '已切换到 Fairy');
    } catch (error) {
      flash('切换失败');
    }
  }

  function readForm() {
    return {
      enabled: el('en-enabled').checked,
      visibilityPolicy: el('vis-policy').value,
      sizePct: Number(el('size-pct').value),
      palette: currentPalette,
      body: currentBody,
      bubble: {
        sizePct: Number(el('bubble-size').value),
        fontPx: Number(el('bubble-font').value),
        durationSec: Number(el('bubble-duration').value),
        bold: el('bubble-bold').checked,
        transparency: Number(el('bubble-transparency').value),
        color: currentBubbleColor,
        alertColor: currentBubbleAlert,
        textColor: currentTextColor,
        outline: el('bubble-outline').checked
      },
      motion: {
        bobPx: Number(el('bob-px').value),
        bobSec: Number(el('bob-sec').value),
        tilt: Number(el('tilt').value)
      },
      blink: {
        sec: Number(el('blink-sec').value),
        jitterPct: Number(el('blink-jitter').value),
        doubleChance: Number(el('blink-double').value) / 100
      },
      behavior: {
        clickSpeak: el('click-speak').checked,
        statusBubble: el('status-bubble').checked,
        statusLines: Number(el('status-lines').value),
        workingSec: Number(el('working-sec').value),
        timerBubble: currentSettings && currentSettings.behavior ? currentSettings.behavior.timerBubble === true : false,
        edgeHide: el('edge-hide').checked,
        edgeSnap: el('edge-snap').checked,
        fling: el('fling-enabled').checked,
        taskAlert: el('task-alert').checked,
        lockPos: currentSettings && currentSettings.behavior ? currentSettings.behavior.lockPos === true : false
      },
      lineSets: collectLineSets(),
      lineStyles: collectLineStyles(),
      toolLabels: collectToolLabels(),
      work: {
        halfEye: el('half-eye').checked,
        scan: el('scan').checked,
        holdMs: Number(el('hold-ms').value)
      },
      whisper: {
        enabled: el('whisper-enabled').checked,
        intervalSec: Number(el('whisper-sec').value)
      },
      sleep: {
        enabled: el('sleep-enabled').checked,
        afterMin: SLEEP_STEPS[Number(el('sleep-min').value)] || 10
      },
      greet: { enabled: el('greet-enabled').checked },
      art: {
        opacity: Number(el('art-opacity').value) / 100,
        outline: el('outline-enabled').checked
      },
      cape: { enabled: el('cape-enabled').checked },
      alertPalette: currentAlertPalette,
      performance: {
        grain: el('perf-grain').checked,
        glow: el('perf-glow').checked,
        glitch: el('perf-glitch').checked
      }
    };
  }

  function fill(settings, opts) {
    currentSettings = settings;
    currentLineStyles = settings.lineStyles || {};
    currentPalette = settings.palette;
    currentAlertPalette = settings.alertPalette || 'crimson';
    currentBubbleColor = settings.bubble.color || 'gem';
    currentBubbleAlert = settings.bubble.alertColor || 'crimson';
    currentTextColor = settings.bubble.textColor || 'ink';
    currentBody = settings.body === 'paimon' ? 'paimon' : 'fairy';
    lastSizePct = settings.sizePct;
    el('diag-size').textContent =
      Math.round((SIZE_BASE.width * settings.sizePct) / 100) +
      '×' +
      Math.round((SIZE_BASE.height * settings.sizePct) / 100) +
      '（' + settings.sizePct + '%）';
    el('diag-bubble-size').textContent =
      Math.round((BUBBLE_BASE.width * settings.bubble.sizePct) / 100) +
      '×' +
      Math.round((BUBBLE_BASE.height * settings.bubble.sizePct) / 100) +
      '（' + settings.bubble.sizePct + '%）';
    el('en-enabled').checked = settings.enabled === true;
    el('vis-policy').value = settings.visibilityPolicy;
    el('size-pct').value = String(settings.sizePct);
    var artOpacity = Math.round((Number(settings.art && settings.art.opacity) || 1) * 100);
    el('art-opacity').value = String(Math.max(30, Math.min(100, artOpacity)));

    el('bob-px').value = String(settings.motion.bobPx);
    el('bob-sec').value = String(settings.motion.bobSec);
    el('tilt').value = String(settings.motion.tilt);

    el('bubble-size').value = String(settings.bubble.sizePct);
    el('bubble-font').value = String(settings.bubble.fontPx);
    el('bubble-duration').value = String(settings.bubble.durationSec);
    el('bubble-transparency').value = String(settings.bubble.transparency);
    el('bubble-bold').checked = settings.bubble.bold === true;
    el('bubble-outline').checked = settings.bubble.outline === true;

    el('blink-sec').value = String(settings.blink.sec);
    el('blink-jitter').value = String(settings.blink.jitterPct);
    el('blink-double').value = String(Math.round(settings.blink.doubleChance * 100));

    el('click-speak').checked = settings.behavior.clickSpeak === true;
    el('status-bubble').checked = settings.behavior.statusBubble !== false;
    el('status-lines').value = String(settings.behavior.statusLines || 2);
    el('working-sec').value = String(settings.behavior.workingSec === 0 ? 0 : (settings.behavior.workingSec || 300));
    el('edge-hide').checked = settings.behavior.edgeHide !== false;
    el('edge-snap').checked = settings.behavior.edgeSnap !== false;
    el('fling-enabled').checked = settings.behavior.fling !== false;
    el('task-alert').checked = settings.behavior.taskAlert === true;
    el('outline-enabled').checked = !!(settings.art && settings.art.outline);
    el('cape-enabled').checked = !(settings.cape && settings.cape.enabled === false);
    var custom = {};
    var sets = settings.lineSets || {};
    Object.keys(sets).forEach(function (key) {
      custom[key] = sets[key];
    });
    // 老版本的自定义台词（behavior.lines）迁移到 tap 分组显示
    if (!custom.tap) {
      var legacy = settings.behavior ? settings.behavior.lines : null;
      var defTap = lineDefaults.tap || [];
      var sameAsDefault =
        Array.isArray(legacy) &&
        legacy.length === defTap.length &&
        legacy.every(function (line, index) {
          return line === defTap[index];
        });
      if (Array.isArray(legacy) && legacy.length > 0 && !sameAsDefault) custom.tap = legacy;
    }
    if (!(opts && opts.keepLines === true)) buildLineSets(null, custom, settings.toolLabels || {});

    el('half-eye').checked = settings.work.halfEye === true;
    el('scan').checked = settings.work.scan === true;
    el('hold-ms').value = String(settings.work.holdMs);

    el('whisper-enabled').checked = settings.whisper ? settings.whisper.enabled === true : false;
    var whisperChoices = [1, 5, 10, 30, 60];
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
    el('whisper-sec').value = String(nearest);

    el('sleep-enabled').checked = settings.sleep ? settings.sleep.enabled !== false : true;
    var sleepMinutes = settings.sleep ? settings.sleep.afterMin : 10;
    var sleepIndex = 0;
    var sleepBest = Infinity;
    SLEEP_STEPS.forEach(function (step, index) {
      var diff = Math.abs(step - sleepMinutes);
      if (diff < sleepBest) {
        sleepBest = diff;
        sleepIndex = index;
      }
    });
    el('sleep-min').value = String(sleepIndex);
    el('greet-enabled').checked = settings.greet ? settings.greet.enabled !== false : true;
    el('perf-grain').checked = settings.performance.grain === true;
    el('perf-glow').checked = settings.performance.glow === true;
    el('perf-glitch').checked = settings.performance.glitch === true;

    Object.keys(RANGE_LABELS).forEach(syncRangeLabel);
    renderPalettes();
    renderBodies();
    applyBodyVisibility();
  }

  var EDGE_LABELS = { left: '左', right: '右', top: '上', bottom: '下' };

  function renderPos(petPos, petBox, petEdge, snapCount) {
    var node = el('diag-pos');
    if (node === null) return;
    var base = '未获取';
    if (petPos) base = petPos.x + ', ' + petPos.y + '（' + petPos.width + '×' + petPos.height + '）';
    else if (petBox) base = petBox.x + ', ' + petBox.y + '（来自窗口）';
    var edge = petEdge ? ' · 贴' + (EDGE_LABELS[petEdge] || petEdge) + '边' : '';
    var snaps = snapCount ? ' · 吸附 ' + snapCount + ' 次' : '';
    node.textContent = base + edge + snaps;
  }

  var OVERLAY_ERROR_HINTS = {
    OVERLAY_NOT_AUTHORIZED: '未授权：请在插件详情开启浮层授权',
    OVERLAY_SYSTEM_PERMISSION_MISSING: '缺少系统悬浮窗权限',
    OVERLAY_TIMEOUT: '宿主浮层服务无响应，稍后自动重试',
    HOST_ERROR: '宿主暂不可用，稍后自动重试'
  };

  // 插件进程起不来时设置页还能打开，但拿不到任何设置，只能先提示装容器
  var READ_ERROR_HINTS = {
    PLUGIN_RUNTIME_UNAVAILABLE: '无法显示本体：请先安装并初始化容器'
  };

  function renderDiag(overlayInfo, metrics, bubbleBox) {
    if (overlayInfo === undefined || overlayInfo === null) return;
    el('diag-overlay').textContent = overlayInfo.petId
      ? '本体 ' + overlayInfo.petId + (overlayInfo.bubbleId ? ' / 气泡 ' + overlayInfo.bubbleId : '')
      : '未创建';
    var code = overlayInfo.lastError ? String(overlayInfo.lastError) : '';
    el('diag-error').textContent = code.length > 0
      ? (OVERLAY_ERROR_HINTS[code] ? OVERLAY_ERROR_HINTS[code] + '（' + code + '）' : code)
      : '无';
    renderBubblePos(bubbleBox);
  }

  function renderBubblePos(box) {
    var node = el('diag-bubble-pos');
    if (node === null) return;
    node.textContent = box
      ? box.x + ', ' + box.y + '（' + box.width + '×' + box.height + '）'
      : '未获取（显示气泡后更新）';
  }

  function formatClock(at) {
    if (!at) return '--:--:--';
    var d = new Date(at);
    if (isNaN(d.getTime())) return String(at).slice(11, 19) || '--:--:--';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function summarizeEvent(entry) {
    if (!entry || typeof entry !== 'object') return '';
    if (typeof entry.text === 'string' && entry.text) return entry.text;
    if (typeof entry.durationMs === 'number' || typeof entry.measuredMs === 'number') {
      return '宿主时长 ' + (entry.durationMs === undefined ? '空' : entry.durationMs + 'ms') + ' / 本地实测 ' + (entry.measuredMs === undefined ? '空' : entry.measuredMs + 'ms');
    }
    if (typeof entry.toolName === 'string' && entry.toolName) return entry.toolName;
    if (typeof entry.status === 'string' && entry.status) return entry.status;
    if (typeof entry.error === 'string' && entry.error) return entry.error;
    try {
      return JSON.stringify(entry).slice(0, 60);
    } catch (error) {
      return '';
    }
  }

  function renderTimeline(log) {
    var node = el('status-timeline');
    if (node === null) return;
    node.textContent = '';
    var list = Array.isArray(log) ? log.slice().reverse() : [];
    if (list.length === 0) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = '暂无事件';
      node.appendChild(empty);
      return;
    }
    list.slice(0, 50).forEach(function (entry) {
      var li = document.createElement('li');
      var time = document.createElement('span');
      time.className = 'tl-time';
      time.textContent = formatClock(entry && entry.at);
      var kind = document.createElement('span');
      kind.className = 'tl-kind';
      kind.textContent = String((entry && entry.kind) || '');
      var text = document.createElement('span');
      text.className = 'tl-text';
      text.textContent = summarizeEvent(entry);
      li.appendChild(time);
      li.appendChild(kind);
      li.appendChild(text);
      node.appendChild(li);
    });
  }

  async function save() {
    if (api === undefined || typeof api.invoke !== 'function') {
      flash('页面桥不可用');
      return;
    }
    try {
      var beforeSize = lastSizePct;
      var beforeLines = collectLineSets();
      var beforeTools = collectToolLabels();
      var result = await api.invoke('config.set', { settings: readForm() });
      if (result && result.settings) {
        var keepLines =
          sameLineSets(beforeLines, result.settings.lineSets) &&
          sameToolLabels(beforeTools, result.settings.toolLabels);
        fill(result.settings, { keepLines: keepLines });
      }
      renderDiag(result ? result.overlay : null, result ? result.metrics : null, result ? result.bubbleBox : null);
      renderPos(result ? result.petPos : null, result ? result.petBox : null, result ? result.petEdge : null, result ? result.snapCount : 0);
      if (beforeSize !== null && lastSizePct !== beforeSize) {
        showSizeNote('尺寸已改，若窗口没变请点重建');
      } else {
        flash('已保存');
      }
    } catch (error) {
      flash('保存失败');
    }
  }

  function scheduleSave() {
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      save();
    }, 250);
  }

  Object.keys(RANGE_LABELS).forEach(function (id) {
    var input = el(id);
    input.addEventListener('input', function () {
      syncRangeLabel(id);
      scheduleSave();
    });
  });

  ['en-enabled', 'vis-policy', 'click-speak', 'status-bubble', 'edge-hide', 'edge-snap', 'fling-enabled', 'task-alert', 'whisper-enabled', 'whisper-sec', 'sleep-enabled', 'greet-enabled', 'outline-enabled', 'cape-enabled', 'half-eye', 'scan', 'perf-grain', 'perf-glow', 'perf-glitch', 'bubble-bold', 'bubble-outline'].forEach(function (id) {
    el(id).addEventListener('change', scheduleSave);
  });


  var GROUP_DEFAULTS = {
    display: { enabled: true, visibilityPolicy: 'always', sizePct: 35 },
    appearance: { sizePct: 35, palette: 'gem', alertPalette: 'crimson', outline: false, opacity: 100 },
    bubble: {
      sizePct: 70,
      fontPx: 11.5,
      durationSec: 5,
      bold: true,
      transparency: 30,
      color: 'gem',
      alertColor: 'crimson',
      textColor: 'ink',
      outline: false,
      statusLines: 2
    },
    behavior: {
      bobPx: 6,
      bobSec: 3.6,
      tilt: 0,
      blinkSec: 5.2,
      blinkJitter: 40,
      blinkDouble: 22,
      cape: true,
      clickSpeak: true,
      statusBubble: true,
      greet: true,
      fling: true,
      edgeSnap: true,
      edgeHide: true,
      taskAlert: false,
      whisper: false,
      intervalSec: 60,
      sleep: true,
      afterMin: 10
    },
    work: { halfEye: true, scan: true, holdMs: 2600 }
  };

  function resetGroup(key) {
    if (key === 'lines') {
      resetAllLineSets();
      return;
    }
    var defaults = GROUP_DEFAULTS[key];
    if (defaults === undefined) return;
    if (key === 'display') {
      el('en-enabled').checked = defaults.enabled;
      el('vis-policy').value = defaults.visibilityPolicy;
      el('size-pct').value = String(defaults.sizePct);
    } else if (key === 'appearance') {
      currentPalette = defaults.palette;
      currentAlertPalette = defaults.alertPalette;
      renderPalettes();
      renderBodies();
      el('size-pct').value = String(currentBody === 'paimon' ? 50 : defaults.sizePct);
      el('art-opacity').value = String(defaults.opacity);
      el('outline-enabled').checked = defaults.outline;
    } else if (key === 'bubble') {
      el('bubble-size').value = String(defaults.sizePct);
      el('bubble-font').value = String(defaults.fontPx);
      el('bubble-duration').value = String(defaults.durationSec);
      el('bubble-transparency').value = String(defaults.transparency);
      el('bubble-bold').checked = defaults.bold === true;
      el('bubble-outline').checked = defaults.outline === true;
      currentBubbleColor = defaults.color;
      currentBubbleAlert = defaults.alertColor;
      currentTextColor = defaults.textColor;
      el('status-lines').value = String(defaults.statusLines);
      el('working-sec').value = String(defaults.workingSec === 0 ? 0 : (defaults.workingSec || 300));
      renderPalettes();
    } else if (key === 'behavior') {
      el('bob-px').value = String(defaults.bobPx);
      el('bob-sec').value = String(defaults.bobSec);
      el('tilt').value = String(defaults.tilt);
      el('blink-sec').value = String(defaults.blinkSec);
      el('blink-jitter').value = String(defaults.blinkJitter);
      el('blink-double').value = String(defaults.blinkDouble);
      el('cape-enabled').checked = defaults.cape;
      el('click-speak').checked = defaults.clickSpeak;
      el('status-bubble').checked = defaults.statusBubble;
      el('greet-enabled').checked = defaults.greet;
      el('fling-enabled').checked = defaults.fling;
      el('task-alert').checked = defaults.taskAlert;
      el('edge-snap').checked = defaults.edgeSnap;
      el('edge-hide').checked = defaults.edgeHide;
      el('whisper-enabled').checked = defaults.whisper;
      el('whisper-sec').value = String(defaults.intervalSec);
      el('sleep-enabled').checked = defaults.sleep;
      var sleepIndex = SLEEP_STEPS.indexOf(defaults.afterMin);
      el('sleep-min').value = String(sleepIndex >= 0 ? sleepIndex : 0);
    } else if (key === 'work') {
      el('half-eye').checked = currentBody === 'paimon' ? false : defaults.halfEye;
      el('scan').checked = currentBody === 'paimon' ? false : defaults.scan;
      el('hold-ms').value = String(defaults.holdMs);
    }
    Object.keys(RANGE_LABELS).forEach(syncRangeLabel);
    save();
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
    if (button._dangerTimer !== null) clearTimeout(button._dangerTimer);
    button._dangerTimer = setTimeout(function () {
      button._dangerTimer = null;
      if (button._dangerArmed !== true) return;
      button._dangerArmed = false;
      button.classList.remove('danger-armed');
      button.textContent = button._dangerLabel;
    }, 4000);
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-reset]'), function (button) {
    button.addEventListener('click', function () {
      confirmDanger(button, '再点一次确认', function () {
        resetGroup(button.getAttribute('data-reset'));
      });
    });
  });

  var resetArmed = false;
  var resetTimer = null;

  function disarmReset() {
    resetArmed = false;
    if (resetTimer !== null) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    var button = el('btn-reset');
    button.classList.remove('danger-armed');
    button.textContent = '重置全部数据';
  }

  el('btn-reset').addEventListener('click', async function () {
    var button = el('btn-reset');
    if (!resetArmed) {
      resetArmed = true;
      button.classList.add('danger-armed');
      button.textContent = '再点一次确认：重置全部数据';
      resetTimer = setTimeout(disarmReset, 4000);
      return;
    }
    disarmReset();
    // 重置前先丢掉待保存的旧表单值，否则会把重置后的尺寸又写回去
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      var result = await api.invoke('config.reset', {});
      if (result && result.settings) fill(result.settings);
      renderDiag(result ? result.overlay : null, result ? result.metrics : null, result ? result.bubbleBox : null);
      renderPos(result ? result.petPos : null, result ? result.petBox : null, result ? result.petEdge : null, result ? result.snapCount : 0);
      flash(result && result.ok ? '已重置全部数据' : '已重置，窗口待重建');
    } catch (error) {
      flash('重置失败');
    }
  });

  el('btn-refresh').addEventListener('click', async function () {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      var data = await api.invoke('config.get', {});
      if (data && data.settings) fill(data.settings);
      renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
      renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
      renderTimeline(data ? data.statusLog : null);
      flash('已刷新');
    } catch (error) {
      flash('刷新失败');
    }
  });

  el('btn-recreate').addEventListener('click', async function () {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      var rebuilt = await api.invoke('overlay.recreate', {});
      var data = await api.invoke('config.get', {});
      if (data && data.settings) fill(data.settings);
      renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
      renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
      renderTimeline(data ? data.statusLog : null);
      flash(rebuilt && rebuilt.ok ? '已重建悬浮窗' : '重建失败');
    } catch (error) {
      flash('重建失败');
    }
  });

  var linesSearchOpen = null;

  function matchesLineRow(row, query) {
    if (row.textContent.toLowerCase().indexOf(query) >= 0) return true;
    var input = row.querySelector('input');
    return input !== null && input.value.toLowerCase().indexOf(query) >= 0;
  }

  function applyLinesFilter() {
    var input = el('lines-search');
    var host = el('line-sets');
    if (input === null || host === null) return;
    var query = input.value.trim().toLowerCase();
    var empty = el('lines-empty');
    var groups = host.querySelectorAll('details.line-group');

    if (query.length === 0) {
      Array.prototype.forEach.call(groups, function (group) {
        group.hidden = false;
        Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
          details.hidden = false;
          Array.prototype.forEach.call(details.querySelectorAll('.line-item'), function (row) {
            row.hidden = false;
          });
        });
      });
      if (linesSearchOpen !== null) {
        Array.prototype.forEach.call(groups, function (group) {
          group.open = linesSearchOpen.groups[group.getAttribute('data-line-group')] === true;
          Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
            details.open = linesSearchOpen.cats[details.getAttribute('data-category')] === true;
          });
        });
        linesSearchOpen = null;
      }
      if (empty !== null) empty.hidden = true;
      return;
    }
    if (linesSearchOpen === null) {
      linesSearchOpen = { groups: {}, cats: {} };
      Array.prototype.forEach.call(groups, function (group) {
        linesSearchOpen.groups[group.getAttribute('data-line-group')] = group.open === true;
        Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
          linesSearchOpen.cats[details.getAttribute('data-category')] = details.open === true;
        });
      });
    }
    var anyVisible = false;
    Array.prototype.forEach.call(groups, function (group) {
      var groupHit = false;
      Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
        var title = details.querySelector('.line-title');
        var titleHit = title !== null && title.textContent.toLowerCase().indexOf(query) >= 0;
        var rowHit = false;
        Array.prototype.forEach.call(details.querySelectorAll('.line-item'), function (row) {
          var hit = titleHit || matchesLineRow(row, query);
          row.hidden = !hit;
          if (hit) rowHit = true;
        });
        var visible = titleHit || rowHit;
        details.hidden = !visible;
        details.open = visible;
        if (visible) {
          groupHit = true;
          anyVisible = true;
        }
      });
      group.hidden = !groupHit;
      if (groupHit) group.open = true;
    });
    if (empty !== null) empty.hidden = anyVisible;
  }

  function searchEntries() {
    var entries = [];
    Array.prototype.forEach.call(document.querySelectorAll('details.group'), function (group) {
      if (group.hidden) return;
      var titleNode = group.querySelector('.group-title');
      var title = titleNode ? titleNode.textContent : '';
      Array.prototype.forEach.call(group.querySelectorAll('.row'), function (row) {
        if (row.hidden) return;
        if (row.closest('#line-sets') !== null) return;
        var labelNode = row.querySelector('.label');
        if (labelNode === null) return;
        var text = labelNode.textContent.replace(/\s+/g, ' ').trim();
        if (text.length === 0) return;
        entries.push({ group: group, target: row, title: title, label: text });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      var labelNode = details.querySelector('.line-title');
      entries.push({
        group: details.closest('details.group'),
        target: details,
        title: '台词库',
        label: labelNode ? labelNode.textContent : '台词'
      });
    });
    return entries;
  }

  function focusEntry(entry) {
    if (entry.group !== null) entry.group.open = true;
    var lineGroup = entry.target.closest('details.line-group');
    if (lineGroup !== null) lineGroup.open = true;
    if (entry.target.tagName === 'DETAILS') entry.target.open = true;
    entry.target.scrollIntoView({ block: 'center' });
    entry.target.classList.remove('is-target');
    void entry.target.offsetWidth;
    entry.target.classList.add('is-target');
    setTimeout(function () {
      entry.target.classList.remove('is-target');
    }, 1700);
  }

  function renderSearch() {
    try {
      renderSearchInner();
    } catch (error) {
      debugLog('search.error', { message: String(error && error.message ? error.message : error).slice(0, 120) });
      var host = el('search-results');
      if (host === null) return;
      host.textContent = '';
      var fail = document.createElement('div');
      fail.className = 'search-empty';
      fail.textContent = '搜索出错：' + (error && error.message ? error.message : error);
      host.appendChild(fail);
    }
  }

  function renderSearchInner() {
    var input = el('settings-search');
    var host = el('search-results');
    if (input === null || host === null) {
      debugLog('search.missing', { input: input !== null, host: host !== null });
      return;
    }
    var query = input.value.trim().toLowerCase();
    lastRenderedQuery = query;
    host.hidden = query.length === 0;
    if (searchClear !== null) searchClear.hidden = query.length === 0;
    debugLog('search.input', { q: query.slice(0, 24) });
    host.textContent = '';
    var hint = document.createElement('div');
    hint.className = 'search-empty';
    if (query.length === 0) return;
    var matched = searchEntries()
      .filter(function (entry) {
        return entry.label.toLowerCase().indexOf(query) >= 0 || entry.title.toLowerCase().indexOf(query) >= 0;
      })
      .slice(0, 12);
    debugLog('search.result', { q: query.slice(0, 24), n: matched.length });
    if (matched.length === 0) {
      hint.textContent = '没有找到相关设置。';
      host.appendChild(hint);
      return;
    }
    matched.forEach(function (entry) {
      var picked = false;
      var pick = function (event) {
        if (picked) return;
        picked = true;
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        debugLog('search.pick', { label: entry.label.slice(0, 20), via: event ? event.type : '' });
        if (settingsSearchInput !== null) {
          settingsSearchInput.value = '';
          settingsSearchInput.blur();
        }
        setSearchOpen(false);
        setTimeout(function () {
          focusEntry(entry);
          renderSearch();
        }, 60);
      };
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'search-item';
      var tag = document.createElement('span');
      tag.className = 'search-group';
      tag.textContent = entry.title;
      button.appendChild(tag);
      button.appendChild(document.createTextNode(entry.label));
      button.addEventListener('pointerdown', pick);
      button.addEventListener('touchstart', pick, { passive: false });
      button.addEventListener('click', pick);
      host.appendChild(button);
    });
    var firstItem = host.querySelector('.search-item');
    var hostRect = host.getBoundingClientRect();
    var itemRect = firstItem === null ? null : firstItem.getBoundingClientRect();
    var hostStyle = getComputedStyle(host);
    var barRect = searchBar === null ? null : searchBar.getBoundingClientRect();
    debugLog('search.layout', {
      n: matched.length,
      host: Math.round(hostRect.width) + 'x' + Math.round(hostRect.height) + '@' + Math.round(hostRect.top),
      hostScroll: host.scrollHeight,
      hostStyle: hostStyle.display + '/' + hostStyle.maxHeight + '/' + hostStyle.overflow,
      bar: barRect === null ? null : Math.round(barRect.width) + 'x' + Math.round(barRect.height) + '@' + Math.round(barRect.top),
      item: itemRect === null ? null : Math.round(itemRect.width) + 'x' + Math.round(itemRect.height) + '@' + Math.round(itemRect.top),
      color: firstItem === null ? '' : getComputedStyle(firstItem).color,
      opacity: firstItem === null ? '' : getComputedStyle(firstItem).opacity,
      display: firstItem === null ? '' : getComputedStyle(firstItem).display
    });
  }

  var searchToggle = el('search-toggle');
  var searchBar = el('search-bar');
  var searchClear = el('search-clear');
  var settingsSearchInput = el('settings-search');
  var lastRenderedQuery = null;
  var searchPoll = null;

  // 部分输入法只改 value 不发事件，展开期间兜底轮询一次
  function syncSearchValue() {
    if (searchBar === null || searchBar.hidden) return;
    var input = el('settings-search');
    if (input === null) return;
    if (input.value.trim().toLowerCase() === lastRenderedQuery) return;
    debugLog('search.poll', { q: input.value.slice(0, 24) });
    renderSearch();
  }

  function setSearchOpen(open) {
    debugLog('search.toggle', { open: open, bar: searchBar !== null, input: settingsSearchInput !== null });
    if (searchBar !== null) searchBar.hidden = !open;
    if (searchToggle !== null) searchToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (settingsSearchInput === null) return;
    if (!open) {
      if (searchPoll !== null) {
        clearInterval(searchPoll);
        searchPoll = null;
      }
      settingsSearchInput.blur();
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    settingsSearchInput.focus();
    settingsSearchInput.select();
    renderSearch();
    if (searchPoll === null) searchPoll = setInterval(syncSearchValue, 300);
  }

  // 输入监听必须无条件绑定；搜索栏常驻页面顶部
  if (settingsSearchInput !== null) {
    var onSearchInput = function () {
      // 输入法提交可能在下一个任务才把最终文字写进 value
      setTimeout(function () {
        debugLog('search.event', { q: settingsSearchInput.value.slice(0, 24) });
        renderSearch();
      }, 0);
    };
    settingsSearchInput.addEventListener('input', onSearchInput);
    settingsSearchInput.addEventListener('compositionend', onSearchInput);
    settingsSearchInput.addEventListener('change', onSearchInput);
    settingsSearchInput.addEventListener('keyup', onSearchInput);
    settingsSearchInput.addEventListener('search', onSearchInput);
    settingsSearchInput.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      settingsSearchInput.value = '';
      renderSearch();
      setSearchOpen(false);
    });
  }

  if (searchToggle !== null) {
    searchToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setSearchOpen(searchToggle.getAttribute('aria-expanded') !== 'true');
    });
  }

  var themeToggle = document.getElementById('theme-toggle');
  var themeSwitching = false;
  var scrollLocked = false;
  var blockScroll = function (event) {
    event.preventDefault();
  };
  function lockPageScroll() {
    if (scrollLocked) return;
    scrollLocked = true;
    themeRoot.classList.add('theme-switching');
    window.addEventListener('touchmove', blockScroll, { passive: false });
    window.addEventListener('wheel', blockScroll, { passive: false });
  }
  function unlockPageScroll() {
    if (!scrollLocked) return;
    scrollLocked = false;
    themeRoot.classList.remove('theme-switching');
    window.removeEventListener('touchmove', blockScroll, { passive: false });
    window.removeEventListener('wheel', blockScroll, { passive: false });
  }
  if (themeToggle !== null) {
    themeToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      if (themeSwitching) return;
      themeSwitching = true;
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      revealTheme(next);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch (error) {}
      debugLog('theme.toggle', { theme: next });
      setTimeout(function () {
        themeSwitching = false;
      }, 3600);
      setTimeout(unlockPageScroll, 4200);
    });
  }

  function revealTheme(next) {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof document.startViewTransition !== 'function') {
      applyTheme(next);
      return;
    }
    var rect = themeToggle.getBoundingClientRect();
    var x = rect.left + rect.width / 2;
    var y = rect.top + rect.height / 2;
    // 圆越过最远屏幕角后继续扩到两倍距离，实心边界同步推到 50%，收尾时整屏实心
    var reach = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) * 2 + 16);
    themeRoot.style.setProperty('--reveal-x', x + 'px');
    themeRoot.style.setProperty('--reveal-y', y + 'px');
    themeRoot.style.setProperty('--reveal-end', reach + 'px');
    var clean = function () {
      themeRoot.style.removeProperty('--reveal-x');
      themeRoot.style.removeProperty('--reveal-y');
      themeRoot.style.removeProperty('--reveal-end');
    };
    lockPageScroll();
    try {
      var transition = document.startViewTransition(function () {
        applyTheme(next);
      });
      var done = function () {
        clean();
        unlockPageScroll();
      };
      transition.finished.then(done, done);
    } catch (error) {
      applyTheme(next);
      clean();
      unlockPageScroll();
    }
  }

  if (searchClear !== null) {
    searchClear.addEventListener('click', function () {
      if (settingsSearchInput === null) return;
      settingsSearchInput.value = '';
      renderSearch();
      settingsSearchInput.focus();
    });
  }

  debugLog('page.ready', {
    href: location.href.slice(-36),
    html: document.documentElement.getAttribute('data-version'),
    toggle: searchToggle !== null,
    bar: searchBar !== null,
    clear: searchClear !== null,
    input: settingsSearchInput !== null,
    bridge: api !== undefined && typeof api.invoke === 'function'
  });

  var linesSearchInput = el('lines-search');
  var linesClear = el('lines-clear');
  function syncLinesClear() {
    if (linesClear !== null) linesClear.hidden = !(linesSearchInput !== null && linesSearchInput.value.length > 0);
  }
  if (linesSearchInput !== null) {
    linesSearchInput.addEventListener('input', function () {
      syncLinesClear();
      applyLinesFilter();
    });
  }
  if (linesClear !== null && linesSearchInput !== null) {
    linesClear.addEventListener('click', function () {
      linesSearchInput.value = '';
      syncLinesClear();
      applyLinesFilter();
      linesSearchInput.focus();
    });
    syncLinesClear();
  }

  // 纵向滑动落在滑杆上时视为翻页：恢复原值，横向拖动才调值
  Array.prototype.forEach.call(document.querySelectorAll('input[type="range"]'), function (range) {
    var startX = 0;
    var startY = 0;
    var startValue = '';
    var axis = null;
    range.addEventListener(
      'touchstart',
      function (event) {
        var touch = event.touches[0];
        if (!touch) return;
        startX = touch.clientX;
        startY = touch.clientY;
        startValue = range.value;
        axis = null;
      },
      { passive: true }
    );
    range.addEventListener(
      'touchmove',
      function (event) {
        var touch = event.touches[0];
        if (!touch || axis === 'x') return;
        var dx = Math.abs(touch.clientX - startX);
        var dy = Math.abs(touch.clientY - startY);
        if (axis === null) {
          if (dx < 6 && dy < 6) return;
          axis = dy > dx ? 'y' : 'x';
        }
        if (axis === 'y') range.value = startValue;
      },
      { passive: true }
    );
  });

  el('btn-recreate').addEventListener('click', async function () {
    try {
      var result = await api.invoke('overlay.recreate', {});
      renderDiag(result ? result.overlay : null, result ? result.metrics : null, result ? result.bubbleBox : null);
      renderPos(result ? result.petPos : null, result ? result.petBox : null, result ? result.petEdge : null, result ? result.snapCount : 0);
      flash(
        result && result.ok
          ? '已重建'
          : '重建失败' + (result && result.error ? '：' + result.error : '')
      );
    } catch (error) {
      flash('重建失败');
    }
  });

  (async function boot() {
    if (api === undefined || typeof api.invoke !== 'function') {
      el('saved').textContent = '页面桥不可用';
      return;
    }
    try {
      var data = await api.invoke('config.get', {});
      toolDefaults = data.toolDefaults || {};
      toolItems = Array.isArray(data.toolItems) ? data.toolItems : [];
      currentLineProgress = data.lineProgress || {};
      buildLineSets(
        data.lineDefaults,
        (data.settings && data.settings.lineSets) || {},
        (data.settings && data.settings.toolLabels) || {}
      );
      fill(data.settings);
      renderDiag(data.overlay, data.metrics, data.bubbleBox);
      renderPos(data.petPos, data.petBox, data.petEdge, data.snapCount);
      renderTimeline(data.statusLog);
    } catch (error) {
      var reason = '';
      if (typeof error === 'string') reason = error;
      else if (error !== null && typeof error === 'object') reason = String(error.code || error.message || '');
      var hint = READ_ERROR_HINTS[reason];
      el('saved').textContent = hint !== undefined
        ? hint + '（' + reason + '）'
        : reason.length > 0 ? '无法读取设置：' + reason.slice(0, 60) : '无法读取设置';
    }
  })();

  setInterval(function () {
    if (api === undefined || typeof api.invoke !== 'function') return;
    if (document.hidden) return;
    api.invoke('config.progress', {}).then(function (res) {
      if (!res || !res.lineProgress) return;
      currentLineProgress = res.lineProgress;
      Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
        var node = details.querySelector('.line-progress');
        if (node === null) return;
        var key = details.getAttribute('data-category');
        var info = currentLineProgress[key];
        var seen = info && typeof info.seen === 'number' ? info.seen : 0;
        node.textContent = seen + '/' + lineValues(details).length;
      });
    }).catch(function () {});
  }, 2500);
})();
