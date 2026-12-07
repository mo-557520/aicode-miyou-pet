export function createModule(modules) {
  const state = {};
  let self;
  function syncScale() {
    if (modules['bridge'].state.wrap === null)
      return;
    if (Date.now() < self.state.layoutLockUntil && self.state.targetW > 0)
      return;
    var width = document.documentElement.clientWidth || window.innerWidth || 0;
    var height = document.documentElement.clientHeight || window.innerHeight || 0;
    if (!(width > 0))
      return;
    var scale = width / self.state.BASE_WIDTH;
    var offsetY = Math.max(0, (height - self.state.wrapHeight * scale) / 2);
    modules['bridge'].state.wrap.style.transform = 'translate(0px, ' + offsetY + 'px) scale(' + scale + ')';
  }
  function show(message) {
    if (modules['bridge'].state.say === null)
      return;
    self.state.showCount += 1;
    var seq = ++self.state.showSeq;
    var wasVisible = modules['bridge'].state.say.classList.contains('on');
    var requestedSize = Number(message.sizePct) > 0 ? Number(message.sizePct) : self.state.DEFAULT_SIZE_PCT;
    var availableHeight = window.screen && window.screen.height;
    modules['bridge'].state.say.style.maxHeight = availableHeight > 0 ? Math.max(40, (availableHeight - 20) / (requestedSize / 100) - self.state.TAIL_GAP) + 'px' : '';
    modules['bridge'].state.say.style.overflowY = 'auto';
    var fullText = String(message.text === undefined || message.text === null ? '' : message.text);
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var typing = message.mode !== 'state' && fullText.length > 0 && !reduced;
    modules['bridge'].state.say.style.visibility = '';
    modules['text'].stopTyping();
    modules['bridge'].state.say.style.minHeight = '';
    modules['bridge'].post({
      type: 'bubble.diag',
      diag: {
        phase: 'show',
        n: self.state.showCount,
        wasVisible: wasVisible,
        mode: message.mode,
        holdMs: message.holdMs,
        text: fullText.slice(0, 20)
      }
    });
    modules['text'].assignApprovalLine(String(message.approvalText || ''));
    modules['text'].assignWaitingLine(String(message.waitingText || ''));
    modules['text'].assignStateStyle(message.stateStyle && typeof message.stateStyle === 'object' ? message.stateStyle : null);
    if (message.mode === 'state' && message.statusPresentation) modules['text'].renderStatusCard(message.statusPresentation);
    else modules['text'].renderSayText(fullText);
    var warnText = message.warn === true ? String(message.warnText || '') : '';
    if (modules['bridge'].state.sayWarn !== null) {
      modules['bridge'].state.sayWarn.textContent = warnText;
      modules['bridge'].state.sayWarn.classList.toggle('on', warnText.length > 0);
    }
    var fontPx = Number(message.fontPx);
    modules['bridge'].state.say.style.setProperty('--say-font', (fontPx > 0 ? fontPx : self.state.DEFAULT_FONT) + 'px');
    var alpha = typeof message.opacity === 'number' ? message.opacity : NaN;
    if (!Number.isFinite(alpha))
      alpha = self.state.GLASS_ALPHA_DEFAULT;
    alpha = Math.min(self.state.GLASS_ALPHA_MAX, Math.max(self.state.GLASS_ALPHA_MIN, alpha));
    modules['bridge'].state.say.style.setProperty('--glass-alpha', String(alpha));
    modules['bridge'].state.say.classList.toggle('bold', message.bold === true);
    if (document.body && document.body.classList)
      document.body.classList.toggle('show-outline', message.outline === true);
    var tail = message.tail;
    modules['bridge'].state.say.classList.toggle('state', message.mode === 'state');
    function applyTail(winWv, winHv, xv, yv) {
      modules['bridge'].state.say.classList.toggle('tail-top', tail === 'top');
      modules['bridge'].state.say.classList.toggle('tail-bottom', tail === 'bottom');
      modules['bridge'].state.say.classList.toggle('tail-left', tail === 'left');
      modules['bridge'].state.say.classList.toggle('tail-right', tail === 'right');
      if (!anchor || typeof anchor !== 'object')
        return;
      var horizontal = tail === 'top' || tail === 'bottom' || tail === undefined;
      if (horizontal) {
        var pctX = ((Number(anchor.x) || 0) + (Number(anchor.width) || 0) / 2 - xv) / winWv * 100;
        modules['bridge'].state.say.style.setProperty('--tail-x', Math.min(94, Math.max(6, pctX)).toFixed(1) + '%');
      } else {
        var pctY = ((Number(anchor.y) || 0) + (Number(anchor.height) || 0) / 2 - yv) / winHv * 100;
        modules['bridge'].state.say.style.setProperty('--tail-y', Math.min(94, Math.max(6, pctY)).toFixed(1) + '%');
      }
    }
    if (!wasVisible)
      modules['bridge'].state.say.classList.remove('on');
    const tailElement = modules['bridge'].state.say.querySelector('.tail');
    const tailDisplay = tailElement ? tailElement.style.display : '';
    // 绝对定位的尾巴也会撑大 scrollHeight，测正文时先排除它。
    if (tailElement) tailElement.style.display = 'none';
    const overflowing = availableHeight > 0 && modules['bridge'].state.say.scrollHeight > modules['bridge'].state.say.clientHeight;
    if (tailElement) tailElement.style.display = tailDisplay;
    modules['bridge'].state.say.style.pointerEvents = overflowing ? 'auto' : 'none';
    modules['bridge'].state.say.style.overflowY = overflowing ? 'auto' : 'visible';
    self.state.wrapHeight = (modules['bridge'].state.say.offsetHeight || 0) + self.state.TAIL_GAP;
    modules['bridge'].state.wrap.style.height = self.state.wrapHeight + 'px';
    if (typing)
      modules['bridge'].state.say.style.minHeight = (modules['bridge'].state.say.offsetHeight || 0) + 'px';
    var sizePct = Number(message.sizePct);
    if (!(sizePct > 0))
      sizePct = self.state.DEFAULT_SIZE_PCT;
    var winW = Math.round(self.state.BASE_WIDTH * sizePct / 100);
    var winH = Math.round(self.state.wrapHeight * (winW / self.state.BASE_WIDTH));
    var x = message.pos ? Number(message.pos.x) || 0 : 0;
    var y = message.pos ? Number(message.pos.y) || 0 : 0;
    var anchor = message.anchor;
    var anchorYv = null;
    var anchorHv = 0;
    if (anchor && typeof anchor === 'object') {
      anchorYv = Number(anchor.y) || 0;
      anchorHv = Number(anchor.height) || 0;
      if (tail === 'top')
        y = anchorYv + anchorHv;
      else if (tail === 'bottom')
        y = anchorYv - winH;
      else
        y = anchorYv + (anchorHv - winH) / 2;
    }
    var targetX = Math.round(x);
    var targetY = Math.round(y);
    applyTail(winW, winH, targetX, targetY);
    var holdMs = Number(message.holdMs) || 0;
    if (reduced && message.mode !== 'state' && holdMs > 0) holdMs = Math.max(0, holdMs - Math.max(0, Array.from(fullText).length - 1) * modules['text'].state.TYPE_MS);
    if (wasVisible && self.state.lastLayout !== null && self.state.lastLayout.w === winW && self.state.lastLayout.h === winH && self.state.lastLayout.x === targetX && self.state.lastLayout.y === targetY && self.state.lastLayout.tail === tail) {
      if (self.state.hideTimer !== null) {
        clearTimeout(self.state.hideTimer);
        self.state.hideTimer = null;
      }
      if (typing)
        modules['text'].startTyping(fullText, holdMs);
      else if (holdMs > 0) {
        self.state.hideTimer = setTimeout(function () {
          self.state.hideTimer = null;
          self.hide();
        }, holdMs);
      }
      return;
    }
    var relocating = wasVisible;
    if (relocating)
      modules['bridge'].state.say.style.visibility = 'hidden';
    var showScale = winW / self.state.BASE_WIDTH;
    var showOffsetY = Math.max(0, (winH - self.state.wrapHeight * showScale) / 2);
    modules['bridge'].state.wrap.style.transform = 'translate(0px, ' + showOffsetY + 'px) scale(' + showScale + ')';
    self.state.targetW = winW;
    self.state.layoutLockUntil = Date.now() + 1200;
    self.state.lastLayout = {
      w: winW,
      h: winH,
      x: targetX,
      y: targetY,
      tail: tail
    };
    var resized = modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.resize === 'function' ? modules['bridge'].state.overlayApi.resize(winW, winH) : Promise.resolve();
    Promise.resolve(resized).catch(function () {
    }).then(function () {
      if (seq !== self.state.showSeq)
        return;
      return self.waitForWindowSize(winW, winH, 600, function () {
        if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.resize === 'function') {
          try {
            modules['bridge'].state.overlayApi.resize(winW, winH);
          } catch (error) {
          }
        }
      }, function () {
        return seq !== self.state.showSeq;
      });
    }).then(function () {
      if (seq !== self.state.showSeq)
        return;
      var el = document.documentElement;
      var aw = el.clientWidth || winW;
      var ah = el.clientHeight || winH;
      if (aw !== winW || ah !== winH) {
        winW = aw;
        winH = ah;
        self.state.targetW = aw;
        var finalScale = aw / self.state.BASE_WIDTH;
        var finalOffsetY = Math.max(0, (ah - self.state.wrapHeight * finalScale) / 2);
        modules['bridge'].state.wrap.style.transform = 'translate(0px, ' + finalOffsetY + 'px) scale(' + finalScale + ')';
        if (anchorYv !== null) {
          if (tail === 'top')
            y = anchorYv + anchorHv;
          else if (tail === 'bottom')
            y = anchorYv - ah;
          else
            y = anchorYv + (anchorHv - ah) / 2;
        }
        applyTail(aw, ah, Math.round(x), Math.round(y));
      }
      var screenW = window.screen && window.screen.width;
      var screenH = window.screen && window.screen.height;
      if (screenW > 0) x = Math.max(0, Math.min(x, Math.max(0, screenW - winW)));
      if (screenH > 0) y = Math.max(0, Math.min(y, Math.max(0, screenH - winH)));
      applyTail(winW, winH, Math.round(x), Math.round(y));
      return self.settleWindow(Math.round(x), Math.round(y), function () {
        return seq !== self.state.showSeq;
      });
    }).then(function () {
      if (seq !== self.state.showSeq)
        return;
      if (relocating)
        modules['bridge'].state.say.style.visibility = '';
      if (!wasVisible)
        modules['bridge'].addSayClassList('on');
      if (typing)
        modules['text'].startTyping(fullText, holdMs);
      self.state.layoutLockUntil = Date.now() + 300;
      if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.self === 'function') {
        Promise.resolve(modules['bridge'].state.overlayApi.self()).then(function (cur) {
          if (cur) {
            modules['bridge'].post({
              type: 'bubble.box',
              box: {
                x: cur.x,
                y: cur.y,
                width: cur.width,
                height: cur.height
              }
            });
          }
        }).catch(function () {
        });
      }
      modules['bridge'].post({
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
    if (self.state.hideTimer !== null) {
      clearTimeout(self.state.hideTimer);
      self.state.hideTimer = null;
    }
    if (!typing)
      modules['text'].scheduleHide(holdMs);
  }
  function waitForWindowSize(w, h, timeoutMs, retry, cancelled) {
    var startedAt = Date.now();
    var lastRetry = 0;
    return new Promise(function (resolve) {
      var tick = function () {
        if (cancelled && cancelled())
          return resolve();
        var el = document.documentElement;
        var cw = el.clientWidth || 0;
        var ch = el.clientHeight || 0;
        if (Math.abs(cw - w) <= 2 && Math.abs(ch - h) <= 2)
          return resolve();
        if (Date.now() - startedAt > timeoutMs)
          return resolve();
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
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.self !== 'function' || typeof modules['bridge'].state.overlayApi.moveBy !== 'function') {
      return Promise.resolve();
    }
    return Promise.resolve(modules['bridge'].state.overlayApi.self()).then(function (cur) {
      if (!cur)
        return;
      if (cancelled && cancelled())
        return;
      var curX = Math.round(Number(cur.x) || 0);
      var curY = Math.round(Number(cur.y) || 0);
      var dx = targetX - curX;
      var dy = targetY - curY;
      if (dx === 0 && dy === 0)
        return;
      modules['bridge'].post({
        type: 'bubble.diag',
        diag: {
          wantX: targetX,
          wantY: targetY,
          curX: curX,
          curY: curY,
          dx: dx,
          dy: dy
        }
      });
      modules['bridge'].state.overlayApi.moveBy(dx, dy);
    }).catch(function () {
    });
  }
  function updateAnchor(message) {
    if (!self.state.lastLayout || !modules['bridge'].state.say.classList.contains('on')) return;
    const {w,h} = self.state.lastLayout;
    const anchor = message.anchor;
    const tail = message.tail;
    let x = message.pos.x;
    let y = tail === 'top' ? anchor.y + anchor.height : tail === 'bottom' ? anchor.y - h : anchor.y + (anchor.height-h)/2;
    x = Math.max(0, Math.min(x, Math.max(0, window.screen.width-w)));
    y = Math.max(0, Math.min(y, Math.max(0, window.screen.height-h)));
    const say = modules['bridge'].state.say;
    for (const direction of ['top','bottom','left','right']) say.classList.toggle('tail-'+direction,tail===direction);
    const horizontal = tail === 'top' || tail === 'bottom';
    const fraction = horizontal ? (anchor.x+anchor.width/2-x)/w : (anchor.y+anchor.height/2-y)/h;
    say.style.setProperty(horizontal?'--tail-x':'--tail-y',Math.max(6,Math.min(94,fraction*100))+'%');
    self.state.lastLayout = {...self.state.lastLayout,x:Math.round(x),y:Math.round(y),tail};
    void self.settleWindow(Math.round(x),Math.round(y));
  }
  function hide() {
    if (modules['bridge'].state.say === null)
      return;
    self.state.hideCount += 1;
    self.state.showSeq += 1;
    modules['text'].stopTyping();
    modules['bridge'].state.say.style.minHeight = '';
    modules['bridge'].post({
      type: 'bubble.diag',
      diag: {
        phase: 'hide',
        n: self.state.hideCount
      }
    });
    modules['bridge'].state.say.classList.remove('on');
    modules['bridge'].state.say.classList.remove('state');
    modules['bridge'].state.say.classList.remove('tail-top');
    modules['bridge'].state.say.classList.remove('tail-bottom');
    modules['bridge'].state.say.classList.remove('tail-left');
    modules['bridge'].state.say.classList.remove('tail-right');
    modules['bridge'].state.say.classList.remove('bold');
    modules['bridge'].state.say.classList.remove('is-timer-alert');
    modules['bridge'].state.say.style.visibility = '';
    if (self.state.hideTimer !== null) {
      clearTimeout(self.state.hideTimer);
      self.state.hideTimer = null;
    }
  }
  function applyTheme(body, text, outline) {
    if (typeof body === 'string' && body.length > 0)
      modules['bridge'].state.root.style.setProperty('--fairy-body', body);
    if (typeof text === 'string' && text.length > 0)
      modules['bridge'].state.root.style.setProperty('--say-text', text);
    if (document.body && document.body.classList)
      document.body.classList.toggle('show-outline', outline === true);
  }
  function initializeState() {
    state.BASE_WIDTH = 156;
    state.TAIL_GAP = 8;
    state.DEFAULT_FONT = 11.5;
    state.DEFAULT_SIZE_PCT = 70;
    state.GLASS_ALPHA_DEFAULT = 0.7;
    state.GLASS_ALPHA_MIN = 0.2;
    state.GLASS_ALPHA_MAX = 1;
    state.hideTimer = null;
    state.wrapHeight = 94;
    state.showCount = 0;
    state.hideCount = 0;
    state.targetW = 0;
    state.layoutLockUntil = 0;
    state.lastLayout = null;
    state.showSeq = 0;
  }
  function mount() {
  }
  function assignHideTimer(value) { state.hideTimer = value; return value; }
  self = {
    assignHideTimer,

    state,
    syncScale,
    show,
    waitForWindowSize,
    settleWindow,
    updateAnchor,
    hide,
    applyTheme,
    initializeState,
    mount
  };
  return self;
}
