import { hostCall } from "@jieapi/plugin-sdk";
import { activeBody, read } from "../settings.mjs";
import { linesFor } from '../lines.mjs';
import { voiceFor } from '../voice.mjs';
import { DEFAULT_TOOL_LABELS } from "../toolLabels.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function pushPrevAction(line) {
    const text = typeof line === 'string' ? line.trim() : '';
    if (text.length === 0)
      return;
    if (self.state.prevActionLines[self.state.prevActionLines.length - 1] === text)
      return;
    self.state.prevActionLines.push(text);
    if (self.state.prevActionLines.length > self.state.PREV_ACTION_MAX) {
      self.state.prevActionLines.splice(0, self.state.prevActionLines.length - self.state.PREV_ACTION_MAX);
    }
  }
  function hintFromArguments(toolName, params) {
    if (!params || typeof params !== 'object')
      return '';
    const read = key => typeof params[key] === 'string' ? params[key] : '';
    let raw = '';
    if (toolName === 'bash' || toolName === 'terminal')
      raw = read('command');
    else if (toolName === 'webfetch')
      raw = read('url');
    else if (toolName === 'search' || toolName === 'websearch')
      raw = read('query') || read('pattern');
    else
      raw = read('path') || read('file') || read('query') || read('command') || read('pattern');
    if (raw.length === 0)
      return '';
    const base = raw.split(/[\\/]/).pop() || raw;
    return base.trim().slice(0, 22);
  }
  function hashText(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }
  function noteHttpAttempt(payload) {
    if (self.state.retrySuppressed || self.state.runStartedAt <= 0)
      return;
    const body = payload && payload.body;
    if (typeof body !== 'string')
      return;
    if (body.indexOf('"messages"') < 0 && body.indexOf('"input"') < 0)
      return;
    const key = (payload.url || '') + '|' + body.length + '|' + self.hashText(body);
    const now = Date.now();
    if (key === self.state.httpRetryKey && now - self.state.httpRetryAt < 180000) {
      self.state.httpRetryCount += 1;
      self.state.retryCount = self.state.httpRetryCount;
      self.state.retryLabel = '服务端错误';
      self.state.runPhase = 'retry';
      self.state.requestStartedAt = now;
      void modules['appearance'].setRetryPalette(true);
      modules['diagnostics'].logStatus('http.retry', { count: self.state.httpRetryCount });
      void (async () => {
        const settings = await read();
        if (settings.behavior.statusBubble === false)
          return;
        await modules['bubble'].pushStatus(self.runStateLine(settings), 0);
      })();
    } else {
      self.state.httpRetryKey = key;
      self.state.httpRetryCount = 0;
    }
    modules['diagnostics'].logStatus('http.attempt', {
      url: payload && payload.url,
      length: body.length,
      hash: key.slice(-8),
      retry: self.state.httpRetryCount
    });
    self.state.httpRetryAt = now;
  }
  function formatSeconds(value) {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }
  function pickDuration(args) {
    if (!args || typeof args !== 'object')
      return NaN;
    if (typeof args.durationMs === 'number')
      return args.durationMs;
    const nested = args.payload || args.data;
    return nested && typeof nested.durationMs === 'number' ? nested.durationMs : NaN;
  }
  function formatElapsed(ms) {
    const total = Math.max(0, ms / 1000);
    if (total < 60)
      return self.formatSeconds(total) + ' 秒';
    const minutes = Math.floor(total / 60);
    const seconds = total - minutes * 60;
    return seconds === 0 ? minutes + ' 分' : minutes + ' 分 ' + self.formatSeconds(seconds) + ' 秒';
  }
  function fillTemplate(template, data) {
    const source = typeof template === 'string' ? template : '';
    if (source.length === 0)
      return '';
    return source.replace(/\{elapsed\}/g, data && data.elapsed !== undefined ? String(data.elapsed) : '').replace(/\{count\}/g, data && data.count !== undefined ? String(data.count) : '').replace(/\{action\}/g, data && data.action ? String(data.action) : '').replace(/\{error\}/g, data && data.error ? String(data.error) : '').replace(/\s*·\s*$/, '').trim();
  }
  function stateTemplate(category, settings) {
    const custom = settings && settings.lineSets ? settings.lineSets[category] : null;
    if (Array.isArray(custom) && custom.length > 0 && typeof custom[0] === 'string')
      return custom[0];
    const pool = linesFor(settings && settings.body)[category];
    return Array.isArray(pool) && pool.length > 0 ? pool[0] : '';
  }
  function latestActiveTool() {
    let last = null;
    for (const tool of self.state.activeTools.values())
      last = tool;
    return last;
  }
  function isMainScope(args) {
    return !args || args.scope === undefined || args.scope === 'main';
  }
  function noteRunContext(args) {
    if (args && typeof args.sessionId === 'string' && args.sessionId.length > 0)
      self.state.sessionId = args.sessionId;
    const mode = args && typeof args.mode === 'string' ? args.mode.toUpperCase() : '';
    if (self.state.MODE_LINES[mode] !== undefined)
      self.state.currentMode = mode;
  }
  function thinkingElapsedText() {
    if (self.state.requestStartedAt > 0) {
      const now = Date.now();
      const activeWait = self.state.waitingApproval && self.state.approvalWaitSince > 0 ? now - self.state.approvalWaitSince : 0;
      const spent = Math.max(0, now - self.state.requestStartedAt - self.state.approvalWaitAccum - activeWait);
      return self.formatElapsed(spent);
    }
    return self.state.lastRequestElapsed;
  }
  function stripToolCount(text) {
    return String(text).replace(/\s*·?\s*第\s*\d+\s*次调用工具\s*$/, '').trim();
  }
  function runStateLine(settings) {
    self.state.statusPresentation = null;
    let body = '';
    if (self.state.runPhase === 'retry') {
      self.state.activeStateCategory = 'ws_retry';
      const elapsed = self.state.requestStartedAt > 0 ? self.thinkingElapsedText() : self.state.lastRequestElapsed;
      body = self.fillTemplate(self.stateTemplate('ws_retry', settings), {
        error: self.state.retryLabel,
        count: self.state.retryCount,
        elapsed
      });
    } else if (self.state.runPhase === 'tool' || self.state.runPhase === 'waiting') {
      const tool = self.latestActiveTool();
      if (tool) {
        const category = self.state.runPhase === 'waiting' ? 'ws_waiting' : 'ws_working';
        self.state.activeStateCategory = category;
        body = self.stripToolCount(self.fillTemplate(self.stateTemplate(category, settings), {
          count: self.state.runToolCount,
          action: tool.action
        }));
        if (body === '')
          body = tool.action;
      }
    }
    if (body === '') {
      self.state.activeStateCategory = self.state.runPhase === 'done' ? 'ws_result' : 'ws_thinking';
      body = self.state.runPhase === 'done' ? '' : self.fillTemplate(self.stateTemplate('ws_thinking', settings), { elapsed: self.thinkingElapsedText() });
    }
    if (self.state.runPhase === 'thinking')
      self.state.lastThinkingBody = body;
    if (self.state.runStartedAt > 0) {
      const lines = [];
      if (self.state.MODE_LINES[self.state.currentMode] !== undefined)
        lines.push(self.state.MODE_LINES[self.state.currentMode]);
      lines.push('总用时 ' + self.formatElapsed(Date.now() - self.state.runStartedAt));
      lines.push('调用工具 ' + self.state.runToolCount + ' 次');
      lines.push(self.state.TOOL_HISTORY_DIVIDER);
      if (self.state.waitingApproval) {
        self.state.activeStateCategory = 'ws_waiting';
        lines.push(self.state.voice().approval);
      } else {
        const totalLines = Math.max(1, Math.min(5, Math.round(Number(settings.behavior.statusLines) || 2)));
        const history = totalLines > 1 ? self.state.prevActionLines.slice(-(totalLines - 1)) : [];
        history.forEach(function (line) {
          lines.push(line);
        });
        lines.push(body);
      }
      self.state.statusPresentation = {
        sourceText: lines.join('\n'),
        mode: self.state.MODE_LINES[self.state.currentMode] || '',
        elapsed: lines.find(line => line.indexOf('总用时 ') === 0) || '',
        tools: '调用工具 ' + self.state.runToolCount + ' 次',
        current: self.state.waitingApproval ? self.state.voice().approval : body,
        history: self.state.waitingApproval ? [] : (Math.max(1, Math.min(5, Math.round(Number(settings.behavior.statusLines) || 2))) > 1 ? self.state.prevActionLines.slice(-(Math.max(1, Math.min(5, Math.round(Number(settings.behavior.statusLines) || 2))) - 1)) : [])
      };
      return lines.join('\n');
    }
    self.state.statusPresentation = null;
    return body;
  }
  function toolLabel(labels, key) {
    const custom = labels && typeof labels[key] === 'string' ? labels[key].trim() : '';
    return custom.length > 0 ? custom : DEFAULT_TOOL_LABELS[key];
  }
  function toolStatusBase(toolName, labels) {
    if (typeof toolName !== 'string' || toolName.length === 0)
      return self.toolLabel(labels, 'fallback');
    if (DEFAULT_TOOL_LABELS[toolName])
      return self.toolLabel(labels, toolName);
    const lower = toolName.toLowerCase();
    for (const key of Object.keys(DEFAULT_TOOL_LABELS)) {
      if (self.state.SPECIAL_TOOL_KEYS.indexOf(key) >= 0)
        continue;
      if (key.toLowerCase() === lower)
        return self.toolLabel(labels, key);
    }
    if (toolName.indexOf('mcp__') === 0) {
      const name = toolName.split('__')[1] || '';
      return self.toolLabel(labels, 'mcp').replace(/\{name\}/g, name);
    }
    if (toolName.indexOf('plugin__') === 0) {
      const name = toolName.split('__')[1] || '';
      return self.toolLabel(labels, 'plugin').replace(/\{name\}/g, name);
    }
    return self.toolLabel(labels, 'fallback');
  }
  function toolActionText(toolName, hint, labels) {
    const base = self.toolStatusBase(toolName, labels);
    const detail = typeof hint === 'string' && hint.length > 0 ? ' \xB7 ' + hint.slice(0, 14) : '';
    return base + detail;
  }
  function errorLabel(args) {
    const code = args && (args.errorCode || args.stopReason);
    const text = typeof code === 'string' ? code.trim().slice(0, 12) : '';
    return text.length > 0 ? '服务端错误 ' + text : '服务端错误';
  }
  async function refreshApproval() {
    if (self.state.sessionId.length === 0)
      return;
    if (self.state.currentMode !== 'BUILD' && self.state.currentMode !== 'PLAN') {
      self.state.waitingApproval = false;
      return;
    }
    let pending = false;
    try {
      const res = await hostCall('host.chat.listApprovals', { sessionId: self.state.sessionId });
      pending = !!(res && (res.tool || res.plan));
    } catch (error) {
      pending = false;
    }
    if (pending === self.state.waitingApproval)
      return;
    const now = Date.now();
    if (pending) {
      self.state.approvalWaitSince = now;
    } else if (self.state.approvalWaitSince > 0) {
      self.state.approvalWaitAccum += now - self.state.approvalWaitSince;
      self.state.approvalWaitSince = 0;
    }
    self.state.waitingApproval = pending;
    modules['diagnostics'].logStatus('approval', {
      waiting: pending,
      mode: self.state.currentMode
    });
    const settings = await read();
    await modules['bubble'].pushStatus(self.runStateLine(settings), 0);
  }
  function startStatusTicker() {
    if (self.state.statusTicker !== null) {
      clearInterval(self.state.statusTicker);
      self.state.statusTicker = null;
    }
    self.state.statusTicker = setInterval(() => {
      if (self.state.runStartedAt <= 0)
        return;
      void (async () => {
        const settings = await read();
        if (modules['chat'].state.chatVisible)
          void overlay.post({
            type: 'tool.run',
            run: modules['chat'].runSnapshot()
          }, 'chat');
        if (settings.behavior.statusBubble === false)
          return;
        await self.refreshApproval();
        await modules['bubble'].pushStatus(self.runStateLine(settings), 0);
      })();
    }, 1000);
  }
  function stopStatusTicker() {
    if (self.state.statusTicker !== null) {
      clearInterval(self.state.statusTicker);
      self.state.statusTicker = null;
    }
  }
  function initializeState() {
    state.busy = false;
    state.runStartedAt = 0;
    state.requestStartedAt = 0;
    state.lastRequestElapsed = '0 秒';
    state.runToolCount = 0;
    state.statusPresentation = null;
    state.runPhase = '';
    state.activeStateCategory = '';
    state.retryCount = 0;
    state.retryLabel = '';
    state.statusTicker = null;
    state.activeTools = new Map();
    state.prevActionLines = [];
    state.lastThinkingBody = '';
    state.TOOL_HISTORY_DIVIDER = '执行中\u25BE';
    state.PREV_ACTION_MAX = 5;
    state.currentMode = '';
    state.sessionId = '';
    state.waitingApproval = false;
    state.approvalWaitAccum = 0;
    state.approvalWaitSince = 0;
    state.voice = () => voiceFor(activeBody());
    state.MODE_LINES = {
      BUILD: 'Build\uFF08构建模式\uFF09',
      PLAN: 'Plan\uFF08计划模式\uFF09',
      AUTO: 'Auto\uFF08自动模式\uFF09'
    };
    state.lastBubbleLog = '';
    state.lastBubbleLogAt = 0;
    state.httpRetryKey = '';
    state.httpRetryAt = 0;
    state.httpRetryCount = 0;
    state.retrySuppressed = false;
    state.WAITING_TOOLS = ['askUserQuestion'];
    state.SPECIAL_TOOL_KEYS = [
      'mcp',
      'plugin',
      'fallback'
    ];
    state.toolHints = new Map();
  }
  function mount() {
  }
  function assignBusy(value) { state.busy = value; return value; }
  function assignLastBubbleLog(value) { state.lastBubbleLog = value; return value; }
  function assignLastBubbleLogAt(value) { state.lastBubbleLogAt = value; return value; }
  function assignRunPhase(value) { state.runPhase = value; return value; }
  function assignRunStartedAt(value) { state.runStartedAt = value; return value; }
  function assignRequestStartedAt(value) { state.requestStartedAt = value; return value; }
  function assignRunToolCount(value) { state.runToolCount = value; return value; }
  function assignRetrySuppressed(value) { state.retrySuppressed = value; return value; }
  function assignLastRequestElapsed(value) { state.lastRequestElapsed = value; return value; }
  function assignRetryCount(value) { state.retryCount = value; return value; }
  function assignRetryLabel(value) { state.retryLabel = value; return value; }
  function assignHttpRetryKey(value) { state.httpRetryKey = value; return value; }
  function assignHttpRetryCount(value) { state.httpRetryCount = value; return value; }
  function assignPrevActionLines(value) { state.prevActionLines = value; return value; }
  function assignLastThinkingBody(value) { state.lastThinkingBody = value; return value; }
  function assignWaitingApproval(value) { state.waitingApproval = value; return value; }
  function assignApprovalWaitAccum(value) { state.approvalWaitAccum = value; return value; }
  function assignApprovalWaitSince(value) { state.approvalWaitSince = value; return value; }
  function assignActiveStateCategory(value) { state.activeStateCategory = value; return value; }
  function clearActiveTools(...args) { return state.activeTools.clear(...args); }
  function deleteToolHints(...args) { return state.toolHints.delete(...args); }
  function setActiveTools(...args) { return state.activeTools.set(...args); }
  function setToolHints(...args) { return state.toolHints.set(...args); }
  function deleteActiveTools(...args) { return state.activeTools.delete(...args); }
  self = {
    deleteActiveTools,
    setToolHints,
    setActiveTools,
    deleteToolHints,
    clearActiveTools,
    assignBusy,
    assignLastBubbleLog,
    assignLastBubbleLogAt,
    assignRunPhase,
    assignRunStartedAt,
    assignRequestStartedAt,
    assignRunToolCount,
    assignRetrySuppressed,
    assignLastRequestElapsed,
    assignRetryCount,
    assignRetryLabel,
    assignHttpRetryKey,
    assignHttpRetryCount,
    assignPrevActionLines,
    assignLastThinkingBody,
    assignWaitingApproval,
    assignApprovalWaitAccum,
    assignApprovalWaitSince,
    assignActiveStateCategory,

    state,
    pushPrevAction,
    hintFromArguments,
    hashText,
    noteHttpAttempt,
    formatSeconds,
    pickDuration,
    formatElapsed,
    fillTemplate,
    stateTemplate,
    latestActiveTool,
    isMainScope,
    noteRunContext,
    thinkingElapsedText,
    stripToolCount,
    runStateLine,
    toolLabel,
    toolStatusBase,
    toolActionText,
    errorLabel,
    refreshApproval,
    startStatusTicker,
    stopStatusTicker,
    initializeState,
    mount
  };
  return self;
}
