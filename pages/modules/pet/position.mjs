export function createModule(modules) {
  const state = {};
  let self;
  function reportBubbleAnchor() {
    const root = modules['bridge'].state.root;
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    if (!(width > 0 && height > 0)) return;
    const hiding = root.classList.contains('is-hiding');
    let rect = null;
    const artElement = modules['bridge'].state.art;
    const restoring = !hiding && artElement && typeof artElement.getAnimations === 'function' && artElement.getAnimations().some(animation => animation.transitionProperty === 'transform' && animation.playState !== 'finished');
    if (!restoring && (hiding || root.dataset.body === 'paimon' && root.dataset.edge)) {
      const art = root.querySelector(root.dataset.body === 'paimon' ? '.paimon-body' : '.fish');
      if (!art) return;
      const box = art.getBoundingClientRect();
      const left = Math.max(0, box.left), top = Math.max(0, box.top);
      const right = Math.min(width, box.right), bottom = Math.min(height, box.bottom);
      if (right > left && bottom > top) rect = {x:left / width,y:top / height,width:(right-left) / width,height:(bottom-top) / height};
    }
    const payload = {type:'pet.visual',edge:root.dataset.edge || null,rect};
    const key = JSON.stringify(payload);
    if (key === self.state.lastBubbleAnchor) return;
    self.state.lastBubbleAnchor = key;
    modules['bridge'].post(payload);
  }
  function syncScale() {
    if (modules['bridge'].state.wrap === null)
      return;
    var el = document.documentElement;
    var box = {
      width: el.clientWidth || window.innerWidth || 0,
      height: el.clientHeight || window.innerHeight || 0
    };
    if (!(box.width > 0 && box.height > 0))
      return;
    var scale = Math.min(box.width / self.state.WIN_BASE.width, box.height / self.state.WIN_BASE.height);
    var contentW = self.state.BASE.width * scale;
    var contentH = self.state.BASE.height * scale;
    var offsetX = (box.width - contentW) / 2;
    var offsetY = (box.height - contentH) / 2;
    var edge = modules['bridge'].state.root.dataset.edge;
    if (edge === 'left')
      offsetX = 0;
    else if (edge === 'right')
      offsetX = box.width - contentW;
    if (edge === 'top')
      offsetY = 0;
    else if (edge === 'bottom')
      offsetY = box.height - contentH;
    modules['bridge'].state.wrap.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + scale + ')';
    document.documentElement.style.setProperty('--glow-radius', 32 * scale + 'px');
    modules['appearance'].applyBob();
    self.reportMetrics(box, scale);
  }
  function reportMetrics(box, scale) {
    var view = {
      width: Math.round(document.documentElement.clientWidth || 0),
      height: Math.round(document.documentElement.clientHeight || 0)
    };
    var visual = window.visualViewport ? {
      width: Math.round(window.visualViewport.width || 0),
      height: Math.round(window.visualViewport.height || 0)
    } : null;
    var key = view.width + 'x' + view.height + '/' + box.width + 'x' + box.height + '@' + scale;
    if (key === self.state.lastMetrics)
      return;
    self.state.lastMetrics = key;
    modules['bridge'].post({
      type: 'pet.metrics',
      metrics: {
        surface: 'pet',
        viewport: view,
        visual: visual,
        box: {
          width: Math.round(box.width),
          height: Math.round(box.height)
        },
        host: self.state.hostSize,
        hostResize: self.state.hostFromResize,
        hostSelf: self.state.hostSelf,
        settingsSize: self.state.settingsSize,
        scale: Math.round(scale * 1000) / 1000
      }
    });
  }
  function syncFromSelf() {
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.self !== 'function')
      return;
    Promise.resolve().then(function () {
      return modules['bridge'].state.overlayApi.self();
    }).then(function (info) {
      if (info === null || info === undefined)
        return;
      self.setHostSize({
        width: info.width,
        height: info.height
      }, 'self');
    }).catch(function () {
    });
  }
  function setHostSize(size, source) {
    if (size === null || typeof size !== 'object')
      return;
    var width = Number(size.width);
    var height = Number(size.height);
    if (!(width > 0 && height > 0))
      return;
    self.state.hostSize = {
      width: width,
      height: height
    };
    if (source === 'resize')
      self.state.hostFromResize = self.state.hostSize;
    else if (source === 'self')
      self.state.hostSelf = self.state.hostSize;
    else
      self.state.settingsSize = self.state.hostSize;
    self.syncScale();
  }
  function syncLayout() {
    self.syncScale();
    self.syncDragRegion();
  }
  function syncDragRegion() {
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.setDragRegion !== 'function')
      return;
    var box = modules['bridge'].state.art.getBoundingClientRect();
    var maxW = document.documentElement.clientWidth || 0;
    var maxH = document.documentElement.clientHeight || 0;
    if (!(maxW > 0 && maxH > 0))
      return;
    var edge = modules['bridge'].state.root.dataset.edge;
    if (['left', 'right', 'top', 'bottom'].includes(edge) || modules['bridge'].state.root.classList.contains('is-hiding')) {
      // 半掩旋转会跨过旧命中区；贴边期间保留小窗口内稳定的手势范围。
      box = { left: 0, top: 0, right: maxW, bottom: maxH };
    }
    var left = Math.max(0, Math.min(box.left, maxW - 1));
    var top = Math.max(0, Math.min(box.top, maxH - 1));
    var right = Math.min(maxW, Math.max(left + 1, box.right));
    var bottom = Math.min(maxH, Math.max(top + 1, box.bottom));
    try {
      modules['bridge'].state.overlayApi.setDragRegion({
        left: left,
        top: top,
        width: right - left,
        height: bottom - top
      });
    } catch (error) {
    }
  }
  function onTap(pos) {
    modules['bridge'].post({
      type: 'pet.tap',
      pos: pos || null,
      edge: pos ? pos.edge : null
    });
  }
  function reportSelfThen(done) {
    modules['gestures'].selfPos().then(function (sp) {
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (sp === null || !(width > 0 && height > 0)) {
        done(null);
        return;
      }
      var edge = self.detectEdge(sp.x, sp.y, width, height);
      modules['gestures'].reportAt(sp.x, sp.y, edge, true);
      done({
        x: Math.round(sp.x),
        y: Math.round(sp.y),
        width: width,
        height: height,
        edge: edge
      });
    });
  }
  function readSavedPos() {
    try {
      var raw = localStorage.getItem(self.state.POS_KEY);
      if (!raw)
        return null;
      var pos = JSON.parse(raw);
      if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)))
        return pos;
    } catch (error) {
    }
    return null;
  }
  function savePos(pos) {
    try {
      localStorage.setItem(self.state.POS_KEY, JSON.stringify(pos));
    } catch (error) {
    }
  }
  function moveTo(x, y) {
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.resize !== 'function')
      return;
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0))
      return;
    try {
      modules['bridge'].state.overlayApi.resize(width, height, {
        x: Math.round(x),
        y: Math.round(y)
      });
    } catch (error) {
    }
  }
  function initPosition() {
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0))
      return;
    var saved = self.readSavedPos();
    if (saved !== null) {
      self.moveTo(saved.x, saved.y);
      var savedEdge = self.detectEdge(saved.x, saved.y, width, height);
      if (savedEdge !== null) {
        modules['bridge'].state.root.dataset.edge = savedEdge;
        self.syncScale();
        self.syncDragRegion();
      }
      modules['bridge'].post({
        type: 'pet.pos',
        pos: {
          x: Math.round(saved.x),
          y: Math.round(saved.y),
          width: width,
          height: height
        },
        edge: savedEdge,
        restored: true
      });
      return;
    }
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    var screenH = window.screen && window.screen.height ? window.screen.height : 0;
    if (!(screenW > 0 && screenH > 0))
      return;
    var x = Math.max(0, screenW - width - 16);
    var y = Math.max(0, screenH - height - 120);
    self.moveTo(x, y);
    var initEdge = self.detectEdge(x, y, width, height);
    if (initEdge !== null) {
      modules['bridge'].state.root.dataset.edge = initEdge;
      self.syncScale();
      self.syncDragRegion();
    }
    modules['bridge'].post({
      type: 'pet.pos',
      pos: {
        x: Math.round(x),
        y: Math.round(y),
        width: width,
        height: height
      },
      edge: initEdge,
      restored: true
    });
    self.savePos({
      x: Math.round(x),
      y: Math.round(y)
    });
  }
  function currentOrientation() {
    var orient = window.screen && window.screen.orientation;
    if (orient && typeof orient.angle === 'number') {
      return {
        angle: orient.angle,
        landscape: orient.angle === 90 || orient.angle === 270
      };
    }
    return null;
  }
  function repositionOnEdge(screenW, screenH) {
    var edge = modules['bridge'].state.root.dataset.edge;
    if (edge !== 'left' && edge !== 'right' && edge !== 'top' && edge !== 'bottom')
      return;
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0))
      return;
    var saved = self.readSavedPos() || {
      x: 0,
      y: 0
    };
    var x = Number(saved.x) || 0;
    var y = Number(saved.y) || 0;
    if (edge === 'left')
      x = 0;
    else if (edge === 'right')
      x = Math.max(0, screenW - width);
    else if (edge === 'top')
      y = 0;
    else if (edge === 'bottom')
      y = Math.max(0, screenH - height);
    x = Math.min(Math.max(0, x), Math.max(0, screenW - width));
    y = Math.min(Math.max(0, y), Math.max(0, screenH - height));
    self.moveTo(x, y);
    self.savePos({
      x: Math.round(x),
      y: Math.round(y)
    });
    modules['bridge'].post({
      type: 'pet.pos',
      pos: {
        x: Math.round(x),
        y: Math.round(y),
        width: width,
        height: height
      },
      edge: edge
    });
  }
  function watchScreen() {
    var screenW = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
    var screenH = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
    if (!(screenW > 0 && screenH > 0))
      return;
    var orient = self.currentOrientation();
    if (orient && orient.landscape && screenW < screenH) {
      var swapW = screenW;
      screenW = screenH;
      screenH = swapW;
    } else if (orient && !orient.landscape && screenW > screenH) {
      var swapH = screenW;
      screenW = screenH;
      screenH = swapH;
    }
    var key = screenW + 'x' + screenH + '@' + (orient ? orient.angle : '-');
    if (self.state.lastScreenKey !== null && key !== self.state.lastScreenKey)
      self.repositionOnEdge(screenW, screenH);
    self.state.lastScreenKey = key;
  }
  function detectEdge(x, y, width, height) {
    var fromHost = modules['bridge'].state.root.dataset.edge;
    if (fromHost === 'left' || fromHost === 'right' || fromHost === 'top' || fromHost === 'bottom') {
      return fromHost;
    }
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    var screenH = window.screen && window.screen.height ? window.screen.height : 0;
    var tolerance = 4;
    if (screenW > 0 && width <= screenW) {
      if (x <= tolerance)
        return 'left';
      if (x + width >= screenW - tolerance)
        return 'right';
    }
    if (screenH > 0 && height <= screenH) {
      if (y <= tolerance)
        return 'top';
      if (y + height >= screenH - tolerance)
        return 'bottom';
    }
    return null;
  }
  function reportPosition(message) {
    var x = Number(message.x);
    var y = Number(message.y);
    if (!Number.isFinite(x) || !Number.isFinite(y))
      return;
    var dpr = window.devicePixelRatio || 1;
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    if (screenW > 0 && x > screenW * 1.2) {
      x = x / dpr;
      y = y / dpr;
    }
    var width = Number(message.width) > 0 ? Number(message.width) : document.documentElement.clientWidth || 0;
    var height = Number(message.height) > 0 ? Number(message.height) : document.documentElement.clientHeight || 0;
    modules['bridge'].post({
      type: 'pet.pos',
      pos: {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height)
      },
      edge: self.detectEdge(x, y, width, height)
    });
    self.savePos({
      x: Math.round(x),
      y: Math.round(y)
    });
  }
  function initializeState() {
    state.lastBubbleAnchor = '';
    state.BASE = {
      width: 156,
      height: 140
    };
    state.WIN_BASE = {
      width: 204,
      height: 196
    };
    state.hostSize = null;
    state.hostFromResize = null;
    state.hostSelf = null;
    state.settingsSize = null;
    state.lastMetrics = '';
    state.screenWatchTimer = null;
    state.lastScreenKey = null;
    state.POS_KEY = 'fairy.pos';
  }
  function mount() {
  }
  function assignScreenWatchTimer(value) { state.screenWatchTimer = value; return value; }
  self = {
    assignScreenWatchTimer,

    state,
    reportBubbleAnchor,
    syncScale,
    reportMetrics,
    syncFromSelf,
    setHostSize,
    syncLayout,
    syncDragRegion,
    onTap,
    reportSelfThen,
    readSavedPos,
    savePos,
    moveTo,
    initPosition,
    currentOrientation,
    repositionOnEdge,
    watchScreen,
    detectEdge,
    reportPosition,
    initializeState,
    mount
  };
  return self;
}
