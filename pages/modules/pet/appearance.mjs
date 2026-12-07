export function createModule(modules) {
  const state = {};
  let self;
  function mixWhite(hex, ratio) {
    var value = parseInt(hex.slice(1), 16);
    var r = value >> 16 & 255;
    var g = value >> 8 & 255;
    var b = value & 255;
    var mix = function (channel) {
      return Math.round(channel * ratio + 255 * (1 - ratio));
    };
    return 'rgb(' + mix(r) + ', ' + mix(g) + ', ' + mix(b) + ')';
  }
  function applyPalette(id) {
    var preset = self.state.PALETTES[0];
    for (var i = 0; i < self.state.PALETTES.length; i += 1) {
      if (self.state.PALETTES[i].id === id)
        preset = self.state.PALETTES[i];
    }
    modules['bridge'].state.root.style.setProperty('--fairy-body', preset.body);
    modules['bridge'].state.root.style.setProperty('--fairy-deep', preset.deep);
    modules['bridge'].state.root.style.setProperty('--fairy-gray', preset.gray);
    modules['bridge'].state.root.style.setProperty('--fairy-sky', preset.sky);
    modules['bridge'].state.root.style.setProperty('--fairy-pupil', preset.pupil);
    modules['bridge'].state.root.style.setProperty('--fairy-rim-soft', self.mixWhite(preset.body, 0.74));
    modules['bridge'].state.root.style.setProperty('--fairy-rim-mid', self.mixWhite(preset.body, 0.46));
    modules['bridge'].state.root.style.setProperty('--fairy-rim-hot', self.mixWhite(preset.body, 0.18));
    modules['bridge'].state.root.style.setProperty('--fairy-aura-a', self.mixWhite(preset.body, 0.68));
    modules['bridge'].state.root.style.setProperty('--fairy-aura-b', self.mixWhite(preset.body, 0.82));
    modules['bridge'].state.root.style.setProperty('--fairy-halo', self.mixWhite(preset.body, 0.62));
    modules['bridge'].state.root.style.setProperty('--fairy-bub', self.mixWhite(preset.body, 0.4));
    self.state.state.palette = preset.id;
  }
  function applyBody(name) {
    var body = name === 'paimon' ? 'paimon' : 'fairy';
    modules['bridge'].state.root.dataset.body = body;
    self.state.state.body = body;
  }
  function setThinking(on) {
    var thinking = on === true;
    var wasThinking = modules['bridge'].state.root.classList.contains('is-thinking');
    modules['bridge'].state.root.classList.toggle('is-thinking', thinking);
    if (thinking) {
      modules['idle'].clearLowPower();
      modules['idle'].clearHide();
    } else if (wasThinking) {
      if (modules['bridge'].state.root.classList.contains('is-sleeping')) modules['idle'].scheduleLowPower();
      modules['idle'].syncIdlePose();
    }
  }
  function glowVisuals() {
    function opacityOf(selector) {
      var node = modules['bridge'].state.root.querySelector(selector);
      return node === null ? null : Number(getComputedStyle(node).opacity);
    }
    return {
      aura: opacityOf('.aura'),
      halo: opacityOf('.halo'),
      rim: opacityOf('.rim.fairy-rim-hot'),
      sky: opacityOf('.sky-glow')
    };
  }
  function toggleFlag(name, enabled) {
    modules['bridge'].state.root.classList.toggle(name, !enabled);
  }
  function paimonArtSrc() {
    if (modules['bridge'].state.root.classList.contains('is-sleeping'))
      return './paimon-sleep.svg?v=0.13.4';
    if (self.state.state.cape && self.state.state.cape.enabled === false)
      return './paimon-still.svg?v=0.13.4';
    return './paimon-anim.svg?v=0.13.4';
  }
  function applyPaimonArt() {
    var img = modules['bridge'].state.root.querySelector('.paimon-img');
    if (img === null)
      return;
    var src = self.paimonArtSrc();
    if (img.getAttribute('href') === src)
      return;
    img.setAttribute('href', src);
  }
  function applySettings(next) {
    if (next === null || typeof next !== 'object')
      return;
    self.state.state = next;
    var motion = next.motion || self.state.state.motion;
    var blink = next.blink || self.state.state.blink;
    var work = next.work || self.state.state.work;
    var performance = next.performance || self.state.state.performance;
    modules['bridge'].state.root.style.setProperty('--tilt', motion.tilt + 'deg');
    self.state.bobPx = motion.bobPx;
    modules['bridge'].state.root.style.setProperty('--bob-sec', motion.bobSec + 's');
    modules['bridge'].state.root.classList.toggle('no-bob', !(Number(motion.bobSec) > 0));
    modules['bridge'].state.root.classList.toggle('show-outline', !!(next.art && next.art.outline));
    self.applyBob();
    self.toggleFlag('no-grain', performance.grain);
    self.toggleFlag('no-glow', performance.glow);
    self.toggleFlag('no-glitch', performance.glitch);
    self.toggleFlag('no-scan', work.scan);
    self.toggleFlag('no-half-eye', work.halfEye);
    self.state.state.blink = blink;
    self.applyPalette(next.palette || self.state.state.palette);
    self.applyBody(next.body || self.state.state.body);
    self.applyPaimonArt();
    self.resetBlink();
    var artOpacity = Number(next.art ? next.art.opacity : 1);
    modules['bridge'].state.root.style.setProperty('--fairy-art-opacity', String(Number.isFinite(artOpacity) && artOpacity > 0 ? Math.min(1, Math.max(0.3, artOpacity)) : 1));
    modules['position'].syncDragRegion();
    if (modules['gestures'].positionLocked()) {
      if (modules['gestures'].state.lockAnchor === null) {
        modules['gestures'].captureLockAnchor();
        setTimeout(modules['gestures'].captureLockAnchor, 600);
      }
    } else {
      modules['gestures'].stopLockPin();
      modules['gestures'].assignLockAnchor(null);
      modules['gestures'].assignLockMoves(0);
    }
    if (next.behavior && next.behavior.edgeHide === false) {
      modules['idle'].clearHide();
    } else {
      modules['idle'].syncIdlePose();
    }
    modules['bridge'].post({
      type: 'pet.settings',
      v: modules['bridge'].state.VERSION,
      fling: self.state.state.behavior ? self.state.state.behavior.fling : null,
      lockPos: self.state.state.behavior ? self.state.state.behavior.lockPos === true : null
    });
  }
  function doBlink(durationMs) {
    if (modules['bridge'].state.disposed)
      return;
    modules['bridge'].addRootClassList('is-blinking');
    self.state.blinkOffTimer = setTimeout(function () {
      self.state.blinkOffTimer = null;
      modules['bridge'].state.root.classList.remove('is-blinking');
    }, durationMs);
  }
  function scheduleBlink() {
    if (modules['bridge'].state.disposed || self.state.state.body === 'paimon')
      return;
    var base = self.state.state.blink.sec * 1000;
    var jitter = (Math.random() * 2 - 1) * self.state.state.blink.jitterPct / 100;
    var delay = Math.max(900, base * (1 + jitter));
    self.state.blinkTimer = setTimeout(function () {
      self.state.blinkTimer = null;
      if (self.state.state.body === 'paimon')
        return;
      var hold = 160;
      self.doBlink(hold);
      if (Math.random() < self.state.state.blink.doubleChance) {
        setTimeout(function () {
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
    modules['bridge'].state.root.classList.remove('is-blinking');
    if (self.state.state.body === 'paimon')
      return;
    self.scheduleBlink();
  }
  function scheduleLook() {
    if (modules['bridge'].state.disposed)
      return;
    self.state.lookTimer = setTimeout(function () {
      self.state.lookTimer = null;
      var x = (Math.random() * 2 - 1) * 2.4;
      var y = (Math.random() * 2 - 1) * 1.6;
      modules['bridge'].state.root.style.setProperty('--look-x', x.toFixed(2) + 'px');
      modules['bridge'].state.root.style.setProperty('--look-y', y.toFixed(2) + 'px');
      self.scheduleLook();
    }, 2600 + Math.random() * 2600);
  }
  function applyBob() {
    var limit = (modules['position'].state.WIN_BASE.height - modules['position'].state.BASE.height) / 2 + 1;
    modules['bridge'].state.root.style.setProperty('--bob', Math.max(0, Math.min(self.state.bobPx, limit)) + 'px');
  }
  function initializeState() {
    state.bobPx = 6;
    state.PALETTES = [
      {
        id: 'gem',
        name: '宝石蓝',
        body: '#2b46c8',
        deep: '#24397e',
        gray: '#8eb4d7',
        sky: '#3481cd',
        pupil: '#16265e'
      },
      {
        id: 'sakura',
        name: '樱粉',
        body: '#cf6b93',
        deep: '#7c3653',
        gray: '#f2d2dd',
        sky: '#e081a6',
        pupil: '#3a1622'
      },
      {
        id: 'celadon',
        name: '青瓷',
        body: '#6fa495',
        deep: '#3a5f57',
        gray: '#e2ece7',
        sky: '#7fb3a4',
        pupil: '#22332e'
      },
      {
        id: 'amber',
        name: '琥珀金',
        body: '#d99b22',
        deep: '#7a5416',
        gray: '#eddcb0',
        sky: '#e6ac3c',
        pupil: '#3b2a0a'
      },
      {
        id: 'mono',
        name: '灰白',
        body: '#8a93a3',
        deep: '#4d5563',
        gray: '#d5dae3',
        sky: '#9aa4b5',
        pupil: '#2a3038'
      },
      {
        id: 'crimson',
        name: '绯红',
        body: '#c22f3b',
        deep: '#5e151c',
        gray: '#f0c5ca',
        sky: '#d94a56',
        pupil: '#3a0c11'
      }
    ];
    state.state = {
      palette: 'gem',
      body: 'fairy',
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
        lines: ['\u2026\u2026']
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
  function assignAlertTimer(value) { state.alertTimer = value; return value; }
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
