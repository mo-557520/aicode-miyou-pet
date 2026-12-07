import { hostCall } from "@jieapi/plugin-sdk";
import { PALETTE_IDS, BODY_IDS, patch, read, resetAll, setBody, write } from "../settings.mjs";
import * as overlay from '../overlay.mjs';
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'overlay.message': async args => {
      void modules['lifecycle'].initialize();
      const payload = args && typeof args.payload === 'object' && args.payload !== null ? args.payload : {};
      const type = typeof payload.type === 'string' ? payload.type : '';
      if (type === 'chat.ready' || type === 'pet.tap' || type === 'pet.tool') {
        try { await modules['timer'].restoreTimer(); }
        catch (error) { modules['diagnostics'].logStatus('timer.restoreFailed', { error: String(error.code || error.message || error) }); }
      }
      if (type === 'pet.ready' || type === 'bubble.ready') {
        if (type === 'pet.ready') modules['position'].updateVisualRect(null, null);
        if (type === 'pet.ready' && modules['timer'].state.timerAlertActive) {
          await overlay.post({
            type: 'alert',
            ms: 0
          });
          await modules['appearance'].applyPetPalette();
        }
        if (type === 'bubble.ready' && modules['timer'].state.timerAlertActive) {
          await overlay.post({
            type: 'bubble.alert',
            on: true
          }, 'bubble');
        }
        if (type === 'bubble.ready')
          modules['bubble'].assignBubbleReady(true);
        if (type === 'pet.ready')
          modules['diagnostics'].logStatus('pet.ready', {
            v: payload.v || null,
            fling: payload.fling === true,
            petId: overlay.status().petId
          });
        await modules['lifecycle'].pushSettings();
        await modules['lifecycle'].pushState(true);
        return { ok: true };
      }
      if (type === 'pet.settings') {
        modules['diagnostics'].logStatus('settings.applied', payload);
        return { ok: true };
      }
      if (type === 'pet.tap') {
        modules['behavior'].touch();
        modules['diagnostics'].logStatus('pet.tap', {
          edge: payload.edge || null,
          sleeping: modules['behavior'].state.sleeping
        });
        if (payload.pos && payload.pos.width > 0 && payload.pos.height > 0) {
          modules['bubble'].assignPetPos({
            x: Number(payload.pos.x),
            y: Number(payload.pos.y),
            width: Number(payload.pos.width),
            height: Number(payload.pos.height)
          });
          modules['position'].setPetEdge(payload.edge, true);
        }
        if (modules['timer'].state.alertPending) {
          await modules['timer'].clearTimerAlert();
          await modules['bubble'].hideBubble();
          await modules['bubble'].showSayLine(modules['run-status'].state.voice().ackLater, 2600, 'state');
          return { ok: true };
        }
        if (modules['timer'].state.taskAlertActive && modules['timer'].state.taskAlertKind === 'error') {
          await modules['timer'].clearTaskAlert();
          await modules['bubble'].hideBubble();
          await modules['bubble'].showSayLine(modules['run-status'].state.voice().taskErrorCleared, 2600, 'state');
          return { ok: true };
        }
        if (modules['behavior'].state.sleeping) {
          await modules['behavior'].setSleeping(false);
          return { ok: true };
        }
        const settings = await read();
        if (settings.behavior.clickSpeak === false)
          return { ok: true };
        if (modules['bubble'].statusBubbleShowing()) {
          await modules['bubble'].warnWhileWorking();
          return { ok: true };
        }
        modules['behavior'].queueTapBubbles();
        return { ok: true };
      }
      if (type === 'pet.tool') {
        modules['behavior'].touch();
        if (payload.pos && payload.pos.width > 0 && payload.pos.height > 0) {
          modules['bubble'].assignPetPos({
            x: Number(payload.pos.x),
            y: Number(payload.pos.y),
            width: Number(payload.pos.width),
            height: Number(payload.pos.height)
          });
          modules['position'].setPetEdge(payload.edge, true);
        }
        if (modules['chat'].state.chatVisible) {
          await modules['chat'].closeChat();
          return { ok: true };
        }
        const opened = await modules['chat'].openChat();
        if (opened)
          await modules['chat'].pushToolState('');
        return { ok: true };
      }
      if (type === 'pet.toolClose') {
        modules['behavior'].touch();
        await modules['chat'].closeChat();
        return { ok: true };
      }
      if (type === 'chat.ready') {
        if (!modules['chat'].state.chatVisible) {
          await overlay.closeSurface('chat');
          return { ok: true };
        }
        await overlay.post({ type: 'chat.open' }, 'chat');
        await modules['chat'].pushToolState('');
        return { ok: true };
      }
      if (type === 'tool.say') {
        modules['behavior'].touch();
        await modules['behavior'].wakeForTool();
        const settings = await read();
        await modules['bubble'].showSayLine(modules['line-pool'].randomLine(settings), 3000, 'say');
        return { ok: true };
      }
      if (type === 'tool.timer') {
        modules['behavior'].touch();
        await modules['behavior'].wakeForTool();
        const seconds = Number(payload.seconds) > 0 ? Number(payload.seconds) : Number(payload.minutes) * 60 || 0;
        await modules['timer'].startToolTimer(seconds);
        return { ok: true };
      }
      if (type === 'tool.timerControl') {
        modules['behavior'].touch();
        const action = typeof payload.action === 'string' ? payload.action : '';
        if (action === 'pause') {
          await modules['timer'].pauseToolTimer();
        } else if (action === 'resume') {
          await modules['timer'].resumeToolTimer();
        } else if (action === 'extend') {
          const secs = Number(payload.seconds) > 0 ? Number(payload.seconds) : 60;
          await modules['timer'].extendTimer(secs);
          const label = secs >= 3600 ? Math.floor(secs / 3600) + ' 小时 ' + Math.round(secs % 3600 / 60) + ' 分钟' : secs >= 60 ? Math.round(secs / 60) + ' 分钟' : secs + ' 秒';
          if (modules['timer'].state.toolTimerPaused) {
            if (modules['timer'].state.timerBubbleShowing) {
              await modules['bubble'].showStatusBubble(modules['run-status'].state.voice().countdownPaused.replace('{time}', modules['timer'].timerText(modules['timer'].state.toolTimerRemainingMs)), 0);
            }
          } else {
            await modules['timer'].syncTimerBubble();
          }
          await modules['chat'].pushToolState(modules['run-status'].state.voice().timerExtended.replace('{label}', label));
        } else if (action === 'due') {
          if (modules['timer'].state.toolTimerPaused || modules['timer'].state.toolTimerEndsAt > 0) {
            if (modules['timer'].state.toolTimer !== null) {
              clearTimeout(modules['timer'].state.toolTimer);
              modules['timer'].assignToolTimer(null);
            }
            await modules['timer'].onToolTimerDone();
          }
        } else if (action === 'cancel') {
          await modules['timer'].cancelTimer();
          await modules['chat'].pushToolState(modules['run-status'].state.voice().timerCancelled);
        }
        return { ok: true };
      }
      if (type === 'tool.palette') {
        modules['behavior'].touch();
        await modules['behavior'].wakeForTool();
        const settings = await read();
        const requested = typeof payload.name === 'string' && PALETTE_IDS.indexOf(payload.name) >= 0 ? payload.name : null;
        const next = requested || PALETTE_IDS[(PALETTE_IDS.indexOf(settings.palette) + 1) % PALETTE_IDS.length];
        const updated = await patch({ palette: next });
        await overlay.post({
          type: 'palette',
          name: next
        });
        await overlay.postSettings(updated);
        await modules['appearance'].postBubbleTheme(updated, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
        setTimeout(() => {
          void overlay.post({
            type: 'palette',
            name: next
          });
        }, 150);
        await modules['chat'].pushToolState(modules['run-status'].state.voice().palette.replace('{name}', modules['appearance'].state.PALETTE_NAMES[next]));
        void modules['bubble'].showSayLine(modules['run-status'].state.voice().palette.replace('{name}', modules['appearance'].state.PALETTE_NAMES[next]), 2000, 'state');
        return { ok: true };
      }
      if (type === 'tool.body') {
        modules['behavior'].touch();
        await modules['behavior'].wakeForTool();
        const settings = await read();
        const requested = typeof payload.body === 'string' && BODY_IDS.indexOf(payload.body) >= 0 ? payload.body : null;
        const next = requested || (settings.body === 'paimon' ? 'fairy' : 'paimon');
        if (next === settings.body)
          return {
            ok: true,
            body: next
          };
        const updated = await setBody(next);
        if (updated.sizePct !== settings.sizePct) {
          const rebuilt = await overlay.recreate(updated);
          if (!rebuilt.ok)
            await overlay.applySettings(updated);
        } else
          await overlay.applySettings(updated);
        await overlay.postSettings(updated);
        await modules['appearance'].postBubbleTheme(updated, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
        await modules['appearance'].applyPetPalette();
        const greeted = await modules['behavior'].sayFromPool('boot', 3000);
        if (greeted)
          modules['behavior'].assignLastBootSayAt(Date.now());
        await modules['chat'].pushToolState('');
        return {
          ok: true,
          body: next
        };
      }
      if (type === 'tool.reset') {
        modules['behavior'].touch();
        const updated = await resetAll();
        await overlay.close('bubble');
        modules['bubble'].assignBubbleVisible(false);
        const rebuilt = await overlay.recreate(updated);
        if (!rebuilt.ok)
          await overlay.applySettings(updated);
        await overlay.postSettings(updated);
        await modules['appearance'].postBubbleTheme(updated, modules['appearance'].state.retryPaletteOn || modules['timer'].state.timerAlertActive);
        await modules['appearance'].applyPetPalette();
        modules['bubble'].assignPendingStatus('');
        await modules['bubble'].hideBubble();
        await modules['chat'].pushToolState(modules['run-status'].state.voice().saved);
        return {
          ok: rebuilt.ok,
          settings: updated,
          overlay: overlay.status(),
          error: rebuilt.error
        };
      }
      if (type === 'tool.toggle') {
        modules['behavior'].touch();
        const key = payload.key;
        const settings = await read();
        if (key === 'whisper') {
          await patch({
            whisper: {
              ...settings.whisper,
              enabled: settings.whisper.enabled !== true
            }
          });
          await modules['behavior'].syncWhisper();
        } else if (key === 'statusBubble') {
          const updated = await patch({
            behavior: {
              ...settings.behavior,
              statusBubble: settings.behavior.statusBubble === false
            }
          });
          if (updated.behavior.statusBubble === false) {
            modules['bubble'].assignPendingStatus('');
            modules['bubble'].assignPendingStatusHold(0);
            await modules['bubble'].hideBubble();
          }
          await modules['timer'].syncTimerBubble();
        } else if (key === 'sleep') {
          await patch({
            sleep: {
              ...settings.sleep,
              enabled: settings.sleep.enabled === false
            }
          });
        }
        await overlay.postSettings(await read());
        await modules['chat'].pushToolState(modules['run-status'].state.voice().updated);
        return { ok: true };
      }
      if (type === 'tool.stop') {
        modules['behavior'].touch();
        try {
          const sessions = await hostCall('host.chat.listSessions', { limit: 1 });
          const first = sessions && Array.isArray(sessions.sessions) ? sessions.sessions[0] : null;
          if (!first || !first.id) {
            await modules['chat'].pushToolState(modules['run-status'].state.voice().noSession);
          } else {
            await hostCall('host.chat.stop', { sessionId: first.id });
            await modules['chat'].pushToolState(modules['run-status'].state.voice().stopRequested);
          }
        } catch (error) {
          await modules['chat'].pushToolState(modules['run-status'].state.voice().stopFailed.replace('{error}', error && error.message ? error.message : '未知原因'));
        }
        return { ok: true };
      }
      if (type === 'tool.resetpos') {
        modules['behavior'].touch();
        await modules['behavior'].wakeForTool();
        await overlay.post({ type: 'resetpos' }, 'pet');
        await modules['chat'].pushToolState(modules['run-status'].state.voice().resetPos);
        return { ok: true };
      }
      if (type === 'tool.visible') {
        modules['behavior'].touch();
        const wantVisible = payload.visible === true;
        if (wantVisible) {
          const settings = await read();
          await overlay.ensure(settings);
          await modules['chat'].pushToolState(modules['run-status'].state.voice().shown);
        } else {
          await overlay.close('pet');
          await modules['bubble'].hideBubble();
          await modules['chat'].pushToolState(modules['run-status'].state.voice().hidden);
        }
        return { ok: true };
      }
      if (type === 'tool.set') {
        modules['behavior'].touch();
        const current = await read();
        const patchValue = payload.patch && typeof payload.patch === 'object' ? payload.patch : null;
        if (patchValue !== null) {
          const updated = await write({
            ...current,
            ...patchValue
          });
          const needsWhisper = Object.prototype.hasOwnProperty.call(patchValue, 'whisper');
          if (needsWhisper)
            await modules['behavior'].syncWhisper();
          if (patchValue.sizePct !== undefined && updated.sizePct !== current.sizePct) {
            const rebuilt = await overlay.recreate(updated);
            if (!rebuilt.ok)
              await overlay.applySettings(updated);
          } else {
            await overlay.applySettings(updated);
          }
          await overlay.postSettings(updated);
          if (patchValue.bubble && updated.bubble.sizePct !== current.bubble.sizePct) {
            await overlay.close('bubble');
            modules['bubble'].assignBubbleVisible(false);
          }
          if (updated.behavior.statusBubble === false) {
            modules['bubble'].assignPendingStatus('');
            modules['bubble'].assignPendingStatusHold(0);
            await modules['bubble'].hideBubble();
          }
          if (updated.behavior.timerBubble !== current.behavior.timerBubble || updated.behavior.statusBubble !== current.behavior.statusBubble) {
            await modules['timer'].syncTimerBubble();
          }
        }
        await modules['chat'].pushToolState(modules['run-status'].state.voice().saved);
        return { ok: true };
      }
      if (type === 'chat.close') {
        await modules['chat'].closeChat();
        return { ok: true };
      }
      if (type === 'pet.wake') {
        modules['behavior'].touch();
        if (modules['behavior'].state.sleeping)
          await modules['behavior'].setSleeping(false);
        return { ok: true };
      }
      if (type === 'pet.appstate') {
        modules['diagnostics'].pushMetricsLog({
          at: Date.now(),
          event: 'appstate',
          foreground: payload.foreground === true,
          visuals: payload.visuals && typeof payload.visuals === 'object' ? payload.visuals : null
        });
        if (modules['diagnostics'].state.metricsLog.length > 20)
          modules['diagnostics'].shiftMetricsLog();
        void hostCall('host.fs.write', {
          path: 'data://metrics-log.json',
          content: JSON.stringify(modules['diagnostics'].state.metricsLog, null, 2)
        }).catch(() => {
        });
        if (payload.foreground === true) {
          modules['behavior'].touch();
          const settings = await read();
          if (modules['behavior'].state.sleeping)
            await modules['behavior'].setSleeping(false, true);
          if (settings.greet.enabled && Date.now() - modules['behavior'].state.lastGreetAt > modules['behavior'].state.GREET_COOLDOWN_MS) {
            const spoken = await modules['behavior'].sayFromPool(modules['line-pool'].hourCategory(), 3000);
            if (spoken)
              modules['behavior'].assignLastGreetAt(Date.now());
          }
        }
        return { ok: true };
      }
      if (type === 'pet.visual') {
        if (payload.edge !== modules['bubble'].state.petEdge) return {ok:true};
        modules['position'].updateVisualRect(payload.rect, payload.edge);
        const anchor = modules['position'].petVisualRect();
        if (anchor && modules['bubble'].state.bubbleVisible) {
          const pos = modules['bubble'].bubblePosition(anchor, await read());
          if (pos) await overlay.post({type:'bubble.anchor',anchor,pos,tail:pos.tail}, 'bubble');
        }
        return {ok:true};
      }
      if (type === 'pet.pos' && payload.pos) {
        modules['behavior'].touch();
        const pos = payload.pos;
        if (pos.width > 0 && pos.height > 0) {
          modules['bubble'].assignPetPos({
            x: Number(pos.x),
            y: Number(pos.y),
            width: Number(pos.width),
            height: Number(pos.height)
          });
        }
        modules['position'].setPetEdge(payload.edge, payload.restored === true);
        return { ok: true };
      }
      if (type === 'pet.fling') {
        modules['behavior'].touch();
        const pos = payload.pos;
        if (pos && pos.width > 0 && pos.height > 0) {
          modules['bubble'].assignPetPos({
            x: Number(pos.x),
            y: Number(pos.y),
            width: Number(pos.width),
            height: Number(pos.height)
          });
          modules['position'].setPetEdge(payload.edge, true);
        }
        modules['diagnostics'].logStatus('pet.fling', {
          pos: modules['bubble'].state.petPos,
          edge: modules['bubble'].state.petEdge,
          working: modules['bubble'].statusBubbleShowing()
        });
        if (modules['bubble'].statusBubbleShowing()) {
          await modules['bubble'].warnWhileWorking(modules['run-status'].state.voice().workFlingWarn);
          return { ok: true };
        }
        modules['behavior'].sayFling();
        return { ok: true };
      }
      if (type === 'bubble.diag') {
        modules['diagnostics'].logStatus('bubble.diag', payload.diag || null);
        return { ok: true };
      }
      if (type === 'bubble.box') {
        const box = payload.box;
        if (box && Number.isFinite(Number(box.width)) && Number.isFinite(Number(box.height))) {
          modules['bubble'].assignBubbleBoxReport({
            x: Number(box.x) || 0,
            y: Number(box.y) || 0,
            width: Number(box.width) || 0,
            height: Number(box.height) || 0
          });
        }
        return { ok: true };
      }
      if (type === 'pet.diag') {
        modules['diagnostics'].logStatus('pet.diag', payload.diag || null);
        return { ok: true };
      }
      if (type === 'pet.edge') {
        modules['position'].setPetEdge(payload.edge);
        return { ok: true };
      }
      if (type === 'pet.paletteApplied') {
        modules['diagnostics'].pushMetricsLog({
          at: Date.now(),
          event: 'paletteApplied',
          name: payload.name
        });
        if (modules['diagnostics'].state.metricsLog.length > 20)
          modules['diagnostics'].shiftMetricsLog();
        void hostCall('host.fs.write', {
          path: 'data://metrics-log.json',
          content: JSON.stringify(modules['diagnostics'].state.metricsLog, null, 2)
        }).catch(() => {
        });
        return { ok: true };
      }
      if (type === 'pet.sleepApplied') {
        modules['diagnostics'].logStatus('sleep.applied', { sleeping: payload.sleeping === true });
        return { ok: true };
      }
      if (type === 'pet.metrics') {
        modules['diagnostics'].assignMetrics(payload.metrics && typeof payload.metrics === 'object' ? payload.metrics : null);
        if (modules['diagnostics'].state.metrics !== null) {
          modules['diagnostics'].pushMetricsLog({
            at: Date.now(),
            ...modules['diagnostics'].state.metrics
          });
          if (modules['diagnostics'].state.metricsLog.length > 20)
            modules['diagnostics'].shiftMetricsLog();
          void hostCall('host.fs.write', {
            path: 'data://metrics-log.json',
            content: JSON.stringify(modules['diagnostics'].state.metricsLog, null, 2)
          }).catch(() => {
          });
        }
        return { ok: true };
      }
      return {
        ok: false,
        message: 'UNKNOWN_MESSAGE'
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
