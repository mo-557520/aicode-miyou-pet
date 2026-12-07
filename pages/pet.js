(() => {
  // pages/modules/pet/position.mjs
  function createModule(modules2) {
    const state = {};
    let self;
    function reportBubbleAnchor() {
      const root = modules2["bridge"].state.root;
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      if (!(width > 0 && height > 0)) return;
      const hiding = root.classList.contains("is-hiding");
      let rect = null;
      const artElement = modules2["bridge"].state.art;
      const restoring = !hiding && artElement && typeof artElement.getAnimations === "function" && artElement.getAnimations().some((animation) => animation.transitionProperty === "transform" && animation.playState !== "finished");
      if (!restoring && (hiding || root.dataset.body === "paimon" && root.dataset.edge)) {
        const art = root.querySelector(root.dataset.body === "paimon" ? ".paimon-body" : ".fish");
        if (!art) return;
        const box = art.getBoundingClientRect();
        const left = Math.max(0, box.left), top = Math.max(0, box.top);
        const right = Math.min(width, box.right), bottom = Math.min(height, box.bottom);
        if (right > left && bottom > top) rect = { x: left / width, y: top / height, width: (right - left) / width, height: (bottom - top) / height };
      }
      const payload = { type: "pet.visual", edge: root.dataset.edge || null, rect };
      const key = JSON.stringify(payload);
      if (key === self.state.lastBubbleAnchor) return;
      self.state.lastBubbleAnchor = key;
      modules2["bridge"].post(payload);
    }
    function syncScale() {
      if (modules2["bridge"].state.wrap === null)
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
      var edge = modules2["bridge"].state.root.dataset.edge;
      if (edge === "left")
        offsetX = 0;
      else if (edge === "right")
        offsetX = box.width - contentW;
      if (edge === "top")
        offsetY = 0;
      else if (edge === "bottom")
        offsetY = box.height - contentH;
      modules2["bridge"].state.wrap.style.transform = "translate(" + offsetX + "px, " + offsetY + "px) scale(" + scale + ")";
      document.documentElement.style.setProperty("--glow-radius", 32 * scale + "px");
      modules2["appearance"].applyBob();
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
      var key = view.width + "x" + view.height + "/" + box.width + "x" + box.height + "@" + scale;
      if (key === self.state.lastMetrics)
        return;
      self.state.lastMetrics = key;
      modules2["bridge"].post({
        type: "pet.metrics",
        metrics: {
          surface: "pet",
          viewport: view,
          visual,
          box: {
            width: Math.round(box.width),
            height: Math.round(box.height)
          },
          host: self.state.hostSize,
          hostResize: self.state.hostFromResize,
          hostSelf: self.state.hostSelf,
          settingsSize: self.state.settingsSize,
          scale: Math.round(scale * 1e3) / 1e3
        }
      });
    }
    function syncFromSelf() {
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.self !== "function")
        return;
      Promise.resolve().then(function() {
        return modules2["bridge"].state.overlayApi.self();
      }).then(function(info) {
        if (info === null || info === void 0)
          return;
        self.setHostSize({
          width: info.width,
          height: info.height
        }, "self");
      }).catch(function() {
      });
    }
    function setHostSize(size, source) {
      if (size === null || typeof size !== "object")
        return;
      var width = Number(size.width);
      var height = Number(size.height);
      if (!(width > 0 && height > 0))
        return;
      self.state.hostSize = {
        width,
        height
      };
      if (source === "resize")
        self.state.hostFromResize = self.state.hostSize;
      else if (source === "self")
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
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.setDragRegion !== "function")
        return;
      var box = modules2["bridge"].state.art.getBoundingClientRect();
      var maxW = document.documentElement.clientWidth || 0;
      var maxH = document.documentElement.clientHeight || 0;
      if (!(maxW > 0 && maxH > 0))
        return;
      var edge = modules2["bridge"].state.root.dataset.edge;
      if (["left", "right", "top", "bottom"].includes(edge) || modules2["bridge"].state.root.classList.contains("is-hiding")) {
        box = { left: 0, top: 0, right: maxW, bottom: maxH };
      }
      var left = Math.max(0, Math.min(box.left, maxW - 1));
      var top = Math.max(0, Math.min(box.top, maxH - 1));
      var right = Math.min(maxW, Math.max(left + 1, box.right));
      var bottom = Math.min(maxH, Math.max(top + 1, box.bottom));
      try {
        modules2["bridge"].state.overlayApi.setDragRegion({
          left,
          top,
          width: right - left,
          height: bottom - top
        });
      } catch (error) {
      }
    }
    function onTap(pos) {
      modules2["bridge"].post({
        type: "pet.tap",
        pos: pos || null,
        edge: pos ? pos.edge : null
      });
    }
    function reportSelfThen(done) {
      modules2["gestures"].selfPos().then(function(sp) {
        var width = document.documentElement.clientWidth || 0;
        var height = document.documentElement.clientHeight || 0;
        if (sp === null || !(width > 0 && height > 0)) {
          done(null);
          return;
        }
        var edge = self.detectEdge(sp.x, sp.y, width, height);
        modules2["gestures"].reportAt(sp.x, sp.y, edge, true);
        done({
          x: Math.round(sp.x),
          y: Math.round(sp.y),
          width,
          height,
          edge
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
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.resize !== "function")
        return;
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (!(width > 0 && height > 0))
        return;
      try {
        modules2["bridge"].state.overlayApi.resize(width, height, {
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
          modules2["bridge"].state.root.dataset.edge = savedEdge;
          self.syncScale();
          self.syncDragRegion();
        }
        modules2["bridge"].post({
          type: "pet.pos",
          pos: {
            x: Math.round(saved.x),
            y: Math.round(saved.y),
            width,
            height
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
        modules2["bridge"].state.root.dataset.edge = initEdge;
        self.syncScale();
        self.syncDragRegion();
      }
      modules2["bridge"].post({
        type: "pet.pos",
        pos: {
          x: Math.round(x),
          y: Math.round(y),
          width,
          height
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
      if (orient && typeof orient.angle === "number") {
        return {
          angle: orient.angle,
          landscape: orient.angle === 90 || orient.angle === 270
        };
      }
      return null;
    }
    function repositionOnEdge(screenW, screenH) {
      var edge = modules2["bridge"].state.root.dataset.edge;
      if (edge !== "left" && edge !== "right" && edge !== "top" && edge !== "bottom")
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
      if (edge === "left")
        x = 0;
      else if (edge === "right")
        x = Math.max(0, screenW - width);
      else if (edge === "top")
        y = 0;
      else if (edge === "bottom")
        y = Math.max(0, screenH - height);
      x = Math.min(Math.max(0, x), Math.max(0, screenW - width));
      y = Math.min(Math.max(0, y), Math.max(0, screenH - height));
      self.moveTo(x, y);
      self.savePos({
        x: Math.round(x),
        y: Math.round(y)
      });
      modules2["bridge"].post({
        type: "pet.pos",
        pos: {
          x: Math.round(x),
          y: Math.round(y),
          width,
          height
        },
        edge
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
      var key = screenW + "x" + screenH + "@" + (orient ? orient.angle : "-");
      if (self.state.lastScreenKey !== null && key !== self.state.lastScreenKey)
        self.repositionOnEdge(screenW, screenH);
      self.state.lastScreenKey = key;
    }
    function detectEdge(x, y, width, height) {
      var fromHost = modules2["bridge"].state.root.dataset.edge;
      if (fromHost === "left" || fromHost === "right" || fromHost === "top" || fromHost === "bottom") {
        return fromHost;
      }
      var screenW = window.screen && window.screen.width ? window.screen.width : 0;
      var screenH = window.screen && window.screen.height ? window.screen.height : 0;
      var tolerance = 4;
      if (screenW > 0 && width <= screenW) {
        if (x <= tolerance)
          return "left";
        if (x + width >= screenW - tolerance)
          return "right";
      }
      if (screenH > 0 && height <= screenH) {
        if (y <= tolerance)
          return "top";
        if (y + height >= screenH - tolerance)
          return "bottom";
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
      modules2["bridge"].post({
        type: "pet.pos",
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
      state.lastBubbleAnchor = "";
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
      state.lastMetrics = "";
      state.screenWatchTimer = null;
      state.lastScreenKey = null;
      state.POS_KEY = "fairy.pos";
    }
    function mount() {
    }
    function assignScreenWatchTimer(value) {
      state.screenWatchTimer = value;
      return value;
    }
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

  // pages/modules/pet/bridge.mjs
  function createModule2(modules2) {
    const state = {};
    let self;
    function post(payload) {
      if (self.state.overlayApi === null)
        return;
      try {
        self.state.overlayApi.postMessage(payload);
      } catch (error) {
      }
    }
    function initializeState() {
      state.VERSION = "0.13.4";
      state.wrap = document.getElementById("wrap");
      state.root = document.getElementById("fairy");
      state.art = self.state.root.querySelector(".art");
      state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
      state.clickCount = 0;
      state.disposed = false;
    }
    function mount() {
    }
    function assignClickCount(value) {
      state.clickCount = value;
      return value;
    }
    function assignDisposed(value) {
      state.disposed = value;
      return value;
    }
    function addRootClassList(...args) {
      return state.root.classList.add(...args);
    }
    self = {
      addRootClassList,
      assignClickCount,
      assignDisposed,
      state,
      post,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet/appearance.mjs
  function createModule3(modules2) {
    const state = {};
    let self;
    function mixWhite(hex, ratio) {
      var value = parseInt(hex.slice(1), 16);
      var r = value >> 16 & 255;
      var g = value >> 8 & 255;
      var b = value & 255;
      var mix = function(channel) {
        return Math.round(channel * ratio + 255 * (1 - ratio));
      };
      return "rgb(" + mix(r) + ", " + mix(g) + ", " + mix(b) + ")";
    }
    function applyPalette(id) {
      var preset = self.state.PALETTES[0];
      for (var i = 0; i < self.state.PALETTES.length; i += 1) {
        if (self.state.PALETTES[i].id === id)
          preset = self.state.PALETTES[i];
      }
      modules2["bridge"].state.root.style.setProperty("--fairy-body", preset.body);
      modules2["bridge"].state.root.style.setProperty("--fairy-deep", preset.deep);
      modules2["bridge"].state.root.style.setProperty("--fairy-gray", preset.gray);
      modules2["bridge"].state.root.style.setProperty("--fairy-sky", preset.sky);
      modules2["bridge"].state.root.style.setProperty("--fairy-pupil", preset.pupil);
      modules2["bridge"].state.root.style.setProperty("--fairy-rim-soft", self.mixWhite(preset.body, 0.74));
      modules2["bridge"].state.root.style.setProperty("--fairy-rim-mid", self.mixWhite(preset.body, 0.46));
      modules2["bridge"].state.root.style.setProperty("--fairy-rim-hot", self.mixWhite(preset.body, 0.18));
      modules2["bridge"].state.root.style.setProperty("--fairy-aura-a", self.mixWhite(preset.body, 0.68));
      modules2["bridge"].state.root.style.setProperty("--fairy-aura-b", self.mixWhite(preset.body, 0.82));
      modules2["bridge"].state.root.style.setProperty("--fairy-halo", self.mixWhite(preset.body, 0.62));
      modules2["bridge"].state.root.style.setProperty("--fairy-bub", self.mixWhite(preset.body, 0.4));
      self.state.state.palette = preset.id;
    }
    function applyBody(name) {
      var body = name === "paimon" ? "paimon" : "fairy";
      modules2["bridge"].state.root.dataset.body = body;
      self.state.state.body = body;
    }
    function setThinking(on) {
      var thinking = on === true;
      var wasThinking = modules2["bridge"].state.root.classList.contains("is-thinking");
      modules2["bridge"].state.root.classList.toggle("is-thinking", thinking);
      if (thinking) {
        modules2["idle"].clearLowPower();
        modules2["idle"].clearHide();
      } else if (wasThinking) {
        if (modules2["bridge"].state.root.classList.contains("is-sleeping")) modules2["idle"].scheduleLowPower();
        modules2["idle"].syncIdlePose();
      }
    }
    function glowVisuals() {
      function opacityOf(selector) {
        var node = modules2["bridge"].state.root.querySelector(selector);
        return node === null ? null : Number(getComputedStyle(node).opacity);
      }
      return {
        aura: opacityOf(".aura"),
        halo: opacityOf(".halo"),
        rim: opacityOf(".rim.fairy-rim-hot"),
        sky: opacityOf(".sky-glow")
      };
    }
    function toggleFlag(name, enabled) {
      modules2["bridge"].state.root.classList.toggle(name, !enabled);
    }
    function paimonArtSrc() {
      if (modules2["bridge"].state.root.classList.contains("is-sleeping"))
        return "./paimon-sleep.svg?v=0.13.4";
      if (self.state.state.cape && self.state.state.cape.enabled === false)
        return "./paimon-still.svg?v=0.13.4";
      return "./paimon-anim.svg?v=0.13.4";
    }
    function applyPaimonArt() {
      var img = modules2["bridge"].state.root.querySelector(".paimon-img");
      if (img === null)
        return;
      var src = self.paimonArtSrc();
      if (img.getAttribute("href") === src)
        return;
      img.setAttribute("href", src);
    }
    function applySettings(next) {
      if (next === null || typeof next !== "object")
        return;
      self.state.state = next;
      var motion = next.motion || self.state.state.motion;
      var blink = next.blink || self.state.state.blink;
      var work = next.work || self.state.state.work;
      var performance2 = next.performance || self.state.state.performance;
      modules2["bridge"].state.root.style.setProperty("--tilt", motion.tilt + "deg");
      self.state.bobPx = motion.bobPx;
      modules2["bridge"].state.root.style.setProperty("--bob-sec", motion.bobSec + "s");
      modules2["bridge"].state.root.classList.toggle("no-bob", !(Number(motion.bobSec) > 0));
      modules2["bridge"].state.root.classList.toggle("show-outline", !!(next.art && next.art.outline));
      self.applyBob();
      self.toggleFlag("no-grain", performance2.grain);
      self.toggleFlag("no-glow", performance2.glow);
      self.toggleFlag("no-glitch", performance2.glitch);
      self.toggleFlag("no-scan", work.scan);
      self.toggleFlag("no-half-eye", work.halfEye);
      self.state.state.blink = blink;
      self.applyPalette(next.palette || self.state.state.palette);
      self.applyBody(next.body || self.state.state.body);
      self.applyPaimonArt();
      self.resetBlink();
      var artOpacity = Number(next.art ? next.art.opacity : 1);
      modules2["bridge"].state.root.style.setProperty("--fairy-art-opacity", String(Number.isFinite(artOpacity) && artOpacity > 0 ? Math.min(1, Math.max(0.3, artOpacity)) : 1));
      modules2["position"].syncDragRegion();
      if (modules2["gestures"].positionLocked()) {
        if (modules2["gestures"].state.lockAnchor === null) {
          modules2["gestures"].captureLockAnchor();
          setTimeout(modules2["gestures"].captureLockAnchor, 600);
        }
      } else {
        modules2["gestures"].stopLockPin();
        modules2["gestures"].assignLockAnchor(null);
        modules2["gestures"].assignLockMoves(0);
      }
      if (next.behavior && next.behavior.edgeHide === false) {
        modules2["idle"].clearHide();
      } else {
        modules2["idle"].syncIdlePose();
      }
      modules2["bridge"].post({
        type: "pet.settings",
        v: modules2["bridge"].state.VERSION,
        fling: self.state.state.behavior ? self.state.state.behavior.fling : null,
        lockPos: self.state.state.behavior ? self.state.state.behavior.lockPos === true : null
      });
    }
    function doBlink(durationMs) {
      if (modules2["bridge"].state.disposed)
        return;
      modules2["bridge"].addRootClassList("is-blinking");
      self.state.blinkOffTimer = setTimeout(function() {
        self.state.blinkOffTimer = null;
        modules2["bridge"].state.root.classList.remove("is-blinking");
      }, durationMs);
    }
    function scheduleBlink() {
      if (modules2["bridge"].state.disposed || self.state.state.body === "paimon")
        return;
      var base = self.state.state.blink.sec * 1e3;
      var jitter = (Math.random() * 2 - 1) * self.state.state.blink.jitterPct / 100;
      var delay = Math.max(900, base * (1 + jitter));
      self.state.blinkTimer = setTimeout(function() {
        self.state.blinkTimer = null;
        if (self.state.state.body === "paimon")
          return;
        var hold = 160;
        self.doBlink(hold);
        if (Math.random() < self.state.state.blink.doubleChance) {
          setTimeout(function() {
            self.doBlink(hold);
          }, hold + 140);
        }
        self.scheduleBlink();
      }, delay);
    }
    function resetBlink() {
      if (self.state.blinkTimer !== null)
        clearTimeout(self.state.blinkTimer);
      if (self.state.blinkOffTimer !== null)
        clearTimeout(self.state.blinkOffTimer);
      self.state.blinkTimer = null;
      self.state.blinkOffTimer = null;
      modules2["bridge"].state.root.classList.remove("is-blinking");
      if (self.state.state.body === "paimon")
        return;
      self.scheduleBlink();
    }
    function scheduleLook() {
      if (modules2["bridge"].state.disposed)
        return;
      self.state.lookTimer = setTimeout(function() {
        self.state.lookTimer = null;
        var x = (Math.random() * 2 - 1) * 2.4;
        var y = (Math.random() * 2 - 1) * 1.6;
        modules2["bridge"].state.root.style.setProperty("--look-x", x.toFixed(2) + "px");
        modules2["bridge"].state.root.style.setProperty("--look-y", y.toFixed(2) + "px");
        self.scheduleLook();
      }, 2600 + Math.random() * 2600);
    }
    function applyBob() {
      var limit = (modules2["position"].state.WIN_BASE.height - modules2["position"].state.BASE.height) / 2 + 1;
      modules2["bridge"].state.root.style.setProperty("--bob", Math.max(0, Math.min(self.state.bobPx, limit)) + "px");
    }
    function initializeState() {
      state.bobPx = 6;
      state.PALETTES = [
        {
          id: "gem",
          name: "宝石蓝",
          body: "#2b46c8",
          deep: "#24397e",
          gray: "#8eb4d7",
          sky: "#3481cd",
          pupil: "#16265e"
        },
        {
          id: "sakura",
          name: "樱粉",
          body: "#cf6b93",
          deep: "#7c3653",
          gray: "#f2d2dd",
          sky: "#e081a6",
          pupil: "#3a1622"
        },
        {
          id: "celadon",
          name: "青瓷",
          body: "#6fa495",
          deep: "#3a5f57",
          gray: "#e2ece7",
          sky: "#7fb3a4",
          pupil: "#22332e"
        },
        {
          id: "amber",
          name: "琥珀金",
          body: "#d99b22",
          deep: "#7a5416",
          gray: "#eddcb0",
          sky: "#e6ac3c",
          pupil: "#3b2a0a"
        },
        {
          id: "mono",
          name: "灰白",
          body: "#8a93a3",
          deep: "#4d5563",
          gray: "#d5dae3",
          sky: "#9aa4b5",
          pupil: "#2a3038"
        },
        {
          id: "crimson",
          name: "绯红",
          body: "#c22f3b",
          deep: "#5e151c",
          gray: "#f0c5ca",
          sky: "#d94a56",
          pupil: "#3a0c11"
        }
      ];
      state.state = {
        palette: "gem",
        body: "fairy",
        motion: {
          bobPx: 6,
          bobSec: 3.6,
          tilt: 0
        },
        blink: {
          sec: 5.2,
          jitterPct: 40,
          doubleChance: 0.22
        },
        behavior: {
          clickSpeak: true,
          edgeHide: true,
          fling: true,
          lockPos: false,
          edgeSnap: true,
          lines: ["……"]
        },
        work: {
          halfEye: true,
          scan: true,
          holdMs: 2600
        },
        performance: {
          grain: true,
          glow: true,
          glitch: true
        },
        art: { outline: false },
        cape: { enabled: true }
      };
      state.blinkTimer = null;
      state.blinkOffTimer = null;
      state.lookTimer = null;
      state.alertTimer = null;
    }
    function mount() {
    }
    function assignAlertTimer(value) {
      state.alertTimer = value;
      return value;
    }
    self = {
      assignAlertTimer,
      state,
      mixWhite,
      applyPalette,
      applyBody,
      setThinking,
      glowVisuals,
      toggleFlag,
      paimonArtSrc,
      applyPaimonArt,
      applySettings,
      doBlink,
      scheduleBlink,
      resetBlink,
      scheduleLook,
      applyBob,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet/idle.mjs
  function createModule4(modules2) {
    const state = {};
    let self;
    function atSideEdge() {
      return ["left", "right", "top", "bottom"].includes(modules2["bridge"].state.root.dataset.edge);
    }
    function clearLowPower() {
      if (self.state.lowPowerTimer !== null) {
        clearTimeout(self.state.lowPowerTimer);
        self.state.lowPowerTimer = null;
      }
      modules2["bridge"].state.root.classList.remove("is-low-power");
    }
    function scheduleLowPower() {
      self.clearLowPower();
      self.state.lowPowerTimer = setTimeout(function() {
        self.state.lowPowerTimer = null;
        if (!modules2["bridge"].state.root.classList.contains("is-sleeping") || modules2["bridge"].state.root.classList.contains("is-thinking"))
          return;
        modules2["bridge"].addRootClassList("is-low-power");
      }, self.state.LOW_POWER_DELAY);
    }
    function clearHide() {
      if (self.state.hideTimer !== null) {
        clearTimeout(self.state.hideTimer);
        self.state.hideTimer = null;
      }
      modules2["bridge"].state.root.classList.remove("is-hiding");
    }
    function scheduleHide() {
      self.clearHide();
      if (modules2["appearance"].state.state.behavior && modules2["appearance"].state.state.behavior.edgeHide === false)
        return;
      self.state.hideTimer = setTimeout(function() {
        self.state.hideTimer = null;
        if (self.atSideEdge() && !modules2["bridge"].state.root.classList.contains("is-thinking") && !modules2["bridge"].state.root.classList.contains("is-alert")) {
          modules2["bridge"].addRootClassList("is-hiding");
        }
      }, self.state.HIDE_DELAY);
    }
    function syncIdlePose() {
      if (modules2["appearance"].state.state.behavior && modules2["appearance"].state.state.behavior.edgeHide === false) {
        self.clearHide();
        return;
      }
      if (modules2["bridge"].state.root.classList.contains("is-thinking") || modules2["bridge"].state.root.classList.contains("is-alert")) {
        self.clearHide();
        return;
      }
      if (modules2["bridge"].state.root.classList.contains("is-sleeping")) {
        if (self.state.hideTimer !== null) {
          clearTimeout(self.state.hideTimer);
          self.state.hideTimer = null;
        }
        if (self.atSideEdge())
          modules2["bridge"].addRootClassList("is-hiding");
        else
          self.clearHide();
        return;
      }
      if (self.atSideEdge())
        self.scheduleHide();
      else
        self.clearHide();
    }
    function initializeState() {
      state.hideTimer = null;
      state.lowPowerTimer = null;
      state.HIDE_DELAY = 15e3;
      state.LOW_POWER_DELAY = 3e4;
    }
    function mount() {
    }
    self = {
      state,
      atSideEdge,
      clearLowPower,
      scheduleLowPower,
      clearHide,
      scheduleHide,
      syncIdlePose,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet/gestures.mjs
  function createModule5(modules2) {
    const state = {};
    let self;
    function screenSize() {
      var width = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
      var height = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
      return width > 0 && height > 0 ? {
        width,
        height
      } : null;
    }
    function edgeWithin(x, y, width, height, screenW, screenH, tolerance) {
      if (x <= tolerance)
        return "left";
      if (x + width >= screenW - tolerance)
        return "right";
      if (y <= tolerance)
        return "top";
      if (y + height >= screenH - tolerance)
        return "bottom";
      return null;
    }
    function stopFling() {
      if (self.state.flingTimer !== null) {
        clearInterval(self.state.flingTimer);
        self.state.flingTimer = null;
      }
    }
    function reportAt(x, y, edge, quiet) {
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (!(width > 0 && height > 0))
        return;
      modules2["position"].savePos({
        x: Math.round(x),
        y: Math.round(y)
      });
      modules2["bridge"].post({
        type: "pet.pos",
        pos: {
          x: Math.round(x),
          y: Math.round(y),
          width,
          height
        },
        edge: edge || null,
        restored: quiet === true
      });
    }
    function applyEdge(edge) {
      if (edge === "left" || edge === "right" || edge === "top" || edge === "bottom") {
        modules2["bridge"].state.root.dataset.edge = edge;
      } else {
        delete modules2["bridge"].state.root.dataset.edge;
      }
      modules2["position"].syncScale();
      modules2["position"].syncDragRegion();
      if (edge === "left" || edge === "right")
        modules2["idle"].syncIdlePose();
      else
        modules2["idle"].clearHide();
    }
    function settleDrag(pos, fromFling) {
      var dims = self.screenSize();
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (dims === null || !(width > 0 && height > 0)) {
        self.reportAt(pos.x, pos.y, null);
        if (fromFling) {
          modules2["bridge"].post({
            type: "pet.fling",
            pos: {
              x: Math.round(pos.x),
              y: Math.round(pos.y),
              width,
              height
            },
            edge: null
          });
        }
        return;
      }
      var x = Math.min(Math.max(0, pos.x), Math.max(0, dims.width - width));
      var y = Math.min(Math.max(0, pos.y), Math.max(0, dims.height - height));
      var snapDistance = modules2["appearance"].state.state.body === "paimon" ? 5 : 13;
      var edge = self.edgeWithin(x, y, width, height, dims.width, dims.height, fromFling ? 1 : modules2["appearance"].state.state.behavior && modules2["appearance"].state.state.behavior.edgeSnap === false ? 0 : snapDistance);
      if (edge === "left")
        x = 0;
      else if (edge === "right")
        x = dims.width - width;
      else if (edge === "top")
        y = 0;
      else if (edge === "bottom")
        y = dims.height - height;
      modules2["position"].moveTo(x, y);
      self.applyEdge(edge);
      self.reportAt(x, y, edge, fromFling);
      if (fromFling) {
        modules2["bridge"].post({
          type: "pet.fling",
          pos: {
            x: Math.round(x),
            y: Math.round(y),
            width,
            height
          },
          edge: edge || null
        });
      }
    }
    function startFling(pos, vx, vy) {
      var dims = self.screenSize();
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (dims === null || !(width > 0 && height > 0)) {
        self.settleDrag(pos, true);
        return;
      }
      var x = Math.min(Math.max(0, pos.x), Math.max(0, dims.width - width));
      var y = Math.min(Math.max(0, pos.y), Math.max(0, dims.height - height));
      var speed = Math.sqrt(vx * vx + vy * vy);
      var MAX_SPEED = 2.2;
      if (speed > MAX_SPEED) {
        vx = vx / speed * MAX_SPEED;
        vy = vy / speed * MAX_SPEED;
      }
      var RESTITUTION = 0.5;
      var FRICTION = 45e-4;
      var STOP_SPEED = 0.05;
      var startX = x;
      var startY = y;
      var sentX = Math.round(x);
      var sentY = Math.round(y);
      var frames = 0;
      var moves = 0;
      var last = Date.now();
      self.stopFling();
      self.state.flingTimer = setInterval(function() {
        var now = Date.now();
        var dt = Math.min(48, Math.max(1, now - last));
        last = now;
        frames += 1;
        x += vx * dt;
        y += vy * dt;
        if (x <= 0) {
          x = 0;
          vx = -vx * RESTITUTION;
        } else if (x >= dims.width - width) {
          x = dims.width - width;
          vx = -vx * RESTITUTION;
        }
        if (y <= 0) {
          y = 0;
          vy = -vy * RESTITUTION;
        } else if (y >= dims.height - height) {
          y = dims.height - height;
          vy = -vy * RESTITUTION;
        }
        var damp = Math.exp(-FRICTION * dt);
        vx *= damp;
        vy *= damp;
        var targetX = Math.round(x);
        var targetY = Math.round(y);
        var sendX = targetX - sentX;
        var sendY = targetY - sentY;
        if (sendX !== 0 || sendY !== 0) {
          sentX = targetX;
          sentY = targetY;
          moves += 1;
          if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.moveBy === "function") {
            try {
              modules2["bridge"].state.overlayApi.moveBy(sendX, sendY);
            } catch (error) {
            }
          } else {
            modules2["position"].moveTo(targetX, targetY);
          }
        }
        if (Math.sqrt(vx * vx + vy * vy) <= STOP_SPEED) {
          self.stopFling();
          self.selfPos().then(function(sp) {
            modules2["bridge"].post({
              type: "pet.diag",
              diag: {
                phase: "fling",
                frames,
                moves,
                start: {
                  x: Math.round(startX),
                  y: Math.round(startY)
                },
                track: {
                  x: Math.round(x),
                  y: Math.round(y)
                },
                self: sp,
                speed: Math.round(speed * 100) / 100
              }
            });
            self.settleDrag(sp || {
              x,
              y
            }, true);
          });
        }
      }, 16);
    }
    function dragPoint(message) {
      var x = Number(message.x);
      var y = Number(message.y);
      if (Number.isFinite(x) && Number.isFinite(y))
        return {
          x,
          y
        };
      return modules2["position"].readSavedPos();
    }
    function selfPos() {
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.self !== "function")
        return Promise.resolve(null);
      return Promise.resolve().then(function() {
        return modules2["bridge"].state.overlayApi.self();
      }).then(function(info) {
        var x = Number(info && info.x);
        var y = Number(info && info.y);
        return Number.isFinite(x) && Number.isFinite(y) ? {
          x,
          y
        } : null;
      }).catch(function() {
        return null;
      });
    }
    function positionLocked() {
      return !!(modules2["appearance"].state.state.behavior && modules2["appearance"].state.state.behavior.lockPos === true);
    }
    function captureLockAnchor() {
      if (!self.positionLocked())
        return;
      self.selfPos().then(function(sp) {
        if (sp !== null && self.positionLocked())
          self.state.lockAnchor = sp;
      });
    }
    function pinToAnchor() {
      if (!self.positionLocked() || self.state.lockAnchor === null || self.state.lockPinBusy)
        return;
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.moveBy !== "function")
        return;
      self.state.lockPinBusy = true;
      self.selfPos().then(function(sp) {
        self.state.lockPinBusy = false;
        if (!self.positionLocked() || self.state.lockAnchor === null || sp === null)
          return;
        var dx = self.state.lockAnchor.x - sp.x;
        var dy = self.state.lockAnchor.y - sp.y;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1)
          return;
        self.state.lockMoves += 1;
        try {
          var moving = modules2["bridge"].state.overlayApi.moveBy(dx, dy);
          if (moving && typeof moving.catch === "function")
            moving.catch(function() {
            });
        } catch (error) {
        }
      });
    }
    function startLockPin() {
      if (self.state.lockPinTimer !== null)
        return;
      self.state.lockPinTimer = setInterval(self.pinToAnchor, 40);
    }
    function stopLockPin() {
      if (self.state.lockPinTimer !== null) {
        clearInterval(self.state.lockPinTimer);
        self.state.lockPinTimer = null;
      }
    }
    function pushSample(point) {
      if (point === null)
        return;
      var last = self.state.posSamples.length > 0 ? self.state.posSamples[self.state.posSamples.length - 1] : null;
      if (last !== null)
        self.state.dragPath += Math.sqrt(Math.pow(point.x - last.x, 2) + Math.pow(point.y - last.y, 2));
      self.state.posSamples.push({
        x: point.x,
        y: point.y,
        at: performance.now()
      });
      if (self.state.posSamples.length > 12)
        self.state.posSamples.shift();
    }
    function stopDragPoll() {
      if (self.state.dragPoll !== null) {
        clearInterval(self.state.dragPoll);
        self.state.dragPoll = null;
      }
    }
    function startDragPoll() {
      self.stopDragPoll();
      self.state.dragPoll = setInterval(function() {
        self.selfPos().then(self.pushSample);
      }, 50);
    }
    function releaseVelocity(end, samples) {
      var tail = samples.length > 0 ? samples[samples.length - 1] : null;
      if (tail !== null) {
        var dtTail = performance.now() - tail.at;
        var dTail = Math.sqrt(Math.pow(end.x - tail.x, 2) + Math.pow(end.y - tail.y, 2));
        if (dtTail >= 20 && dTail > 1) {
          return {
            vx: (end.x - tail.x) / dtTail,
            vy: (end.y - tail.y) / dtTail
          };
        }
      }
      for (var i = samples.length - 1; i > 0; i -= 1) {
        var a = samples[i - 1];
        var b = samples[i];
        var dt = b.at - a.at;
        if (dt >= 30 && Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2)) > 1) {
          return {
            vx: (b.x - a.x) / dt,
            vy: (b.y - a.y) / dt
          };
        }
      }
      return null;
    }
    function finishDrag(end, samples, path) {
      if (end === null)
        return;
      var start = samples.length > 0 ? samples[0] : null;
      var dx = start === null ? 0 : end.x - start.x;
      var dy = start === null ? 0 : end.y - start.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var elapsed = start === null ? 0 : Math.max(performance.now() - start.at, 1);
      var velocity = self.releaseVelocity(end, samples);
      var vx = velocity !== null ? velocity.vx : elapsed > 0 ? dx / elapsed : 0;
      var vy = velocity !== null ? velocity.vy : elapsed > 0 ? dy / elapsed : 0;
      var speed = Math.sqrt(vx * vx + vy * vy);
      var flung = path > 40 && speed > 0.7 || dist > 48 && speed > 0.55;
      modules2["bridge"].post({
        type: "pet.diag",
        diag: {
          phase: "finish",
          dist: Math.round(dist),
          path: Math.round(path),
          speed: Math.round(speed * 100) / 100,
          flung: flung && elapsed < 2e3,
          flingCfg: modules2["appearance"].state.state.behavior ? modules2["appearance"].state.state.behavior.fling : null
        }
      });
      if (flung && elapsed < 2e3 && modules2["appearance"].state.state.behavior.fling !== false) {
        self.startFling(end, vx, vy);
        return;
      }
      self.settleDrag(end, false);
    }
    function endDrag(message) {
      if (self.positionLocked()) {
        self.stopDragPoll();
        self.stopLockPin();
        self.state.lockPinBusy = false;
        self.state.posSamples = [];
        self.state.dragPath = 0;
        self.pinToAnchor();
        setTimeout(self.pinToAnchor, 150);
        setTimeout(self.pinToAnchor, 400);
        modules2["bridge"].post({
          type: "pet.diag",
          diag: {
            phase: "lockEnd",
            moves: self.state.lockMoves,
            anchor: self.state.lockAnchor
          }
        });
        self.state.lockMoves = 0;
        return;
      }
      self.stopDragPoll();
      var samples = self.state.posSamples;
      var path = self.state.dragPath;
      self.state.posSamples = [];
      self.state.dragPath = 0;
      var hasMsg = Number.isFinite(Number(message && message.x)) && Number.isFinite(Number(message && message.y));
      var msgPoint = hasMsg ? self.dragPoint(message) : null;
      self.selfPos().then(function(position) {
        var end = position || msgPoint;
        modules2["bridge"].post({
          type: "pet.diag",
          diag: {
            phase: "dragEnd",
            self: position,
            hasMsg,
            msgX: hasMsg ? Number(message.x) : null,
            samples: samples.length,
            screen: self.screenSize(),
            end
          }
        });
        if (end === null)
          return;
        self.finishDrag(end, samples, path);
      });
    }
    function initializeState() {
      state.flingTimer = null;
      state.dragPoll = null;
      state.posSamples = [];
      state.dragPath = 0;
      state.lockAnchor = null;
      state.lockPinTimer = null;
      state.lockPinBusy = false;
      state.lockMoves = 0;
    }
    function mount() {
    }
    function assignLockAnchor(value) {
      state.lockAnchor = value;
      return value;
    }
    function assignLockMoves(value) {
      state.lockMoves = value;
      return value;
    }
    function assignPosSamples(value) {
      state.posSamples = value;
      return value;
    }
    function assignDragPath(value) {
      state.dragPath = value;
      return value;
    }
    self = {
      assignLockAnchor,
      assignLockMoves,
      assignPosSamples,
      assignDragPath,
      state,
      screenSize,
      edgeWithin,
      stopFling,
      reportAt,
      applyEdge,
      settleDrag,
      startFling,
      dragPoint,
      selfPos,
      positionLocked,
      captureLockAnchor,
      pinToAnchor,
      startLockPin,
      stopLockPin,
      pushSample,
      stopDragPoll,
      startDragPoll,
      releaseVelocity,
      finishDrag,
      endDrag,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet/messages.mjs
  function createModule6(modules2) {
    const state = {};
    let self;
    function applySleep(sleeping) {
      const root = modules2["bridge"].state.root;
      const changed = root.classList.contains("is-sleeping") !== sleeping;
      root.classList.toggle("is-sleeping", sleeping);
      if (sleeping) {
        if (changed || modules2["idle"].state.lowPowerTimer === null && !root.classList.contains("is-low-power") && !root.classList.contains("is-thinking")) modules2["idle"].scheduleLowPower();
      } else modules2["idle"].clearLowPower();
      modules2["appearance"].applyPaimonArt();
      modules2["idle"].syncIdlePose();
      modules2["position"].syncDragRegion();
    }
    function handleMessage(message) {
      if (message === null || typeof message !== "object")
        return;
      switch (message.type) {
        case "state":
          modules2["appearance"].setThinking(message.busy === true);
          if (typeof message.sleeping === "boolean") applySleep(message.sleeping);
          break;
        case "settings":
          modules2["position"].setHostSize(message.size, "settings");
          modules2["appearance"].applySettings(message.settings);
          if (message.settings && (message.settings.body === "fairy" || message.settings.body === "paimon"))
            modules2["bridge"].state.root.classList.remove("is-awaiting-settings");
          break;
        case "palette":
          modules2["appearance"].applyPalette(message.name);
          var bodyNode = modules2["bridge"].state.root.querySelector(".fairy-body");
          modules2["bridge"].post({
            type: "pet.paletteApplied",
            name: message.name,
            fill: bodyNode ? getComputedStyle(bodyNode).fill : ""
          });
          break;
        case "click":
          modules2["bridge"].assignClickCount(modules2["bridge"].state.clickCount + 1);
          modules2["bridge"].post({
            type: "pet.diag",
            diag: {
              phase: "click",
              n: modules2["bridge"].state.clickCount,
              x: message.x,
              y: message.y,
              keys: Object.keys(message).join("|")
            }
          });
          modules2["idle"].clearLowPower();
          modules2["idle"].clearHide();
          modules2["position"].reportSelfThen(modules2["position"].onTap);
          break;
        case "longPress":
          modules2["position"].reportSelfThen(function(pos) {
            modules2["bridge"].post({
              type: "pet.tool",
              pos: pos || null,
              edge: pos ? pos.edge : null
            });
          });
          break;
        case "snap":
          if (modules2["gestures"].positionLocked()) {
            modules2["gestures"].pinToAnchor();
            break;
          }
          modules2["bridge"].state.root.dataset.edge = message.edge;
          modules2["position"].syncScale();
          modules2["position"].syncDragRegion();
          modules2["position"].reportPosition(message);
          modules2["idle"].syncIdlePose();
          break;
        case "dragStart":
          if (modules2["gestures"].positionLocked()) {
            modules2["gestures"].stopFling();
            modules2["gestures"].stopDragPoll();
            modules2["gestures"].assignPosSamples([]);
            modules2["gestures"].assignDragPath(0);
            modules2["gestures"].assignLockMoves(0);
            if (modules2["gestures"].state.lockAnchor === null)
              modules2["gestures"].captureLockAnchor();
            modules2["gestures"].startLockPin();
            modules2["bridge"].post({ type: "pet.wake" });
            break;
          }
          modules2["gestures"].stopFling();
          modules2["gestures"].stopDragPoll();
          modules2["gestures"].assignPosSamples([]);
          modules2["gestures"].assignDragPath(0);
          delete modules2["bridge"].state.root.dataset.edge;
          modules2["position"].syncScale();
          modules2["position"].syncDragRegion();
          modules2["idle"].clearLowPower();
          modules2["idle"].clearHide();
          modules2["gestures"].pushSample(modules2["gestures"].dragPoint(message));
          if (modules2["gestures"].state.posSamples.length === 0)
            modules2["gestures"].selfPos().then(modules2["gestures"].pushSample);
          modules2["gestures"].startDragPoll();
          var startHasMsg = Number.isFinite(Number(message && message.x)) && Number.isFinite(Number(message && message.y));
          modules2["gestures"].selfPos().then(function(sp) {
            modules2["bridge"].post({
              type: "pet.diag",
              diag: {
                phase: "dragStart",
                self: sp,
                hasMsg: startHasMsg,
                msgX: startHasMsg ? Number(message.x) : null,
                saved: modules2["position"].readSavedPos(),
                screen: modules2["gestures"].screenSize()
              }
            });
          });
          modules2["bridge"].post({ type: "pet.wake" });
          modules2["bridge"].post({
            type: "pet.edge",
            edge: null
          });
          break;
        case "dragEnd":
          modules2["gestures"].endDrag(message);
          break;
        case "resize":
          modules2["position"].setHostSize({
            width: message.width,
            height: message.height
          }, "resize");
          modules2["position"].syncLayout();
          modules2["position"].syncFromSelf();
          break;
        case "alert":
          if (message.active === false) {
            if (modules2["appearance"].state.alertTimer !== null)
              clearTimeout(modules2["appearance"].state.alertTimer);
            modules2["appearance"].assignAlertTimer(null);
            modules2["bridge"].state.root.classList.remove("is-alert");
            modules2["idle"].syncIdlePose();
            break;
          }
          modules2["bridge"].addRootClassList("is-alert");
          modules2["idle"].clearHide();
          if (modules2["appearance"].state.alertTimer !== null)
            clearTimeout(modules2["appearance"].state.alertTimer);
          modules2["appearance"].assignAlertTimer(null);
          if (Number(message.ms) !== 0) {
            modules2["appearance"].assignAlertTimer(setTimeout(function() {
              modules2["appearance"].assignAlertTimer(null);
              modules2["bridge"].state.root.classList.remove("is-alert");
              modules2["idle"].syncIdlePose();
            }, Number(message.ms) > 0 ? Number(message.ms) : 3e3));
          }
          break;
        case "resetpos":
          modules2["gestures"].stopFling();
          modules2["gestures"].stopDragPoll();
          modules2["gestures"].stopLockPin();
          modules2["idle"].clearHide();
          delete modules2["bridge"].state.root.dataset.edge;
          try {
            localStorage.removeItem(modules2["position"].state.POS_KEY);
          } catch (error) {
          }
          modules2["position"].initPosition();
          modules2["position"].syncScale();
          modules2["position"].syncDragRegion();
          if (modules2["gestures"].positionLocked()) {
            modules2["gestures"].assignLockAnchor(null);
            setTimeout(modules2["gestures"].captureLockAnchor, 350);
          }
          break;
        case "sleep":
          var sleepOn = message.sleeping === true;
          applySleep(sleepOn);
          modules2["bridge"].post({
            type: "pet.sleepApplied",
            sleeping: sleepOn
          });
          break;
        case "appState":
          modules2["bridge"].post({
            type: "pet.appstate",
            foreground: message.foreground === true,
            visuals: modules2["appearance"].glowVisuals()
          });
          break;
        default:
          break;
      }
    }
    function initializeState() {
    }
    function mount() {
    }
    self = {
      state,
      handleMessage,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet/boot.mjs
  function createModule7(modules2) {
    const state = {};
    let self;
    function initializeState() {
    }
    function mount() {
      if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.onMessage === "function") {
        modules2["bridge"].state.overlayApi.onMessage(modules2["messages"].handleMessage);
      }
      modules2["appearance"].applySettings({
        palette: modules2["appearance"].state.state.palette,
        motion: modules2["appearance"].state.state.motion,
        blink: modules2["appearance"].state.state.blink,
        behavior: modules2["appearance"].state.state.behavior,
        work: modules2["appearance"].state.state.work,
        performance: modules2["appearance"].state.state.performance
      });
      modules2["bridge"].addRootClassList("is-enter");
      modules2["appearance"].scheduleLook();
      modules2["position"].syncLayout();
      modules2["position"].syncFromSelf();
      modules2["position"].watchScreen();
      modules2["position"].assignScreenWatchTimer(setInterval(modules2["position"].watchScreen, 800));
      window.addEventListener("resize", modules2["position"].syncLayout);
      if (window.visualViewport)
        window.visualViewport.addEventListener("resize", modules2["position"].syncLayout);
      const poseObserver = new MutationObserver(() => {
        modules2["position"].syncDragRegion();
        modules2["position"].reportBubbleAnchor();
      });
      poseObserver.observe(modules2["bridge"].state.root, { attributes: true, attributeFilter: ["class", "data-edge", "data-body"] });
      const reportPose = (event) => {
        if (event.target !== modules2["bridge"].state.art || event.propertyName !== "transform") return;
        modules2["position"].syncDragRegion();
        modules2["position"].reportBubbleAnchor();
      };
      modules2["bridge"].state.root.addEventListener("transitionend", reportPose);
      window.addEventListener("beforeunload", function() {
        poseObserver.disconnect();
        modules2["bridge"].state.root.removeEventListener("transitionend", reportPose);
        modules2["bridge"].assignDisposed(true);
        if (modules2["appearance"].state.blinkTimer !== null)
          clearTimeout(modules2["appearance"].state.blinkTimer);
        if (modules2["appearance"].state.blinkOffTimer !== null)
          clearTimeout(modules2["appearance"].state.blinkOffTimer);
        if (modules2["appearance"].state.lookTimer !== null)
          clearTimeout(modules2["appearance"].state.lookTimer);
        if (modules2["idle"].state.hideTimer !== null)
          clearTimeout(modules2["idle"].state.hideTimer);
        if (modules2["idle"].state.lowPowerTimer !== null)
          clearTimeout(modules2["idle"].state.lowPowerTimer);
        if (modules2["appearance"].state.alertTimer !== null)
          clearTimeout(modules2["appearance"].state.alertTimer);
        if (modules2["position"].state.screenWatchTimer !== null)
          clearInterval(modules2["position"].state.screenWatchTimer);
        modules2["gestures"].stopFling();
      });
      modules2["bridge"].post({
        type: "pet.ready",
        v: modules2["bridge"].state.VERSION,
        fling: true
      });
      setTimeout(modules2["position"].initPosition, 300);
    }
    self = {
      state,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/pet.mjs
  var modules = {};
  modules["position"] = createModule(modules);
  modules["bridge"] = createModule2(modules);
  modules["appearance"] = createModule3(modules);
  modules["idle"] = createModule4(modules);
  modules["gestures"] = createModule5(modules);
  modules["messages"] = createModule6(modules);
  modules["boot"] = createModule7(modules);
  modules["bridge"].initializeState();
  modules["appearance"].initializeState();
  modules["idle"].initializeState();
  modules["gestures"].initializeState();
  modules["position"].initializeState();
  modules["messages"].initializeState();
  modules["boot"].initializeState();
  modules["boot"].mount();
  var pageModules = modules;
})();
