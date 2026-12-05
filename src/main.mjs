import { definePlugin, hostCall } from '@jieapi/plugin-sdk';
import { PALETTE_IDS, BODY_IDS, SIZE_BASE, SIZE_RANGE, activeBody, bubbleDims, dimsFor, invalidate, patch, read, resetAll, setBody, write, CONTENT_BASE, BUBBLE_BASE } from './settings.mjs';
import { linesFor } from './lines.mjs';
import { voiceFor } from './voice.mjs';
import { DEFAULT_TOOL_LABELS, TOOL_LABEL_ITEMS } from './toolLabels.mjs';
import manifest from '../plugin.json';
import * as overlay from './overlay.mjs';

const PLUGIN_VERSION = manifest.version;

let busy = false;
let holdTimer = null;
let previewUntil = 0;
let previewTimer = null;
let statusTimer = null;
let metrics = null;
let metricsTimer = null;
const metricsLog = [];

// 气泡状态
let petPos = null;
let petEdge = null;
let snapCount = 0;
let lastSnap = null;
let sayUntil = 0;
let sayTimer = null;
let saySeq = 0;
let pendingStatus = '';
// 状态气泡也要防重复/乱序：同一时刻可能同时被 run.started 与 request.started 推送
let statusSeq = 0;
let statusShownText = '';
let statusShownWarn = '';
// 最近一次状态正文（不含点击警告行），警告结束后用它恢复
let lastStatusBody = '';
// 收尾状态的展示时长，台词气泡结束后恢复状态时要沿用它，否则会一直停在总用时
let pendingStatusHold = 0;
let bubbleHideTimer = null;
let statusHoldMs = 0;

// 工作期间点击不弹台词，改为在状态气泡最上面加一行警告
let workWarnUntil = 0;
let workWarnLine = '';
let workWarnTimer = null;
let workWarnResumeHold = null;

// 工作状态：request 级思考计时；活跃工具按 callId 关联
let runStartedAt = 0;
let requestStartedAt = 0;
let lastRequestElapsed = '0 秒';
let runToolCount = 0;
let runPhase = '';
let activeStateCategory = '';
let retryCount = 0;
let retryLabel = '';
let statusTicker = null;
const activeTools = new Map();
// 动作区第二行开始：之前已结束的动作或思考，工具很快时也能看到
let prevActionLines = [];
let lastThinkingBody = '';
const TOOL_HISTORY_DIVIDER = '执行中▾';
const PREV_ACTION_MAX = 5;

function pushPrevAction(line) {
  const text = typeof line === 'string' ? line.trim() : '';
  if (text.length === 0) return;
  if (prevActionLines[prevActionLines.length - 1] === text) return;
  prevActionLines.push(text);
  if (prevActionLines.length > PREV_ACTION_MAX) {
    prevActionLines.splice(0, prevActionLines.length - PREV_ACTION_MAX);
  }
}
// 模式与授权弹窗状态
let currentMode = '';
let sessionId = '';
let waitingApproval = false;
let approvalWaitAccum = 0;
let approvalWaitSince = 0;
const voice = () => voiceFor(activeBody());
const MODE_LINES = { BUILD: 'Build（构建模式）', PLAN: 'Plan（计划模式）', AUTO: 'Auto（自动模式）' };
const statusLog = [];
let lastBubbleLog = '';
let lastBubbleLogAt = 0;
let httpRetryKey = '';
let httpRetryAt = 0;
let httpRetryCount = 0;
let retryPaletteOn = false;
let retrySuppressed = false;

const lineDefaultsFor = (settings) => Object.assign({}, linesFor(settings && settings.body));

const PALETTE_NAMES = { gem: '宝石蓝', sakura: '樱粉', celadon: '青瓷', amber: '琥珀金', mono: '灰白', crimson: '绯红' };

const PALETTE_BODIES = {
  gem: '#2b46c8',
  sakura: '#cf6b93',
  celadon: '#6fa495',
  amber: '#d99b22',
  mono: '#8a93a3',
  crimson: '#c22f3b'
};

// 台词文字颜色预设，与设置里的 textColor id 对应
const TEXT_COLORS = {
  ink: '#2b3348',
  blue: '#2f5bd3',
  violet: '#7a4bd6',
  green: '#2e8b57',
  orange: '#d1791c',
  red: '#c22f3b'
};

const textColorOf = (settings) => TEXT_COLORS[settings && settings.bubble ? settings.bubble.textColor : ''] || TEXT_COLORS.ink;
const bubblePaletteOf = (settings, alerting) =>
  alerting ? (settings.bubble && settings.bubble.alertColor) || 'crimson' : (settings.bubble && settings.bubble.color) || 'gem';

// 气泡描边与文字颜色：警示期间用警示色，其余用用户选的气泡颜色
function postBubbleTheme(settings, alerting) {
  return overlay.post(
    {
      type: 'bubble.theme',
      body: PALETTE_BODIES[bubblePaletteOf(settings, alerting === true)],
      text: textColorOf(settings),
      outline: settings.bubble && settings.bubble.outline === true
    },
    'bubble'
  );
}

const WORK_WARNING_MS = 3000;
// 与 pages/bubble.js 的 TYPE_MS 保持一致
const TYPE_MS_PER_CHAR = 45;

// 触发节奏
// 连击合并：最后一次点击后等这么久再出气泡，期间的点击并入同一轮
const TAP_MERGE_MS = 240;
// 回前台问候的防抖：短时间内多次切换只问候一次
const GREET_COOLDOWN_MS = 30 * 1000;
const IDLE_MINUTES = 30;
const WHISPER_SECONDS_DEFAULT = 60;
const CASUAL_LINE_CATEGORIES = new Set(['random', 'morning', 'evening', 'late_night']);

let lastActivity = Date.now();
let tapBatchCount = 0;
let tapBatchTimer = null;
let workingTimer = null;
let idleTimer = null;
let sleepTimer = null;
let sleepSeq = 0;
let sleepQueueAt = 0;
let whisperTimer = null;
let lastIdleAt = 0;
let sleeping = false;
let lastGreetAt = 0;
let lastWhisperAt = 0;
let lastFlingAt = 0;
let lastBootSayAt = 0;

function touch() {
  lastActivity = Date.now();
  queueSleepSchedule();
}

function queueSleepSchedule() {
  const now = Date.now();
  if (now - sleepQueueAt < 1000) return;
  sleepQueueAt = now;
  void scheduleSleep();
}

// 按闲置时长精确调度入睡，30 秒档位不必等到下一次轮询
async function scheduleSleep() {
  const seq = (sleepSeq += 1);
  if (sleepTimer !== null) {
    clearTimeout(sleepTimer);
    sleepTimer = null;
  }
  const settings = await read();
  if (seq !== sleepSeq || !settings.sleep.enabled) return;
  const wait = settings.sleep.afterMin * 60 * 1000 - (Date.now() - lastActivity);
  if (wait <= 0) {
    void trySleep();
    return;
  }
  sleepTimer = setTimeout(() => {
    sleepTimer = null;
    void trySleep();
  }, wait);
}

async function trySleep() {
  if (sleeping) return;
  // 计时到点待确认期间保持醒目，不入睡也不半掩
  if (timerAlertActive) return;
  // AI 正在干活时不能睡：思考/工具/余韵阶段都不入睡
  if (busy || runStartedAt > 0) return;
  const settings = await read();
  if (!settings.sleep.enabled) return;
  if (Date.now() - lastActivity < settings.sleep.afterMin * 60 * 1000) {
    void scheduleSleep();
    return;
  }
  logStatus('idle.sleep', { afterMin: settings.sleep.afterMin, idleSec: Math.round((Date.now() - lastActivity) / 1000) });
  await setSleeping(true);
}

function hourCategory() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 18 && hour < 23) return 'evening';
  if (hour >= 23 || hour < 5) return 'late_night';
  return 'random';
}

// 分类取词：优先使用用户在配置页覆盖的台词，否则用内置池；每池洗牌后逐句取完再重洗
const lineBags = new Map();

