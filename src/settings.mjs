import { hostCall } from '@jieapi/plugin-sdk';
import { DEFAULT_TOOL_LABELS } from './toolLabels.mjs';
import { LINES, linesFor } from './lines.mjs';
import { LEGACY_TAP } from './legacyLines.mjs';

const SETTINGS_PATH = 'data://settings.json';

// 本体窗口基准：204×196（内容 156×140 居中，四周留白给倾斜与发光扩散，避免外框被窗口切掉）
export const SIZE_BASE = { width: 204, height: 196 };
// 内容基准：实际绘制的区域，页面按它居中
export const CONTENT_BASE = { width: 156, height: 140 };
// 气泡窗口基准 156×86，固定按 70% 渲染，不随本体缩放
// 高 94 = 气泡 86 + 底部 8px 留给指向本体的尾巴
// 气泡窗口基准 156×94，按设置里的百分比渲染；高度由气泡页按台词行数上报后调整
// 94 只是初始高度（86 内容 + 8 与本体之间的空隙）
export const BUBBLE_BASE = { width: 156, height: 94 };
export const BUBBLE_SIZE_RANGE = { min: 70, max: 130 };
export const BUBBLE_FONT_RANGE = { min: 8, max: 18 };
// 说话气泡的展示时长（秒）；只作用于台词气泡，AI 工作状态气泡不受影响
export const BUBBLE_DURATION_RANGE = { min: 0.1, max: 5 };
// 气泡透明度百分比：0 完全不透明，80 最透
export const BUBBLE_TRANSPARENCY_RANGE = { min: 0, max: 80 };
export const DEFAULT_BUBBLE = { sizePct: 70, fontPx: 11.5, durationSec: 5, bold: true, transparency: 30, color: 'gem', alertColor: 'crimson', textColor: 'ink', outline: false };
// 对话窗口基准尺寸（dp）
export const CHAT_SIZE = { width: 300, height: 300 };
export const SIZE_RANGE = { min: 35, max: 130 };
const LEGACY_SIZE_PCT = { small: 90, medium: 100, large: 118 };

export const dimsFor = (pct) => ({
  width: Math.round((SIZE_BASE.width * pct) / 100),
  height: Math.round((SIZE_BASE.height * pct) / 100)
});

export const bubbleDims = (pct = DEFAULT_BUBBLE.sizePct) => ({
  width: Math.round((BUBBLE_BASE.width * pct) / 100),
  height: Math.round((BUBBLE_BASE.height * pct) / 100)
});

export const PALETTE_IDS = ['gem', 'sakura', 'celadon', 'amber', 'mono', 'crimson'];
// 台词文字颜色：气泡页按 id 映射具体色值
export const TEXT_COLOR_IDS = ['ink', 'blue', 'violet', 'green', 'orange', 'red'];
// 状态类每句可选的颜色（红橙黄绿蓝靛紫）
export const STATE_COLOR_IDS = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'purple'];
// 本体形象：fairy 为插件原创 Fairy，paimon 为同人简化绘制的派蒙
export const BODY_IDS = ['fairy', 'paimon'];
const VISIBILITY_POLICIES = ['always', 'foreground', 'background'];

const obj = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

// 共享项：与本体无关，两个本体共用一份
function defaultShared() {
  return {
    enabled: true,
    visibilityPolicy: 'always',
    behavior: {
      clickSpeak: true,
      statusBubble: true,
      // 状态气泡动作区总行数（当前状态 + 之前动作），1–5
      statusLines: 2,
      timerBubble: false,
      // 完成 / 出错时给强提醒（出错持续红、完成短闪）
      taskAlert: false,
      edgeHide: true,
      fling: true,
      lockPos: false,
      // 松手后是否自动吸附到屏幕边缘
      edgeSnap: true,
      // 工作陪聊间隔（秒）：AI 连续工作时多久冒一句；0 关闭
      workingSec: 300
    },
    whisper: { enabled: false, intervalSec: 60 },
    sleep: { enabled: true, afterMin: 10 },
    greet: { enabled: true },
    work: { holdMs: 2600 },
    art: { opacity: 1 },
    bubble: { ...DEFAULT_BUBBLE },
    // 工具动作文案覆盖：键为工具名（含 mcp/plugin/fallback），缺省时使用内置
    toolLabels: {}
  };
}

