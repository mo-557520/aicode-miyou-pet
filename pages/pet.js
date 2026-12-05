(function () {
  'use strict';

  // 内容基准 156×140；窗口基准 204×196（四周留白给倾斜与发光扩散，避免外框被窗口切掉）
  var BASE = { width: 156, height: 140 };
  var WIN_BASE = { width: 204, height: 196 };
  var VERSION = '0.13.2';

  var wrap = document.getElementById('wrap');
  var root = document.getElementById('fairy');
  var art = root.querySelector('.art');
  var overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;

  var hostSize = null;
  var hostFromResize = null;
  var hostSelf = null;
  var settingsSize = null;
  var bobPx = 6;
  var lastMetrics = '';

  var PALETTES = [
    { id: 'gem', name: '宝石蓝', body: '#2b46c8', deep: '#24397e', gray: '#8eb4d7', sky: '#3481cd', pupil: '#16265e' },
    { id: 'sakura', name: '樱粉', body: '#cf6b93', deep: '#7c3653', gray: '#f2d2dd', sky: '#e081a6', pupil: '#3a1622' },
    { id: 'celadon', name: '青瓷', body: '#6fa495', deep: '#3a5f57', gray: '#e2ece7', sky: '#7fb3a4', pupil: '#22332e' },
    { id: 'amber', name: '琥珀金', body: '#d99b22', deep: '#7a5416', gray: '#eddcb0', sky: '#e6ac3c', pupil: '#3b2a0a' },
    { id: 'mono', name: '灰白', body: '#8a93a3', deep: '#4d5563', gray: '#d5dae3', sky: '#9aa4b5', pupil: '#2a3038' },
    { id: 'crimson', name: '绯红', body: '#c22f3b', deep: '#5e151c', gray: '#f0c5ca', sky: '#d94a56', pupil: '#3a0c11' }
  ];

  var state = {
    palette: 'gem',
    body: 'fairy',
    motion: { bobPx: 6, bobSec: 3.6, tilt: 0 },
    blink: { sec: 5.2, jitterPct: 40, doubleChance: 0.22 },
    behavior: { clickSpeak: true, edgeHide: true, fling: true, lockPos: false, edgeSnap: true, lines: ['……'] },
    work: { halfEye: true, scan: true, holdMs: 2600 },
    performance: { grain: true, glow: true, glitch: true },
    art: { outline: false },
    cape: { enabled: true }
  };

  var blinkTimer = null;
  var blinkOffTimer = null;
  var lookTimer = null;
  var hideTimer = null;
  var lowPowerTimer = null;
  var alertTimer = null;
  var screenWatchTimer = null;
  var lastScreenKey = null;
  var flingTimer = null;
  var dragPoll = null;
  var posSamples = [];
  var dragPath = 0;
  var lockAnchor = null;
  var lockPinTimer = null;
  var lockPinBusy = false;
  var lockMoves = 0;
  var HIDE_DELAY = 15000;
  var LOW_POWER_DELAY = 30000;
  var clickCount = 0;

  function atSideEdge() {
    return root.dataset.edge === 'left' || root.dataset.edge === 'right';
  }

  function clearLowPower() {
    if (lowPowerTimer !== null) {
      clearTimeout(lowPowerTimer);
      lowPowerTimer = null;
    }
    root.classList.remove('is-low-power');
  }

  // 入睡后长时间不动才降功耗：关噪点、外发光和待机花屏，避免睡眠时还在持续绘制
  function scheduleLowPower() {
    clearLowPower();
    lowPowerTimer = setTimeout(function () {
      lowPowerTimer = null;
      if (!root.classList.contains('is-sleeping') || root.classList.contains('is-thinking')) return;
      root.classList.add('is-low-power');
    }, LOW_POWER_DELAY);
  }

  function clearHide() {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    root.classList.remove('is-hiding');
  }

  function scheduleHide() {
    clearHide();
    if (state.behavior && state.behavior.edgeHide === false) return;
    hideTimer = setTimeout(function () {
      hideTimer = null;
      if (atSideEdge() && !root.classList.contains('is-thinking') && !root.classList.contains('is-alert')) {
        root.classList.add('is-hiding');
      }
    }, HIDE_DELAY);
  }

  // 空闲时的贴边姿势：工作中不半掩；睡眠时已贴边就直接半掩，不等贴边延时
  function syncIdlePose() {
    if (state.behavior && state.behavior.edgeHide === false) {
      clearHide();
      return;
    }
    if (root.classList.contains('is-thinking') || root.classList.contains('is-alert')) {
      clearHide();
      return;
    }
    if (root.classList.contains('is-sleeping')) {
      if (hideTimer !== null) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (atSideEdge()) root.classList.add('is-hiding');
      else clearHide();
      return;
    }
    if (atSideEdge()) scheduleHide();
    else clearHide();
  }
  var disposed = false;

  function post(payload) {
    if (overlayApi === null) return;
    try {
      overlayApi.postMessage(payload);
    } catch (error) {}
  }

  function mixWhite(hex, ratio) {
    var value = parseInt(hex.slice(1), 16);
    var r = (value >> 16) & 255;
    var g = (value >> 8) & 255;
    var b = value & 255;
    var mix = function (channel) {
      return Math.round(channel * ratio + 255 * (1 - ratio));
    };
    return 'rgb(' + mix(r) + ', ' + mix(g) + ', ' + mix(b) + ')';
  }

  function applyPalette(id) {
    var preset = PALETTES[0];
    for (var i = 0; i < PALETTES.length; i += 1) {
      if (PALETTES[i].id === id) preset = PALETTES[i];
    }
    root.style.setProperty('--fairy-body', preset.body);
    root.style.setProperty('--fairy-deep', preset.deep);
    root.style.setProperty('--fairy-gray', preset.gray);
    root.style.setProperty('--fairy-sky', preset.sky);
    root.style.setProperty('--fairy-pupil', preset.pupil);
    root.style.setProperty('--fairy-rim-soft', mixWhite(preset.body, 0.74));
    root.style.setProperty('--fairy-rim-mid', mixWhite(preset.body, 0.46));
    root.style.setProperty('--fairy-rim-hot', mixWhite(preset.body, 0.18));
    root.style.setProperty('--fairy-aura-a', mixWhite(preset.body, 0.68));
    root.style.setProperty('--fairy-aura-b', mixWhite(preset.body, 0.82));
    root.style.setProperty('--fairy-halo', mixWhite(preset.body, 0.62));
    root.style.setProperty('--fairy-bub', mixWhite(preset.body, 0.4));
    state.palette = preset.id;
  }

  function applyBody(name) {
    var body = name === 'paimon' ? 'paimon' : 'fairy';
    root.dataset.body = body;
    state.body = body;
  }

  function setThinking(on) {
    var thinking = on === true;
    var wasThinking = root.classList.contains('is-thinking');
    root.classList.toggle('is-thinking', thinking);
    if (thinking) {
      clearLowPower();
      clearHide();
    } else if (wasThinking) syncIdlePose();
  }

  function glowVisuals() {
    function opacityOf(selector) {
      var node = root.querySelector(selector);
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
    root.classList.toggle(name, !enabled);
  }

  // 派蒙动画资源：休眠用闭眼帧，关闭披风摆动用静止帧
  function paimonArtSrc() {
    if (root.classList.contains('is-sleeping')) return './paimon-sleep.svg?v=0.13.2';
    if (state.cape && state.cape.enabled === false) return './paimon-still.svg?v=0.13.2';
    return './paimon-anim.svg?v=0.13.2';
  }

  function applyPaimonArt() {
    var img = root.querySelector('.paimon-img');
    if (img === null) return;
    var src = paimonArtSrc();
    if (img.getAttribute('href') === src) return;
    img.setAttribute('href', src);
  }

  function applySettings(next) {
    if (next === null || typeof next !== 'object') return;
    state = next;
    var motion = next.motion || state.motion;
    var blink = next.blink || state.blink;
    var work = next.work || state.work;
    var performance = next.performance || state.performance;

    root.style.setProperty('--tilt', motion.tilt + 'deg');
    bobPx = motion.bobPx;
    root.style.setProperty('--bob-sec', motion.bobSec + 's');
    // 周期为 0 表示不浮动
    root.classList.toggle('no-bob', !(Number(motion.bobSec) > 0));
    root.classList.toggle('show-outline', !!(next.art && next.art.outline));
    applyBob();

    toggleFlag('no-grain', performance.grain);
    toggleFlag('no-glow', performance.glow);
    toggleFlag('no-glitch', performance.glitch);
    toggleFlag('no-scan', work.scan);
    toggleFlag('no-half-eye', work.halfEye);

    state.blink = blink;
    applyPalette(next.palette || state.palette);
    applyBody(next.body || state.body);
    applyPaimonArt();
    resetBlink();

    var artOpacity = Number(next.art ? next.art.opacity : 1);
    root.style.setProperty(
      '--fairy-art-opacity',
      String(Number.isFinite(artOpacity) && artOpacity > 0 ? Math.min(1, Math.max(0.3, artOpacity)) : 1)
    );
    syncDragRegion();

    if (positionLocked()) {
      if (lockAnchor === null) {
        captureLockAnchor();
        // 启动时窗口可能还没完成定位，稍后再采一次
        setTimeout(captureLockAnchor, 600);
      }
    } else {
      stopLockPin();
      lockAnchor = null;
      lockMoves = 0;
    }

    if (next.behavior && next.behavior.edgeHide === false) {
      clearHide();
    } else {
      syncIdlePose();
    }
    post({ type: 'pet.settings', v: VERSION, fling: state.behavior ? state.behavior.fling : null, lockPos: state.behavior ? state.behavior.lockPos === true : null });
  }

  function doBlink(durationMs) {
    if (disposed) return;
    root.classList.add('is-blinking');
    blinkOffTimer = setTimeout(function () {
      blinkOffTimer = null;
      root.classList.remove('is-blinking');
    }, durationMs);
  }

  function scheduleBlink() {
    if (disposed || state.body === 'paimon') return;
    var base = state.blink.sec * 1000;
    var jitter = ((Math.random() * 2 - 1) * state.blink.jitterPct) / 100;
    var delay = Math.max(900, base * (1 + jitter));
    blinkTimer = setTimeout(function () {
      blinkTimer = null;
      if (state.body === 'paimon') return;
      var hold = 160;
      doBlink(hold);
      if (Math.random() < state.blink.doubleChance) {
        setTimeout(function () {
          doBlink(hold);
        }, hold + 140);
      }
      scheduleBlink();
    }, delay);
  }

  function resetBlink() {
    if (blinkTimer !== null) clearTimeout(blinkTimer);
    if (blinkOffTimer !== null) clearTimeout(blinkOffTimer);
    blinkTimer = null;
    blinkOffTimer = null;
    root.classList.remove('is-blinking');
    if (state.body === 'paimon') return;
    scheduleBlink();
  }

  // 手机没有指针可跟随，改成偶尔自己张望一下
  function scheduleLook() {
    if (disposed) return;
    lookTimer = setTimeout(function () {
      lookTimer = null;
      var x = (Math.random() * 2 - 1) * 2.4;
      var y = (Math.random() * 2 - 1) * 1.6;
      root.style.setProperty('--look-x', x.toFixed(2) + 'px');
      root.style.setProperty('--look-y', y.toFixed(2) + 'px');
      scheduleLook();
    }, 2600 + Math.random() * 2600);
  }

  function applyBob() {
    // 浮动不能把发光顶出窗口：可用幅度 = 上下留白 + 光晕外扩的 3 内容像素 - 2 的余量
    var limit = (WIN_BASE.height - BASE.height) / 2 + 1;
    root.style.setProperty('--bob', Math.max(0, Math.min(bobPx, limit)) + 'px');
  }

  function screenSize() {
    var width = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
    var height = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
    return width > 0 && height > 0 ? { width: width, height: height } : null;
  }

  function edgeWithin(x, y, width, height, screenW, screenH, tolerance) {
    if (x <= tolerance) return 'left';
    if (x + width >= screenW - tolerance) return 'right';
    if (y <= tolerance) return 'top';
    if (y + height >= screenH - tolerance) return 'bottom';
    return null;
  }

  function stopFling() {
    if (flingTimer !== null) {
      clearInterval(flingTimer);
      flingTimer = null;
    }
  }

  function reportAt(x, y, edge, quiet) {
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0)) return;
    savePos({ x: Math.round(x), y: Math.round(y) });
    post({
      type: 'pet.pos',
      pos: { x: Math.round(x), y: Math.round(y), width: width, height: height },
      edge: edge || null,
      restored: quiet === true
    });
  }

  function applyEdge(edge) {
    if (edge === 'left' || edge === 'right' || edge === 'top' || edge === 'bottom') {
      root.dataset.edge = edge;
    } else {
      delete root.dataset.edge;
    }
    syncScale();
    syncDragRegion();
    if (edge === 'left' || edge === 'right') syncIdlePose();
    else clearHide();
  }

  // 松手后落到最近边缘（13dp 内），相当于宿主原来的吸附；惯性停下不吸附，只有真正抵边才算贴边
  function settleDrag(pos, fromFling) {
    var dims = screenSize();
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (dims === null || !(width > 0 && height > 0)) {
      reportAt(pos.x, pos.y, null);
      if (fromFling) {
        post({
          type: 'pet.fling',
          pos: { x: Math.round(pos.x), y: Math.round(pos.y), width: width, height: height },
          edge: null
        });
      }
      return;
    }
    var x = Math.min(Math.max(0, pos.x), Math.max(0, dims.width - width));
    var y = Math.min(Math.max(0, pos.y), Math.max(0, dims.height - height));
    var edge = edgeWithin(
      x,
      y,
      width,
      height,
      dims.width,
      dims.height,
      fromFling ? 1 : state.behavior && state.behavior.edgeSnap === false ? 0 : 13
    );
    if (edge === 'left') x = 0;
    else if (edge === 'right') x = dims.width - width;
    else if (edge === 'top') y = 0;
    else if (edge === 'bottom') y = dims.height - height;
    moveTo(x, y);
    applyEdge(edge);
    reportAt(x, y, edge, fromFling);
    if (fromFling) {
      // 位置必须随甩动消息一起到：pet.pos 与 pet.fling 是两次独立消息，
      // 主进程可能先处理台词，气泡就会按甩动前的锚点定位
      post({
        type: 'pet.fling',
        pos: { x: Math.round(x), y: Math.round(y), width: width, height: height },
        edge: edge || null
      });
    }
  }

  // 松手惯性：按速度继续移动窗口，撞到屏幕边反弹，摩擦停下后再吸附
  function startFling(pos, vx, vy) {
    var dims = screenSize();
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (dims === null || !(width > 0 && height > 0)) {
      settleDrag(pos, true);
      return;
    }
    var x = Math.min(Math.max(0, pos.x), Math.max(0, dims.width - width));
    var y = Math.min(Math.max(0, pos.y), Math.max(0, dims.height - height));
    var speed = Math.sqrt(vx * vx + vy * vy);
    var MAX_SPEED = 2.2;
    if (speed > MAX_SPEED) {
      vx = (vx / speed) * MAX_SPEED;
      vy = (vy / speed) * MAX_SPEED;
    }
    var RESTITUTION = 0.5;
    var FRICTION = 0.0045;
    var STOP_SPEED = 0.05;
    var startX = x;
    var startY = y;
    // moveBy 是相对量，基准必须是当前真实位置，不能从 0 开始（否则首帧会把窗口瞬移到目标坐标）
    var sentX = Math.round(x);
    var sentY = Math.round(y);
    var frames = 0;
    var moves = 0;
    var last = Date.now();
    stopFling();
    flingTimer = setInterval(function () {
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
        if (overlayApi !== null && typeof overlayApi.moveBy === 'function') {
          try {
            overlayApi.moveBy(sendX, sendY);
          } catch (error) {}
        } else {
          moveTo(targetX, targetY);
        }
      }
      if (Math.sqrt(vx * vx + vy * vy) <= STOP_SPEED) {
        stopFling();
        selfPos().then(function (sp) {
          post({
            type: 'pet.diag',
            diag: {
              phase: 'fling',
              frames: frames,
              moves: moves,
              start: { x: Math.round(startX), y: Math.round(startY) },
              track: { x: Math.round(x), y: Math.round(y) },
              self: sp,
              speed: Math.round(speed * 100) / 100
            }
          });
          settleDrag(sp || { x: x, y: y }, true);
        });
      }
    }, 16);
  }

  function dragPoint(message) {
    var x = Number(message.x);
    var y = Number(message.y);
    if (Number.isFinite(x) && Number.isFinite(y)) return { x: x, y: y };
    return readSavedPos();
  }

  // 宿主不一定在 dragStart/dragEnd 里给坐标，改用 self() 采样自身窗口位置
  function selfPos() {
    if (overlayApi === null || typeof overlayApi.self !== 'function') return Promise.resolve(null);
    return Promise.resolve()
      .then(function () {
        return overlayApi.self();
      })
      .then(function (info) {
        var x = Number(info && info.x);
        var y = Number(info && info.y);
        return Number.isFinite(x) && Number.isFinite(y) ? { x: x, y: y } : null;
      })
      .catch(function () {
        return null;
      });
  }

  function positionLocked() {
    return !!(state.behavior && state.behavior.lockPos === true);
  }

  function captureLockAnchor() {
    if (!positionLocked()) return;
    selfPos().then(function (sp) {
      if (sp !== null && positionLocked()) lockAnchor = sp;
    });
  }

  function pinToAnchor() {
    if (!positionLocked() || lockAnchor === null || lockPinBusy) return;
    if (overlayApi === null || typeof overlayApi.moveBy !== 'function') return;
    lockPinBusy = true;
    selfPos().then(function (sp) {
      lockPinBusy = false;
      if (!positionLocked() || lockAnchor === null || sp === null) return;
      var dx = lockAnchor.x - sp.x;
      var dy = lockAnchor.y - sp.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      lockMoves += 1;
      try {
        var moving = overlayApi.moveBy(dx, dy);
        if (moving && typeof moving.catch === 'function') moving.catch(function () {});
      } catch (error) {}
    });
  }

  function startLockPin() {
    if (lockPinTimer !== null) return;
    lockPinTimer = setInterval(pinToAnchor, 40);
  }

  function stopLockPin() {
    if (lockPinTimer !== null) {
      clearInterval(lockPinTimer);
      lockPinTimer = null;
    }
  }

  function pushSample(point) {
    if (point === null) return;
    var last = posSamples.length > 0 ? posSamples[posSamples.length - 1] : null;
    if (last !== null) dragPath += Math.sqrt(Math.pow(point.x - last.x, 2) + Math.pow(point.y - last.y, 2));
    posSamples.push({ x: point.x, y: point.y, at: performance.now() });
    if (posSamples.length > 12) posSamples.shift();
  }

  function stopDragPoll() {
    if (dragPoll !== null) {
      clearInterval(dragPoll);
      dragPoll = null;
    }
  }

  function startDragPoll() {
    stopDragPoll();
    dragPoll = setInterval(function () {
      selfPos().then(pushSample);
    }, 50);
  }

  function releaseVelocity(end, samples) {
    // 优先用“最后一段有位移的采样”算瞬时速度；单纯静止帧不能把速度归零
    var tail = samples.length > 0 ? samples[samples.length - 1] : null;
    if (tail !== null) {
      var dtTail = performance.now() - tail.at;
      var dTail = Math.sqrt(Math.pow(end.x - tail.x, 2) + Math.pow(end.y - tail.y, 2));
      if (dtTail >= 20 && dTail > 1) {
        return { vx: (end.x - tail.x) / dtTail, vy: (end.y - tail.y) / dtTail };
      }
    }
    for (var i = samples.length - 1; i > 0; i -= 1) {
      var a = samples[i - 1];
      var b = samples[i];
      var dt = b.at - a.at;
      if (dt >= 30 && Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2)) > 1) {
        return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
      }
    }
    return null;
  }

  function finishDrag(end, samples, path) {
    if (end === null) return;
    var start = samples.length > 0 ? samples[0] : null;
    var dx = start === null ? 0 : end.x - start.x;
    var dy = start === null ? 0 : end.y - start.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var elapsed = start === null ? 0 : Math.max(performance.now() - start.at, 1);
    var velocity = releaseVelocity(end, samples);
    var vx = velocity !== null ? velocity.vx : elapsed > 0 ? dx / elapsed : 0;
    var vy = velocity !== null ? velocity.vy : elapsed > 0 ? dy / elapsed : 0;
    var speed = Math.sqrt(vx * vx + vy * vy);
    var flung = (path > 40 && speed > 0.7) || (dist > 48 && speed > 0.55);
    post({
      type: 'pet.diag',
      diag: {
        phase: 'finish',
        dist: Math.round(dist),
        path: Math.round(path),
        speed: Math.round(speed * 100) / 100,
        flung: flung && elapsed < 2000,
        flingCfg: state.behavior ? state.behavior.fling : null
      }
    });
    if (flung && elapsed < 2000 && state.behavior.fling !== false) {
      startFling(end, vx, vy);
      return;
    }
    settleDrag(end, false);
  }

  function endDrag(message) {
    if (positionLocked()) {
      stopDragPoll();
      stopLockPin();
      lockPinBusy = false;
      posSamples = [];
      dragPath = 0;
      pinToAnchor();
      setTimeout(pinToAnchor, 150);
      setTimeout(pinToAnchor, 400);
      post({ type: 'pet.diag', diag: { phase: 'lockEnd', moves: lockMoves, anchor: lockAnchor } });
      lockMoves = 0;
      return;
    }
    stopDragPoll();
    var samples = posSamples;
    var path = dragPath;
    posSamples = [];
    dragPath = 0;
    var hasMsg = Number.isFinite(Number(message && message.x)) && Number.isFinite(Number(message && message.y));
    var msgPoint = hasMsg ? dragPoint(message) : null;
    selfPos().then(function (self) {
      var end = self || msgPoint;
      post({
        type: 'pet.diag',
        diag: {
          phase: 'dragEnd',
          self: self,
          hasMsg: hasMsg,
          msgX: hasMsg ? Number(message.x) : null,
          samples: samples.length,
          screen: screenSize(),
          end: end
        }
      });
      if (end === null) return;
      finishDrag(end, samples, path);
    });
  }

  function syncScale() {
    if (wrap === null) return;
    var el = document.documentElement;
    var box = {
      width: el.clientWidth || window.innerWidth || 0,
      height: el.clientHeight || window.innerHeight || 0
    };
    if (!(box.width > 0 && box.height > 0)) return;
    var scale = Math.min(box.width / WIN_BASE.width, box.height / WIN_BASE.height);
    var contentW = BASE.width * scale;
    var contentH = BASE.height * scale;
    var offsetX = (box.width - contentW) / 2;
    var offsetY = (box.height - contentH) / 2;
    // 贴边时让内容真正抵住屏幕边；窗口多出的留白在朝屏幕内侧，给倾斜与发光扩散用
    var edge = root.dataset.edge;
    if (edge === 'left') offsetX = 0;
    else if (edge === 'right') offsetX = box.width - contentW;
    if (edge === 'top') offsetY = 0;
    else if (edge === 'bottom') offsetY = box.height - contentH;
    wrap.style.transform =
      'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + scale + ')';
    // 光晕是 rx=32（内容像素）的圆角矩形，裁切用同一半径，缩放后同步折算
    document.documentElement.style.setProperty('--glow-radius', 32 * scale + 'px');
    applyBob();
    reportMetrics(box, scale);
  }

  function reportMetrics(box, scale) {
    var view = {
      width: Math.round(document.documentElement.clientWidth || 0),
      height: Math.round(document.documentElement.clientHeight || 0)
    };
    var visual = window.visualViewport
      ? {
          width: Math.round(window.visualViewport.width || 0),
          height: Math.round(window.visualViewport.height || 0)
        }
      : null;
    var key = view.width + 'x' + view.height + '/' + box.width + 'x' + box.height + '@' + scale;
    if (key === lastMetrics) return;
    lastMetrics = key;
    post({
      type: 'pet.metrics',
      metrics: {
        surface: 'pet',
        viewport: view,
        visual: visual,
        box: { width: Math.round(box.width), height: Math.round(box.height) },
        host: hostSize,
        hostResize: hostFromResize,
        hostSelf: hostSelf,
        settingsSize: settingsSize,
        scale: Math.round(scale * 1000) / 1000
      }
    });
  }

  function syncFromSelf() {
    if (overlayApi === null || typeof overlayApi.self !== 'function') return;
    Promise.resolve()
      .then(function () {
        return overlayApi.self();
      })
      .then(function (info) {
        if (info === null || info === undefined) return;
        setHostSize({ width: info.width, height: info.height }, 'self');
      })
      .catch(function () {});
  }

  function setHostSize(size, source) {
    if (size === null || typeof size !== 'object') return;
    var width = Number(size.width);
    var height = Number(size.height);
    if (!(width > 0 && height > 0)) return;
    hostSize = { width: width, height: height };
    if (source === 'resize') hostFromResize = hostSize;
    else if (source === 'self') hostSelf = hostSize;
    else settingsSize = hostSize;
    syncScale();
  }

  function syncLayout() {
    syncScale();
    syncDragRegion();
  }

  function syncDragRegion() {
    if (overlayApi === null || typeof overlayApi.setDragRegion !== 'function') return;
    // 锁定位置不能缩小拖拽区域，否则宿主会连点击/长按一起收掉；锁定靠拖动时钉回原位实现
    var box = art.getBoundingClientRect();
    var maxW = document.documentElement.clientWidth || 0;
    var maxH = document.documentElement.clientHeight || 0;
    if (!(maxW > 0 && maxH > 0)) return;
    // 贴边镜像/倾斜时 art 的包围盒可能越出窗口，宿主会拒绝越界的拖拽区域
    var left = Math.max(0, Math.min(box.left, maxW - 1));
    var top = Math.max(0, Math.min(box.top, maxH - 1));
    var right = Math.min(maxW, Math.max(left + 1, box.right));
    var bottom = Math.min(maxH, Math.max(top + 1, box.bottom));
    try {
      overlayApi.setDragRegion({ left: left, top: top, width: right - left, height: bottom - top });
    } catch (error) {}
  }


  function onTap(pos) {
    post({ type: 'pet.tap', pos: pos || null, edge: pos ? pos.edge : null });
  }

  // 点击/长按时读一次窗口实时位置：宿主给的 click 坐标不一定是窗口位置，
  // 移动或贴边后直接用 self() 才能让气泡跟到新位置
  function reportSelfThen(done) {
    selfPos().then(function (sp) {
      var width = document.documentElement.clientWidth || 0;
      var height = document.documentElement.clientHeight || 0;
      if (sp === null || !(width > 0 && height > 0)) {
        done(null);
        return;
      }
      var edge = detectEdge(sp.x, sp.y, width, height);
      // 点击/长按时只是校对位置，不能当成一次新的贴边：否则会和点击台词叠成两句
      reportAt(sp.x, sp.y, edge, true);
      done({
        x: Math.round(sp.x),
        y: Math.round(sp.y),
        width: width,
        height: height,
        edge: edge
      });
    });
  }

  var POS_KEY = 'fairy.pos';

  function readSavedPos() {
    try {
      var raw = localStorage.getItem(POS_KEY);
      if (!raw) return null;
      var pos = JSON.parse(raw);
      if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y))) return pos;
    } catch (error) {}
    return null;
  }

  function savePos(pos) {
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch (error) {}
  }

  function moveTo(x, y) {
    if (overlayApi === null || typeof overlayApi.resize !== 'function') return;
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0)) return;
    try {
      overlayApi.resize(width, height, { x: Math.round(x), y: Math.round(y) });
    } catch (error) {}
  }

  // 页面首次加载时确定本体位置：优先用上次记住的，否则落在右下角上方
  function initPosition() {
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0)) return;
    var saved = readSavedPos();
    if (saved !== null) {
      moveTo(saved.x, saved.y);
      var savedEdge = detectEdge(saved.x, saved.y, width, height);
      if (savedEdge !== null) {
        root.dataset.edge = savedEdge;
        syncScale();
        syncDragRegion();
      }
      post({
        type: 'pet.pos',
        pos: { x: Math.round(saved.x), y: Math.round(saved.y), width: width, height: height },
        edge: savedEdge,
        restored: true
      });
      return;
    }
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    var screenH = window.screen && window.screen.height ? window.screen.height : 0;
    if (!(screenW > 0 && screenH > 0)) return;
    var x = Math.max(0, screenW - width - 16);
    var y = Math.max(0, screenH - height - 120);
    moveTo(x, y);
    var initEdge = detectEdge(x, y, width, height);
    if (initEdge !== null) {
      root.dataset.edge = initEdge;
      syncScale();
      syncDragRegion();
    }
    post({
      type: 'pet.pos',
      pos: { x: Math.round(x), y: Math.round(y), width: width, height: height },
      edge: initEdge,
      restored: true
    });
    savePos({ x: Math.round(x), y: Math.round(y) });
  }

  // 宿主 snap 事件优先；没有时用坐标推断贴着哪条边
  function currentOrientation() {
    var orient = window.screen && window.screen.orientation;
    if (orient && typeof orient.angle === 'number') {
      return { angle: orient.angle, landscape: orient.angle === 90 || orient.angle === 270 };
    }
    return null;
  }

  // 屏幕旋转后宿主的窗口坐标不会跟着换边，贴边的本体就跑到屏幕中间；
  // 这里按当前屏幕尺寸把它重新贴回原来那条边
  function repositionOnEdge(screenW, screenH) {
    var edge = root.dataset.edge;
    if (edge !== 'left' && edge !== 'right' && edge !== 'top' && edge !== 'bottom') return;
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (!(width > 0 && height > 0)) return;
    var saved = readSavedPos() || { x: 0, y: 0 };
    var x = Number(saved.x) || 0;
    var y = Number(saved.y) || 0;
    if (edge === 'left') x = 0;
    else if (edge === 'right') x = Math.max(0, screenW - width);
    else if (edge === 'top') y = 0;
    else if (edge === 'bottom') y = Math.max(0, screenH - height);
    x = Math.min(Math.max(0, x), Math.max(0, screenW - width));
    y = Math.min(Math.max(0, y), Math.max(0, screenH - height));
    moveTo(x, y);
    savePos({ x: Math.round(x), y: Math.round(y) });
    post({
      type: 'pet.pos',
      pos: { x: Math.round(x), y: Math.round(y), width: width, height: height },
      edge: edge
    });
  }

  function watchScreen() {
    var screenW = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
    var screenH = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
    if (!(screenW > 0 && screenH > 0)) return;
    var orient = currentOrientation();
    // 某些 WebView 在旋转后 screen 尺寸更新滞后，用屏幕方向角纠正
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
    if (lastScreenKey !== null && key !== lastScreenKey) repositionOnEdge(screenW, screenH);
    lastScreenKey = key;
  }

  function detectEdge(x, y, width, height) {
    var fromHost = root.dataset.edge;
    if (fromHost === 'left' || fromHost === 'right' || fromHost === 'top' || fromHost === 'bottom') {
      return fromHost;
    }
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    var screenH = window.screen && window.screen.height ? window.screen.height : 0;
    var tolerance = 4;
    // 视口比屏幕还大说明尺寸不可比（异常环境），跳过该轴判断
    if (screenW > 0 && width <= screenW) {
      if (x <= tolerance) return 'left';
      if (x + width >= screenW - tolerance) return 'right';
    }
    if (screenH > 0 && height <= screenH) {
      if (y <= tolerance) return 'top';
      if (y + height >= screenH - tolerance) return 'bottom';
    }
    return null;
  }

  function reportPosition(message) {
    var x = Number(message.x);
    var y = Number(message.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    // 宿主给的坐标有时是屏幕像素而非 dp：超过屏幕 CSS 宽（≈dp）就按像素换算
    var dpr = window.devicePixelRatio || 1;
    var screenW = window.screen && window.screen.width ? window.screen.width : 0;
    if (screenW > 0 && x > screenW * 1.2) {
      x = x / dpr;
      y = y / dpr;
    }
    // 宽高缺省用当前窗口尺寸（CSS px 与 dp 一致）
    var width = Number(message.width) > 0 ? Number(message.width) : document.documentElement.clientWidth || 0;
    var height = Number(message.height) > 0 ? Number(message.height) : document.documentElement.clientHeight || 0;
    post({
      type: 'pet.pos',
      pos: {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height)
      },
      edge: detectEdge(x, y, width, height)
    });
    savePos({ x: Math.round(x), y: Math.round(y) });
  }

  function handleMessage(message) {
    if (message === null || typeof message !== 'object') return;
    switch (message.type) {
      case 'state':
        setThinking(message.busy === true);
        break;
      case 'settings':
        setHostSize(message.size, 'settings');
        applySettings(message.settings);
        break;
      case 'palette':
        applyPalette(message.name);
        var bodyNode = root.querySelector('.fairy-body');
        post({
          type: 'pet.paletteApplied',
          name: message.name,
          fill: bodyNode ? getComputedStyle(bodyNode).fill : ''
        });
        break;
      case 'click':
        clickCount += 1;
        post({
          type: 'pet.diag',
          diag: {
            phase: 'click',
            n: clickCount,
            x: message.x,
            y: message.y,
            keys: Object.keys(message).join('|')
          }
        });
        clearLowPower();
        clearHide();
        reportSelfThen(onTap);
        break;
      case 'longPress':
        reportSelfThen(function (pos) {
          post({ type: 'pet.tool', pos: pos || null, edge: pos ? pos.edge : null });
        });
        break;
      case 'snap':
        if (positionLocked()) {
          pinToAnchor();
          break;
        }
        root.dataset.edge = message.edge;
        syncScale();
        syncDragRegion();
        reportPosition(message);
        syncIdlePose();
        break;
      case 'dragStart':
        if (positionLocked()) {
          stopFling();
          stopDragPoll();
          posSamples = [];
          dragPath = 0;
          lockMoves = 0;
          if (lockAnchor === null) captureLockAnchor();
          startLockPin();
          post({ type: 'pet.wake' });
          break;
        }
        stopFling();
        stopDragPoll();
        posSamples = [];
        dragPath = 0;
        delete root.dataset.edge;
        syncScale();
        syncDragRegion();
        clearLowPower();
        clearHide();
        pushSample(dragPoint(message));
        if (posSamples.length === 0) selfPos().then(pushSample);
        startDragPoll();
        var startHasMsg = Number.isFinite(Number(message && message.x)) && Number.isFinite(Number(message && message.y));
        selfPos().then(function (sp) {
          post({
            type: 'pet.diag',
            diag: {
              phase: 'dragStart',
              self: sp,
              hasMsg: startHasMsg,
              msgX: startHasMsg ? Number(message.x) : null,
              saved: readSavedPos(),
              screen: screenSize()
            }
          });
        });
        post({ type: 'pet.wake' });
        post({ type: 'pet.edge', edge: null });
        break;
      case 'dragEnd':
        endDrag(message);
        break;
      case 'resize':
        setHostSize({ width: message.width, height: message.height }, 'resize');
        syncLayout();
        syncFromSelf();
        break;
      case 'alert':
        if (message.active === false) {
          if (alertTimer !== null) clearTimeout(alertTimer);
          alertTimer = null;
          root.classList.remove('is-alert');
          syncIdlePose();
          break;
        }
        root.classList.add('is-alert');
        clearHide();
        if (alertTimer !== null) clearTimeout(alertTimer);
        alertTimer = null;
        if (Number(message.ms) !== 0) {
          alertTimer = setTimeout(function () {
            alertTimer = null;
            root.classList.remove('is-alert');
            syncIdlePose();
          }, Number(message.ms) > 0 ? Number(message.ms) : 3000);
        }
        break;
      case 'resetpos':
        try {
          localStorage.removeItem(POS_KEY);
        } catch (error) {}
        initPosition();
        if (positionLocked()) {
          lockAnchor = null;
          setTimeout(captureLockAnchor, 350);
        }
        break;
      case 'sleep':
        var sleepOn = message.sleeping === true;
        root.classList.toggle('is-sleeping', sleepOn);
        if (sleepOn) scheduleLowPower();
        else clearLowPower();
        applyPaimonArt();
        syncIdlePose();
        post({ type: 'pet.sleepApplied', sleeping: sleepOn });
        break;
      case 'appState':
        post({
          type: 'pet.appstate',
          foreground: message.foreground === true,
          visuals: glowVisuals()
        });
        break;
      default:
        break;
    }
  }

  if (overlayApi !== null && typeof overlayApi.onMessage === 'function') {
    overlayApi.onMessage(handleMessage);
  }

  applySettings({
    palette: state.palette,
    motion: state.motion,
    blink: state.blink,
    behavior: state.behavior,
    work: state.work,
    performance: state.performance
  });
  root.classList.add('is-enter');
  scheduleLook();
  syncLayout();
  syncFromSelf();
  watchScreen();
  screenWatchTimer = setInterval(watchScreen, 800);

  window.addEventListener('resize', syncLayout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', syncLayout);
  window.addEventListener('beforeunload', function () {
    disposed = true;
    if (blinkTimer !== null) clearTimeout(blinkTimer);
    if (blinkOffTimer !== null) clearTimeout(blinkOffTimer);
    if (lookTimer !== null) clearTimeout(lookTimer);
    if (hideTimer !== null) clearTimeout(hideTimer);
    if (lowPowerTimer !== null) clearTimeout(lowPowerTimer);
    if (alertTimer !== null) clearTimeout(alertTimer);
    if (screenWatchTimer !== null) clearInterval(screenWatchTimer);
    stopFling();
  });

  post({ type: 'pet.ready', v: VERSION, fling: true });
  setTimeout(initPosition, 300);
})();