function shuffledIndices(length) {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function pickFromPool(key, pool) {
  if (!Array.isArray(pool) || pool.length === 0) return '……';
  if (pool.length === 1) return pool[0];
  const sig = pool.join('\u0001');
  let bag = lineBags.get(key);
  if (!bag || bag.sig !== sig) {
    bag = { sig, order: shuffledIndices(pool.length), index: 0 };
    lineBags.set(key, bag);
  }
  if (bag.index >= bag.order.length) {
    bag.order = shuffledIndices(pool.length);
    bag.index = 0;
  }
  return pool[bag.order[bag.index++]];
}

function lineProgressFor(settings) {
  const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
  const out = {};
  const prefix = body + ':';
  lineBags.forEach(function (bag, key) {
    if (key.indexOf(prefix) !== 0) return;
    out[key.slice(prefix.length)] = { seen: bag.index, total: bag.order.length };
  });
  return out;
}

function tapPool(settings) {
  const custom = settings && settings.lineSets ? settings.lineSets.tap : null;
  if (Array.isArray(custom) && custom.length > 0) return custom;
  return settings && settings.behavior && Array.isArray(settings.behavior.lines) ? settings.behavior.lines : [];
}

export function pickFor(category, settings) {
  const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
  const custom = settings && settings.lineSets ? settings.lineSets[category] : null;
  const pools = linesFor(body);
  const pool = category === 'tap' ? tapPool(settings) : Array.isArray(custom) && custom.length > 0 ? custom : pools[category];
  return pickFromPool(body + ':' + category, pool);
}

async function sayFromPool(category, holdMs) {
  if (timerAlertActive) return false;
  if (sleeping && category !== 'sleep' && category !== 'wake') return false;
  if (CASUAL_LINE_CATEGORIES.has(category) && (busy || runStartedAt > 0 || statusBubbleShowing())) return false;
  const settings = await read();
  return showSayLine(pickFor(category, settings), holdMs || 3000, 'say', category);
}

// 甩动可能同时被拖动距离与页面速度两次上报，1.5 秒内只播一次
function sayFling() {
  const now = Date.now();
  if (now - lastFlingAt < 1500) return;
  lastFlingAt = now;
  void sayFromPool('fling', 3000);
}

// 插件重装/重启只会走 hooks.boot，开机问候要在这里说；与 enabled 去重
function sayBootLine() {
  const now = Date.now();
  if (now - lastBootSayAt < 5000) return;
  lastBootSayAt = now;
  void sayFromPool('boot', 3000);
}

async function setSleeping(on, silent) {
  if (sleeping === on) return;
  sleeping = on;
  if (sleepTimer !== null) {
    clearTimeout(sleepTimer);
    sleepTimer = null;
  }
  sleepSeq += 1;
  const settings = await read();
  if (overlay.status().petId === null) await overlay.ensure(settings);
  let posted = await overlay.post({ type: 'sleep', sleeping: on });
  if (!posted) {
    await overlay.ensure(settings);
    posted = await overlay.post({ type: 'sleep', sleeping: on });
  }
  logStatus('sleep', { on, posted, petId: overlay.status().petId });
  if (!on) void scheduleSleep();
  if (silent) return;
  if (settings.behavior.statusBubble === false) return;
  await sayFromPool(on ? 'sleep' : 'wake', 2600);
}
async function wakeForTool() {
  if (sleeping) await setSleeping(false, true);
}

async function syncWhisper() {
  if (whisperTimer !== null) {
    clearInterval(whisperTimer);
    whisperTimer = null;
  }
  const settings = await read();
  const whisper = settings.whisper || {};
  if (!whisper.enabled) return;
  const seconds = Number(whisper.intervalSec) > 0 ? Number(whisper.intervalSec) : WHISPER_SECONDS_DEFAULT;
  const intervalMs = seconds * 1000;
  // 定时器按半个间隔检查，避免 1 秒级间隔被拉长
  whisperTimer = setInterval(() => {
    const now = Date.now();
    if (busy || runStartedAt > 0 || statusBubbleShowing()) return;
    if (now - lastActivity < intervalMs) return;
    if (now - lastWhisperAt < intervalMs) return;
    lastWhisperAt = now;
    void sayFromPool('random', 3000);
  }, Math.max(1000, Math.round(intervalMs / 2)));
}

async function startWorkingLoop() {
  stopWorkingLoop();
  const settings = await read();
  const sec = Number(settings.behavior ? settings.behavior.workingSec : 0);
  if (!(sec > 0)) return;
  workingTimer = setInterval(() => {
    if (!busy) return;
    void sayFromPool('working', 3000);
  }, sec * 1000);
}

function stopWorkingLoop() {
  if (workingTimer !== null) {
    clearInterval(workingTimer);
    workingTimer = null;
  }
}

function startIdleLoop() {
  if (idleTimer !== null) return;
  idleTimer = setInterval(() => {
    const now = Date.now();
    void (async () => {
      const settings = await read();
      logStatus('idle.tick', {
        idleSec: Math.round((now - lastActivity) / 1000),
        afterMin: settings.sleep.afterMin,
        sleeping,
        enabled: settings.sleep.enabled
      });
      if (settings.sleep.enabled && !timerAlertActive && !busy && runStartedAt <= 0 && !sleeping && now - lastActivity >= settings.sleep.afterMin * 60 * 1000) {
        await setSleeping(true);
        return;
      }
      if (sleeping) return;
      if (busy || runStartedAt > 0 || statusBubbleShowing()) return;
      if (now - lastActivity < IDLE_MINUTES * 60 * 1000) return;
      if (now - lastIdleAt < IDLE_MINUTES * 60 * 1000) return;
      lastIdleAt = now;
      await sayFromPool(hourCategory(), 3000);
    })();
  }, 10 * 1000);
}

function stopIdleLoop() {
  if (idleTimer !== null) {
    clearInterval(idleTimer);
    idleTimer = null;
  }
}

const WAITING_TOOLS = ['askUserQuestion'];

const SPECIAL_TOOL_KEYS = ['mcp', 'plugin', 'fallback'];

const toolHints = new Map();

function hintFromArguments(toolName, params) {
  if (!params || typeof params !== 'object') return '';
  const read = (key) => (typeof params[key] === 'string' ? params[key] : '');
  let raw = '';
  if (toolName === 'bash' || toolName === 'terminal') raw = read('command');
  else if (toolName === 'webfetch') raw = read('url');
  else if (toolName === 'search' || toolName === 'websearch') raw = read('query') || read('pattern');
  else raw = read('path') || read('file') || read('query') || read('command') || read('pattern');
  if (raw.length === 0) return '';
  const base = raw.split(/[\\/]/).pop() || raw;
  return base.trim().slice(0, 22);
}

function logStatus(kind, detail) {
  statusLog.push({ at: new Date().toISOString(), kind, ...detail });
  if (statusLog.length > 300) statusLog.shift();
  void hostCall('host.fs.write', {
    path: 'data://status-log.json',
    content: JSON.stringify(statusLog, null, 2)
  }).catch(() => {});
}

function hashText(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

// 宿主在同一个模型请求内部重试时不会发 request.started/finished，只能靠
// 同一 URL、同一请求体在短时间内重复发出识别重试。
// 重试期间整体切成警示色，直到取消/终止或下一轮思考开始
async function applyPetPalette() {
  const settings = await read();
  if (overlay.status().petId === null) await overlay.ensure(settings);
  const alerting = retryPaletteOn || timerAlertActive;
  const name = alerting ? settings.alertPalette : settings.palette;
  const sentPet = await overlay.post({ type: 'palette', name });
  const sentBubble = await postBubbleTheme(settings, alerting);
  logStatus('palette', {
    retry: retryPaletteOn,
    alert: timerAlertActive,
    name,
    sentPet,
    sentBubble,
    petId: overlay.status().petId,
    bubbleId: overlay.status().bubbleId
  });
  // 页面刚重建或消息丢失时重发一次，与 tools.palette 的做法一致
  setTimeout(() => {
    void overlay.post({ type: 'palette', name });
  }, 150);
}

async function setRetryPalette(on) {
  if (on === retryPaletteOn) return;
  retryPaletteOn = on;
  await applyPetPalette();
}

function noteHttpAttempt(payload) {
  if (retrySuppressed || runStartedAt <= 0) return;
  const body = payload && payload.body;
  if (typeof body !== 'string') return;
  if (body.indexOf('"messages"') < 0 && body.indexOf('"input"') < 0) return;
  const key = (payload.url || '') + '|' + body.length + '|' + hashText(body);
  const now = Date.now();
  if (key === httpRetryKey && now - httpRetryAt < 180000) {
    httpRetryCount += 1;
    retryCount = httpRetryCount;
    retryLabel = '服务端错误';
    runPhase = 'retry';
    requestStartedAt = now;
    void setRetryPalette(true);
    logStatus('http.retry', { count: httpRetryCount });
    void (async () => {
      const settings = await read();
      if (settings.behavior.statusBubble === false) return;
      await pushStatus(runStateLine(settings), 0);
    })();
  } else {
    httpRetryKey = key;
    httpRetryCount = 0;
  }
  logStatus('http.attempt', {
    url: payload && payload.url,
    length: body.length,
    hash: key.slice(-8),
    retry: httpRetryCount
  });
  httpRetryAt = now;
}

function formatSeconds(value) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

// 宿主上报的请求耗时可能在事件顶层，也可能包在 payload / data 里
function pickDuration(args) {
  if (!args || typeof args !== 'object') return NaN;
  if (typeof args.durationMs === 'number') return args.durationMs;
  const nested = args.payload || args.data;
  return nested && typeof nested.durationMs === 'number' ? nested.durationMs : NaN;
}

function formatElapsed(ms) {
  const total = Math.max(0, ms / 1000);
  if (total < 60) return formatSeconds(total) + ' 秒';
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return seconds === 0 ? minutes + ' 分' : minutes + ' 分 ' + formatSeconds(seconds) + ' 秒';
}

function fillTemplate(template, data) {
  const source = typeof template === 'string' ? template : '';
  if (source.length === 0) return '';
  return source
    .replace(/\{elapsed\}/g, data && data.elapsed !== undefined ? String(data.elapsed) : '')
    .replace(/\{count\}/g, data && data.count !== undefined ? String(data.count) : '')
    .replace(/\{action\}/g, data && data.action ? String(data.action) : '')
    .replace(/\{error\}/g, data && data.error ? String(data.error) : '')
    .replace(/\s*·\s*$/, '')
    .trim();
}

// 状态类台词固定取第一句作模板，支持 {elapsed} / {count} / {action}
function stateTemplate(category, settings) {
  const custom = settings && settings.lineSets ? settings.lineSets[category] : null;
  if (Array.isArray(custom) && custom.length > 0 && typeof custom[0] === 'string') return custom[0];
  const pool = linesFor(settings && settings.body)[category];
  return Array.isArray(pool) && pool.length > 0 ? pool[0] : '';
}

function latestActiveTool() {
  let last = null;
  for (const tool of activeTools.values()) last = tool;
  return last;
}

function isMainScope(args) {
  return !args || args.scope === undefined || args.scope === 'main';
}

// 模式与 sessionId 只随 agent 事件下发，用户切换模式本身不触发事件
function noteRunContext(args) {
  if (args && typeof args.sessionId === 'string' && args.sessionId.length > 0) sessionId = args.sessionId;
  const mode = args && typeof args.mode === 'string' ? args.mode.toUpperCase() : '';
  if (MODE_LINES[mode] !== undefined) currentMode = mode;
}

function thinkingElapsedText() {
  // 计时只从本次 request.started 算；没有在途请求时用上一次请求的官方时长，
  // 不能回退到 runStartedAt，否则会把准备、工具间隔都算成「思考」。
  // 等待用户确认（授权弹窗）的时间要扣掉，不算进思考耗时。
  if (requestStartedAt > 0) {
    const now = Date.now();
    const activeWait = waitingApproval && approvalWaitSince > 0 ? now - approvalWaitSince : 0;
    const spent = Math.max(0, now - requestStartedAt - approvalWaitAccum - activeWait);
    return formatElapsed(spent);
  }
  return lastRequestElapsed;
}

// 次数已在第二行单独展示，工具行只留动作；用户自定义模板里的旧次数后缀也去掉
function stripToolCount(text) {
  return String(text).replace(/\s*·?\s*第\s*\d+\s*次调用工具\s*$/, '').trim();
}

function runStateLine(settings) {
  let body = '';
  if (runPhase === 'retry') {
    activeStateCategory = 'ws_retry';
    const elapsed = requestStartedAt > 0 ? thinkingElapsedText() : lastRequestElapsed;
    body = fillTemplate(stateTemplate('ws_retry', settings), {
      error: retryLabel,
      count: retryCount,
      elapsed
    });
  } else if (runPhase === 'tool' || runPhase === 'waiting') {
    const tool = latestActiveTool();
    if (tool) {
      const category = runPhase === 'waiting' ? 'ws_waiting' : 'ws_working';
      activeStateCategory = category;
      body = stripToolCount(
        fillTemplate(stateTemplate(category, settings), { count: runToolCount, action: tool.action })
      );
      if (body === '') body = tool.action;
    }
  }
  if (body === '') {
    activeStateCategory = runPhase === 'done' ? 'ws_result' : 'ws_thinking';
    body =
      runPhase === 'done'
        ? ''
        : fillTemplate(stateTemplate('ws_thinking', settings), { elapsed: thinkingElapsedText() });
  }
  // 思考段的最终文案在结束时会被拿来当「上一个动作」
  if (runPhase === 'thinking') lastThinkingBody = body;
  // 运行期间：模式 / 总用时 / 调用工具次数 / 分隔符 / 动作区
  if (runStartedAt > 0) {
    const lines = [];
    if (MODE_LINES[currentMode] !== undefined) lines.push(MODE_LINES[currentMode]);
    lines.push('总用时 ' + formatElapsed(Date.now() - runStartedAt));
    lines.push('调用工具 ' + runToolCount + ' 次');
    lines.push(TOOL_HISTORY_DIVIDER);
    // 授权弹窗期间动作区只留提示，用户选完再恢复行动展示
    if (waitingApproval) {
      activeStateCategory = 'ws_waiting';
      lines.push(voice().approval);
    } else {
      const totalLines = Math.max(1, Math.min(5, Math.round(Number(settings.behavior.statusLines) || 2)));
      const history = totalLines > 1 ? prevActionLines.slice(-(totalLines - 1)) : [];
      history.forEach(function (line) {
        lines.push(line);
      });
      lines.push(body);
    }
    return lines.join('\n');
  }
  return body;
}

function toolLabel(labels, key) {
  const custom = labels && typeof labels[key] === 'string' ? labels[key].trim() : '';
  return custom.length > 0 ? custom : DEFAULT_TOOL_LABELS[key];
}

function toolStatusBase(toolName, labels) {
  if (typeof toolName !== 'string' || toolName.length === 0) return toolLabel(labels, 'fallback');
  if (DEFAULT_TOOL_LABELS[toolName]) return toolLabel(labels, toolName);
  // 宿主与配置文件里的工具名大小写不统一（如 Bash/bash），逐项忽略大小写比对
  const lower = toolName.toLowerCase();
  for (const key of Object.keys(DEFAULT_TOOL_LABELS)) {
    if (SPECIAL_TOOL_KEYS.indexOf(key) >= 0) continue;
    if (key.toLowerCase() === lower) return toolLabel(labels, key);
  }
  if (toolName.indexOf('mcp__') === 0) {
    const name = toolName.split('__')[1] || '';
    return toolLabel(labels, 'mcp').replace(/\{name\}/g, name);
  }
  if (toolName.indexOf('plugin__') === 0) {
    const name = toolName.split('__')[1] || '';
    return toolLabel(labels, 'plugin').replace(/\{name\}/g, name);
  }
  return toolLabel(labels, 'fallback');
}

function toolActionText(toolName, hint, labels) {
  const base = toolStatusBase(toolName, labels);
  const detail = typeof hint === 'string' && hint.length > 0 ? ' · ' + hint.slice(0, 14) : '';
  return base + detail;
}

function errorLabel(args) {
  const code = args && (args.errorCode || args.stopReason);
  const text = typeof code === 'string' ? code.trim().slice(0, 12) : '';
  return text.length > 0 ? '服务端错误 ' + text : '服务端错误';
}

// 授权弹窗没有 hook：Build 的工具确认、Plan 的计划确认都走 listApprovals，运行期间轮询
async function refreshApproval() {
  if (sessionId.length === 0) return;
  if (currentMode !== 'BUILD' && currentMode !== 'PLAN') {
    waitingApproval = false;
    return;
  }
  let pending = false;
  try {
    const res = await hostCall('host.chat.listApprovals', { sessionId });
    pending = !!(res && (res.tool || res.plan));
  } catch (error) {
    pending = false;
  }
  if (pending === waitingApproval) return;
  const now = Date.now();
  if (pending) {
    approvalWaitSince = now;
  } else if (approvalWaitSince > 0) {
    approvalWaitAccum += now - approvalWaitSince;
    approvalWaitSince = 0;
  }
  waitingApproval = pending;
  logStatus('approval', { waiting: pending, mode: currentMode });
  const settings = await read();
  await pushStatus(runStateLine(settings), 0);
}

function startStatusTicker() {
  if (statusTicker !== null) {
    clearInterval(statusTicker);
    statusTicker = null;
  }
  statusTicker = setInterval(() => {
    // 运行期间每秒刷新，首行总用时持续走动，不只在思考阶段
    if (runStartedAt <= 0) return;
    void (async () => {
      const settings = await read();
      if (chatVisible) void overlay.post({ type: 'tool.run', run: runSnapshot() }, 'chat');
      if (settings.behavior.statusBubble === false) return;
      await refreshApproval();
      await pushStatus(runStateLine(settings), 0);
    })();
  }, 1000);
}

function stopStatusTicker() {
  if (statusTicker !== null) {
    clearInterval(statusTicker);
    statusTicker = null;
  }
}

const busyNow = () => busy || Date.now() < previewUntil;

function pluginError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

async function pushState() {
  await overlay.post({ type: 'state', busy: busyNow() || statusBubbleShowing() });
}

async function pushSettings() {
  const settings = await read();
  await overlay.postSettings(settings);
  await postBubbleTheme(settings, retryPaletteOn || timerAlertActive);
  return settings;
}

function clearHold() {
  if (holdTimer !== null) {
    clearTimeout(holdTimer);
    holdTimer = null;
  }
}

// 一轮结束后不立刻变回空闲：等 holdMs 让"收尾"有个余韵
async function scheduleHold() {
  clearHold();
  const settings = await read();
  if (settings.work.holdMs <= 0) {
    busy = false;
    await pushState();
    touch();
    return;
  }
  holdTimer = setTimeout(() => {
    holdTimer = null;
    busy = false;
    void pushState();
    // 一轮结束才算一次新的闲置起点，之后再按设置入睡
    touch();
  }, settings.work.holdMs);
}

async function syncEnabled() {
  const settings = await read();
  if (!settings.enabled) {
    cancelPetRetry();
    await hideBubble();
    await overlay.closeAll();
    writeStatusFile({ sizePct: settings.sizePct });
    return { ok: true, visible: false };
  }
  const result = await overlay.ensure(settings);
  writeStatusFile({ sizePct: settings.sizePct });
  if (result.ok) cancelPetRetry();
  else schedulePetRetry(true, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
  return { ok: result.ok, visible: result.ok, error: result.error };
}

async function applyVisibility(next) {
  await patch({ enabled: next });
  return syncEnabled();
}

/* ── 工具面板 ── */

let toolTimer = null;
let toolTimerMinutes = 0;
let toolTimerEndsAt = 0;
let toolTimerPaused = false;
let toolTimerRemainingMs = 0;
let timerBubbleTimer = null;
let timerBubbleShowing = false;
let alertPending = false;
let timerAlertActive = false;
// 任务完成 / 出错的强提醒状态：done 短闪、error 持续到点击
let taskAlertActive = false;
let taskAlertKind = '';

function runSnapshot() {
  const tool = latestActiveTool();
  return {
    running: runStartedAt > 0,
    phase: runPhase,
    action: tool ? tool.action : '',
    elapsedSec: runStartedAt > 0 ? Math.floor((Date.now() - runStartedAt) / 1000) : 0,
    tools: runToolCount,
    sleeping
  };
}

async function postToolState() {
  const settings = await read();
  await overlay.post(
    {
      type: 'tool.state',
      timerActive: toolTimerMinutes > 0,
      timerMinutes: toolTimerMinutes,
      timerPaused: toolTimerPaused,
      palette: settings.palette,
      petVisible: overlay.status().petId !== null,
      settings,
      version: PLUGIN_VERSION,
      run: runSnapshot(),
      pos: petPos,
      edge: petEdge,
      snaps: snapCount
    },
    'chat'
  );
}

async function pushToolState(text) {
  let spoken = false;
  if (chatVisible && !alertPending && typeof text === 'string' && text.length > 0) {
    spoken = await showSayLine(text, 1800, 'state');
  }
  await postToolState();
  if (!spoken && typeof text === 'string' && text.length > 0) {
    await overlay.post({ type: 'tool.toast', text }, 'chat');
  }
}

function timerText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = (m < 10 ? '0' : '') + m;
  const ss = (s < 10 ? '0' : '') + s;
  return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
}

function clearTimerBubbleTick() {
  if (timerBubbleTimer !== null) {
    clearInterval(timerBubbleTimer);
    timerBubbleTimer = null;
  }
}

async function hideTimerBubble() {
  clearTimerBubbleTick();
  if (!timerBubbleShowing) return;
  timerBubbleShowing = false;
  if (statusShownText.indexOf(voice().countdown.split('{time}')[0]) === 0) await hideBubble();
}

async function paintTimerBubble() {
  if (toolTimerEndsAt <= 0) return;
  const left = toolTimerEndsAt - Date.now();
  if (left <= 0) return;
  timerBubbleShowing = true;
  await showStatusBubble(voice().countdown.replace('{time}', timerText(left)), 0);
}

async function syncTimerBubble() {
  clearTimerBubbleTick();
  const settings = await read();
  const active = toolTimerEndsAt > 0 || (toolTimerPaused && toolTimerRemainingMs > 0);
  const enabled =
    settings.behavior.timerBubble === true && settings.behavior.statusBubble !== false && active;
  if (!enabled) {
    await hideTimerBubble();
    return;
  }
  if (toolTimerPaused) {
    timerBubbleShowing = true;
    await showStatusBubble(voice().countdownPaused.replace('{time}', timerText(toolTimerRemainingMs)), 0);
    return;
  }
  await paintTimerBubble();
  timerBubbleTimer = setInterval(() => {
    void paintTimerBubble();
  }, 1000);
}

function clearToolTimer() {
  if (toolTimer !== null) {
    clearTimeout(toolTimer);
    toolTimer = null;
  }
  toolTimerMinutes = 0;
  toolTimerEndsAt = 0;
  toolTimerPaused = false;
  toolTimerRemainingMs = 0;
  clearTimerBubbleTick();
  void hideTimerBubble();
}

function onToolTimerDone() {
  toolTimer = null;
  toolTimerMinutes = 0;
  toolTimerEndsAt = 0;
  toolTimerPaused = false;
  toolTimerRemainingMs = 0;
  clearTimerBubbleTick();
  timerBubbleShowing = false;
  alertPending = true;
  void (async () => {
    // 到点进入持续警报：本体与气泡转红，直到点击确认
    if (sleeping) await setSleeping(false, true);
    await setTimerAlert(true);
    const settings = await read();
    const line = pickFor('timer_done', settings);
    await pushToolState(voice().timerDone);
    if (settings.behavior.statusBubble !== false) {
      await showSayLine(line, 0, 'say');
      await postBubbleTheme(settings, true);
      await overlay.post({ type: 'bubble.alert', on: true }, 'bubble');
    }
  })();
}

async function setTimerAlert(on) {
  if (timerAlertActive === on) return;
  timerAlertActive = on;
  await applyPetPalette();
  await overlay.post(on ? { type: 'alert', ms: 0 } : { type: 'alert', active: false });
  await overlay.post({ type: 'bubble.alert', on }, 'bubble');
  if (!on) void scheduleSleep();
}

async function clearTimerAlert() {
  const wasActive = timerAlertActive;
  alertPending = false;
  await setTimerAlert(false);
  if (wasActive) await hideBubble();
}

// 任务完成 / 出错强提醒：error 持续红直到点击，done 短闪 3s；与计时 alert 共用本体 alert 通道
async function setTaskAlert(kind, on) {
  if (on) {
    taskAlertActive = true;
    taskAlertKind = kind;
    if (kind === 'error') {
      await overlay.post({ type: 'alert', ms: 0 });
      await overlay.post({ type: 'bubble.alert', on: true }, 'bubble');
    } else {
      await overlay.post({ type: 'alert', ms: 3000 });
    }
  } else {
    taskAlertActive = false;
    taskAlertKind = '';
    await overlay.post({ type: 'alert', active: false });
    await overlay.post({ type: 'bubble.alert', on: false }, 'bubble');
  }
}

async function clearTaskAlert() {
  if (!taskAlertActive) return;
  await setTaskAlert('', false);
}

function armToolTimer(ms) {
  const duration = Math.max(0, Number(ms) || 0);
  toolTimerPaused = false;
  toolTimerRemainingMs = 0;
  toolTimerEndsAt = Date.now() + duration;
  toolTimerMinutes = duration / 60000;
  toolTimer = setTimeout(onToolTimerDone, duration);
}

async function pauseToolTimer() {
  if (toolTimer === null || toolTimerEndsAt <= 0) return;
  const left = Math.max(0, toolTimerEndsAt - Date.now());
  clearTimeout(toolTimer);
  toolTimer = null;
  toolTimerPaused = true;
  toolTimerRemainingMs = left;
  toolTimerEndsAt = 0;
  toolTimerMinutes = left / 60000;
  clearTimerBubbleTick();
  if (timerBubbleShowing) {
    await showStatusBubble(voice().countdownPaused.replace('{time}', timerText(left)), 0);
  }
  await postToolState();
}

async function resumeToolTimer() {
  if (!toolTimerPaused || toolTimerRemainingMs <= 0) return;
  armToolTimer(toolTimerRemainingMs);
  await syncTimerBubble();
  await postToolState();
}

async function startToolTimer(seconds) {
  clearToolTimer();
  await clearTimerAlert();
  if (!(seconds > 0)) {
    await pushToolState(voice().timerCancelled);
    return;
  }
  armToolTimer(seconds * 1000);
  const label =
    seconds >= 3600
      ? Math.floor(seconds / 3600) + ' 小时 ' + Math.round((seconds % 3600) / 60) + ' 分钟'
      : seconds >= 60
        ? Math.round(seconds / 60) + ' 分钟'
        : seconds + ' 秒';
  await pushToolState(voice().timerStarted.replace('{label}', label));
  await syncTimerBubble();
}

/* ── 对话 ── */

let chatVisible = false;
let bubbleReady = false;
let bubbleVisible = false;
// 气泡页自报的实际窗口框，配置页诊断用
let bubbleBoxReport = null;

async function openChat() {
  const settings = await read();
  const created = await overlay.ensureChat(settings);
  if (!created.ok) return false;
  // 先置位：页面加载后会立即 chat.ready，此时必须已认作“我们开的窗”
  chatVisible = true;
  if (created.created) await overlay.setVisible('chat', false);
  await overlay.setVisible('chat', true);
  chatVisible = true;
  await avoidPetArea();
  await overlay.post({ type: 'chat.open' }, 'chat');
  return true;
}

// 窗口比内容大（四周留白给倾斜与发光扩散），气泡与避让按本体的可视矩形算
function petVisualRect() {
  const base = currentPetPos();
  if (base === null) return null;
  const scale = Math.min(base.width / SIZE_BASE.width, base.height / SIZE_BASE.height);
  const width = CONTENT_BASE.width * scale;
  const height = CONTENT_BASE.height * scale;
  // 页面在贴边时把内容抵住屏幕边（不再居中），气泡要按同一偏移算
  let x = base.x + (base.width - width) / 2;
  if (petEdge === 'left') x = base.x;
  else if (petEdge === 'right') x = base.x + base.width - width;
  let y = base.y + (base.height - height) / 2;
  if (petEdge === 'top') y = base.y;
  else if (petEdge === 'bottom') y = base.y + base.height - height;
  return {
    x,
    y,
    width,
    height
  };
}

// 气泡固定贴在本体上方；窗口若压住这块区域就把窗口挪到空处，避免遮住气泡
async function avoidPetArea() {
  const box = overlay.boxOf('chat');
  const pet = petVisualRect();
  if (box === null || pet === null) return;
  const bubble = bubbleDims((await read()).bubble.sizePct);
  const left = Math.min(pet.x, pet.x + pet.width / 2 - bubble.width / 2) - 8;
  const right = Math.max(pet.x + pet.width, pet.x + pet.width / 2 + bubble.width / 2) + 8;
  const top = pet.y - bubble.height - 8;
  const bottom = pet.y + pet.height + 8;
  const overlapX = box.x < right && box.x + box.width > left;
  const overlapY = box.y < bottom && box.y + box.height > top;
  if (!overlapX || !overlapY) return;
  const aboveY = top - box.height - 12;
  const targetY = aboveY > 8 ? aboveY : bottom + 12;
  await overlay.move('chat', 0, targetY - box.y);
}

async function closeChat() {
  // 让页面回到透明态：宿主可能把旧窗口原样恢复出来，画着东西就会闪一下
  await overlay.post({ type: 'chat.hide' }, 'chat');
  const result = await overlay.setVisible('chat', false);
  // ids 丢了也要能关：进程重启后残留的窗口只能按 surface 关
  if (!result.ok) await overlay.closeSurface('chat');
  chatVisible = false;
}

/* ── 气泡 ── */

function clearSayTimer() {
  if (sayTimer !== null) {
    clearTimeout(sayTimer);
    sayTimer = null;
  }
}

function clearBubbleHide() {
  if (bubbleHideTimer !== null) {
    clearTimeout(bubbleHideTimer);
    bubbleHideTimer = null;
  }
}

function currentPetPos() {
  // 只用页面上报的 dp 坐标；overlay.boxOf 是屏幕像素，不能用来摆气泡
  return petPos;
}

// 重载后页面还没上报位置时，等它报到再弹气泡，避免气泡落在屏幕右下角
let petPosWait = null;
function ensurePetPos(timeoutMs = 2000) {
  if (petPos !== null) return Promise.resolve(true);
  if (petPosWait === null) {
    petPosWait = new Promise((resolve) => {
      const startedAt = Date.now();
      const tick = () => {
        if (petPos !== null) {
          petPosWait = null;
          resolve(true);
          return;
        }
        if (Date.now() - startedAt > timeoutMs) {
          petPosWait = null;
          resolve(false);
          return;
        }
        setTimeout(tick, 50);
      };
      tick();
    });
  }
  return petPosWait;
}

function bubblePosition(base, settings) {
  if (base === null) return null;
  const size = bubbleDims(settings.bubble.sizePct);
  // 尾巴要对准本体中心；宿主贴边时会夹紧窗口位置，偏移量按实际差值算
  const clampOffset = (value, limit) => Math.round(Math.min(limit - 16, Math.max(16, value)));
  // 贴左右边时，气泡放到本体另一侧并垂直居中，避免出屏或被本体挤出
  if (petEdge === 'left' || petEdge === 'right') {
    const x = petEdge === 'left' ? base.x + base.width + 4 : base.x - size.width - 4;
    const y = base.y + Math.round((base.height - size.height) / 2);
    return {
      x: Math.round(x),
      y,
      tail: petEdge,
      tailOffset: clampOffset(base.y + base.height / 2 - y, size.height)
    };
  }
  const x = Math.round(base.x + base.width / 2 - size.width / 2);
  const tailOffset = clampOffset(base.x + base.width / 2 - x, size.width);
  // 上方放不下（贴顶或被甩到屏幕顶部）就放到下方，否则气泡会被宿主编到 0 而盖住本体
  if (base.y >= size.height) {
    return { x, y: Math.round(base.y - size.height), tail: 'bottom', tailOffset };
  }
  return { x, y: Math.round(base.y + base.height), tail: 'top', tailOffset };
}

async function showBubble(text, mode, holdMs, token, warn, warnText) {
  if (!(await ensurePetPos())) return false;
  const settings = await read();
  const base = petVisualRect();
  const pos = bubblePosition(base, settings);
  if (pos === null) return false;
  // 在创建前清标记：新页面的 ready 可能很快到，避免把它当成旧状态吞掉
  if (overlay.status().bubbleId === null) bubbleReady = false;
  const created = await overlay.ensureBubble(settings);
  if (!created.ok) return false;
  // 新建窗口先藏再显示，避免闪一个空气泡；已有窗口也补一次显示，防止上一次 hide 后不再出现
  if (created.created) {
    await overlay.setVisible('bubble', false);
    bubbleVisible = false;
  }
  // 新气泡页可能还没加载完，直接 post 会丢掉；等它报到再推
  if (!bubbleReady) await waitBubbleReady(created.created ? 900 : 300);
  if (token && token.kind === 'say' && token.seq !== saySeq) return false;
  if (token && token.kind === 'status' && token.seq !== statusSeq) return false;
  logStatus('bubble.show', { mode, seq: token ? token.seq : 0, text: String(text).slice(0, 24) });
  if (!bubbleVisible) {
    const shown = await overlay.setVisible('bubble', true);
    if (shown.ok) bubbleVisible = true;
  }
  const waitingTool = runPhase === 'waiting' ? latestActiveTool() : null;
  const waitingText = waitingTool && waitingTool.action ? waitingTool.action : '';
  const stateStyle =
    mode === 'state' && activeStateCategory && settings.lineStyles ? settings.lineStyles[activeStateCategory] : null;
  await overlay.post(
    {
      type: 'bubble.show',
      text,
      warn: warn === true,
      warnText: typeof warnText === 'string' && warnText.length > 0 ? warnText : voice().workWarn,
      // 授权确认与等待选择提示要绿色加粗：页面按原文匹配，不依赖具体措辞
      approvalText: voice().approval,
      waitingText,
      stateStyle: stateStyle || null,
      mode,
      holdMs,
      pos: { x: pos.x, y: pos.y },
      tail: pos.tail,
      tailOffset: pos.tailOffset,
      edge: petEdge,
      anchor: base,
      sizePct: settings.bubble.sizePct,
      fontPx: settings.bubble.fontPx,
      bold: settings.bubble.bold === true,
      outline: settings.bubble.outline === true,
      opacity: Number((1 - settings.bubble.transparency / 100).toFixed(2))
    },
    'bubble'
  );
  return true;
}

function waitBubbleReady(timeoutMs = 900) {
  if (bubbleReady) return Promise.resolve(true);
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const tick = () => {
      if (bubbleReady) return resolve(true);
      if (Date.now() - startedAt > timeoutMs) return resolve(false);
      setTimeout(tick, 30);
    };
    tick();
  });
}