// 个体项：尺寸、配色、浮动、眨眼、特效与台词，按本体各存一份
function defaultProfile(body) {
  const paimon = body === 'paimon';
  return {
    sizePct: paimon ? 50 : 35,
    palette: 'gem',
    motion: { bobPx: 6, bobSec: 3.6, tilt: 0 },
    blink: { sec: 5.2, jitterPct: 40, doubleChance: 0.22 },
    // 位图本体没有眼皮和扫描光
    work: { halfEye: !paimon, scan: !paimon },
    // 外框虚线：开启后在本体周围显示内容区范围
    art: { outline: false },
    // 披风摆动（仅派蒙有动画资源）
    cape: { enabled: true },
    // 警示时切换的本体配色，仅 Fairy 立绘会变色
    alertPalette: 'crimson',
    // 位图本体默认关闭花屏与噪点，避免特效糊掉立绘
    performance: { grain: !paimon, glow: true, glitch: !paimon },
    // 单击台词默认取本体自己的内置池
    behavior: { lines: linesFor(paimon ? 'paimon' : 'fairy').tap.slice() },
    // 分类台词覆盖：键为场景 id，缺省时使用本体内置台词库
    lineSets: {},
    // 状态类每句的颜色 / 加粗覆盖：键为状态类 id
    lineStyles: {}
  };
}

// 对外始终是一份扁平设置：main 与配置页不需要知道共享/个体的划分
function flatten(shared, profile, body) {
  return {
    enabled: shared.enabled,
    visibilityPolicy: shared.visibilityPolicy,
    sizePct: profile.sizePct,
    palette: profile.palette,
    body,
    motion: { ...profile.motion },
    blink: { ...profile.blink },
    behavior: { ...shared.behavior, lines: profile.behavior.lines },
    work: { ...shared.work, ...profile.work },
    whisper: { ...shared.whisper },
    sleep: { ...shared.sleep },
    greet: { ...shared.greet },
    art: { ...shared.art, ...profile.art },
    bubble: { ...shared.bubble },
    lineSets: profile.lineSets,
    lineStyles: profile.lineStyles,
    toolLabels: shared.toolLabels,
    performance: { ...profile.performance },
    cape: { ...profile.cape },
    alertPalette: profile.alertPalette
  };
}

export const DEFAULT_SETTINGS = flatten(defaultShared(), defaultProfile('fairy'), 'fairy');

let cache = null;

const num = (value, min, max, fallback) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const pick = (value, allowed, fallback) => (allowed.indexOf(value) >= 0 ? value : fallback);

const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);

function normalizeLineSets(value) {
  const out = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const key of Object.keys(value)) {
    const arr = value[key];
    if (typeof key !== 'string' || key.length === 0 || key.length > 40) continue;
    if (!Array.isArray(arr)) continue;
    const lines = arr
      .filter((line) => typeof line === 'string')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && line.length <= 200)
      .slice(0, 200);
    out[key] = lines;
  }
  return out;
}

function normalizeLineStyles(value) {
  const out = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
    const color = STATE_COLOR_IDS.indexOf(item.color) >= 0 ? item.color : '';
    const bold = item.bold === true;
    if (color.length > 0 || bold) out[key] = { color, bold };
  }
  return out;
}

function normalizeToolLabels(value) {
  const out = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const key of Object.keys(DEFAULT_TOOL_LABELS)) {
    const raw = value[key];
    if (typeof raw !== 'string') continue;
    const text = raw.trim().slice(0, 60);
    if (text.length === 0 || text === DEFAULT_TOOL_LABELS[key]) continue;
    out[key] = text;
  }
  return out;
}

