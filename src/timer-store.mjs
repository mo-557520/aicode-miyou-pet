export const TIMER_PATH = 'data://timer-state.json';
export function normalizeTimer(value) {
  if (!value || value.rev !== 1) return null;
  if (value.phase === 'idle' || value.phase === 'alert') return { rev: 1, phase: value.phase };
  if (value.phase === 'running' && Number.isFinite(value.endsAt) && value.endsAt > 0) return { rev: 1, phase: 'running', endsAt: value.endsAt };
  if (value.phase === 'paused' && Number.isFinite(value.remainingMs) && value.remainingMs > 0) return { rev: 1, phase: 'paused', remainingMs: value.remainingMs };
  return null;
}
export function createTimerStore(hostCall) {
  let queue = Promise.resolve();
  async function load() {
    try {
      const info = await hostCall('host.fs.stat', { path: TIMER_PATH });
      if (info.exists === false) return null;
      const file = await hostCall('host.fs.read', { path: TIMER_PATH });
      try { return normalizeTimer(JSON.parse(file.content)); }
      catch (error) { if (error instanceof SyntaxError) return null; throw error; }
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'FILE_NOT_FOUND' || String(error.message) === 'ENOENT') return null;
      throw error;
    }
  }
  function save(value) {
    const record = normalizeTimer(value);
    if (record === null) return Promise.reject(new Error('Invalid timer state'));
    const result = queue.then(() => hostCall('host.fs.write', { path: TIMER_PATH, content: JSON.stringify(record) }));
    queue = result.catch(() => {});
    return result;
  }
  return { load, save };
}
