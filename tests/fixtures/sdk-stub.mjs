const g = globalThis;
g.__plugin = null;
g.__calls = [];
g.__overlays = {};
g.__bubbles = [];
g.__states = [];
g.__settingsSent = [];
g.__fs = {};
g.__approvals = { tool: null, question: null, plan: null };
g.__restoredPet = false;
g.__petSurfaceClosed = false;
g.__failPetCreates = 0;
g.__hangPetCreates = 0;

export function definePlugin(def) {
  g.__plugin = def;
}

export async function hostCall(method, args) {
  args = args || {};
  g.__calls.push({ method, args });
  if (method === 'host.fs.stat') {
    if (g.__failTimerStat && args.path === 'data://timer-state.json') throw Object.assign(new Error('HOST_ERROR'), {code:'HOST_ERROR'});
    return { exists: typeof g.__fs[args.path] === 'string', isDir: false };
  }
  if (method === 'host.fs.read') {
    const path = args.path;
    if (typeof g.__fs[path] === 'string') return { content: g.__fs[path] };
    throw new Error('ENOENT');
  }
  if (method === 'host.fs.write') {
    g.__fs[args.path] = args.content;
    return { ok: true };
  }
  if (method === 'host.overlay.create') {
    const surface = args.surface || 'pet';
    if (surface === 'pet' && g.__hangPetCreates > 0) {
      g.__hangPetCreates -= 1;
      return new Promise(() => {});
    }
    if (surface === 'pet' && g.__failPetCreates > 0) {
      g.__failPetCreates -= 1;
      const err = new Error('overlay subsystem not ready');
      err.code = 'HOST_ERROR';
      throw err;
    }
    if (surface === 'pet' && g.__restoredPet && !g.__petSurfaceClosed) {
      const err = new Error('OVERLAY_EXISTS');
      err.code = 'OVERLAY_EXISTS';
      throw err;
    }
    const id = surface + '-' + (Object.keys(g.__overlays).length + 1);
    const box = { overlayId: id, pluginId: 'wxichen.dsh-fairy', width: args.width, height: args.height, x: 400, y: 800, draggable: true, snap: 'none', visibilityPolicy: 'always' };
    g.__overlays[id] = { surface, box };
    return box;
  }
  if (method === 'host.overlay.update') {
    const id = args.overlayId;
    if (id && g.__overlays[id]) {
      const o = g.__overlays[id];
      if (args.visible !== undefined) o.visible = args.visible;
      if (args.width !== undefined) { o.box.width = args.width; }
      if (args.height !== undefined) { o.box.height = args.height; }
      if (args.dx !== undefined) o.box.x += args.dx;
      if (args.dy !== undefined) o.box.y += args.dy;
      return o.box;
    }
    return { ok: true };
  }
  if (method === 'host.overlay.postMessage') {
    const id = args.overlayId || '';
    const surface = g.__overlays[id] ? g.__overlays[id].surface : (args.surface || '');
    if (args.payload && args.payload.type === 'state') {
      g.__states.push(Object.assign({ __t: Date.now() }, args.payload));
    }
    if (args.payload && args.payload.type === 'settings') {
      g.__settingsSent.push(Object.assign({ __t: Date.now() }, args.payload));
    }
    if (surface === 'bubble' || (args.payload && args.payload.type && String(args.payload.type).indexOf('bubble.') === 0)) {
      g.__bubbles.push(Object.assign({ __t: Date.now() }, args.payload));
    }
    return { ok: true };
  }
  if (method === 'host.chat.listApprovals') {
    const a = g.__approvals || {};
    return { tool: a.tool || null, question: a.question || null, plan: a.plan || null };
  }
  if (method === 'host.overlay.close') { if (args.surface === 'pet') g.__petSurfaceClosed = true; return { ok: true }; }
  return { ok: true };
}

export function boot() {}