async function hideBubble() {
  clearBubbleHide();
  statusShownText = '';
  statusShownWarn = '';
  logStatus('bubble.hide', {});;
  await overlay.post({ type: 'bubble.hide' }, 'bubble');
  await overlay.setVisible('bubble', false);
  bubbleVisible = false;
  void pushState();
}

// 点击本体的台词 / 吸附提示：占用期间优先于工作状态，结束后恢复状态
function typingDuration(text) {
  var count = Array.from(String(text === undefined || text === null ? '' : text)).length;
  return Math.max(0, count - 1) * TYPE_MS_PER_CHAR;
}

async function showSayLine(text, holdMs, mode, source) {
  if (CASUAL_LINE_CATEGORIES.has(source) && (busy || runStartedAt > 0 || statusBubbleShowing())) return false;
  const seq = ++saySeq;
  const raw = Number(holdMs);
  const kind = mode === 'state' ? 'state' : 'say';
  // 台词气泡的展示时长统一走设置；显式传 0 表示一直停着等点击确认
  // 普通台词逐字显示，总时长要含打字时间；打字结束后再停留设定时长
  let duration;
  if (raw === 0) duration = 0;
  else if (kind === 'say') duration = Math.round((await read()).bubble.durationSec * 1000) + typingDuration(text);
  else duration = raw > 0 ? raw : 3000;
  if (seq !== saySeq) return true;
  clearSayTimer();
  clearBubbleHide();
  sayUntil = Date.now() + duration;
  statusShownText = '';
  statusShownWarn = '';
  logStatus('say.line', { kind, duration, seq, source: source || 'ui', text: String(text).slice(0, 24) });
  const shown = await showBubble(text, kind, duration, { kind: 'say', seq });
  // showBubble 要等气泡页 ready，期间可能又来了新台词；过期的调用不能再挂计时器
  if (seq !== saySeq) return true;
  if (!shown) {
    sayUntil = 0;
    return false;
  }
  void pushState();
  if (duration > 0) {
    sayTimer = setTimeout(() => {
      sayTimer = null;
      if (seq !== saySeq) return;
      sayUntil = 0;
      if (pendingStatus.length > 0) void showStatusBubble(pendingStatus, pendingStatusHold, Date.now() < workWarnUntil ? workWarnLine : '');
      else void hideBubble();
    }, duration);
  }
  return true;
}

