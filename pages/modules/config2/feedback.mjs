export function createModule(modules) {
  const state = {};
  let self;
  function hideFlash() {
    if (self.state.flashTimer !== null) {
      clearTimeout(self.state.flashTimer);
      self.state.flashTimer = null;
    }
    var node = modules['bridge'].state.el('flash-toast');
    if (node !== null)
      node.classList.remove('on');
  }
  function placeFlash(node, target) {
    var width = node.offsetWidth;
    var height = node.offsetHeight;
    if (!(width > 0 && height > 0))
      return;
    var rect = target && typeof target.getBoundingClientRect === 'function' ? target.getBoundingClientRect() : null;
    var left;
    var top;
    if (rect !== null && rect.width > 0 && rect.height > 0) {
      left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
      top = rect.top - height - 8;
      if (top < 8)
        top = rect.bottom + 8;
    } else {
      left = Math.max(8, (window.innerWidth - width) / 2);
      top = 72;
    }
    if (top + height > window.innerHeight - 8)
      top = Math.max(8, window.innerHeight - height - 8);
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
  }
  function flash(text, anchor) {
    var node = modules['bridge'].state.el('flash-toast');
    if (node === null)
      return;
    node.textContent = text;
    node.classList.add('on');
    self.placeFlash(node, anchor || self.state.lastChangedEl);
    if (self.state.flashTimer !== null)
      clearTimeout(self.state.flashTimer);
    self.state.flashTimer = setTimeout(function () {
      self.state.flashTimer = null;
      node.classList.remove('on');
    }, 1800);
  }
  function markChanged(event) {
    var target = event.target;
    if (target === null || typeof target !== 'object')
      return;
    if (typeof target.closest === 'function' && target.closest('header'))
      return;
    if (typeof target.matches === 'function' && target.matches('input, select, textarea, button')) {
      self.state.lastChangedEl = target;
      return;
    }
    if (typeof target.closest === 'function') {
      var button = target.closest('button');
      if (button !== null)
        self.state.lastChangedEl = button;
    }
  }
  function showSizeNote(text) {
    var node = modules['bridge'].state.el('size-note');
    if (node === null) {
      self.flash(text);
      return;
    }
    node.textContent = text;
    node.hidden = false;
    if (self.state.sizeNoteTimer !== null)
      clearTimeout(self.state.sizeNoteTimer);
    self.state.sizeNoteTimer = setTimeout(function () {
      self.state.sizeNoteTimer = null;
      node.hidden = true;
    }, 4000);
  }
  function initializeState() {
    state.lastChangedEl = null;
    state.flashTimer = null;
    state.sizeNoteTimer = null;
  }
  function mount() {
    [
      'input',
      'change',
      'click'
    ].forEach(function (name) {
      document.addEventListener(name, self.markChanged, true);
    });
    window.addEventListener('scroll', self.hideFlash, { passive: true });
  }
  self = {
    state,
    hideFlash,
    placeFlash,
    flash,
    markChanged,
    showSizeNote,
    initializeState,
    mount
  };
  return self;
}
