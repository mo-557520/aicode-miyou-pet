import { bubbleDims, read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function runSnapshot() {
    const tool = modules['run-status'].latestActiveTool();
    return {
      running: modules['run-status'].state.runStartedAt > 0,
      phase: modules['run-status'].state.runPhase,
      action: tool ? tool.action : '',
      elapsedSec: modules['run-status'].state.runStartedAt > 0 ? Math.floor((Date.now() - modules['run-status'].state.runStartedAt) / 1000) : 0,
      tools: modules['run-status'].state.runToolCount,
      sleeping: modules['behavior'].state.sleeping
    };
  }
  async function postToolState() {
    const settings = await read();
    await overlay.post({
      type: 'tool.state',
      timerActive: modules['timer'].state.toolTimerMinutes > 0,
      timerMinutes: modules['timer'].state.toolTimerPaused ? modules['timer'].state.toolTimerRemainingMs / 60000 : Math.max(0, modules['timer'].state.toolTimerEndsAt - Date.now()) / 60000,
      timerEndsAt: modules['timer'].state.toolTimerEndsAt,
      timerPaused: modules['timer'].state.toolTimerPaused,
      palette: settings.palette,
      petVisible: overlay.status().petId !== null,
      settings,
      version: modules['runtime'].state.PLUGIN_VERSION,
      run: self.runSnapshot(),
      pos: modules['bubble'].state.petPos,
      edge: modules['bubble'].state.petEdge,
      snaps: modules['bubble'].state.snapCount
    }, 'chat');
  }
  async function pushToolState(text) {
    let spoken = false;
    if (self.state.chatVisible && !modules['timer'].state.alertPending && typeof text === 'string' && text.length > 0) {
      spoken = await modules['bubble'].showSayLine(text, 1800, 'state');
    }
    await self.postToolState();
    if (!spoken && typeof text === 'string' && text.length > 0) {
      await overlay.post({
        type: 'tool.toast',
        text
      }, 'chat');
    }
  }
  async function openChat() {
    const settings = await read();
    const created = await overlay.ensureChat(settings);
    if (!created.ok)
      return false;
    self.state.chatVisible = true;
    if (created.created)
      await overlay.setVisible('chat', false);
    await overlay.setVisible('chat', true);
    self.state.chatVisible = true;
    await self.avoidPetArea();
    await overlay.post({ type: 'chat.open' }, 'chat');
    return true;
  }
  async function avoidPetArea() {
    const box = overlay.boxOf('chat');
    const pet = modules['position'].petVisualRect();
    if (box === null || pet === null)
      return;
    const bubble = bubbleDims((await read()).bubble.sizePct);
    const left = Math.min(pet.x, pet.x + pet.width / 2 - bubble.width / 2) - 8;
    const right = Math.max(pet.x + pet.width, pet.x + pet.width / 2 + bubble.width / 2) + 8;
    const top = pet.y - bubble.height - 8;
    const bottom = pet.y + pet.height + 8;
    const overlapX = box.x < right && box.x + box.width > left;
    const overlapY = box.y < bottom && box.y + box.height > top;
    if (!overlapX || !overlapY)
      return;
    const aboveY = top - box.height - 12;
    const targetY = aboveY > 8 ? aboveY : bottom + 12;
    await overlay.move('chat', 0, targetY - box.y);
  }
  async function closeChat() {
    await overlay.post({ type: 'chat.hide' }, 'chat');
    const result = await overlay.setVisible('chat', false);
    if (!result.ok)
      await overlay.closeSurface('chat');
    self.state.chatVisible = false;
  }
  function initializeState() {
    state.chatVisible = false;
  }
  function mount() {
  }
  function assignChatVisible(value) { state.chatVisible = value; return value; }
  self = {
    assignChatVisible,

    state,
    runSnapshot,
    postToolState,
    pushToolState,
    openChat,
    avoidPetArea,
    closeChat,
    initializeState,
    mount
  };
  return self;
}
