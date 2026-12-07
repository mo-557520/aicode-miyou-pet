export function createModule(modules) {
  const state = {};
  let self;
  function renderPos(petPos, petBox, petEdge, snapCount) {
    var node = modules['bridge'].state.el('diag-pos');
    if (node === null)
      return;
    var base = '未获取';
    if (petPos)
      base = petPos.x + ', ' + petPos.y + '\uFF08' + petPos.width + '\xD7' + petPos.height + '\uFF09';
    else if (petBox)
      base = petBox.x + ', ' + petBox.y + '\uFF08来自窗口\uFF09';
    var edge = petEdge ? ' \xB7 贴' + (self.state.EDGE_LABELS[petEdge] || petEdge) + '边' : '';
    var snaps = snapCount ? ' \xB7 吸附 ' + snapCount + ' 次' : '';
    node.textContent = base + edge + snaps;
  }
  function renderDiag(overlayInfo, metrics, bubbleBox) {
    if (overlayInfo === undefined || overlayInfo === null)
      return;
    modules['bridge'].state.el('diag-overlay').textContent = overlayInfo.petId ? '本体 ' + overlayInfo.petId + (overlayInfo.bubbleId ? ' / 气泡 ' + overlayInfo.bubbleId : '') : '未创建';
    var code = overlayInfo.lastError ? String(overlayInfo.lastError) : '';
    modules['bridge'].state.el('diag-error').textContent = code.length > 0 ? self.state.OVERLAY_ERROR_HINTS[code] ? self.state.OVERLAY_ERROR_HINTS[code] + '\uFF08' + code + '\uFF09' : code : '无';
    self.renderBubblePos(bubbleBox);
  }
  function renderBubblePos(box) {
    var node = modules['bridge'].state.el('diag-bubble-pos');
    if (node === null)
      return;
    node.textContent = box ? box.x + ', ' + box.y + '\uFF08' + box.width + '\xD7' + box.height + '\uFF09' : '未获取\uFF08显示气泡后更新\uFF09';
  }
  function formatClock(at) {
    if (!at)
      return '--:--:--';
    var d = new Date(at);
    if (isNaN(d.getTime()))
      return String(at).slice(11, 19) || '--:--:--';
    var p = function (n) {
      return (n < 10 ? '0' : '') + n;
    };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function summarizeEvent(entry) {
    if (!entry || typeof entry !== 'object')
      return '';
    if (typeof entry.text === 'string' && entry.text)
      return entry.text;
    if (typeof entry.durationMs === 'number' || typeof entry.measuredMs === 'number') {
      return '宿主时长 ' + (entry.durationMs === undefined ? '空' : entry.durationMs + 'ms') + ' / 本地实测 ' + (entry.measuredMs === undefined ? '空' : entry.measuredMs + 'ms');
    }
    if (typeof entry.toolName === 'string' && entry.toolName)
      return entry.toolName;
    if (typeof entry.status === 'string' && entry.status)
      return entry.status;
    if (typeof entry.error === 'string' && entry.error)
      return entry.error + (entry.repeated > 1 ? ' · 重复 ' + entry.repeated + ' 次，最近 ' + self.formatClock(entry.lastAt) : '');
    try {
      return JSON.stringify(entry).slice(0, 60);
    } catch (error) {
      return '';
    }
  }
  function renderTimeline(log) {
    var node = modules['bridge'].state.el('status-timeline');
    if (node === null)
      return;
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
      time.textContent = self.formatClock(entry && entry.at);
      var kind = document.createElement('span');
      kind.className = 'tl-kind';
      kind.textContent = String(entry && entry.kind || '');
      var text = document.createElement('span');
      text.className = 'tl-text';
      text.textContent = self.summarizeEvent(entry);
      li.appendChild(time);
      li.appendChild(kind);
      li.appendChild(text);
      node.appendChild(li);
    });
  }
  function showConfigError(text) {
    var node = modules['bridge'].state.el('config-error');
    node.textContent = text;
    node.hidden = false;
  }
  function initializeState() {
    state.EDGE_LABELS = {
      left: '左',
      right: '右',
      top: '上',
      bottom: '下'
    };
    state.OVERLAY_ERROR_HINTS = {
      OVERLAY_NOT_AUTHORIZED: '未授权\uFF1A请在插件详情开启浮层授权',
      OVERLAY_SYSTEM_PERMISSION_MISSING: '缺少系统悬浮窗权限',
      OVERLAY_TIMEOUT: '宿主浮层服务无响应\uFF0C稍后自动重试',
      HOST_ERROR: '宿主暂不可用\uFF0C稍后自动重试'
    };
    state.READ_ERROR_HINTS = { PLUGIN_RUNTIME_UNAVAILABLE: '无法显示本体\uFF1A请先安装并初始化容器' };
  }
  function mount() {
  }
  self = {
    state,
    renderPos,
    renderDiag,
    renderBubblePos,
    formatClock,
    summarizeEvent,
    renderTimeline,
    showConfigError,
    initializeState,
    mount
  };
  return self;
}
