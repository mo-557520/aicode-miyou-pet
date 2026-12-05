(function () {
  'use strict';

  // 宽度基准 156；高度按台词行数测量，窗口尺寸由页面自己下发
  var BASE_WIDTH = 156;
  var TAIL_GAP = 8;
  var DEFAULT_FONT = 11.5;
  var DEFAULT_SIZE_PCT = 70;

  // 卡片玻璃底色的不透明度：设置页可调，缺省半透，限制在可读区间
  var GLASS_ALPHA_DEFAULT = 0.7;
  var GLASS_ALPHA_MIN = 0.2;
  var GLASS_ALPHA_MAX = 1;

  // 台词逐字显示；状态类与工具调用类不走打字
  var TYPE_MS = 45;

  var wrap = document.getElementById('wrap');
  var root = document.getElementById('bubble');
  var say = root.querySelector('.say');
  var sayText = root.querySelector('.say-text');
  var sayWarn = root.querySelector('.say-warn');
  var overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;

  // 授权确认与等待选择提示原文（按本体 / 工具变化），命中整行绿色加粗
  var approvalLine = '';
  var waitingLine = '';
  var stateStyle = null;
  // 状态类可选的七彩文字色（与 config2 的 STATE_COLORS 对应）
  var STATE_COLOR_MAP = {
    red: '#c22f3b',
    orange: '#d1791c',
    yellow: '#d9a400',
    green: '#2e8b57',
    blue: '#2f5bd3',
    indigo: '#4b3fbf',
    purple: '#7a4bd6'
  };

  var hideTimer = null;
  var disposed = false;
  var wrapHeight = 94;
  var showCount = 0;
  var hideCount = 0;
  var targetW = 0;
  var layoutLockUntil = 0;
  var lastLayout = null;
  var showSeq = 0;
  var typingTimer = null;
  var caretTimer = null;
  var caretEl = null;
  var typingText = '';
  var typingChars = [];
  var typingIndex = 0;
  var typingHoldMs = 0;

  function post(payload) {
    if (overlayApi === null) return;
    try {
      overlayApi.postMessage(payload);
    } catch (error) {}
  }

  function syncScale() {
    if (wrap === null) return;
    // 刚下发的布局还在等宿主 resize，期间不要再按旧视口重算，否则会跳大小
    if (Date.now() < layoutLockUntil && targetW > 0) return;
    var width = document.documentElement.clientWidth || window.innerWidth || 0;
    var height = document.documentElement.clientHeight || window.innerHeight || 0;
    if (!(width > 0)) return;
    var scale = width / BASE_WIDTH;
    var offsetY = Math.max(0, (height - wrapHeight * scale) / 2);
    wrap.style.transform = 'translate(0px, ' + offsetY + 'px) scale(' + scale + ')';
  }

  // 状态正文分段渲染：「总用时 N 秒」「调用工具 N 次」加粗、「服务端错误」整行加粗标红
  function renderSayText(text) {
    if (sayText === null) return;
    sayText.textContent = '';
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
      } else if (line === '执行中▾') {
        row.classList.add('say-divider');
        row.textContent = line;
      } else if (
        (approvalLine.length > 0 && line.indexOf(approvalLine) >= 0) ||
        (waitingLine.length > 0 && line.indexOf(waitingLine) >= 0)
      ) {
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
          if (part.length === 0) return;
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
      sayText.appendChild(row);
      if (idx === lines.length - 1 && stateStyle !== null) {
        // 授权确认 / 等待选择 / 服务端错误行都可被状态类颜色覆盖；模式与分隔行固定
        if (!row.classList.contains('say-mode') && !row.classList.contains('say-divider')) {
          if (stateStyle.color && STATE_COLOR_MAP[stateStyle.color]) row.style.color = STATE_COLOR_MAP[stateStyle.color];
          if (stateStyle.bold === true) row.style.fontWeight = '700';
        }
      }
    });
  }

  // 光标常驻同一个节点，用定时器控制闪烁；节点每次重渲染会被移动，不能靠 CSS 动画
  function ensureCaret() {
    if (sayText === null) return;
    if (caretEl === null) {
      caretEl = document.createElement('span');
      caretEl.className = 'say-caret';
      caretEl.style.opacity = '1';
    }
    var rows = sayText.children;
    var last = rows.length > 0 ? rows[rows.length - 1] : sayText;
    last.appendChild(caretEl);
    if (caretTimer === null) {
      caretTimer = setInterval(function () {
        if (caretEl === null) return;
        caretEl.style.opacity = caretEl.style.opacity === '0' ? '1' : '0';
      }, 500);
    }
  }

  function stopTyping() {
    if (typingTimer !== null) {
      clearTimeout(typingTimer);
      typingTimer = null;
    }
    if (caretTimer !== null) {
      clearInterval(caretTimer);
      caretTimer = null;
    }
    if (caretEl !== null && caretEl.parentNode) caretEl.parentNode.removeChild(caretEl);
    caretEl = null;
    typingText = '';
    typingChars = [];
    typingIndex = 0;
    typingHoldMs = 0;
  }

  function scheduleHide(holdMs) {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (holdMs > 0) {
      hideTimer = setTimeout(function () {
        hideTimer = null;
        hide();
      }, holdMs);
    }
  }

  function finishTyping() {
    var full = typingText;
    var hold = typingHoldMs;
    var typingMs = Math.max(0, typingChars.length - 1) * TYPE_MS;
    stopTyping();
    renderSayText(full);
    // main 下发的 holdMs 已含打字时间，这里只等用户设置的停留时长
    scheduleHide(hold > 0 ? Math.max(0, hold - typingMs) : 0);
  }

  function startTyping(text, holdMs) {
    stopTyping();
    typingText = text;
    typingChars = Array.from(text);
    typingIndex = 0;
    typingHoldMs = holdMs;
    renderSayText('');
    ensureCaret();
    if (typingChars.length === 0) {
      finishTyping();
      return;
    }
    typingIndex = 1;
    renderSayText(typingChars[0]);
    ensureCaret();
    if (typingIndex >= typingChars.length) {
      finishTyping();
      return;
    }
    var step = function () {
      typingTimer = null;
      if (typingChars.length === 0) return;
      typingIndex += 1;
      renderSayText(typingChars.slice(0, typingIndex).join(''));
      ensureCaret();
      if (typingIndex >= typingChars.length) finishTyping();
      else typingTimer = setTimeout(step, TYPE_MS);
    };
    typingTimer = setTimeout(step, TYPE_MS);
  }

  function show(message) {
    if (say === null) return;
    showCount += 1;
    // 甩动期间发出的布局请求可能在甩停后才完成，必须能被后来的请求作废，
    // 否则旧位置的那次会再 moveBy 一次并把窗口拉回原处
    var seq = ++showSeq;
    var wasVisible = say.classList.contains('on');
    var fullText = String(message.text === undefined || message.text === null ? '' : message.text);
    // 只有普通台词逐字显示；状态类与工具调用类保持完整显示
    var typing = message.mode !== 'state' && fullText.length > 0;
    // 上一次请求可能隐去了内容却没来得及恢复；本次先还原，需要移动时再隐
    say.style.visibility = '';
    stopTyping();
    say.style.minHeight = '';
    post({
      type: 'bubble.diag',
      diag: {
        phase: 'show',
        n: showCount,
        wasVisible: wasVisible,
        mode: message.mode,
        holdMs: message.holdMs,
        text: fullText.slice(0, 20)
      }
    });
    approvalLine = String(message.approvalText || '');
    waitingLine = String(message.waitingText || '');
    stateStyle = message.stateStyle && typeof message.stateStyle === 'object' ? message.stateStyle : null;
    renderSayText(fullText);
    var warnText = message.warn === true ? String(message.warnText || '') : '';
    if (sayWarn !== null) {
      sayWarn.textContent = warnText;
      sayWarn.classList.toggle('on', warnText.length > 0);
    }
    var fontPx = Number(message.fontPx);
    say.style.setProperty('--say-font', (fontPx > 0 ? fontPx : DEFAULT_FONT) + 'px');
    var alpha = typeof message.opacity === 'number' ? message.opacity : NaN;
    if (!Number.isFinite(alpha)) alpha = GLASS_ALPHA_DEFAULT;
    alpha = Math.min(GLASS_ALPHA_MAX, Math.max(GLASS_ALPHA_MIN, alpha));
    say.style.setProperty('--glass-alpha', String(alpha));
    say.classList.toggle('bold', message.bold === true);
    if (document.body && document.body.classList) document.body.classList.toggle('show-outline', message.outline === true);
    var tail = message.tail;
    say.classList.toggle('state', message.mode === 'state');
    // 尾巴朝本体所在方向，并按本体中心对齐（百分比与缩放无关）
    function applyTail(winWv, winHv, xv, yv) {
      say.classList.toggle('tail-top', tail === 'top');
      say.classList.toggle('tail-bottom', tail === 'bottom');
      say.classList.toggle('tail-left', tail === 'left');
      say.classList.toggle('tail-right', tail === 'right');
      if (!anchor || typeof anchor !== 'object') return;
      var horizontal = tail === 'top' || tail === 'bottom' || tail === undefined;
      if (horizontal) {
        var pctX = ((Number(anchor.x) || 0) + (Number(anchor.width) || 0) / 2 - xv) / winWv * 100;
        say.style.setProperty('--tail-x', Math.min(94, Math.max(6, pctX)).toFixed(1) + '%');
      } else {
        var pctY = ((Number(anchor.y) || 0) + (Number(anchor.height) || 0) / 2 - yv) / winHv * 100;
        say.style.setProperty('--tail-y', Math.min(94, Math.max(6, pctY)).toFixed(1) + '%');
      }
    }
    // 已经显示时只更新内容，不重播淡入：状态气泡每秒刷新，否则会每秒闪一下
    if (!wasVisible) say.classList.remove('on');

    // 在基准像素下测量：内容宽度固定，不受窗口缩放影响
    wrapHeight = (say.offsetHeight || 0) + TAIL_GAP;
    wrap.style.height = wrapHeight + 'px';
    // 打字期间固定为全文高度，避免气泡随字数增长而抖动
    if (typing) say.style.minHeight = (say.offsetHeight || 0) + 'px';

    var sizePct = Number(message.sizePct);
    if (!(sizePct > 0)) sizePct = DEFAULT_SIZE_PCT;
    var winW = Math.round((BASE_WIDTH * sizePct) / 100);
    var winH = Math.round(wrapHeight * (winW / BASE_WIDTH));

    var x = message.pos ? Number(message.pos.x) || 0 : 0;
    var y = message.pos ? Number(message.pos.y) || 0 : 0;
    var anchor = message.anchor;
    var anchorYv = null;
    var anchorHv = 0;
    if (anchor && typeof anchor === 'object') {
      anchorYv = Number(anchor.y) || 0;
      anchorHv = Number(anchor.height) || 0;
      if (tail === 'top') y = anchorYv + anchorHv;
      else if (tail === 'bottom') y = anchorYv - winH;
      else y = anchorYv + (anchorHv - winH) / 2;
    }
    var targetX = Math.round(x);
    var targetY = Math.round(y);
    applyTail(winW, winH, targetX, targetY);
    var holdMs = Number(message.holdMs) || 0;

    // 状态气泡每秒刷新文字但尺寸/位置不变；重复 resize 会让宿主窗口每秒抖动一次，只更新内容
    if (
      wasVisible &&
      lastLayout !== null &&
      lastLayout.w === winW &&
      lastLayout.h === winH &&
      lastLayout.x === targetX &&
      lastLayout.y === targetY &&
      lastLayout.tail === tail
    ) {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (typing) startTyping(fullText, holdMs);
      else if (holdMs > 0) {
        hideTimer = setTimeout(function () {
          hideTimer = null;
          hide();
        }, holdMs);
      }
      return;
    }

    // 已显示的气泡要挪到新位置（甩动后贴到本体边）时先隐去内容：
    // 窗口的 resize/moveBy 是异步生效的，不隐去的话新台词会先在旧位置亮一下再跳过去
    var relocating = wasVisible;
    if (relocating) say.style.visibility = 'hidden';

    // 先按目标尺寸摆好缩放与位置（不依赖 resize 回包后的视口宽度），再淡入
    var showScale = winW / BASE_WIDTH;
    var showOffsetY = Math.max(0, (winH - wrapHeight * showScale) / 2);
    wrap.style.transform = 'translate(0px, ' + showOffsetY + 'px) scale(' + showScale + ')';
    targetW = winW;
    layoutLockUntil = Date.now() + 1200;
    // 记请求值而不是宿主实际回包值：每秒状态刷新请求相同，就应跳过 resize
    lastLayout = { w: winW, h: winH, x: targetX, y: targetY, tail: tail };

    // resize 只改尺寸（宿主对已显示窗口的坐标参数不可靠），位置用 self() + moveBy 补
    var resized =
      overlayApi !== null && typeof overlayApi.resize === 'function'
        ? overlayApi.resize(winW, winH)
        : Promise.resolve();
    Promise.resolve(resized)
      .catch(function () {})
      .then(function () {
        if (seq !== showSeq) return;
        // 新建/重载后的首帧 resize 可能被宿主忽略，显示前多试几次
        return waitForWindowSize(
          winW,
          winH,
          600,
          function () {
            if (overlayApi !== null && typeof overlayApi.resize === 'function') {
              try {
                overlayApi.resize(winW, winH);
              } catch (error) {}
            }
          },
          function () {
            return seq !== showSeq;
          }
        );
      })
      .then(function () {
        if (seq !== showSeq) return;
        // 以宿主实际给出的窗口尺寸重排，避免窗口比内容高时气泡贴错边
        var el = document.documentElement;
        var aw = el.clientWidth || winW;
        var ah = el.clientHeight || winH;
        if (aw !== winW || ah !== winH) {
          winW = aw;
          winH = ah;
          targetW = aw;
          var finalScale = aw / BASE_WIDTH;
          var finalOffsetY = Math.max(0, (ah - wrapHeight * finalScale) / 2);
          wrap.style.transform = 'translate(0px, ' + finalOffsetY + 'px) scale(' + finalScale + ')';
          if (anchorYv !== null) {
            if (tail === 'top') y = anchorYv + anchorHv;
            else if (tail === 'bottom') y = anchorYv - ah;
            else y = anchorYv + (anchorHv - ah) / 2;
          }
          applyTail(aw, ah, Math.round(x), Math.round(y));
        }
        return settleWindow(Math.round(x), Math.round(y), function () {
          return seq !== showSeq;
        });
      })
      .then(function () {
        if (seq !== showSeq) return;
        if (relocating) say.style.visibility = '';
        // 尺寸真正到位后再淡入，避免先在旧尺寸上显示一下
        if (!wasVisible) say.classList.add('on');
        // 打字的时钟从气泡真正可见开始走，否则窗口还在挪的时候字就已经打完了
        if (typing) startTyping(fullText, holdMs);
        layoutLockUntil = Date.now() + 300;
        // 把实际窗口位置回报给主进程，配置页诊断用
        if (overlayApi !== null && typeof overlayApi.self === 'function') {
          Promise.resolve(overlayApi.self())
            .then(function (cur) {
              if (cur) {
                post({
                  type: 'bubble.box',
                  box: { x: cur.x, y: cur.y, width: cur.width, height: cur.height }
                });
              }
            })
            .catch(function () {});
        }
        post({
          type: 'bubble.diag',
          diag: {
            phase: 'layout',
            wantW: winW,
            wantH: winH,
            clientW: document.documentElement.clientWidth || 0,
            clientH: document.documentElement.clientHeight || 0
          }
        });
      });

    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (!typing) scheduleHide(holdMs);
  }

  // 等宿主把窗口 resize 到目标尺寸；期间可重复请求，超时就按现有尺寸继续
  function waitForWindowSize(w, h, timeoutMs, retry, cancelled) {
    var startedAt = Date.now();
    var lastRetry = 0;
    return new Promise(function (resolve) {
      var tick = function () {
        if (cancelled && cancelled()) return resolve();
        var el = document.documentElement;
        var cw = el.clientWidth || 0;
        var ch = el.clientHeight || 0;
        if (Math.abs(cw - w) <= 2 && Math.abs(ch - h) <= 2) return resolve();
        if (Date.now() - startedAt > timeoutMs) return resolve();
        if (retry && Date.now() - lastRetry >= 90) {
          lastRetry = Date.now();
          retry();
        }
        setTimeout(tick, 20);
      };
      tick();
    });
  }

  function settleWindow(targetX, targetY, cancelled) {
    if (
      overlayApi === null ||
      typeof overlayApi.self !== 'function' ||
      typeof overlayApi.moveBy !== 'function'
    ) {
      return Promise.resolve();
    }
    return Promise.resolve(overlayApi.self())
      .then(function (cur) {
        if (!cur) return;
        if (cancelled && cancelled()) return;
        var curX = Math.round(Number(cur.x) || 0);
        var curY = Math.round(Number(cur.y) || 0);
        var dx = targetX - curX;
        var dy = targetY - curY;
        if (dx === 0 && dy === 0) return;
        post({
          type: 'bubble.diag',
          diag: { wantX: targetX, wantY: targetY, curX: curX, curY: curY, dx: dx, dy: dy }
        });
        overlayApi.moveBy(dx, dy);
      })
      .catch(function () {});
  }

  function hide() {
    if (say === null) return;
    hideCount += 1;
    // 收起后，在途的布局请求不能再把窗口摆回去或重新显示
    showSeq += 1;
    stopTyping();
    say.style.minHeight = '';
    post({ type: 'bubble.diag', diag: { phase: 'hide', n: hideCount } });
    say.classList.remove('on');
    say.classList.remove('state');
    say.classList.remove('tail-top');
    say.classList.remove('tail-bottom');
    say.classList.remove('tail-left');
    say.classList.remove('tail-right');
    say.classList.remove('bold');
    say.classList.remove('is-timer-alert');
    say.style.visibility = '';
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function applyTheme(body, text, outline) {
    if (typeof body === 'string' && body.length > 0) root.style.setProperty('--fairy-body', body);
    if (typeof text === 'string' && text.length > 0) root.style.setProperty('--say-text', text);
    if (document.body && document.body.classList) document.body.classList.toggle('show-outline', outline === true);
  }

  function handleMessage(message) {
    if (message === null || typeof message !== 'object') return;
    switch (message.type) {
      case 'bubble.show':
        show(message);
        break;
      case 'bubble.hide':
        hide();
        break;
      case 'bubble.theme':
        applyTheme(message.body, message.text, message.outline);
        break;
      case 'bubble.alert':
        if (say !== null) say.classList.toggle('is-timer-alert', message.on === true);
        break;
      case 'resize':
        syncScale();
        break;
      case 'appState':
        if (message.foreground !== true) hide();
        break;
      default:
        break;
    }
  }

  if (overlayApi !== null && typeof overlayApi.onMessage === 'function') {
    overlayApi.onMessage(handleMessage);
  }

  syncScale();
  window.addEventListener('resize', syncScale);
  window.addEventListener('beforeunload', function () {
    disposed = true;
    stopTyping();
    if (hideTimer !== null) clearTimeout(hideTimer);
  });

  post({ type: 'bubble.ready' });
})();
