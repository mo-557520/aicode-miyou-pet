import { hostCall } from "@jieapi/plugin-sdk";

import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const recentErrors = new Map();
  function logStatus(kind, detail) {
    if (/Failed$/.test(kind) && detail && typeof detail.error === 'string') {
      const key = kind + ':' + detail.error;
      const previous = recentErrors.get(key);
      if (previous && Date.now() - previous.at < 30000 && self.state.statusLog.includes(previous.entry)) {
        previous.entry.repeated = (previous.entry.repeated || 1) + 1;
        previous.entry.lastAt = new Date().toISOString();
        self.state.statusLogRevision += 1;
        scheduleLogWrite();
        return;
      }
      const entry = { at: new Date().toISOString(), kind, ...detail };
      self.state.statusLog.push(entry);
      recentErrors.set(key, { at: Date.now(), entry });
      if (recentErrors.size > 32) recentErrors.delete(recentErrors.keys().next().value);
    } else self.state.statusLog.push({ at: new Date().toISOString(), kind, ...detail });
    if (self.state.statusLog.length > 300)
      self.state.statusLog.shift();
    self.state.statusLogRevision += 1;
    scheduleLogWrite();
  }
  function scheduleLogWrite() {
    if (self.state.statusLogTimer === null && self.state.statusLogWrite === null) {
      self.state.statusLogTimer = setTimeout(() => {
        self.state.statusLogTimer = null;
        void self.flushStatusLog();
      }, 1000);
    }
  }
  function flushStatusLog() {
    if (self.state.statusLogTimer !== null) {
      clearTimeout(self.state.statusLogTimer);
      self.state.statusLogTimer = null;
    }
    if (self.state.statusLogWrite !== null)
      return self.state.statusLogWrite;
    self.state.statusLogWrite = (async () => {
      try {
        while (self.state.statusLogSaved !== self.state.statusLogRevision) {
          const revision = self.state.statusLogRevision;
          await hostCall('host.fs.write', {
            path: 'data://status-log.json',
            content: JSON.stringify(self.state.statusLog)
          });
          self.state.statusLogSaved = revision;
        }
      } catch (error) {
      }
    })().finally(() => {
      self.state.statusLogWrite = null;
      if (self.state.statusLogSaved !== self.state.statusLogRevision && self.state.statusLogTimer === null) {
        self.state.statusLogTimer = setTimeout(() => {
          self.state.statusLogTimer = null;
          void self.flushStatusLog();
        }, 5000);
      }
    });
    return self.state.statusLogWrite;
  }
  function writeStatusFile(extra) {
    void hostCall('host.fs.write', {
      path: 'data://overlay-status.json',
      content: JSON.stringify({
        status: overlay.status(),
        metrics: self.state.metrics,
        at: Date.now(),
        ...extra
      }, null, 2)
    }).catch(() => {
    });
  }
  function initializeState() {
    state.metrics = null;
    state.metricsTimer = null;
    state.metricsLog = [];
    state.statusLog = [];
    state.statusLogTimer = null;
    state.statusLogWrite = null;
    state.statusLogRevision = 0;
    state.statusLogSaved = 0;
  }
  function mount() {
  }
  function assignMetrics(value) { state.metrics = value; return value; }
  function pushMetricsLog(...args) { return state.metricsLog.push(...args); }
  function shiftMetricsLog(...args) { return state.metricsLog.shift(...args); }
  self = {
    shiftMetricsLog,
    pushMetricsLog,
    assignMetrics,

    state,
    logStatus,
    flushStatusLog,
    writeStatusFile,
    initializeState,
    mount
  };
  return self;
}