function normalizeLines(value, fallbackLines) {
  if (!Array.isArray(value)) return fallbackLines.slice();
  const lines = value
    .filter((line) => typeof line === 'string')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line.length <= 200)
    .slice(0, 200);
  return lines.length > 0 ? lines : fallbackLines.slice();
}

// 旧版本默认台词只有 10 条（即现默认池的前 10 条）：原样则补全为完整池，改过的保持不动
const LEGACY_LINE_COUNT = 10;

function withLegacyPool(lines, fallbackLines) {
  if (lines.length !== LEGACY_LINE_COUNT) return lines;
  for (let i = 0; i < LEGACY_LINE_COUNT; i += 1) {
    if (lines[i] !== fallbackLines[i]) return lines;
  }
  return fallbackLines.slice();
}

export function normalize(raw) {
  const input = obj(raw);
  const body = pick(input.body, BODY_IDS, 'fairy');
  return flatten(normalizeShared(input), normalizeProfile(input, body), body);
}

function normalizeShared(raw) {
  const input = obj(raw);
  const defaults = defaultShared();
  const behavior = obj(input.behavior);
  const whisper = obj(input.whisper);
  const sleep = obj(input.sleep);
  const greet = obj(input.greet);
  const work = obj(input.work);
  const art = obj(input.art);
  const bubble = obj(input.bubble);
  return {
    enabled: bool(input.enabled, defaults.enabled),
    visibilityPolicy: pick(input.visibilityPolicy, VISIBILITY_POLICIES, defaults.visibilityPolicy),
    behavior: {
      clickSpeak: bool(behavior.clickSpeak, defaults.behavior.clickSpeak),
      statusBubble: bool(behavior.statusBubble, defaults.behavior.statusBubble),
      statusLines: Math.round(num(behavior.statusLines, 1, 5, defaults.behavior.statusLines)),
      timerBubble: bool(behavior.timerBubble, defaults.behavior.timerBubble),
      taskAlert: bool(behavior.taskAlert, defaults.behavior.taskAlert),
      edgeHide: bool(behavior.edgeHide, defaults.behavior.edgeHide),
      fling: bool(behavior.fling, defaults.behavior.fling),
      lockPos: bool(behavior.lockPos, defaults.behavior.lockPos),
      edgeSnap: bool(behavior.edgeSnap, defaults.behavior.edgeSnap),
      workingSec: (() => {
        const sec = Math.round(num(behavior.workingSec, 0, 300, defaults.behavior.workingSec));
        return sec > 0 && sec < 30 ? 30 : sec;
      })()
    },
    whisper: {
      enabled: bool(whisper.enabled, defaults.whisper.enabled),
      // 旧版用分钟（intervalMin），迁移时换算成秒
      intervalSec: num(
        whisper.intervalSec !== undefined
          ? whisper.intervalSec
          : Number(whisper.intervalMin) > 0
            ? Number(whisper.intervalMin) * 60
            : undefined,
        1,
        300,
        defaults.whisper.intervalSec
      )
    },
    sleep: {
      enabled: bool(sleep.enabled, defaults.sleep.enabled),
      afterMin: num(sleep.afterMin, 0.5, 30, defaults.sleep.afterMin)
    },
    greet: { enabled: bool(greet.enabled, defaults.greet.enabled) },
    work: { holdMs: num(work.holdMs, 0, 10000, defaults.work.holdMs) },
    art: { opacity: num(art.opacity, 0.3, 1, defaults.art.opacity) },
    bubble: {
      sizePct: num(bubble.sizePct, BUBBLE_SIZE_RANGE.min, BUBBLE_SIZE_RANGE.max, DEFAULT_BUBBLE.sizePct),
      outline: bool(bubble.outline, DEFAULT_BUBBLE.outline),
      fontPx: num(bubble.fontPx, BUBBLE_FONT_RANGE.min, BUBBLE_FONT_RANGE.max, DEFAULT_BUBBLE.fontPx),
      durationSec: num(
        bubble.durationSec,
        BUBBLE_DURATION_RANGE.min,
        BUBBLE_DURATION_RANGE.max,
        DEFAULT_BUBBLE.durationSec
      ),
      bold: bool(bubble.bold, DEFAULT_BUBBLE.bold),
      transparency: num(
        bubble.transparency,
        BUBBLE_TRANSPARENCY_RANGE.min,
        BUBBLE_TRANSPARENCY_RANGE.max,
        DEFAULT_BUBBLE.transparency
      ),
      color: pick(bubble.color, PALETTE_IDS, DEFAULT_BUBBLE.color),
      alertColor: pick(bubble.alertColor, PALETTE_IDS, DEFAULT_BUBBLE.alertColor),
      textColor: pick(bubble.textColor, TEXT_COLOR_IDS, DEFAULT_BUBBLE.textColor)
    },
    toolLabels: normalizeToolLabels(input.toolLabels)
  };
}

