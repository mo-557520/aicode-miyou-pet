import { hostCall } from '@jieapi/plugin-sdk';
import { CHAT_SIZE, bubbleDims, dimsFor, read } from './settings.mjs';

const ids = { pet: null, bubble: null, chat: null };
const boxes = { pet: null, bubble: null, chat: null };
// 同一 surface 的创建串行化：hook、补建循环与页面操作可能同时触发
const pending = { pet: null, bubble: null, chat: null };
let lastError = null;

export function status() {
  return { petId: ids.pet, bubbleId: ids.bubble, chatId: ids.chat, lastError };
}

function rememberBox(surface, info, size) {
  if (!info) return;
  const x = Number(info.x);
  const y = Number(info.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  boxes[surface] = {
    x,
    y,
    width: Number(info.width) || (size ? size.width : 0),
    height: Number(info.height) || (size ? size.height : 0)
  };
}

function describe(error) {
  if (error === null || error === undefined) return 'UNKNOWN_ERROR';
  if (typeof error === 'string') return error;
  if (error.code) return String(error.code);
  if (error.message) return String(error.message);
  return String(error);
}

// 宿主浮层服务未就绪时 create 可能既不返回也不报错；卡住会拖死调用方与 hook，
// 所以给一次上限，超时按失败处理，让补建循环稍后重试。
const CREATE_TIMEOUT_MS = 3000;

function withTimeout(promise, ms, code) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error(code), { code })), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function createSurface(surface, size, settings) {
  if (!settings.enabled || !(await read()).enabled) return { ok: false, created: false, error: 'DISABLED' };
  if (ids[surface] !== null) return { ok: true, overlayId: ids[surface], created: false };
  if (pending[surface] === null) {
    pending[surface] = createSurfaceOnce(surface, size, settings).finally(() => {
      pending[surface] = null;
    });
  }
  return pending[surface];
}

async function createSurfaceOnce(surface, size, settings) {
  try {
    const created = await withTimeout(
      hostCall('host.overlay.create', {
        surface,
        width: size.width,
        height: size.height,
        visibilityPolicy: settings.visibilityPolicy
      }),
      CREATE_TIMEOUT_MS,
      'OVERLAY_TIMEOUT'
    );
    if (!(await read()).enabled) {
      if (created && created.overlayId) await hostCall('host.overlay.close', { overlayId: created.overlayId });
      return { ok: false, created: false, error: 'DISABLED' };
    }
    ids[surface] = created && created.overlayId ? created.overlayId : null;
    rememberBox(surface, created, size);
    lastError = ids[surface] === null ? 'OVERLAY_NO_ID' : null;
    return { ok: ids[surface] !== null, overlayId: ids[surface], created: ids[surface] !== null, error: lastError };
  } catch (error) {
    ids[surface] = null;
    lastError = describe(error);
    // 超时后那次 create 可能还会成功，窗口就失去了 id；稍后按 surface 关一次，避免幽灵窗口
    if (lastError === 'OVERLAY_TIMEOUT') {
      setTimeout(() => {
        // 补建会在至少 5 秒后才重试；这里只清理无人认领的迟到窗口
        if (ids[surface] === null) void closeSurface(surface);
      }, 2000);
    }
    return { ok: false, overlayId: null, error: lastError };
  }
}

export async function ensure(settings) {
  return createSurface('pet', dimsFor(settings.sizePct), settings);
}

export async function ensureBubble(settings) {
  return createSurface('bubble', bubbleDims(settings.bubble.sizePct), settings);
}

export function boxOf(surface) {
  return boxes[surface];
}

export async function ensureChat(settings) {
  return createSurface('chat', CHAT_SIZE, settings);
}

export async function close(surface = 'pet') {
  const id = ids[surface];
  boxes[surface] = null;
  // 进程重启后宿主可能保留了上一轮的窗口，此时拿不到 overlayId，只能按 surface 关
  if (id === null) return closeSurface(surface);
  ids[surface] = null;
  try {
    await hostCall('host.overlay.close', { overlayId: id });
    return { ok: true };
  } catch (error) {
    lastError = describe(error);
    return { ok: false, error: lastError };
  }
}

export async function closeAll() {
  await close('chat');
  await close('bubble');
  await close('pet');
}

// 按 surface 关窗：进程重启后 ids 与宿主实际窗口可能脱节，此时只能靠 surface 找回
export async function closeSurface(surface) {
  ids[surface] = null;
  boxes[surface] = null;
  try {
    await hostCall('host.overlay.close', { surface });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

export async function setVisible(surface, visible) {
  const id = ids[surface];
  if (id === null) return { ok: false, error: 'OVERLAY_MISSING' };
  try {
    const info = await hostCall('host.overlay.update', { overlayId: id, visible: visible === true });
    rememberBox(surface, info, null);
    return { ok: true };
  } catch (error) {
    lastError = describe(error);
    return { ok: false, error: lastError };
  }
}

export async function applySettings(settings) {
  const id = ids.pet;
  if (id === null) return { ok: true };
  const size = dimsFor(settings.sizePct);
  try {
    const info = await hostCall('host.overlay.update', {
      overlayId: id,
      width: size.width,
      height: size.height,
      visibilityPolicy: settings.visibilityPolicy
    });
    rememberBox('pet', info, size);
    return { ok: true };
  } catch (error) {
    lastError = describe(error);
    return { ok: false, error: lastError };
  }
}

export async function post(payload, surface = 'pet') {
  const id = ids[surface];
  try {
    // 宿主恢复的旧窗口没有 overlayId，按 surface 仍能投递；否则这段时间所有下行消息都会丢
    await hostCall(
      'host.overlay.postMessage',
      id === null ? { surface, payload } : { overlayId: id, payload }
    );
    return true;
  } catch (error) {
    lastError = describe(error);
    return false;
  }
}

export async function postSettings(settings) {
  return post({ type: 'settings', settings, size: dimsFor(settings.sizePct) }, 'pet');
}

export async function move(surface, dx, dy) {
  const id = ids[surface];
  if (id === null) return { ok: false, error: 'OVERLAY_MISSING' };
  try {
    const info = await hostCall('host.overlay.update', {
      overlayId: id,
      dx: Number(dx),
      dy: Number(dy)
    });
    rememberBox(surface, info, null);
    return { ok: true, box: info || null };
  } catch (error) {
    lastError = describe(error);
    return { ok: false, error: lastError };
  }
}

let recreateQueue = Promise.resolve();
let lastRecreate = null;

export function recreate(settings) {
  const key = JSON.stringify(settings);
  if (lastRecreate !== null && lastRecreate.key === key) return lastRecreate.promise;
  const request = { key, promise: null };
  request.promise = recreateQueue.then(() => recreateOnce(settings)).finally(() => {
    if (lastRecreate === request) lastRecreate = null;
  });
  recreateQueue = request.promise.catch(() => {});
  lastRecreate = request;
  return request.promise;
}

async function recreateOnce(settings) {
  await close('pet');
  await new Promise((resolve) => setTimeout(resolve, 300));
  let result = await ensure(settings);
  // 宿主销毁旧窗口是异步的，紧接着创建会被拒；退避重试几次
  for (let attempt = 0; attempt < 3 && !result.ok; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    result = await ensure(settings);
  }
  return result;
}
