import { SIZE_BASE, CONTENT_BASE } from "../settings.mjs";
export function createModule(modules) {
  const state = {};
  let self;
  function petVisualRect() {
    const base = modules['bubble'].currentPetPos();
    if (base === null)
      return null;
    const visual = self.state.visualRect;
    if (visual && self.state.visualEdge === modules['bubble'].state.petEdge) return {
      x:base.x + visual.x * base.width,y:base.y + visual.y * base.height,
      width:visual.width * base.width,height:visual.height * base.height
    };
    const scale = Math.min(base.width / SIZE_BASE.width, base.height / SIZE_BASE.height);
    const width = CONTENT_BASE.width * scale;
    const height = CONTENT_BASE.height * scale;
    let x = base.x + (base.width - width) / 2;
    if (modules['bubble'].state.petEdge === 'left')
      x = base.x;
    else if (modules['bubble'].state.petEdge === 'right')
      x = base.x + base.width - width;
    let y = base.y + (base.height - height) / 2;
    if (modules['bubble'].state.petEdge === 'top')
      y = base.y;
    else if (modules['bubble'].state.petEdge === 'bottom')
      y = base.y + base.height - height;
    return {
      x,
      y,
      width,
      height
    };
  }
  function setPetEdge(next, silent) {
    const value = self.state.EDGE_KEYS.indexOf(next) >= 0 ? next : null;
    const changed = value !== modules['bubble'].state.petEdge;
    if (changed) self.updateVisualRect(null, value);
    modules['bubble'].assignPetEdge(value);
    if (value !== null && changed) {
      modules['bubble'].assignSnapCount(modules['bubble'].state.snapCount + (1));
      modules['bubble'].assignLastSnap({
        at: Date.now(),
        edge: value
      });
      if (silent !== true && !modules['bubble'].statusBubbleShowing())
        void modules['behavior'].sayFromPool('edge', 3000);
    }
    return value;
  }
  function updateVisualRect(rect, edge) {
    state.visualRect = rect && ['x','y','width','height'].every(key => Number.isFinite(rect[key])) && rect.width > 0 && rect.height > 0 ? rect : null;
    state.visualEdge = edge;
  }
  function initializeState() {
    state.visualRect = null;
    state.visualEdge = null;
    state.EDGE_KEYS = [
      'left',
      'right',
      'top',
      'bottom'
    ];
  }
  function mount() {
  }
  self = {
    state,
    updateVisualRect,
    petVisualRect,
    setPetEdge,
    initializeState,
    mount
  };
  return self;
}