const EDGE_KEYS = ['left', 'right', 'top', 'bottom'];

function setPetEdge(next, silent) {
  const value = EDGE_KEYS.indexOf(next) >= 0 ? next : null;
  const changed = value !== petEdge;
  petEdge = value;
  if (value !== null && changed) {
    snapCount += 1;
    lastSnap = { at: Date.now(), edge: value };
    // 页面重启后恢复贴边姿势不算一次“吸附”，不抢开机问候的台词；
    // 工作状态气泡显示中同样不弹贴边台词，避免顶掉状态
    if (silent !== true && !statusBubbleShowing()) void sayFromPool('edge', 3000);
  }
  return value;
}

async function pushStatus(text, holdMs) {
  if (timerAlertActive) return;
  const settings = await read();
  const enabled = settings.behavior.statusBubble !== false;
  const value = enabled ? text || '' : '';
  if (value.length > 0) lastStatusBody = value;
  const warnText = value.length > 0 && Date.now() < workWarnUntil ? workWarnLine : '';
  if (value !== lastBubbleLog) {
    lastBubbleLog = value;
    if (runPhase !== 'thinking' || Date.now() - lastBubbleLogAt >= 10000) {
      lastBubbleLogAt = Date.now();
      logStatus('bubble', { phase: runPhase, text: value });
    }
  }
  pendingStatus = value;
  pendingStatusHold = value.length > 0 && holdMs > 0 ? holdMs : 0;
  if (Date.now() < sayUntil) return;
  clearBubbleHide();
  if (value.length === 0) {
    await hideBubble();
    return;
  }
  await showStatusBubble(value, pendingStatusHold, warnText);
}

