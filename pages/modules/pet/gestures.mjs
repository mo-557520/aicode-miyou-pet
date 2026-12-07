export function createModule(modules) {
  const state = {};
  let self;
  function screenSize() {
    var width = window.screen && window.screen.width ? Math.round(window.screen.width) : 0;
    var height = window.screen && window.screen.height ? Math.round(window.screen.height) : 0;
    return width > 0 && height > 0 ? {
      width: width,
      height: height
    } : null;
  }
  function edgeWithin(x, y, width, height, screenW, screenH, tolerance) {
    if (x <= tolerance)
      return 'left';
    if (x + width >= screenW - tolerance)
      return 'right';
    if (y <= tolerance)
      return 'top';
    if (y + height >= screenH - tolerance)
      return 'bottom';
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
    modules['position'].savePos({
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
      edge: edge || null,
      restored: quiet === true
    });
  }
  function applyEdge(edge) {
    if (edge === 'left' || edge === 'right' || edge === 'top' || edge === 'bottom') {
      modules['bridge'].state.root.dataset.edge = edge;
    } else {
      delete modules['bridge'].state.root.dataset.edge;
    }
    modules['position'].syncScale();
    modules['position'].syncDragRegion();
    if (edge === 'left' || edge === 'right')
      modules['idle'].syncIdlePose();
    else
      modules['idle'].clearHide();
  }
  function settleDrag(pos, fromFling) {
    var dims = self.screenSize();
    var width = document.documentElement.clientWidth || 0;
    var height = document.documentElement.clientHeight || 0;
    if (dims === null || !(width > 0 && height > 0)) {
      self.reportAt(pos.x, pos.y, null);
      if (fromFling) {
        modules['bridge'].post({
          type: 'pet.fling',
          pos: {
            x: Math.round(pos.x),
            y: Math.round(pos.y),
            width: width,
            height: height
          },
          edge: null
        });
      }
      return;
    }
    var x = Math.min(Math.max(0, pos.x), Math.max(0, dims.width - width));
    var y = Math.min(Math.max(0, pos.y), Math.max(0, dims.height - height));
    var snapDistance = modules['appearance'].state.state.body === 'paimon' ? 5 : 13;
    var edge = self.edgeWithin(x, y, width, height, dims.width, dims.height, fromFling ? 1 : modules['appearance'].state.state.behavior && modules['appearance'].state.state.behavior.edgeSnap === false ? 0 : snapDistance);
    if (edge === 'left')
      x = 0;
    else if (edge === 'right')
      x = dims.width - width;
    else if (edge === 'top')
      y = 0;
    else if (edge === 'bottom')
      y = dims.height - height;
    modules['position'].moveTo(x, y);
    self.applyEdge(edge);
    self.reportAt(x, y, edge, fromFling);
    if (fromFling) {
      modules['bridge'].post({
        type: 'pet.fling',
        pos: {
          x: Math.round(x),
          y: Math.round(y),
          width: width,
          height: height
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
    var FRICTION = 0.0045;
    var STOP_SPEED = 0.05;
    var startX = x;
    var startY = y;
    var sentX = Math.round(x);
    var sentY = Math.round(y);
    var frames = 0;
    var moves = 0;
    var last = Date.now();
    self.stopFling();
    self.state.flingTimer = setInterval(function () {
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
        if (modules['bridge'].state.overlayApi !== null && typeof modules['bridge'].state.overlayApi.moveBy === 'function') {
          try {
            modules['bridge'].state.overlayApi.moveBy(sendX, sendY);
          } catch (error) {
          }
        } else {
          modules['position'].moveTo(targetX, targetY);
        }
      }
      if (Math.sqrt(vx * vx + vy * vy) <= STOP_SPEED) {
        self.stopFling();
        self.selfPos().then(function (sp) {
          modules['bridge'].post({
            type: 'pet.diag',
            diag: {
              phase: 'fling',
              frames: frames,
              moves: moves,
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
            x: x,
            y: y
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
        x: x,
        y: y
      };
    return modules['position'].readSavedPos();
  }
  function selfPos() {
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.self !== 'function')
      return Promise.resolve(null);
    return Promise.resolve().then(function () {
      return modules['bridge'].state.overlayApi.self();
    }).then(function (info) {
      var x = Number(info && info.x);
      var y = Number(info && info.y);
      return Number.isFinite(x) && Number.isFinite(y) ? {
        x: x,
        y: y
      } : null;
    }).catch(function () {
      return null;
    });
  }
  function positionLocked() {
    return !!(modules['appearance'].state.state.behavior && modules['appearance'].state.state.behavior.lockPos === true);
  }
  function captureLockAnchor() {
    if (!self.positionLocked())
      return;
    self.selfPos().then(function (sp) {
      if (sp !== null && self.positionLocked())
        self.state.lockAnchor = sp;
    });
  }
  function pinToAnchor() {
    if (!self.positionLocked() || self.state.lockAnchor === null || self.state.lockPinBusy)
      return;
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.moveBy !== 'function')
      return;
    self.state.lockPinBusy = true;
    self.selfPos().then(function (sp) {
      self.state.lockPinBusy = false;
      if (!self.positionLocked() || self.state.lockAnchor === null || sp === null)
        return;
      var dx = self.state.lockAnchor.x - sp.x;
      var dy = self.state.lockAnchor.y - sp.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1)
        return;
      self.state.lockMoves += 1;
      try {
        var moving = modules['bridge'].state.overlayApi.moveBy(dx, dy);
        if (moving && typeof moving.catch === 'function')
          moving.catch(function () {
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
    self.state.dragPoll = setInterval(function () {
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
    modules['bridge'].post({
      type: 'pet.diag',
      diag: {
        phase: 'finish',
        dist: Math.round(dist),
        path: Math.round(path),
        speed: Math.round(speed * 100) / 100,
        flung: flung && elapsed < 2000,
        flingCfg: modules['appearance'].state.state.behavior ? modules['appearance'].state.state.behavior.fling : null
      }
    });
    if (flung && elapsed < 2000 && modules['appearance'].state.state.behavior.fling !== false) {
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
      modules['bridge'].post({
        type: 'pet.diag',
        diag: {
          phase: 'lockEnd',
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
    self.selfPos().then(function (position) {
      var end = position || msgPoint;
      modules['bridge'].post({
        type: 'pet.diag',
        diag: {
          phase: 'dragEnd',
          self: position,
          hasMsg: hasMsg,
          msgX: hasMsg ? Number(message.x) : null,
          samples: samples.length,
          screen: self.screenSize(),
          end: end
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
  function assignLockAnchor(value) { state.lockAnchor = value; return value; }
  function assignLockMoves(value) { state.lockMoves = value; return value; }
  function assignPosSamples(value) { state.posSamples = value; return value; }
  function assignDragPath(value) { state.dragPath = value; return value; }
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
