import { PALETTE_IDS, patch, read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'tools.say': async args => {
      const settings = await read();
      const given = typeof args.text === 'string' ? args.text.trim().slice(0, 200) : '';
      const text = given.length > 0 ? given : modules['line-pool'].randomLine(settings);
      const shown = await modules['bubble'].showSayLine(text);
      if (!shown)
        throw modules['runtime'].pluginError(overlay.status().lastError || 'OVERLAY_NOT_VISIBLE', '桌宠浮层不可用');
      return {
        ok: true,
        text
      };
    },
    'tools.palette': async args => {
      const name = PALETTE_IDS.indexOf(args.name) >= 0 ? args.name : null;
      if (name === null)
        throw modules['runtime'].pluginError('PALETTE_UNKNOWN', `未知配色：${ args.name }`);
      const settings = await patch({ palette: name });
      await overlay.ensure(settings);
      await overlay.postSettings(settings);
      await modules['appearance'].postBubbleTheme(settings, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
      return {
        ok: true,
        palette: name
      };
    },
    'tools.visible': async args => {
      const visible = typeof args.visible === 'boolean' ? args.visible : !overlay.status().petId;
      const result = await modules['lifecycle'].applyVisibility(visible);
      return {
        ok: result.ok,
        visible: result.visible,
        error: result.error
      };
    },
    'tools.preview': async args => {
      const raw = Number(args && args.seconds);
      const seconds = Number.isFinite(raw) ? Math.min(120, Math.max(1, raw)) : 30;
      const settings = await read();
      if (!settings.enabled)
        throw modules['runtime'].pluginError('OVERLAY_DISABLED', '桌宠已在设置中关闭');
      await overlay.ensure(settings);
      modules['lifecycle'].assignPreviewUntil(Date.now() + seconds * 1000);
      if (modules['lifecycle'].state.previewTimer !== null)
        clearTimeout(modules['lifecycle'].state.previewTimer);
      modules['lifecycle'].assignPreviewTimer(setTimeout(() => {
        modules['lifecycle'].assignPreviewTimer(null);
        modules['lifecycle'].assignPreviewUntil(0);
        void modules['lifecycle'].pushState();
      }, seconds * 1000));
      await modules['lifecycle'].pushState();
      return {
        ok: true,
        seconds
      };
    }
  };
  function initializeState() {
  }
  function mount() {
  }
  self = {
    state,
    handlers,
    initializeState,
    mount
  };
  return self;
}