// 状态气泡：holdMs > 0 时到点自动收起；由台词气泡恢复的状态同样按时收起
async function showStatusBubble(text, holdMs, warnText) {
  const warning = typeof warnText === 'string' ? warnText : '';
  statusHoldMs = holdMs;
  // 同一段文字会从 run.started / request.started 连推多次，已经显示着就不重播
  if (text === statusShownText && warning === statusShownWarn) return;
  const seq = ++statusSeq;
  statusShownText = text;
  statusShownWarn = warning;
  logStatus('status.show', { holdMs, seq, warn: warning.length > 0, text: String(text).slice(0, 24) });
  const shown = await showBubble(text, 'state', 0, { kind: 'status', seq }, warning.length > 0, warning);
  if (!shown && statusShownText === text) {
    statusShownText = '';
    statusShownWarn = '';
  }
  if (shown) void pushState();
  if (shown && holdMs > 0) {
    bubbleHideTimer = setTimeout(() => {
      bubbleHideTimer = null;
      pendingStatus = '';
      pendingStatusHold = 0;
      void hideBubble();
    }, holdMs);
  }
}

function statusBubbleShowing() {
  return bubbleVisible && statusShownText.length > 0;
}

// 工作状态气泡显示时点击/连击：不换台词，只在气泡最上面加一行警告，到时恢复原状态
async function warnWhileWorking(line) {
  workWarnLine = typeof line === 'string' && line.length > 0 ? line : voice().workWarn;
  const now = Date.now();
  // 首次进入警告时记住原状态的收起时长（收尾气泡带 holdMs），警告结束后沿用它
  if (now >= workWarnUntil) workWarnResumeHold = statusHoldMs;
  workWarnUntil = now + WORK_WARNING_MS;
  if (workWarnTimer !== null) clearTimeout(workWarnTimer);
  workWarnTimer = setTimeout(() => {
    workWarnTimer = null;
    workWarnUntil = 0;
    const resumeHold = Math.max(workWarnResumeHold || 0, statusHoldMs);
    workWarnResumeHold = null;
    void (async () => {
      if (!statusBubbleShowing() || lastStatusBody.length === 0) return;
      await pushStatus(lastStatusBody, resumeHold);
    })();
  }, WORK_WARNING_MS);
  if (lastStatusBody.length === 0) return;
  await pushStatus(lastStatusBody, 0);
  logStatus('tap.warn', {});
}

function randomLine(settings) {
  const body = settings && settings.body === 'paimon' ? 'paimon' : 'fairy';
  return pickFromPool(body + ':tap', tapPool(settings));
}

// 单击排一句；连击期间不逐次弹气泡，等最后一次点击后再合并成一句
function queueTapBubbles() {
  tapBatchCount += 1;
  if (tapBatchTimer !== null) clearTimeout(tapBatchTimer);
  tapBatchTimer = setTimeout(() => {
    tapBatchTimer = null;
    void flushTapBubbles();
  }, TAP_MERGE_MS);
}

async function flushTapBubbles() {
  const count = tapBatchCount;
  tapBatchCount = 0;
  logStatus('tap.flush', { count });
  if (count <= 0) return;
  if (count >= 2) {
    await sayFromPool('tap_many', 3000);
    return;
  }
  const settings = await read();
  if (settings.behavior.clickSpeak === false) return;
  await showSayLine(randomLine(settings), 3000, 'say', 'tap');
}

function cancelTapBubbles() {
  if (tapBatchTimer !== null) {
    clearTimeout(tapBatchTimer);
    tapBatchTimer = null;
  }
  tapBatchCount = 0;
}

function writeStatusFile(extra) {
  void hostCall('host.fs.write', {
    path: 'data://overlay-status.json',
    content: JSON.stringify({ status: overlay.status(), metrics, at: Date.now(), ...extra }, null, 2)
  }).catch(() => {});
}

// 首次安装/启用时宿主浮层服务可能还没起来，create 会直接返回 HOST_ERROR。
// hook 必须尽快返回，补建交给这里：成功或用户在设置里关闭桌宠才停。
const PET_RETRY_DELAYS = [800, 1600, 3200, 6400, 12000, 20000, 30000];
let petRetryTimer = null;
let petRetryCount = 0;
let petRetryGreet = false;
let petRetryRunning = false;

function cancelPetRetry() {
  if (petRetryTimer !== null) {
    clearTimeout(petRetryTimer);
    petRetryTimer = null;
  }
  petRetryCount = 0;
  petRetryGreet = false;
}

function schedulePetRetry(greet, minDelay) {
  if (petRetryTimer !== null) return;
  if (greet) petRetryGreet = true;
  const base = PET_RETRY_DELAYS[Math.min(petRetryCount, PET_RETRY_DELAYS.length - 1)];
  const delay = Math.max(base, minDelay || 0);
  petRetryTimer = setTimeout(() => {
    petRetryTimer = null;
    void retryPetOverlay();
  }, delay);
}