function normalizeProfile(raw, body) {
  const input = obj(raw);
  const defaults = defaultProfile(body);
  const motion = obj(input.motion);
  const blink = obj(input.blink);
  const behavior = obj(input.behavior);
  const work = obj(input.work);
  const performance = obj(input.performance);
  return {
    sizePct: num(
      input.sizePct !== undefined ? input.sizePct : LEGACY_SIZE_PCT[input.size],
      SIZE_RANGE.min,
      SIZE_RANGE.max,
      defaults.sizePct
    ),
    palette: pick(input.palette, PALETTE_IDS, defaults.palette),
    motion: {
      bobPx: num(motion.bobPx, 0, 24, defaults.motion.bobPx),
      // 0 表示不浮动，由页面停掉浮动动画
      bobSec: num(motion.bobSec, 0, 8, defaults.motion.bobSec),
      tilt: num(motion.tilt, -20, 20, defaults.motion.tilt)
    },
    blink: {
      sec: num(blink.sec, 1, 60, defaults.blink.sec),
      jitterPct: num(blink.jitterPct, 0, 90, defaults.blink.jitterPct),
      doubleChance: num(blink.doubleChance, 0, 1, defaults.blink.doubleChance)
    },
    work: {
      halfEye: bool(work.halfEye, defaults.work.halfEye),
      scan: bool(work.scan, defaults.work.scan)
    },
    performance: {
      grain: bool(performance.grain, defaults.performance.grain),
      glow: bool(performance.glow, defaults.performance.glow),
      glitch: bool(performance.glitch, defaults.performance.glitch)
    },
    behavior: {
      lines: (() => {
        const lines = normalizeLines(behavior.lines, defaults.behavior.lines);
        const legacy = LEGACY_TAP[body] || [];
        if (lines.length === legacy.length && lines.every((line, i) => line === legacy[i])) {
          return defaults.behavior.lines.slice();
        }
        return withLegacyPool(lines, defaults.behavior.lines);
      })()
    },
    art: { outline: bool(obj(input.art).outline, defaults.art.outline) },
    cape: { enabled: bool(obj(input.cape).enabled, defaults.cape.enabled) },
    alertPalette: pick(input.alertPalette, PALETTE_IDS, defaults.alertPalette),
    lineSets: normalizeLineSets(input.lineSets),
    lineStyles: normalizeLineStyles(input.lineStyles)
  };
}

export function invalidate() {
  cache = null;
  store = null;
}

// 存储结构：{ rev, body: 当前本体, shared: {...}, profiles: { fairy: {...}, paimon: {...} } }
// 共享项两个本体共用；个体项按本体各存一份。对外仍暴露单份扁平设置（当前本体）
const STORE_REV = 61;
let store = null;
let mutationQueue = Promise.resolve();
let loadingStore = null;

