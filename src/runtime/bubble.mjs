import { bubbleDims, read } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  function clearSayTimer() {
    if (self.state.sayTimer !== null) {
      clearTimeout(self.state.sayTimer);
      self.state.sayTimer = null;
    }
  }
  function clearBubbleHide() {
    if (self.state.bubbleHideTimer !== null) {
      clearTimeout(self.state.bubbleHideTimer);
      self.state.bubbleHideTimer = null;
    }
  }
  function currentPetPos() {
    return self.state.petPos;
  }
  function ensurePetPos(timeoutMs = 2000) {
    if (self.state.petPos !== null)
      return Promise.resolve(true);
    if (self.state.petPosWait === null) {
      self.state.petPosWait = new Promise(resolve => {
        const startedAt = Date.now();
        const tick = () => {
          if (self.state.petPos !== null) {
            self.state.petPosWait = null;
            resolve(true);
            return;
          }
          if (Date.now() - startedAt > timeoutMs) {
            self.state.petPosWait = null;
            resolve(false);
            return;
          }
          setTimeout(tick, 50);
        };
        tick();
      });
    }
    return self.state.petPosWait;
  }
  function bubblePosition(base, settings) {
    if (base === null)
      return null;
    const size = bubbleDims(settings.bubble.sizePct);
    const clampOffset = (value, limit) => Math.round(Math.min(limit - 16, Math.max(16, value)));
    if (self.state.petEdge === 'left' || self.state.petEdge === 'right') {
      const x = self.state.petEdge === 'left' ? base.x + base.width + 4 : base.x - size.width - 4;
      const y = base.y + Math.round((base.height - size.height) / 2);
      return {
        x: Math.round(x),
        y,
        tail: self.state.petEdge,
        tailOffset: clampOffset(base.y + base.height / 2 - y, size.height)
      };
    }
    const x = Math.round(base.x + base.width / 2 - size.width / 2);
    const tailOffset = clampOffset(base.x + base.width / 2 - x, size.width);
    if (self.state.petEdge === 'bottom' || self.state.petEdge !== 'top' && base.y >= size.height) {
      return {
        x,
        y: Math.round(base.y - size.height),
        tail: 'bottom',
        tailOffset
      };
    }
    return {
      x,
      y: Math.round(base.y + base.height),
      tail: 'top',
      tailOffset
    };
  }
  async function showBubble(text, mode, holdMs, token, warn, warnText) {
    if (!await self.ensurePetPos())
      return false;
    const settings = await read();
    if (!settings.enabled || mode === 'state' && settings.behavior.statusBubble === false)
      return false;
    const base = modules['position'].petVisualRect();
    const pos = self.bubblePosition(base, settings);
    if (pos === null)
      return false;
    if (overlay.status().bubbleId === null)
      self.state.bubbleReady = false;
    const created = await overlay.ensureBubble(settings);
    if (!created.ok)
      return false;
    if (created.created) {
      await overlay.setVisible('bubble', false);
      self.state.bubbleVisible = false;
    }
    if (!self.state.bubbleReady)
      await self.waitBubbleReady(created.created ? 900 : 300);
    if (token && token.kind === 'say' && token.seq !== self.state.saySeq)
      return false;
    if (token && token.kind === 'status' && token.seq !== self.state.statusSeq)
      return false;
    const current = await read();
    if (!current.enabled || mode === 'state' && current.behavior.statusBubble === false)
      return false;
    modules['diagnostics'].logStatus('bubble.show', {
      mode,
      seq: token ? token.seq : 0,
      text: String(text).slice(0, 24)
    });
    if (!self.state.bubbleVisible) {
      const shown = await overlay.setVisible('bubble', true);
      if (shown.ok)
        self.state.bubbleVisible = true;
    }
    const latest = await read();
    if (!latest.enabled || mode === 'state' && latest.behavior.statusBubble === false) {
      await self.hideBubble();
      return false;
    }
    if (token && token.kind === 'status' && token.seq !== self.state.statusSeq)
      return false;
    const waitingTool = modules['run-status'].state.runPhase === 'waiting' ? modules['run-status'].latestActiveTool() : null;
    const waitingText = waitingTool && waitingTool.action ? waitingTool.action : '';
    const stateStyle = mode === 'state' && modules['run-status'].state.activeStateCategory && settings.lineStyles ? settings.lineStyles[modules['run-status'].state.activeStateCategory] : null;
    await overlay.post({
      type: 'bubble.show',
      text,
      warn: warn === true,
      warnText: typeof warnText === 'string' && warnText.length > 0 ? warnText : modules['run-status'].state.voice().workWarn,
      approvalText: modules['run-status'].state.voice().approval,
      waitingText,
      stateStyle: stateStyle || null,
      statusPresentation: mode === 'state' && modules['run-status'].state.runStartedAt > 0 && modules['run-status'].state.statusPresentation && text === modules['run-status'].state.statusPresentation.sourceText ? modules['run-status'].state.statusPresentation : null,
      mode,
      holdMs,
      pos: {
        x: pos.x,
        y: pos.y
      },
      tail: pos.tail,
      tailOffset: pos.tailOffset,
      edge: self.state.petEdge,
      anchor: base,
      sizePct: settings.bubble.sizePct,
      fontPx: settings.bubble.fontPx,
      bold: settings.bubble.bold === true,
      outline: settings.bubble.outline === true,
      opacity: Number((1 - settings.bubble.transparency / 100).toFixed(2))
    }, 'bubble');
    return true;
  }
  function waitBubbleReady(timeoutMs = 900) {
    if (self.state.bubbleReady)
      return Promise.resolve(true);
    return new Promise(resolve => {
      const startedAt = Date.now();
      const tick = () => {
        if (self.state.bubbleReady)
          return resolve(true);
        if (Date.now() - startedAt > timeoutMs)
          return resolve(false);
        setTimeout(tick, 30);
      };
      tick();
    });
  }
  async function hideBubble() {
    self.clearBubbleHide();
    self.state.statusShownText = '';
    self.state.statusShownWarn = '';
    modules['diagnostics'].logStatus('bubble.hide', {});
    ;
    await overlay.post({ type: 'bubble.hide' }, 'bubble');
    await overlay.setVisible('bubble', false);
    self.state.bubbleVisible = false;
    void modules['lifecycle'].pushState();
  }
  function typingDuration(text) {
    var count = Array.from(String(text === undefined || text === null ? '' : text)).length;
    return Math.max(0, count - 1) * modules['behavior'].state.TYPE_MS_PER_CHAR;
  }
  async function showSayLine(text, holdMs, mode, source) {
    if (modules['behavior'].state.CASUAL_LINE_CATEGORIES.has(source) && (modules['run-status'].state.busy || modules['run-status'].state.runStartedAt > 0 || self.statusBubbleShowing()))
      return false;
    const seq = ++self.state.saySeq;
    const raw = Number(holdMs);
    const kind = mode === 'state' ? 'state' : 'say';
    if (kind === 'state' && (await read()).behavior.statusBubble === false)
      return false;
    let duration;
    if (raw === 0)
      duration = 0;
    else if (kind === 'say')
      duration = Math.round((await read()).bubble.durationSec * 1000) + self.typingDuration(text);
    else
      duration = raw > 0 ? raw : 3000;
    if (seq !== self.state.saySeq)
      return true;
    self.clearSayTimer();
    self.clearBubbleHide();
    self.state.sayUntil = Date.now() + duration;
    self.state.statusShownText = '';
    self.state.statusShownWarn = '';
    modules['diagnostics'].logStatus('say.line', {
      kind,
      duration,
      seq,
      source: source || 'ui',
      text: String(text).slice(0, 24)
    });
    const shown = await self.showBubble(text, kind, duration, {
      kind: 'say',
      seq
    });
    if (seq !== self.state.saySeq)
      return true;
    if (!shown) {
      self.state.sayUntil = 0;
      return false;
    }
    void modules['lifecycle'].pushState();
    if (duration > 0) {
      self.state.sayTimer = setTimeout(() => {
        self.state.sayTimer = null;
        if (seq !== self.state.saySeq)
          return;
        self.state.sayUntil = 0;
        if (self.state.pendingStatus.length > 0)
          void self.showStatusBubble(self.state.pendingStatus, self.state.pendingStatusHold, Date.now() < self.state.workWarnUntil ? self.state.workWarnLine : '');
        else
          void self.hideBubble();
      }, duration);
    }
    return true;
  }
  async function pushStatus(text, holdMs) {
    if (modules['timer'].state.timerAlertActive)
      return;
    const settings = await read();
    const enabled = settings.behavior.statusBubble !== false;
    const value = enabled ? text || '' : '';
    if (value.length > 0)
      self.state.lastStatusBody = value;
    const warnText = value.length > 0 && Date.now() < self.state.workWarnUntil ? self.state.workWarnLine : '';
    if (value !== modules['run-status'].state.lastBubbleLog) {
      modules['run-status'].assignLastBubbleLog(value);
      if (modules['run-status'].state.runPhase !== 'thinking' || Date.now() - modules['run-status'].state.lastBubbleLogAt >= 10000) {
        modules['run-status'].assignLastBubbleLogAt(Date.now());
        modules['diagnostics'].logStatus('bubble', {
          phase: modules['run-status'].state.runPhase,
          text: value
        });
      }
    }
    self.state.pendingStatus = value;
    self.state.pendingStatusHold = value.length > 0 && holdMs > 0 ? holdMs : 0;
    if (Date.now() < self.state.sayUntil)
      return;
    self.clearBubbleHide();
    if (value.length === 0) {
      await self.hideBubble();
      return;
    }
    await self.showStatusBubble(value, self.state.pendingStatusHold, warnText);
  }
  async function showStatusBubble(text, holdMs, warnText) {
    const warning = typeof warnText === 'string' ? warnText : '';
    self.state.statusHoldMs = holdMs;
    if (text === self.state.statusShownText && warning === self.state.statusShownWarn)
      return;
    const seq = ++self.state.statusSeq;
    self.state.statusShownText = text;
    self.state.statusShownWarn = warning;
    modules['diagnostics'].logStatus('status.show', {
      holdMs,
      seq,
      warn: warning.length > 0,
      text: String(text).slice(0, 24)
    });
    const shown = await self.showBubble(text, 'state', 0, {
      kind: 'status',
      seq
    }, warning.length > 0, warning);
    if (!shown && self.state.statusShownText === text) {
      self.state.statusShownText = '';
      self.state.statusShownWarn = '';
    }
    if (shown)
      void modules['lifecycle'].pushState();
    if (shown && holdMs > 0) {
      self.state.bubbleHideTimer = setTimeout(() => {
        self.state.bubbleHideTimer = null;
        self.state.pendingStatus = '';
        self.state.pendingStatusHold = 0;
        void self.hideBubble();
      }, holdMs);
    }
  }
  function statusBubbleShowing() {
    return self.state.bubbleVisible && self.state.statusShownText.length > 0;
  }
  async function warnWhileWorking(line) {
    self.state.workWarnLine = typeof line === 'string' && line.length > 0 ? line : modules['run-status'].state.voice().workWarn;
    const now = Date.now();
    if (now >= self.state.workWarnUntil)
      self.state.workWarnResumeHold = self.state.statusHoldMs;
    self.state.workWarnUntil = now + modules['behavior'].state.WORK_WARNING_MS;
    if (self.state.workWarnTimer !== null)
      clearTimeout(self.state.workWarnTimer);
    self.state.workWarnTimer = setTimeout(() => {
      self.state.workWarnTimer = null;
      self.state.workWarnUntil = 0;
      const resumeHold = Math.max(self.state.workWarnResumeHold || 0, self.state.statusHoldMs);
      self.state.workWarnResumeHold = null;
      void (async () => {
        if (!self.statusBubbleShowing() || self.state.lastStatusBody.length === 0)
          return;
        await self.pushStatus(self.state.lastStatusBody, resumeHold);
      })();
    }, modules['behavior'].state.WORK_WARNING_MS);
    if (self.state.lastStatusBody.length === 0)
      return;
    await self.pushStatus(self.state.lastStatusBody, 0);
    modules['diagnostics'].logStatus('tap.warn', {});
  }
  function initializeState() {
    state.petPos = null;
    state.petEdge = null;
    state.snapCount = 0;
    state.lastSnap = null;
    state.sayUntil = 0;
    state.sayTimer = null;
    state.saySeq = 0;
    state.pendingStatus = '';
    state.statusSeq = 0;
    state.statusShownText = '';
    state.statusShownWarn = '';
    state.lastStatusBody = '';
    state.pendingStatusHold = 0;
    state.bubbleHideTimer = null;
    state.statusHoldMs = 0;
    state.workWarnUntil = 0;
    state.workWarnLine = '';
    state.workWarnTimer = null;
    state.workWarnResumeHold = null;
    state.bubbleReady = false;
    state.bubbleVisible = false;
    state.bubbleBoxReport = null;
    state.petPosWait = null;
  }
  function mount() {
  }
  function assignPetEdge(value) { state.petEdge = value; return value; }
  function assignSnapCount(value) { state.snapCount = value; return value; }
  function assignLastSnap(value) { state.lastSnap = value; return value; }
  function assignBubbleReady(value) { state.bubbleReady = value; return value; }
  function assignBubbleVisible(value) { state.bubbleVisible = value; return value; }
  function assignSaySeq(value) { state.saySeq = value; return value; }
  function assignSayUntil(value) { state.sayUntil = value; return value; }
  function assignPetPos(value) { state.petPos = value; return value; }
  function assignPendingStatus(value) { state.pendingStatus = value; return value; }
  function assignPendingStatusHold(value) { state.pendingStatusHold = value; return value; }
  function assignBubbleBoxReport(value) { state.bubbleBoxReport = value; return value; }
  self = {
    assignPetEdge,
    assignSnapCount,
    assignLastSnap,
    assignBubbleReady,
    assignBubbleVisible,
    assignSaySeq,
    assignSayUntil,
    assignPetPos,
    assignPendingStatus,
    assignPendingStatusHold,
    assignBubbleBoxReport,

    state,
    clearSayTimer,
    clearBubbleHide,
    currentPetPos,
    ensurePetPos,
    bubblePosition,
    showBubble,
    waitBubbleReady,
    hideBubble,
    typingDuration,
    showSayLine,
    pushStatus,
    showStatusBubble,
    statusBubbleShowing,
    warnWhileWorking,
    initializeState,
    mount
  };
  return self;
}
