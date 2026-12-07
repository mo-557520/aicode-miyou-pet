export function createModule(modules) {
  const state = {};
  let self;
  function lineValues(details) {
    if (details._pendingLines !== null && details._pendingLines !== undefined) {
      return details._pendingLines.map(function (line) {
        return line.trim();
      }).filter(function (line) {
        return line.length > 0;
      });
    }
    var out = [];
    Array.prototype.forEach.call(details.querySelectorAll('.line-item input, .line-item textarea'), function (input) {
      var value = input.value.trim();
      if (value.length > 0)
        out.push(value);
    });
    return out;
  }
  function updateLineTitle(details) {
    var key = details.getAttribute('data-category');
    var list = details.querySelector('.line-list');
    var title = details.querySelector('.line-title');
    if (list === null || title === null)
      return;
    var lines = self.lineValues(details);
    var def = self.state.lineDefaults[key] || [];
    var same = lines.length === def.length && lines.every(function (line, index) {
      return line === def[index];
    });
    title.textContent = (self.state.LINE_LABELS[key] || key) + '\uFF08' + lines.length + ' 句' + (same ? '' : '\uFF0C已自定义') + '\uFF09';
    var progressNode = details.querySelector('.line-progress');
    if (progressNode !== null) {
      var info = self.state.currentLineProgress[key];
      var seen = info && typeof info.seen === 'number' ? info.seen : 0;
      progressNode.textContent = seen + '/' + lines.length;
    }
    Array.prototype.forEach.call(details.querySelectorAll('.line-item'), function (item, index) {
      var no = item.querySelector('.line-no');
      if (no !== null)
        no.textContent = String(index + 1);
    });
  }
  function resizeLineEditor(input) {
    input.style.height = 'auto';
    input.style.height = Math.max(40, input.scrollHeight) + 'px';
  }
  function buildLineRow(details, value) {
    var row = document.createElement('div');
    row.className = 'line-item';
    var no = document.createElement('span');
    no.className = 'line-no';
    var input = document.createElement('textarea');
    input.rows = 1;
    input.setAttribute('aria-label', '台词内容');
    input.value = value;
    input.addEventListener('focus', function () { self.resizeLineEditor(input); });
    input.addEventListener('blur', function () { if (!input.value.includes('\n')) input.style.height = ''; });
    input.maxLength = 200;
    input.spellcheck = false;
    input.addEventListener('input', function () {
      self.resizeLineEditor(input);
      self.updateLineTitle(details);
      modules['persistence'].scheduleSave();
    });
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'line-del';
    del.setAttribute('aria-label', '删除这一句');
    del.textContent = '\xD7';
    del.addEventListener('click', function () {
      row.remove();
      self.updateLineTitle(details);
      modules['persistence'].scheduleSave();
    });
    row.appendChild(no);
    row.appendChild(input);
    row.appendChild(del);
    var key = details.getAttribute('data-category');
    if (self.state.SINGLE_LINE_KEYS[key] === true) {
      row.classList.add('has-style');
      row.appendChild(self.buildLineStyle(key));
    }
    return row;
  }
  function buildLineStyle(key) {
    var wrap = document.createElement('div');
    wrap.className = 'line-style';
    var dots = document.createElement('span');
    dots.className = 'style-dots';
    var style = self.state.currentLineStyles[key] || {};
    var inherited = self.state.TEXT_TO_STATE[modules['form'].state.currentTextColor] || '';
    var shown = style.color || self.state.STATE_DEFAULT[key] || inherited;
    self.state.STATE_COLORS.forEach(function (preset) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'style-dot';
      dot.setAttribute('data-color', preset.id);
      dot.style.setProperty('--c', preset.color);
      if (shown === preset.id)
        dot.classList.add('is-on');
      dot.addEventListener('click', function (event) {
        event.preventDefault();
        var cur = self.state.currentLineStyles[key] || {};
        var nextColor = cur.color === preset.id ? '' : preset.id;
        self.state.currentLineStyles[key] = {
          color: nextColor,
          bold: cur.bold === true
        };
        var after = nextColor || self.state.STATE_DEFAULT[key] || inherited;
        Array.prototype.forEach.call(dots.querySelectorAll('.style-dot'), function (node) {
          node.classList.toggle('is-on', node.getAttribute('data-color') === after);
        });
        modules['persistence'].scheduleSave();
      });
      dots.appendChild(dot);
    });
    var bold = document.createElement('button');
    bold.type = 'button';
    bold.className = 'style-bold';
    bold.textContent = 'B';
    if (style.bold === true)
      bold.classList.add('is-on');
    bold.addEventListener('click', function (event) {
      event.preventDefault();
      var cur = self.state.currentLineStyles[key] || {};
      var nextBold = cur.bold !== true;
      self.state.currentLineStyles[key] = {
        color: cur.color || '',
        bold: nextBold
      };
      bold.classList.toggle('is-on', nextBold);
      modules['persistence'].scheduleSave();
    });
    wrap.appendChild(dots);
    wrap.appendChild(bold);
    return wrap;
  }
  function renderLineList(details) {
    if (details._pendingLines === null || details._pendingLines === undefined)
      return;
    var list = details.querySelector('.line-list');
    if (list === null)
      return;
    var lines = details._pendingLines;
    details._pendingLines = null;
    lines.forEach(function (line) {
      list.appendChild(self.buildLineRow(details, line));
    });
    self.updateLineTitle(details);
    if (modules['persistence'].state.formOperation)
      modules['persistence'].lockFormControls();
  }
  function fillLineList(details, lines) {
    var list = details.querySelector('.line-list');
    if (list === null)
      return;
    list.textContent = '';
    details._pendingLines = lines.slice();
    if (details.open)
      self.renderLineList(details);
  }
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
    return {
      group: group,
      body: body
    };
  }
  function buildLineSets(defaults, custom, customTools) {
    if (defaults)
      self.state.lineDefaults = defaults;
    var host = modules['bridge'].state.el('line-sets');
    if (host === null)
      return;
    var openedGroups = {};
    Array.prototype.forEach.call(host.querySelectorAll('details.line-group'), function (group) {
      openedGroups[group.getAttribute('data-line-group')] = group.open === true;
    });
    var opened = {};
    Array.prototype.forEach.call(host.querySelectorAll('details[data-category][open]'), function (details) {
      opened[details.getAttribute('data-category')] = true;
    });
    self.state.lineGroupOpen = openedGroups;
    host.textContent = '';
    self.state.LINE_GROUPS.forEach(function (group) {
      var node = self.createLineGroup(group.title);
      group.items.forEach(function (pair) {
        var key = pair[0];
        var single = self.state.SINGLE_LINE_KEYS[key] === true;
        var customList = custom && Array.isArray(custom[key]) ? custom[key] : null;
        var list = customList || self.state.lineDefaults[key] || [];
        if (single)
          list = list.slice(0, 1);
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
          var info = self.state.currentLineProgress[key];
          var seen = info && typeof info.seen === 'number' ? info.seen : 0;
          progress.textContent = seen + '/' + list.length;
          summary.appendChild(progress);
        }
        var listNode = document.createElement('div');
        listNode.className = 'line-list';
        resetBtn.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          modules['reset'].confirmDanger(resetBtn, '再点确认', function () {
            var def = self.state.lineDefaults[key] || [];
            delete self.state.currentLineStyles[key];
            self.fillLineList(details, single ? def.slice(0, 1) : def);
            self.updateLineTitle(details);
            modules['persistence'].scheduleSave();
            modules['feedback'].flash('已恢复\u300C' + (self.state.LINE_LABELS[key] || key) + '\u300D');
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
            self.renderLineList(details);
            if (listNode.querySelectorAll('.line-item').length >= 200) {
              modules['feedback'].flash('每类最多 200 句');
              return;
            }
            var row = self.buildLineRow(details, '');
            listNode.appendChild(row);
            self.updateLineTitle(details);
            var input = row.querySelector('input, textarea');
            if (input !== null)
              input.focus();
          });
          details.appendChild(addBtn);
        }
        if (opened[key])
          details.setAttribute('open', '');
        self.fillLineList(details, list);
        self.updateLineTitle(details);
        details.addEventListener('toggle', function () {
          if (details.open)
            self.renderLineList(details);
        });
        node.body.appendChild(details);
      });
      if (openedGroups[group.title] === true)
        node.group.setAttribute('open', '');
      host.appendChild(node.group);
    });
    self.buildToolLabels(customTools);
    self.applyLinesFilter();
  }
  function updateToolTitle(details) {
    var title = details.querySelector('.line-title');
    if (title === null)
      return;
    var total = 0;
    var changed = 0;
    Array.prototype.forEach.call(details.querySelectorAll('input[data-tool-key]'), function (input) {
      total += 1;
      var key = input.getAttribute('data-tool-key');
      var value = input.value.trim();
      if (value.length > 0 && value !== (self.state.toolDefaults[key] || ''))
        changed += 1;
    });
    title.textContent = changed > 0 ? '工具动作\uFF08' + changed + ' / ' + total + ' 项已自定义\uFF09' : '工具动作\uFF08默认\uFF09';
  }
  function resetToolLabels() {
    var details = modules['bridge'].state.el('tool-label-group');
    if (details === null)
      return;
    Array.prototype.forEach.call(details.querySelectorAll('input[data-tool-key]'), function (input) {
      var key = input.getAttribute('data-tool-key');
      input.value = self.state.toolDefaults[key] || '';
    });
    self.updateToolTitle(details);
  }
  function buildToolLabels(customTools) {
    var host = modules['bridge'].state.el('line-sets');
    if (host === null || self.state.toolItems.length === 0)
      return;
    var custom = customTools || {};
    var groupNode = self.createLineGroup('工具调用类');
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
    desc.textContent = '工具调用时 {action} 的取值\uFF1B改动即时保存\uFF0CMCP 与插件用 {name} 占位\u3002';
    var list = document.createElement('div');
    list.className = 'line-list';
    self.state.toolItems.forEach(function (pair) {
      var key = pair[0];
      var row = document.createElement('div');
      row.className = 'line-item';
      var label = document.createElement('span');
      label.className = 'line-no tool-no';
      label.textContent = pair[1];
      var input = document.createElement('input');
      input.type = 'text';
      input.value = custom[key] || self.state.toolDefaults[key] || '';
      input.maxLength = 60;
      input.spellcheck = false;
      input.setAttribute('data-tool-key', key);
      input.addEventListener('input', function () {
        self.updateToolTitle(details);
        modules['persistence'].scheduleSave();
      });
      row.appendChild(label);
      row.appendChild(input);
      list.appendChild(row);
    });
    resetBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      modules['reset'].confirmDanger(resetBtn, '再点确认', function () {
        self.resetToolLabels();
        modules['persistence'].scheduleSave();
        modules['feedback'].flash('工具动作已恢复默认');
      });
    });
    details.appendChild(summary);
    details.appendChild(resetBtn);
    details.appendChild(desc);
    details.appendChild(list);
    self.updateToolTitle(details);
    groupNode.body.appendChild(details);
    if (self.state.lineGroupOpen['工具调用类'] === true)
      groupNode.group.setAttribute('open', '');
    host.appendChild(groupNode.group);
  }
  function resetAllLineSets() {
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      if (details.getAttribute('data-category') === 'tool-labels')
        return;
      var key = details.getAttribute('data-category');
      self.fillLineList(details, self.state.lineDefaults[key] || []);
      self.updateLineTitle(details);
    });
    self.resetToolLabels();
    modules['persistence'].save();
    modules['feedback'].flash('台词与工具动作已恢复默认');
  }
  function sameLineSets(left, right) {
    var a = left || {};
    var b = right || {};
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length)
      return false;
    for (var i = 0; i < ka.length; i += 1) {
      var la = a[ka[i]];
      var lb = b[ka[i]];
      if (!Array.isArray(la) || !Array.isArray(lb) || la.length !== lb.length)
        return false;
      for (var j = 0; j < la.length; j += 1) {
        if (la[j] !== lb[j])
          return false;
      }
    }
    return true;
  }
  function sameToolLabels(left, right) {
    var a = left || {};
    var b = right || {};
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length)
      return false;
    for (var i = 0; i < ka.length; i += 1) {
      if (a[ka[i]] !== b[ka[i]])
        return false;
    }
    return true;
  }
  function collectToolLabels() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#tool-label-group input[data-tool-key]'), function (input) {
      var key = input.getAttribute('data-tool-key');
      var value = input.value.trim();
      if (value.length === 0 || value === (self.state.toolDefaults[key] || ''))
        return;
      out[key] = value;
    });
    return out;
  }
  function collectLineSets() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      var key = details.getAttribute('data-category');
      if (key === 'tool-labels')
        return;
      if (details.querySelector('.line-list') === null)
        return;
      var lines = self.lineValues(details);
      var def = self.state.lineDefaults[key] || [];
      var same = lines.length === def.length && lines.every(function (line, index) {
        return line === def[index];
      });
      if (!same)
        out[key] = lines;
    });
    return out;
  }
  function collectLineStyles() {
    var out = {};
    Object.keys(self.state.currentLineStyles).forEach(function (key) {
      var style = self.state.currentLineStyles[key];
      if (style && (style.color || style.bold === true)) {
        out[key] = {
          color: style.color || '',
          bold: style.bold === true
        };
      }
    });
    return out;
  }
  function matchesLineRow(row, query) {
    if (row.textContent.toLowerCase().indexOf(query) >= 0)
      return true;
    var input = row.querySelector('input, textarea');
    return input !== null && input.value.toLowerCase().indexOf(query) >= 0;
  }
  function applyLinesFilter() {
    var input = modules['bridge'].state.el('lines-search');
    var host = modules['bridge'].state.el('line-sets');
    if (input === null || host === null)
      return;
    var query = input.value.trim().toLowerCase();
    var empty = modules['bridge'].state.el('lines-empty');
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
      if (self.state.linesSearchOpen !== null) {
        Array.prototype.forEach.call(groups, function (group) {
          group.open = self.state.linesSearchOpen.groups[group.getAttribute('data-line-group')] === true;
          Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
            details.open = self.state.linesSearchOpen.cats[details.getAttribute('data-category')] === true;
          });
        });
        self.state.linesSearchOpen = null;
      }
      if (empty !== null)
        empty.hidden = true;
      return;
    }
    if (self.state.linesSearchOpen === null) {
      self.state.linesSearchOpen = {
        groups: {},
        cats: {}
      };
      Array.prototype.forEach.call(groups, function (group) {
        self.state.linesSearchOpen.groups[group.getAttribute('data-line-group')] = group.open === true;
        Array.prototype.forEach.call(group.querySelectorAll('details[data-category]'), function (details) {
          self.state.linesSearchOpen.cats[details.getAttribute('data-category')] = details.open === true;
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
        if (details._pendingLines !== null && details._pendingLines !== undefined) {
          var contentHit = self.lineValues(details).some(function (line) {
            return line.toLowerCase().indexOf(query) >= 0;
          });
          if (titleHit || contentHit)
            self.renderLineList(details);
        }
        Array.prototype.forEach.call(details.querySelectorAll('.line-item'), function (row) {
          var hit = titleHit || self.matchesLineRow(row, query);
          row.hidden = !hit;
          if (hit)
            rowHit = true;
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
      if (groupHit)
        group.open = true;
    });
    if (empty !== null)
      empty.hidden = anyVisible;
  }
  function syncLinesClear() {
    if (self.state.linesClear !== null)
      self.state.linesClear.hidden = !(self.state.linesSearchInput !== null && self.state.linesSearchInput.value.length > 0);
  }
  function initializeState() {
    state.LINE_GROUPS = [
      {
        title: '问候类',
        items: [
          [
            'boot',
            '开机问候'
          ],
          [
            'morning',
            '早上'
          ],
          [
            'evening',
            '晚上'
          ],
          [
            'late_night',
            '深夜'
          ]
        ]
      },
      {
        title: '行为类',
        items: [
          [
            'tap',
            '单击'
          ],
          [
            'tap_many',
            '连点'
          ],
          [
            'fling',
            '被甩动'
          ],
          [
            'edge',
            '贴边'
          ]
        ]
      },
      {
        title: '闲聊类',
        items: [
          [
            'idle_long',
            '久置'
          ],
          [
            'random',
            '碎碎念'
          ],
          [
            'working',
            '工作陪聊'
          ]
        ]
      },
      {
        title: '睡眠类',
        items: [
          [
            'sleep',
            '入睡'
          ],
          [
            'wake',
            '被叫醒'
          ]
        ]
      },
      {
        title: '状态类',
        single: true,
        items: [
          [
            'ws_thinking',
            '思考中'
          ],
          [
            'ws_working',
            '工具调用'
          ],
          [
            'ws_waiting',
            '等待确认'
          ],
          [
            'ws_retry',
            '模型重试'
          ],
          [
            'ws_result',
            '思考完成'
          ],
          [
            'ws_success',
            '完成'
          ],
          [
            'ws_error',
            '出错'
          ]
        ]
      }
    ];
    state.SINGLE_LINE_KEYS = {};
    self.state.LINE_GROUPS.forEach(function (group) {
      if (group.single !== true)
        return;
      group.items.forEach(function (pair) {
        self.state.SINGLE_LINE_KEYS[pair[0]] = true;
      });
    });
    state.LINE_CATEGORIES = [];
    self.state.LINE_GROUPS.forEach(function (group) {
      group.items.forEach(function (pair) {
        self.state.LINE_CATEGORIES.push(pair);
      });
    });
    state.lineDefaults = {};
    state.toolDefaults = {};
    state.toolItems = [];
    state.lineGroupOpen = {};
    state.LINE_LABELS = {};
    self.state.LINE_CATEGORIES.forEach(function (pair) {
      self.state.LINE_LABELS[pair[0]] = pair[1];
    });
    state.STATE_COLORS = [
      {
        id: 'red',
        color: '#c22f3b'
      },
      {
        id: 'orange',
        color: '#d1791c'
      },
      {
        id: 'yellow',
        color: '#d9a400'
      },
      {
        id: 'green',
        color: '#2e8b57'
      },
      {
        id: 'blue',
        color: '#2f5bd3'
      },
      {
        id: 'indigo',
        color: '#4b3fbf'
      },
      {
        id: 'purple',
        color: '#7a4bd6'
      }
    ];
    state.TEXT_TO_STATE = {
      blue: 'blue',
      violet: 'purple',
      green: 'green',
      orange: 'orange',
      red: 'red'
    };
    state.STATE_DEFAULT = {
      ws_retry: 'red',
      ws_waiting: 'green'
    };
    state.currentLineStyles = {};
    state.currentLineProgress = {};
    state.linesSearchOpen = null;
    state.linesSearchInput = modules['bridge'].state.el('lines-search');
    state.linesClear = modules['bridge'].state.el('lines-clear');
  }
  function mount() {
    if (self.state.linesSearchInput !== null) {
      self.state.linesSearchInput.addEventListener('input', function () {
        self.syncLinesClear();
        self.applyLinesFilter();
      });
    }
    if (self.state.linesClear !== null && self.state.linesSearchInput !== null) {
      self.state.linesClear.addEventListener('click', function () {
        self.state.linesSearchInput.value = '';
        self.syncLinesClear();
        self.applyLinesFilter();
        self.state.linesSearchInput.focus();
      });
      self.syncLinesClear();
    }
  }
  function assignCurrentLineStyles(value) { state.currentLineStyles = value; return value; }
  function assignLineDefaults(value) { state.lineDefaults = value; return value; }
  function assignToolDefaults(value) { state.toolDefaults = value; return value; }
  function assignToolItems(value) { state.toolItems = value; return value; }
  function assignCurrentLineProgress(value) { state.currentLineProgress = value; return value; }
  self = {
    resizeLineEditor,
    assignCurrentLineStyles,
    assignLineDefaults,
    assignToolDefaults,
    assignToolItems,
    assignCurrentLineProgress,

    state,
    lineValues,
    updateLineTitle,
    buildLineRow,
    buildLineStyle,
    renderLineList,
    fillLineList,
    createLineGroup,
    buildLineSets,
    updateToolTitle,
    resetToolLabels,
    buildToolLabels,
    resetAllLineSets,
    sameLineSets,
    sameToolLabels,
    collectToolLabels,
    collectLineSets,
    collectLineStyles,
    matchesLineRow,
    applyLinesFilter,
    syncLinesClear,
    initializeState,
    mount
  };
  return self;
}
