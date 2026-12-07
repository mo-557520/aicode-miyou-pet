import { linesFor } from '.././lines.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function hourCategory() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11)
      return 'morning';
    if (hour >= 18 && hour < 23)
      return 'evening';
    if (hour >= 23 || hour < 5)
      return 'late_night';
    return 'random';
  }
  function shuffledIndices(length) {
    const order = Array.from({ length }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [
        order[j],
        order[i]
      ];
    }
    return order;
  }
  function pickFromPool(key, pool) {
    if (!Array.isArray(pool) || pool.length === 0)
      return '\u2026\u2026';
    if (pool.length === 1)
      return pool[0];
    const sig = pool.join('\x01');
    let bag = self.state.lineBags.get(key);
    if (!bag || bag.sig !== sig) {
      bag = {
        sig,
        order: self.shuffledIndices(pool.length),
        index: 0
      };
      self.state.lineBags.set(key, bag);
    }
    if (bag.index >= bag.order.length) {
      bag.order = self.shuffledIndices(pool.length);
      bag.index = 0;
    }
    return pool[bag.order[bag.index++]];
  }
  function lineProgressFor(settings) {
    const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
    const out = {};
    const prefix = body + ':';
    self.state.lineBags.forEach(function (bag, key) {
      if (key.indexOf(prefix) !== 0)
        return;
      out[key.slice(prefix.length)] = {
        seen: bag.index,
        total: bag.order.length
      };
    });
    return out;
  }
  function tapPool(settings) {
    const custom = settings && settings.lineSets ? settings.lineSets.tap : null;
    if (Array.isArray(custom) && custom.length > 0)
      return custom;
    return settings && settings.behavior && Array.isArray(settings.behavior.lines) ? settings.behavior.lines : [];
  }
  function pickFor(category, settings) {
    const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
    const custom = settings && settings.lineSets ? settings.lineSets[category] : null;
    const pools = linesFor(body);
    const pool = category === 'tap' ? self.tapPool(settings) : Array.isArray(custom) && custom.length > 0 ? custom : pools[category];
    return self.pickFromPool(body + ':' + category, pool);
  }
  function randomLine(settings) {
    const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
    return self.pickFromPool(body + ':tap', self.tapPool(settings));
  }
  function initializeState() {
    state.lineDefaultsFor = settings => Object.assign({}, linesFor(settings && settings.body));
    state.lineBags = new Map();
  }
  function mount() {
  }
  self = {
    state,
    hourCategory,
    shuffledIndices,
    pickFromPool,
    lineProgressFor,
    tapPool,
    pickFor,
    randomLine,
    initializeState,
    mount
  };
  return self;
}