function queueMutation(run) {
  const result = mutationQueue.then(run);
  mutationQueue = result.catch(() => {});
  return result;
}

function normalizeStore(raw) {
  const src = obj(raw);
  const body = pick(src.body, BODY_IDS, 'fairy');
  const profiles = {};
  let shared;
  if (src.shared !== undefined) {
    shared = normalizeShared(src.shared);
    for (const id of BODY_IDS) profiles[id] = normalizeProfile(obj(src.profiles)[id], id);
  } else if (src.profiles !== undefined) {
    // rc.56：每个本体各存一份完整设置。共享项取当前本体那份，个体项各取各的
    const old = obj(src.profiles);
    shared = normalizeShared(old[body]);
    for (const id of BODY_IDS) profiles[id] = normalizeProfile(old[id], id);
  } else {
    // 更早的扁平设置：整体归入 Fairy，派蒙用默认值
    shared = normalizeShared(src);
    profiles.fairy = normalizeProfile(src, 'fairy');
    profiles.paimon = normalizeProfile(null, 'paimon');
  }
  // rc.61：派蒙默认尺寸 35% → 50%，只迁移一次，之后用户改回 35% 不再覆盖
  const rev = Number(src.rev) || 0;
  if (rev < STORE_REV && profiles.paimon.sizePct === 35) profiles.paimon.sizePct = 50;
  return { rev: STORE_REV, body, shared, profiles };
}

async function loadStore() {
  if (store !== null) return store;
  if (loadingStore === null) {
    loadingStore = (async () => {
      try {
        const file = await hostCall('host.fs.read', { path: SETTINGS_PATH });
        store = normalizeStore(JSON.parse(file.content));
      } catch (error) {
        store = normalizeStore(null);
      }
      return store;
    })().finally(() => { loadingStore = null; });
  }
  return loadingStore;
}

async function persist(next) {
  const candidate = { ...next, rev: STORE_REV };
  await hostCall('host.fs.write', { path: SETTINGS_PATH, content: JSON.stringify(candidate, null, 2) });
  store = candidate;
  cache = flatten(store.shared, store.profiles[store.body], store.body);
  return cache;
}

export function activeBody() {
  if (store !== null) return store.body;
  if (cache !== null && (cache.body === 'paimon' || cache.body === 'fairy')) return cache.body;
  return 'fairy';
}

export async function read() {
  if (cache !== null) return cache;
  const loaded = await loadStore();
  cache = flatten(loaded.shared, loaded.profiles[loaded.body], loaded.body);
  return cache;
}

async function writeCurrent(raw) {
  const loaded = await loadStore();
  const input = obj(raw);
  // 本体只由 setBody 切换：普通保存永远写当前本体的个体项
  const body = loaded.body;
  const flat = normalize({ ...input, body });
  return persist({
    body,
    shared: normalizeShared(flat),
    profiles: { ...loaded.profiles, [body]: normalizeProfile(flat, body) }
  });
}

export function write(raw) {
  return queueMutation(() => writeCurrent(raw));
}

export function patch(delta) {
  return queueMutation(async () => {
    const current = await read();
    return writeCurrent({ ...current, ...delta });
  });
}

// 只切当前本体，不动任何一份配置
export function setBody(body) {
  return queueMutation(async () => {
    const loaded = await loadStore();
    const next = pick(body, BODY_IDS, loaded.body);
    return persist({ body: next, shared: loaded.shared, profiles: loaded.profiles });
  });
}

// 重置全部数据：共享项与两份个体配置都回到默认值
export function resetAll() {
  return queueMutation(async () => {
    const loaded = await loadStore();
    const profiles = {};
    for (const id of BODY_IDS) profiles[id] = normalizeProfile(null, id);
    return persist({ body: loaded.body, shared: normalizeShared(null), profiles });
  });
}
