import { read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function postBubbleTheme(settings, alerting) {
    return overlay.post({
      type: 'bubble.theme',
      body: self.state.PALETTE_BODIES[self.state.bubblePaletteOf(settings, alerting === true)],
      text: self.state.textColorOf(settings),
      outline: settings.bubble && settings.bubble.outline === true
    }, 'bubble');
  }
  async function applyPetPalette() {
    const settings = await read();
    if (overlay.status().petId === null)
      await overlay.ensure(settings);
    const alerting = self.state.retryPaletteOn || modules['timer'].state.timerAlertActive;
    const name = alerting ? settings.alertPalette : settings.palette;
    const sentPet = await overlay.post({
      type: 'palette',
      name
    });
    const sentBubble = await self.postBubbleTheme(settings, alerting);
    modules['diagnostics'].logStatus('palette', {
      retry: self.state.retryPaletteOn,
      alert: modules['timer'].state.timerAlertActive,
      name,
      sentPet,
      sentBubble,
      petId: overlay.status().petId,
      bubbleId: overlay.status().bubbleId
    });
    setTimeout(() => {
      void overlay.post({
        type: 'palette',
        name
      });
    }, 150);
  }
  async function setRetryPalette(on) {
    if (on === self.state.retryPaletteOn)
      return;
    self.state.retryPaletteOn = on;
    await self.applyPetPalette();
  }
  function initializeState() {
    state.retryPaletteOn = false;
    state.PALETTE_NAMES = {
      gem: '宝石蓝',
      sakura: '樱粉',
      celadon: '青瓷',
      amber: '琥珀金',
      mono: '灰白',
      crimson: '绯红'
    };
    state.PALETTE_BODIES = {
      gem: '#2b46c8',
      sakura: '#cf6b93',
      celadon: '#6fa495',
      amber: '#d99b22',
      mono: '#8a93a3',
      crimson: '#c22f3b'
    };
    state.TEXT_COLORS = {
      ink: '#2b3348',
      blue: '#2f5bd3',
      violet: '#7a4bd6',
      green: '#2e8b57',
      orange: '#d1791c',
      red: '#c22f3b'
    };
    state.textColorOf = settings => self.state.TEXT_COLORS[settings && settings.bubble ? settings.bubble.textColor : ''] || self.state.TEXT_COLORS.ink;
    state.bubblePaletteOf = (settings, alerting) => alerting ? settings.bubble && settings.bubble.alertColor || 'crimson' : settings.bubble && settings.bubble.color || 'gem';
  }
  function mount() {
  }
  self = {
    state,
    postBubbleTheme,
    applyPetPalette,
    setRetryPalette,
    initializeState,
    mount
  };
  return self;
}