async function retryPetOverlay() {
  if (petRetryRunning) return;
  petRetryRunning = true;
  try {
    const settings = await read();
    if (!settings.enabled) {
      cancelPetRetry();
      writeStatusFile({ sizePct: settings.sizePct });
      return;
    }
    if (overlay.status().petId !== null) {
      cancelPetRetry();
      return;
    }
    petRetryCount += 1;
    const result = await overlay.ensure(settings);
    logStatus('overlay.retry', { attempt: petRetryCount, ok: result.ok, error: result.error || null });
    writeStatusFile({ sizePct: settings.sizePct, retry: petRetryCount });
    if (!result.ok) {
      // create 超时说明宿主浮层服务没动静，别频繁重试把坏调用堆起来
      schedulePetRetry(false, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
      return;
    }
    const greet = petRetryGreet;
    cancelPetRetry();
    await overlay.postSettings(settings);
    await applyPetPalette();
    await pushState();
    if (greet) sayBootLine();
  } finally {
    petRetryRunning = false;
  }
}

// 宿主可能在 app.started 之后按需重启插件进程，这时不会再发 boot hook；
// 由页面请求或浮层消息触发惰性初始化，补齐循环与本体补建。
let initialized = false;

async function initialize() {
  if (initialized) return;
  initialized = true;
  startIdleLoop();
  await syncWhisper();
  void scheduleSleep();
  const settings = await read();
  // 进程重启后页面可能不会重报 ready，直接补一次设置，避免本体停在默认配色
  await overlay.postSettings(settings);
  if (settings.enabled && overlay.status().petId === null) schedulePetRetry(false);
}

definePlugin({
  handlers: {
    'hooks.boot': async (args) => {
      const appVersion = args && typeof args.appVersion === 'string' ? args.appVersion : null;
      initialized = true;
      logStatus('boot', { enabled: true, appVersion });
      const settings = await read();
      if (!settings.enabled) {
        writeStatusFile({ sizePct: settings.sizePct, appVersion });
        return { logs: ['fairy disabled in settings'] };
      }
      // 进程重启不会关掉旧窗口：先清掉可能残留的窗口/气泡，避免“本体和窗口同时出现”
      await overlay.closeSurface('chat');
      await overlay.closeSurface('bubble');
      bubbleReady = false;
      bubbleVisible = false;
      chatVisible = false;
      const result = await overlay.ensure(settings);
      writeStatusFile({ sizePct: settings.sizePct, bootAt: Date.now(), appVersion });
      if (result.ok) cancelPetRetry();
      else schedulePetRetry(true, result.error === 'OVERLAY_TIMEOUT' ? 5000 : 0);
      // 位置由页面上报（dp），创建返回的 x/y 是屏幕像素，不能直接用
      // 宿主也可能在本进程起来之后才把上一轮的工具窗恢复出来（页面不重载就不会报到），补一次
      setTimeout(() => {
        if (!chatVisible) void overlay.closeSurface('chat');
      }, 2500);
      startIdleLoop();
      await syncWhisper();
      void scheduleSleep();
      if (result.ok) sayBootLine();
      return { logs: [result.ok ? 'overlay created' : `overlay failed: ${result.error}`] };
    },

    'hooks.enabled': async () => {
      const result = await syncEnabled();
      startIdleLoop();
      await syncWhisper();
      void scheduleSleep();
      if (result.ok) sayBootLine();
      return result;
    },

    'hooks.disabled': async () => {
      cancelPetRetry();
      clearHold();
      clearSayTimer();
      cancelTapBubbles();
      stopStatusTicker();
      void setRetryPalette(false);
      if (sleepTimer !== null) {
        clearTimeout(sleepTimer);
        sleepTimer = null;
      }
      runPhase = '';
      runStartedAt = 0;
      requestStartedAt = 0;
      runToolCount = 0;
      activeTools.clear();
      stopWorkingLoop();
      stopIdleLoop();
      if (whisperTimer !== null) {
        clearInterval(whisperTimer);
        whisperTimer = null;
      }
      if (statusTimer !== null) {
        clearTimeout(statusTimer);
        statusTimer = null;
      }
      sleeping = false;
      clearToolTimer();
      await hideBubble();
      await overlay.closeAll();
      bubbleReady = false;
      writeStatusFile({});
      return { ok: true };
    },

    'hooks.httpBefore': async (args) => {
      noteHttpAttempt(args);
      return {};
    },

    'hooks.runStarted': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      retrySuppressed = false;
      logStatus('run.started', { scope: args && args.scope, runId: args && args.runId, mode: args && args.mode });
      clearHold();
      touch();
      // 开始干活就该醒过来，不能一边弹“正在思考”一边闭着眼
      if (sleeping) await setSleeping(false, true);
      busy = true;
      // 工作开始时收起正在显示的闲聊，避免它压住工作状态气泡
      saySeq += 1;
      clearSayTimer();
      sayUntil = 0;
      await pushState();
      const settings = await read();
      runStartedAt = Date.now();
      // 真正开始思考以 request.started 为准，这里先不启动计时
      requestStartedAt = 0;
      lastRequestElapsed = '0 秒';
      runToolCount = 0;
      retryCount = 0;
      retryLabel = '';
      void setRetryPalette(false);
      httpRetryKey = '';
      httpRetryCount = 0;
      activeTools.clear();
      prevActionLines = [];
      lastThinkingBody = '';
      waitingApproval = false;
      approvalWaitAccum = 0;
      approvalWaitSince = 0;
      runPhase = 'thinking';
      startStatusTicker();
      await pushStatus(runStateLine(settings), 0);
      void startWorkingLoop();
      return { ok: true };
    },

    'hooks.requestStarted': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      retrySuppressed = false;
      logStatus('request.started', { requestId: args && args.requestId });
      if (runStartedAt <= 0) runStartedAt = Date.now();
      requestStartedAt = Date.now();
      approvalWaitAccum = 0;
      approvalWaitSince = 0;
      activeTools.clear();
      runPhase = 'thinking';
      void setRetryPalette(false);
      startStatusTicker();
      const settings = await read();
      await pushStatus(runStateLine(settings), 0);
      return { ok: true };
    },

    'hooks.toolStarted': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      const callId = args && args.callId;
      const name = args && args.toolName;
      const hint = callId && toolHints.has(callId) ? toolHints.get(callId) : '';
      if (callId && toolHints.has(callId)) toolHints.delete(callId);
      logStatus('tool.started', { callId, toolName: name });
      runToolCount += 1;
      const waiting = WAITING_TOOLS.indexOf(name) >= 0;
      const settings = await read();
      activeTools.set(callId || 'tool-' + runToolCount, {
        action: toolActionText(name, hint, settings.toolLabels),
        waiting
      });
      runPhase = waiting ? 'waiting' : 'tool';
      if (runStartedAt <= 0) runStartedAt = Date.now();
      await pushStatus(runStateLine(settings), 0);
      return { ok: true };
    },

    // transform：只读取参数做提示，原样回传
    'hooks.toolBefore': async (args) => {
      const params = args && args.arguments;
      if (!isMainScope(args)) return { arguments: params };
      const callId = args && args.callId;
      const name = args && args.toolName;
      if (callId && typeof name === 'string') {
        const hint = hintFromArguments(name, params);
        if (hint.length > 0) {
          toolHints.set(callId, hint);
          if (toolHints.size > 40) {
            const oldest = toolHints.keys().next().value;
            toolHints.delete(oldest);
          }
        }
      }
      return { arguments: params };
    },

    'hooks.backupExport': async (args) => {
      const settings = await read();
      await hostCall('host.fs.write', {
        path: args.dir + '/global/fairy-settings.json',
        content: JSON.stringify(settings, null, 2)
      });
      return { logs: ['fairy settings exported'] };
    },

    'hooks.backupImport': async (args) => {
      const file = await hostCall('host.fs.read', { path: args.dir + '/global/fairy-settings.json' }).catch(() => null);
      if (file && typeof file.content === 'string') {
        try {
          await write(JSON.parse(file.content));
          invalidate();
        } catch (error) {
          return { logs: ['fairy settings import failed'] };
        }
      }
      return { logs: ['fairy settings restored'] };
    },

    'hooks.requestFinished': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      const settings = await read();
      const measuredMs = requestStartedAt > 0
        ? Math.max(0, Date.now() - requestStartedAt - approvalWaitAccum - (waitingApproval && approvalWaitSince > 0 ? Date.now() - approvalWaitSince : 0))
        : 0;
      const rawDuration = pickDuration(args);
      // 优先用宿主上报的 durationMs（与对话耗时同源），缺失时才用本地实测
      lastRequestElapsed = formatElapsed(
        Number.isFinite(rawDuration) && rawDuration >= 0 ? rawDuration : measuredMs
      );
      requestStartedAt = 0;
      const status = typeof (args && args.status) === 'string' ? args.status : '';
      logStatus('request.finished', {
        status,
        errorCode: args && args.errorCode,
        stopReason: args && args.stopReason,
        durationMs: args && args.durationMs,
        measuredMs,
        inputTokens: args && args.inputTokens
      });
      if (status === 'error') {
        retryCount += 1;
        retryLabel = errorLabel(args);
        runPhase = 'retry';
        requestStartedAt = Date.now();
        void setRetryPalette(true);
        if (settings.behavior.statusBubble !== false) {
          await pushStatus(runStateLine(settings), 0);
        }
      } else if (status === 'cancelled') {
        retryCount = 0;
        retryLabel = '';
        void setRetryPalette(false);
      } else {
        retryCount = 0;
        retryLabel = '';
        void setRetryPalette(false);
        if (settings.behavior.statusBubble !== false && (runPhase === 'thinking' || runPhase === 'retry')) {
          runPhase = 'done';
          // 思考结束作为上一个动作加入历史，当前状态行等下一步（工具 / 完成）刷新
          pushPrevAction(fillTemplate(stateTemplate('ws_result', settings), { elapsed: lastRequestElapsed }));
          lastThinkingBody = '';
          await pushStatus(runStateLine(settings), 0);
        }
      }
      return { ok: true };
    },

    'hooks.toolFinished': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      logStatus('tool.finished', {
        callId: args && args.callId,
        toolName: args && args.toolName,
        status: args && args.status,
        durationMs: args && args.durationMs
      });
      const callId = args && args.callId;
      let finished = null;
      if (callId && activeTools.has(callId)) {
        finished = activeTools.get(callId);
        activeTools.delete(callId);
      } else if (activeTools.size > 0) {
        const first = activeTools.keys().next().value;
        finished = activeTools.get(first);
        activeTools.delete(first);
      }
      if (finished) pushPrevAction(finished.action);
      if (!busy) {
        runPhase = '';
        return { ok: true };
      }
      const remaining = latestActiveTool();
      if (remaining) {
        runPhase = remaining.waiting ? 'waiting' : 'tool';
      } else {
        runPhase = 'thinking';
        // 工具结束后到下一次 request.started 之间先按此刻起算，避免显示整轮耗时
        requestStartedAt = Date.now();
        startStatusTicker();
      }
      const settings = await read();
      await pushStatus(runStateLine(settings), 0);
      return { ok: true };
    },

    'hooks.runFinished': async (args) => {
      if (!isMainScope(args)) return { ok: true };
      noteRunContext(args);
      logStatus('run.finished', { status: args && args.status, errorCode: args && args.errorCode, toolCalls: args && args.toolCalls });
      await scheduleHold();
      stopWorkingLoop();
      stopStatusTicker();
      const status = args && args.status;
      const settings = await read();
      const total = formatElapsed(runStartedAt > 0 ? Date.now() - runStartedAt : 0);
      const line =
        status === 'error'
          ? fillTemplate(stateTemplate('ws_error', settings), { elapsed: total })
          : status === 'cancelled'
            ? fillTemplate(voice().cancelled, { elapsed: total })
            : fillTemplate(stateTemplate('ws_success', settings), { elapsed: total });
      activeStateCategory = status === 'error' ? 'ws_error' : status === 'cancelled' ? '' : 'ws_success';
      runPhase = '';
      runStartedAt = 0;
      requestStartedAt = 0;
      runToolCount = 0;
      retryCount = 0;
      retryLabel = '';
      retrySuppressed = true;
      void setRetryPalette(false);
      activeTools.clear();
      prevActionLines = [];
      lastThinkingBody = '';
      waitingApproval = false;
      await pushStatus(line, 2600);
      if (settings.behavior.taskAlert === true && status !== 'cancelled') {
        await setTaskAlert(status === 'error' ? 'error' : 'done', true);
      }
      return { ok: true };
    },

    'overlay.message': async (args) => {
      void initialize();
      const payload = args && typeof args.payload === 'object' && args.payload !== null ? args.payload : {};
      const type = typeof payload.type === 'string' ? payload.type : '';

      if (type === 'pet.ready' || type === 'bubble.ready') {
        if (type === 'pet.ready' && timerAlertActive) {
          await overlay.post({ type: 'alert', ms: 0 });
          await applyPetPalette();
        }
        if (type === 'bubble.ready' && timerAlertActive) {
          await overlay.post({ type: 'bubble.alert', on: true }, 'bubble');
        }
        if (type === 'bubble.ready') bubbleReady = true;
        if (type === 'pet.ready')
          logStatus('pet.ready', {
            v: payload.v || null,
            fling: payload.fling === true,
            petId: overlay.status().petId
          });
        await pushSettings();
        await pushState();
        return { ok: true };
      }

      if (type === 'pet.settings') {
        logStatus('settings.applied', payload);
        return { ok: true };
      }

      if (type === 'pet.tap') {
        touch();
        logStatus('pet.tap', { edge: payload.edge || null, sleeping });
        if (payload.pos && payload.pos.width > 0 && payload.pos.height > 0) {
          petPos = {
            x: Number(payload.pos.x),
            y: Number(payload.pos.y),
            width: Number(payload.pos.width),
            height: Number(payload.pos.height)
          };
          setPetEdge(payload.edge, true);
        }
        if (alertPending) {
          await clearTimerAlert();
          await hideBubble();
          await showSayLine(voice().ackLater, 2600, 'state');
          return { ok: true };
        }
        if (taskAlertActive && taskAlertKind === 'error') {
          await clearTaskAlert();
          await hideBubble();
          await showSayLine(voice().taskErrorCleared, 2600, 'state');
          return { ok: true };
        }
        if (sleeping) {
          await setSleeping(false);
          return { ok: true };
        }
        const settings = await read();
        if (settings.behavior.clickSpeak === false) return { ok: true };
        // 工作状态气泡显示时不换台词，只在气泡顶部加警告行
        if (statusBubbleShowing()) {
          await warnWhileWorking();
          return { ok: true };
        }
        queueTapBubbles();
        return { ok: true };
      }

      if (type === 'pet.tool') {
        touch();
        if (payload.pos && payload.pos.width > 0 && payload.pos.height > 0) {
          petPos = {
            x: Number(payload.pos.x),
            y: Number(payload.pos.y),
            width: Number(payload.pos.width),
            height: Number(payload.pos.height)
          };
          setPetEdge(payload.edge, true);
        }
        if (chatVisible) {
          await closeChat();
          return { ok: true };
        }
        const opened = await openChat();
        if (opened) await pushToolState('');
        return { ok: true };
      }

      if (type === 'pet.toolClose') {
        touch();
        await closeChat();
        return { ok: true };
      }

      if (type === 'chat.ready') {
        // 页面会主动报到：我们没打算打开它，说明是宿主恢复的残留窗口
        if (!chatVisible) {
          await overlay.closeSurface('chat');
          return { ok: true };
        }
        await overlay.post({ type: 'chat.open' }, 'chat');
        await pushToolState('');
        return { ok: true };
      }

      if (type === 'tool.say') {
        touch();
        await wakeForTool();
        const settings = await read();
        await showSayLine(randomLine(settings), 3000, 'say');
        return { ok: true };
      }

      if (type === 'tool.timer') {
        touch();
        await wakeForTool();
        const seconds = Number(payload.seconds) > 0 ? Number(payload.seconds) : Number(payload.minutes) * 60 || 0;
        await startToolTimer(seconds);
        return { ok: true };
      }

      if (type === 'tool.timerControl') {
        touch();
        const action = typeof payload.action === 'string' ? payload.action : '';
        if (action === 'pause') {
          await pauseToolTimer();
        } else if (action === 'resume') {
          await resumeToolTimer();
        } else if (action === 'extend') {
          const secs = Number(payload.seconds) > 0 ? Number(payload.seconds) : 60;
          if (toolTimerPaused) {
            if (toolTimerRemainingMs > 0) toolTimerRemainingMs += secs * 1000;
          } else if (toolTimerEndsAt > 0) {
            toolTimerEndsAt += secs * 1000;
            if (toolTimer !== null) clearTimeout(toolTimer);
            toolTimer = setTimeout(onToolTimerDone, Math.max(0, toolTimerEndsAt - Date.now()));
          } else {
            return { ok: true };
          }
          const label =
            secs >= 3600
              ? Math.floor(secs / 3600) + ' 小时 ' + Math.round((secs % 3600) / 60) + ' 分钟'
              : secs >= 60
                ? Math.round(secs / 60) + ' 分钟'
                : secs + ' 秒';
          if (toolTimerPaused) {
            if (timerBubbleShowing) {
              await showStatusBubble(voice().countdownPaused.replace('{time}', timerText(toolTimerRemainingMs)), 0);
            }
          } else {
            await syncTimerBubble();
          }
          await pushToolState(voice().timerExtended.replace('{label}', label));
        } else if (action === 'due') {
          if (toolTimerPaused || toolTimerEndsAt > 0) {
            if (toolTimer !== null) {
              clearTimeout(toolTimer);
              toolTimer = null;
            }
            onToolTimerDone();
          }
        } else if (action === 'cancel') {
          clearToolTimer();
          await pushToolState(voice().timerCancelled);
        }
        return { ok: true };
      }

      if (type === 'tool.palette') {
        touch();
        await wakeForTool();
        const settings = await read();
        const requested =
          typeof payload.name === 'string' && PALETTE_IDS.indexOf(payload.name) >= 0 ? payload.name : null;
        const next = requested || PALETTE_IDS[(PALETTE_IDS.indexOf(settings.palette) + 1) % PALETTE_IDS.length];
        const updated = await patch({ palette: next });
        // 本体与气泡都要刷新：palette 消息驱动本体，postSettings 携带完整设置
        await overlay.post({ type: 'palette', name: next });
        await overlay.postSettings(updated);
        await postBubbleTheme(updated, retryPaletteOn || timerAlertActive);
        setTimeout(() => {
          void overlay.post({ type: 'palette', name: next });
        }, 150);
        await pushToolState(voice().palette.replace('{name}', PALETTE_NAMES[next]));
        void showSayLine(voice().palette.replace('{name}', PALETTE_NAMES[next]), 2000, 'state');
        return { ok: true };
      }

      if (type === 'tool.body') {
        touch();
        await wakeForTool();
        const settings = await read();
        const requested = typeof payload.body === 'string' && BODY_IDS.indexOf(payload.body) >= 0 ? payload.body : null;
        const next = requested || (settings.body === 'paimon' ? 'fairy' : 'paimon');
        if (next === settings.body) return { ok: true, body: next };
        const updated = await setBody(next);
        // 两个本体的尺寸可能不同：尺寸变了走重建，避免窗口沿用旧尺寸
        if (updated.sizePct !== settings.sizePct) {
          const rebuilt = await overlay.recreate(updated);
          if (!rebuilt.ok) await overlay.applySettings(updated);
        } else await overlay.applySettings(updated);
        await overlay.postSettings(updated);
        await postBubbleTheme(updated, retryPaletteOn || timerAlertActive);
        await applyPetPalette();
        // 换本体视作重新开机：用新本体的开机台词问候一次
        const greeted = await sayFromPool('boot', 3000);
        if (greeted) lastBootSayAt = Date.now();
        await pushToolState('');
        return { ok: true, body: next };
      }

      if (type === 'tool.reset') {
        touch();
        const updated = await resetAll();
        await overlay.close('bubble');
        bubbleVisible = false;
        const rebuilt = await overlay.recreate(updated);
        if (!rebuilt.ok) await overlay.applySettings(updated);
        await overlay.postSettings(updated);
        await postBubbleTheme(updated, retryPaletteOn || timerAlertActive);
        await applyPetPalette();
        pendingStatus = '';
        await hideBubble();
        await pushToolState(voice().saved);
        return { ok: rebuilt.ok, settings: updated, overlay: overlay.status(), error: rebuilt.error };
      }

      if (type === 'tool.toggle') {
        touch();
        const key = payload.key;
        const settings = await read();
        if (key === 'whisper') {
          await patch({ whisper: { ...settings.whisper, enabled: settings.whisper.enabled !== true } });
          await syncWhisper();
        } else if (key === 'statusBubble') {
          await patch({
            behavior: { ...settings.behavior, statusBubble: settings.behavior.statusBubble === false }
          });
        } else if (key === 'sleep') {
          await patch({ sleep: { ...settings.sleep, enabled: settings.sleep.enabled === false } });
        }
        await overlay.postSettings(await read());
        await pushToolState(voice().updated);
        return { ok: true };
      }

      if (type === 'tool.stop') {
        touch();
        try {
          const sessions = await hostCall('host.chat.listSessions', { limit: 1 });
          const first = sessions && Array.isArray(sessions.sessions) ? sessions.sessions[0] : null;
          if (!first || !first.id) {
            await pushToolState(voice().noSession);
          } else {
            await hostCall('host.chat.stop', { sessionId: first.id });
            await pushToolState(voice().stopRequested);
          }
        } catch (error) {
          await pushToolState(voice().stopFailed.replace('{error}', error && error.message ? error.message : '未知原因'));
        }
        return { ok: true };
      }

      if (type === 'tool.resetpos') {
        touch();
        await wakeForTool();
        await overlay.post({ type: 'resetpos' }, 'pet');
        await pushToolState(voice().resetPos);
        return { ok: true };
      }

      if (type === 'tool.visible') {
        touch();
        const wantVisible = payload.visible === true;
        if (wantVisible) {
          const settings = await read();
          await overlay.ensure(settings);
          await pushToolState(voice().shown);
        } else {
          await overlay.close('pet');
          await hideBubble();
          await pushToolState(voice().hidden);
        }
        return { ok: true };
      }

      if (type === 'tool.set') {
        touch();
        const current = await read();
        const patchValue = payload.patch && typeof payload.patch === 'object' ? payload.patch : null;
        if (patchValue !== null) {
          const updated = await write({ ...current, ...patchValue });
          const needsWhisper = Object.prototype.hasOwnProperty.call(patchValue, 'whisper');
          if (needsWhisper) await syncWhisper();
          if (patchValue.sizePct !== undefined && updated.sizePct !== current.sizePct) {
            const rebuilt = await overlay.recreate(updated);
            if (!rebuilt.ok) await overlay.applySettings(updated);
          } else {
            await overlay.applySettings(updated);
          }
          await overlay.postSettings(updated);
          if (patchValue.bubble && updated.bubble.sizePct !== current.bubble.sizePct) {
            await overlay.close('bubble');
            bubbleVisible = false;
          }
          if (updated.behavior.statusBubble === false) {
            pendingStatus = '';
            pendingStatusHold = 0;
            await hideBubble();
          }
          if (patchValue.behavior && Object.prototype.hasOwnProperty.call(patchValue.behavior, 'timerBubble')) {
            await syncTimerBubble();
          }
        }
        await pushToolState(voice().saved);
        return { ok: true };
      }

      if (type === 'chat.close') {
        await closeChat();
        return { ok: true };
      }

      if (type === 'pet.wake') {
        touch();
        if (sleeping) await setSleeping(false);
        return { ok: true };
      }

      if (type === 'pet.appstate') {
        metricsLog.push({
          at: Date.now(),
          event: 'appstate',
          foreground: payload.foreground === true,
          visuals: payload.visuals && typeof payload.visuals === 'object' ? payload.visuals : null
        });
        if (metricsLog.length > 20) metricsLog.shift();
        void hostCall('host.fs.write', {
          path: 'data://metrics-log.json',
          content: JSON.stringify(metricsLog, null, 2)
        }).catch(() => {});
        if (payload.foreground === true) {
          touch();
          const settings = await read();
          // 回到前台时本体可能还在睡，问候会被 sayFromPool 的睡眠检查吞掉；先静默唤醒
          if (sleeping) await setSleeping(false, true);
          if (settings.greet.enabled && Date.now() - lastGreetAt > GREET_COOLDOWN_MS) {
            const spoken = await sayFromPool(hourCategory(), 3000);
            if (spoken) lastGreetAt = Date.now();
          }
        }
        return { ok: true };
      }

      if (type === 'pet.pos' && payload.pos) {
        touch();
        const pos = payload.pos;
        if (pos.width > 0 && pos.height > 0) {
          petPos = {
            x: Number(pos.x),
            y: Number(pos.y),
            width: Number(pos.width),
            height: Number(pos.height)
          };
        }
        setPetEdge(payload.edge, payload.restored === true);
        return { ok: true };
      }

      if (type === 'pet.fling') {
        touch();
        const pos = payload.pos;
        if (pos && pos.width > 0 && pos.height > 0) {
          petPos = {
            x: Number(pos.x),
            y: Number(pos.y),
            width: Number(pos.width),
            height: Number(pos.height)
          };
          setPetEdge(payload.edge, true);
        }
        logStatus('pet.fling', { pos: petPos, edge: petEdge, working: statusBubbleShowing() });
        // 工作状态气泡显示中甩动：不换甩飞台词，只在气泡顶部加一行驳回警告
        if (statusBubbleShowing()) {
          await warnWhileWorking(voice().workFlingWarn);
          return { ok: true };
        }
        sayFling();
        return { ok: true };
      }

      if (type === 'bubble.diag') {
        logStatus('bubble.diag', payload.diag || null);
        return { ok: true };
      }

      if (type === 'bubble.box') {
        const box = payload.box;
        if (box && Number.isFinite(Number(box.width)) && Number.isFinite(Number(box.height))) {
          bubbleBoxReport = {
            x: Number(box.x) || 0,
            y: Number(box.y) || 0,
            width: Number(box.width) || 0,
            height: Number(box.height) || 0
          };
        }
        return { ok: true };
      }

      if (type === 'pet.diag') {
        logStatus('pet.diag', payload.diag || null);
        return { ok: true };
      }

      if (type === 'pet.edge') {
        setPetEdge(payload.edge);
        return { ok: true };
      }

      if (type === 'pet.paletteApplied') {
        metricsLog.push({ at: Date.now(), event: 'paletteApplied', name: payload.name });
        if (metricsLog.length > 20) metricsLog.shift();
        void hostCall('host.fs.write', {
          path: 'data://metrics-log.json',
          content: JSON.stringify(metricsLog, null, 2)
        }).catch(() => {});
        return { ok: true };
      }

      if (type === 'pet.sleepApplied') {
        logStatus('sleep.applied', { sleeping: payload.sleeping === true });
        return { ok: true };
      }

      if (type === 'pet.metrics') {
        metrics = payload.metrics && typeof payload.metrics === 'object' ? payload.metrics : null;
        if (metrics !== null) {
          metricsLog.push({ at: Date.now(), ...metrics });
          if (metricsLog.length > 20) metricsLog.shift();
          void hostCall('host.fs.write', {
            path: 'data://metrics-log.json',
            content: JSON.stringify(metricsLog, null, 2)
          }).catch(() => {});
        }
        return { ok: true };
      }

      return { ok: false, message: 'UNKNOWN_MESSAGE' };
    },

    'chat.open': async () => {
      const ok = await openChat();
      return { ok };
    },

    'config.debug': async (args) => {
      logStatus('config.debug', args && typeof args === 'object' ? args : {});
      return { ok: true };
    },

    'config.get': async () => {
      void initialize();
      const settings = await read();
      // 补建交给后台：页面请求不能等宿主浮层服务
      if (settings.enabled && overlay.status().petId === null) schedulePetRetry(false);
      void hostCall('host.fs.write', {
        path: 'data://overlay-status.json',
        content: JSON.stringify({
          status: overlay.status(),
          metrics,
          at: Date.now(),
          sizePct: settings.sizePct,
          petPos,
          petBox: overlay.boxOf('pet'),
          petEdge,
          snapCount,
          lastSnap
        }, null, 2)
      }).catch(() => {});
      return {
        settings,
        overlay: overlay.status(),
        size: { base: SIZE_BASE, min: SIZE_RANGE.min, max: SIZE_RANGE.max, current: dimsFor(settings.sizePct) },
        bubbleSize: { base: BUBBLE_BASE, current: bubbleDims(settings.bubble.sizePct) },
        bubbleBox: bubbleBoxReport || overlay.boxOf('bubble'),
        palettes: PALETTE_IDS,
        lineDefaults: lineDefaultsFor(settings),
        lineProgress: lineProgressFor(settings),
        toolDefaults: DEFAULT_TOOL_LABELS,
        toolItems: TOOL_LABEL_ITEMS,
        metrics,
        petPos,
        petBox: overlay.boxOf('pet'),
        petEdge,
        snapCount,
        lastSnap,
        statusLog: statusLog.slice(-50),
        metricsLog: metricsLog.slice(-20)
      };
    },

    'config.progress': async () => {
      const settings = await read();
      return { lineProgress: lineProgressFor(settings) };
    },

    'config.body': async (args) => {
      const previous = await read();
      const settings = await setBody(args && typeof args.body === 'string' ? args.body : '');
      // 换本体是主动操作，睡着也要醒过来，并重置空闲计时，否则会立刻又睡回去
      touch();
      if (sleeping) await setSleeping(false, true);
      // 两份配置的尺寸可能不同：尺寸变了走重建，与 config.set 保持一致
      if (settings.sizePct !== previous.sizePct) {
        const rebuilt = await overlay.recreate(settings);
        if (!rebuilt.ok) await overlay.applySettings(settings);
      } else await overlay.applySettings(settings);
      if (settings.bubble.sizePct !== previous.bubble.sizePct) {
        await overlay.close('bubble');
        bubbleVisible = false;
      }
      await overlay.postSettings(settings);
      await postBubbleTheme(settings, retryPaletteOn || timerAlertActive);
      await applyPetPalette();
      // 换本体视作重新开机：用新本体的开机台词问候一次（同一本体不重复）
      if (settings.enabled && settings.body !== previous.body) {
        const greeted = await sayFromPool('boot', 3000);
        if (greeted) lastBootSayAt = Date.now();
      }
      logStatus('body.switched', { body: settings.body, petId: overlay.status().petId });
      return {
        ok: true,
        settings,
        lineDefaults: lineDefaultsFor(settings),
        lineProgress: lineProgressFor(settings),
        toolDefaults: DEFAULT_TOOL_LABELS,
        toolItems: TOOL_LABEL_ITEMS,
        overlay: overlay.status(),
        bubbleSize: { base: BUBBLE_BASE, current: bubbleDims(settings.bubble.sizePct) },
        bubbleBox: bubbleBoxReport || overlay.boxOf('bubble'),
        metrics,
        petPos,
        petBox: overlay.boxOf('pet'),
        petEdge,
        snapCount
      };
    },

    'config.set': async (args) => {
      const previous = await read();
      const settings = await write(args && typeof args.settings === 'object' ? args.settings : null);

      // 尺寸变化走重建：overlay.update 与 create 在宿主侧对同一尺寸的处理不一致，重建能保证与手动重建同尺寸
      const sizeChanged = settings.sizePct !== previous.sizePct;
      const bubbleSizeChanged = settings.bubble.sizePct !== previous.bubble.sizePct;
      if (!settings.enabled) {
        await hideBubble();
        await overlay.closeAll();
      } else if (!previous.enabled) {
        await overlay.ensure(settings);
      } else if (sizeChanged) {
        const rebuilt = await overlay.recreate(settings);
        if (!rebuilt.ok) await overlay.applySettings(settings);
      } else await overlay.applySettings(settings);

      // 气泡尺寸变了就关掉旧窗口，下次弹气泡按新尺寸重建，避免第一次显示沿用旧尺寸
      if (bubbleSizeChanged) {
        await overlay.close('bubble');
        bubbleVisible = false;
      }

      await overlay.postSettings(settings);
      logStatus('settings.posted', { fling: settings.behavior.fling, petId: overlay.status().petId });
      await postBubbleTheme(settings, retryPaletteOn || timerAlertActive);
      if (settings.palette !== previous.palette) {
        void showSayLine(voice().palette.replace('{name}', PALETTE_NAMES[settings.palette]), 2000, 'state');
      }
      if (!settings.behavior.statusBubble) {
        pendingStatus = '';
        pendingStatusHold = 0;
        await hideBubble();
      }
      await syncWhisper();
      if (settings.behavior.timerBubble !== previous.behavior.timerBubble) await syncTimerBubble();
      void scheduleSleep();
      return { ok: true, settings, overlay: overlay.status(), bubbleSize: { base: BUBBLE_BASE, current: bubbleDims(settings.bubble.sizePct) }, bubbleBox: bubbleBoxReport || overlay.boxOf('bubble'), petPos, petBox: overlay.boxOf('pet'), petEdge, snapCount };
    },

    'config.reset': async () => {
      const settings = await resetAll();
      // 气泡尺寸回到默认后旧窗口尺寸不再匹配，关掉让下次按新尺寸重建
      await overlay.close('bubble');
      bubbleVisible = false;
      const rebuilt = await overlay.recreate(settings);
      if (!rebuilt.ok) await overlay.applySettings(settings);
      await overlay.postSettings(settings);
      await postBubbleTheme(settings, retryPaletteOn || timerAlertActive);
      pendingStatus = '';
      await hideBubble();
      writeStatusFile({ sizePct: settings.sizePct, resetAt: Date.now() });
      return { ok: rebuilt.ok, settings, overlay: overlay.status(), bubbleSize: { base: BUBBLE_BASE, current: bubbleDims(settings.bubble.sizePct) }, bubbleBox: bubbleBoxReport || overlay.boxOf('bubble'), petPos, petBox: overlay.boxOf('pet'), petEdge, snapCount, error: rebuilt.error };
    },

    'overlay.recreate': async () => {
      const settings = await read();
      const result = await overlay.recreate(settings);
      await overlay.postSettings(settings);
      await pushState();
      writeStatusFile({ sizePct: settings.sizePct });
      return { ok: result.ok, overlay: overlay.status(), petPos, petBox: overlay.boxOf('pet'), petEdge, snapCount, error: result.error };
    },

    'tools.say': async (args) => {
      const settings = await read();
      const given = typeof args.text === 'string' ? args.text.trim().slice(0, 200) : '';
      const text = given.length > 0 ? given : randomLine(settings);
      const shown = await showSayLine(text);
      if (!shown) throw pluginError(overlay.status().lastError || 'OVERLAY_NOT_VISIBLE', '桌宠浮层不可用');
      return { ok: true, text };
    },

    'tools.palette': async (args) => {
      const name = PALETTE_IDS.indexOf(args.name) >= 0 ? args.name : null;
      if (name === null) throw pluginError('PALETTE_UNKNOWN', `未知配色：${args.name}`);
      const settings = await patch({ palette: name });
      await overlay.ensure(settings);
      await overlay.postSettings(settings);
      await postBubbleTheme(settings, retryPaletteOn || timerAlertActive);
      return { ok: true, palette: name };
    },

    'tools.visible': async (args) => {
      const visible = typeof args.visible === 'boolean' ? args.visible : !overlay.status().petId;
      const result = await applyVisibility(visible);
      return { ok: result.ok, visible: result.visible, error: result.error };
    },

    'tools.preview': async (args) => {
      const raw = Number(args && args.seconds);
      const seconds = Number.isFinite(raw) ? Math.min(120, Math.max(1, raw)) : 30;
      const settings = await read();
      if (!settings.enabled) throw pluginError('OVERLAY_DISABLED', '桌宠已在设置中关闭');
      await overlay.ensure(settings);
      previewUntil = Date.now() + seconds * 1000;
      if (previewTimer !== null) clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        previewTimer = null;
        previewUntil = 0;
        void pushState();
      }, seconds * 1000);
      await pushState();
      return { ok: true, seconds };
    }
  }
});
