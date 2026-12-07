export function createModule(modules) {
  const state = {};
  let self;
  function syncDragRegion() {
    if (modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.setDragRegion !== 'function' || modules['bridge'].state.dragbar === null)
      return;
    var box = modules['bridge'].state.dragbar.getBoundingClientRect();
    if (box.width < 1 || box.height < 1)
      return;
    try {
      modules['bridge'].state.overlayApi.setDragRegion({
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height
      });
    } catch (error) {
    }
  }
  function initializeState() {
    state.handle = modules['bridge'].state.el('resize');
    state.dragState = null;
    state.lastResize = 0;
  }
  function mount() {
    self.state.handle.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      self.state.dragState = {
        x: event.clientX,
        y: event.clientY,
        w: document.documentElement.clientWidth || 0,
        h: document.documentElement.clientHeight || 0
      };
      try {
        self.state.handle.setPointerCapture(event.pointerId);
      } catch (error) {
      }
    });
    self.state.handle.addEventListener('pointermove', function (event) {
      if (self.state.dragState === null || modules['bridge'].state.overlayApi === null || typeof modules['bridge'].state.overlayApi.resize !== 'function')
        return;
      var now = Date.now();
      if (now - self.state.lastResize < 60)
        return;
      self.state.lastResize = now;
      var width = Math.max(260, Math.min(420, self.state.dragState.w + (event.clientX - self.state.dragState.x)));
      var height = Math.max(240, Math.min(520, self.state.dragState.h + (event.clientY - self.state.dragState.y)));
      try {
        modules['bridge'].state.overlayApi.resize(Math.round(width), Math.round(height));
      } catch (error) {
      }
    });
    self.state.handle.addEventListener('pointerup', function () {
      self.state.dragState = null;
    });
    self.state.handle.addEventListener('pointercancel', function () {
      self.state.dragState = null;
    });
  }
  self = {
    state,
    syncDragRegion,
    initializeState,
    mount
  };
  return self;
}
