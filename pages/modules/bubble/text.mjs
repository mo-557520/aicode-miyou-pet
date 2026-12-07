export function createModule(modules) {
  const state = {};
  let self;
  function renderSayText(text) {
    if (modules['bridge'].state.sayText === null)
      return;
    modules['bridge'].state.sayText.textContent = '';
    var source = String(text === undefined || text === null ? '' : text);
    var lines = source.split('\n');
    lines.forEach(function (line, idx) {
      var row = document.createElement('span');
      row.className = 'say-line';
      var modeMatch = /^(Build|Plan|Auto)（/.exec(line);
      if (modeMatch) {
        row.classList.add('say-mode');
        row.classList.add('mode-' + modeMatch[1].toLowerCase());
        row.textContent = line;
      } else if (line === '执行中\u25BE') {
        row.classList.add('say-divider');
        row.textContent = line;
      } else if (self.state.approvalLine.length > 0 && line.indexOf(self.state.approvalLine) >= 0 || self.state.waitingLine.length > 0 && line.indexOf(self.state.waitingLine) >= 0) {
        row.classList.add('say-approval');
        row.textContent = line;
      } else if (/服务[端器]错误/.test(line)) {
        row.classList.add('say-error');
        row.textContent = line;
      } else if (/^调用工具\s*\d+\s*次$/.test(line)) {
        var tools = document.createElement('strong');
        tools.className = 'say-total';
        tools.textContent = line;
        row.appendChild(tools);
      } else {
        line.split(/(总用时[^，。；·\n]*)/).forEach(function (part) {
          if (part.length === 0)
            return;
          if (part.indexOf('总用时') === 0) {
            var total = document.createElement('strong');
            total.className = 'say-total';
            total.textContent = part;
            row.appendChild(total);
          } else {
            row.appendChild(document.createTextNode(part));
          }
        });
      }
      modules['bridge'].state.sayText.appendChild(row);
      if (idx === lines.length - 1 && self.state.stateStyle !== null) {
        if (!row.classList.contains('say-mode') && !row.classList.contains('say-divider')) {
          if (self.state.stateStyle.color && self.state.STATE_COLOR_MAP[self.state.stateStyle.color])
            row.style.color = self.state.STATE_COLOR_MAP[self.state.stateStyle.color];
          if (self.state.stateStyle.bold === true)
            row.style.fontWeight = '700';
        }
      }
    });
  }
  function renderStatusCard(card) {
    const host = modules['bridge'].state.sayText;
    if (host === null) return;
    host.textContent = '';
    function add(parent, name, value) {
      const node = document.createElement('span');
      node.className = name;
      node.textContent = String(value || '');
      parent.appendChild(node);
      return node;
    }
    if (card.mode) {
      const mode = add(host, 'status-mode say-mode', card.mode);
      const key = /^(Build|Plan|Auto)/.exec(card.mode);
      if (key) mode.classList.add('mode-' + key[1].toLowerCase());
    }
    const metrics = add(host, 'status-metrics', '');
    add(metrics, 'status-elapsed say-total', card.elapsed);
    add(metrics, 'status-tools', card.tools);
    const current = add(host, 'status-current', card.current || '正在准备下一步');
    if (self.state.approvalLine && current.textContent.includes(self.state.approvalLine) || self.state.waitingLine && current.textContent.includes(self.state.waitingLine)) current.classList.add('say-approval');
    else if (/服务[端器]错误/.test(current.textContent)) current.classList.add('say-error');
    if (self.state.stateStyle !== null) {
      const style = self.state.stateStyle;
      if (self.state.STATE_COLOR_MAP[style.color]) current.style.color = self.state.STATE_COLOR_MAP[style.color];
      if (style.bold === true) current.style.fontWeight = '700';
    }
    if (Array.isArray(card.history) && card.history.length) {
      const history = add(host, 'status-history', '');
      add(history, 'status-history-label', '最近动作');
      card.history.forEach(line => add(history, 'status-history-item', line));
    }
  }
  function ensureCaret() {
    if (modules['bridge'].state.sayText === null)
      return;
    if (self.state.caretEl === null) {
      self.state.caretEl = document.createElement('span');
      self.state.caretEl.className = 'say-caret';
      self.state.caretEl.style.opacity = '1';
    }
    var rows = modules['bridge'].state.sayText.children;
    var last = rows.length > 0 ? rows[rows.length - 1] : modules['bridge'].state.sayText;
    last.appendChild(self.state.caretEl);
    if (self.state.caretTimer === null) {
      self.state.caretTimer = setInterval(function () {
        if (self.state.caretEl === null)
          return;
        self.state.caretEl.style.opacity = self.state.caretEl.style.opacity === '0' ? '1' : '0';
      }, 500);
    }
  }
  function stopTyping() {
    if (self.state.typingTimer !== null) {
      clearTimeout(self.state.typingTimer);
      self.state.typingTimer = null;
    }
    if (self.state.caretTimer !== null) {
      clearInterval(self.state.caretTimer);
      self.state.caretTimer = null;
    }
    if (self.state.caretEl !== null && self.state.caretEl.parentNode)
      self.state.caretEl.parentNode.removeChild(self.state.caretEl);
    self.state.caretEl = null;
    self.state.typingText = '';
    self.state.typingChars = [];
    self.state.typingIndex = 0;
    self.state.typingHoldMs = 0;
  }
  function scheduleHide(holdMs) {
    if (modules['window'].state.hideTimer !== null) {
      clearTimeout(modules['window'].state.hideTimer);
      modules['window'].assignHideTimer(null);
    }
    if (holdMs > 0) {
      modules['window'].assignHideTimer(setTimeout(function () {
        modules['window'].assignHideTimer(null);
        modules['window'].hide();
      }, holdMs));
    }
  }
  function finishTyping() {
    var full = self.state.typingText;
    var hold = self.state.typingHoldMs;
    var typingMs = Math.max(0, self.state.typingChars.length - 1) * self.state.TYPE_MS;
    self.stopTyping();
    self.renderSayText(full);
    self.scheduleHide(hold > 0 ? Math.max(0, hold - typingMs) : 0);
  }
  function startTyping(text, holdMs) {
    self.stopTyping();
    self.state.typingText = text;
    self.state.typingChars = Array.from(text);
    self.state.typingIndex = 0;
    self.state.typingHoldMs = holdMs;
    self.renderSayText('');
    self.ensureCaret();
    if (self.state.typingChars.length === 0) {
      self.finishTyping();
      return;
    }
    self.state.typingIndex = 1;
    self.renderSayText(self.state.typingChars[0]);
    self.ensureCaret();
    if (self.state.typingIndex >= self.state.typingChars.length) {
      self.finishTyping();
      return;
    }
    var step = function () {
      self.state.typingTimer = null;
      if (self.state.typingChars.length === 0)
        return;
      self.state.typingIndex += 1;
      self.renderSayText(self.state.typingChars.slice(0, self.state.typingIndex).join(''));
      self.ensureCaret();
      if (self.state.typingIndex >= self.state.typingChars.length)
        self.finishTyping();
      else
        self.state.typingTimer = setTimeout(step, self.state.TYPE_MS);
    };
    self.state.typingTimer = setTimeout(step, self.state.TYPE_MS);
  }
  function initializeState() {
    state.TYPE_MS = 45;
    state.approvalLine = '';
    state.waitingLine = '';
    state.stateStyle = null;
    state.STATE_COLOR_MAP = {
      red: '#c22f3b',
      orange: '#d1791c',
      yellow: '#d9a400',
      green: '#2e8b57',
      blue: '#2f5bd3',
      indigo: '#4b3fbf',
      purple: '#7a4bd6'
    };
    state.typingTimer = null;
    state.caretTimer = null;
    state.caretEl = null;
    state.typingText = '';
    state.typingChars = [];
    state.typingIndex = 0;
    state.typingHoldMs = 0;
  }
  function mount() {
  }
  function assignApprovalLine(value) { state.approvalLine = value; return value; }
  function assignWaitingLine(value) { state.waitingLine = value; return value; }
  function assignStateStyle(value) { state.stateStyle = value; return value; }
  self = {
    assignApprovalLine,
    assignWaitingLine,
    assignStateStyle,

    state,
    renderSayText,
    renderStatusCard,
    ensureCaret,
    stopTyping,
    scheduleHide,
    finishTyping,
    startTyping,
    initializeState,
    mount
  };
  return self;
}
