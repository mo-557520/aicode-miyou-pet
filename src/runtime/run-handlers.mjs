import { read } from "../settings.mjs";
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'hooks.httpBefore': async args => {
      modules['run-status'].noteHttpAttempt(args);
      return {};
    },
    'hooks.runStarted': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      modules['run-status'].assignRetrySuppressed(false);
      modules['diagnostics'].logStatus('run.started', {
        scope: args && args.scope,
        runId: args && args.runId,
        mode: args && args.mode
      });
      modules['lifecycle'].clearHold();
      modules['behavior'].touch();
      if (modules['behavior'].state.sleeping)
        await modules['behavior'].setSleeping(false, true);
      modules['run-status'].assignBusy(true);
      modules['bubble'].assignSaySeq(modules['bubble'].state.saySeq + (1));
      modules['bubble'].clearSayTimer();
      modules['bubble'].assignSayUntil(0);
      await modules['lifecycle'].pushState();
      const settings = await read();
      modules['run-status'].assignRunStartedAt(Date.now());
      modules['run-status'].assignRequestStartedAt(0);
      modules['run-status'].assignLastRequestElapsed('0 秒');
      modules['run-status'].assignRunToolCount(0);
      modules['run-status'].assignRetryCount(0);
      modules['run-status'].assignRetryLabel('');
      void modules['appearance'].setRetryPalette(false);
      modules['run-status'].assignHttpRetryKey('');
      modules['run-status'].assignHttpRetryCount(0);
      modules['run-status'].clearActiveTools();
      modules['run-status'].assignPrevActionLines([]);
      modules['run-status'].assignLastThinkingBody('');
      modules['run-status'].assignWaitingApproval(false);
      modules['run-status'].assignApprovalWaitAccum(0);
      modules['run-status'].assignApprovalWaitSince(0);
      modules['run-status'].assignRunPhase('thinking');
      modules['run-status'].startStatusTicker();
      await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
      void modules['behavior'].startWorkingLoop();
      return { ok: true };
    },
    'hooks.requestStarted': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      modules['run-status'].assignRetrySuppressed(false);
      modules['diagnostics'].logStatus('request.started', { requestId: args && args.requestId });
      if (modules['run-status'].state.runStartedAt <= 0)
        modules['run-status'].assignRunStartedAt(Date.now());
      modules['run-status'].assignRequestStartedAt(Date.now());
      modules['run-status'].assignApprovalWaitAccum(0);
      modules['run-status'].assignApprovalWaitSince(0);
      modules['run-status'].clearActiveTools();
      modules['run-status'].assignRunPhase('thinking');
      void modules['appearance'].setRetryPalette(false);
      modules['run-status'].startStatusTicker();
      const settings = await read();
      await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
      return { ok: true };
    },
    'hooks.toolStarted': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      const callId = args && args.callId;
      const name = args && args.toolName;
      const hint = callId && modules['run-status'].state.toolHints.has(callId) ? modules['run-status'].state.toolHints.get(callId) : '';
      if (callId && modules['run-status'].state.toolHints.has(callId))
        modules['run-status'].deleteToolHints(callId);
      modules['diagnostics'].logStatus('tool.started', {
        callId,
        toolName: name
      });
      modules['run-status'].assignRunToolCount(modules['run-status'].state.runToolCount + (1));
      const waiting = modules['run-status'].state.WAITING_TOOLS.indexOf(name) >= 0;
      const settings = await read();
      modules['run-status'].setActiveTools(callId || 'tool-' + modules['run-status'].state.runToolCount, {
        action: modules['run-status'].toolActionText(name, hint, settings.toolLabels),
        waiting
      });
      modules['run-status'].assignRunPhase(waiting ? 'waiting' : 'tool');
      if (modules['run-status'].state.runStartedAt <= 0)
        modules['run-status'].assignRunStartedAt(Date.now());
      await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
      return { ok: true };
    },
    'hooks.toolBefore': async args => {
      const params = args && args.arguments;
      if (!modules['run-status'].isMainScope(args))
        return { arguments: params };
      const callId = args && args.callId;
      const name = args && args.toolName;
      if (callId && typeof name === 'string') {
        const hint = modules['run-status'].hintFromArguments(name, params);
        if (hint.length > 0) {
          modules['run-status'].setToolHints(callId, hint);
          if (modules['run-status'].state.toolHints.size > 40) {
            const oldest = modules['run-status'].state.toolHints.keys().next().value;
            modules['run-status'].deleteToolHints(oldest);
          }
        }
      }
      return { arguments: params };
    },
    'hooks.requestFinished': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      const settings = await read();
      const measuredMs = modules['run-status'].state.requestStartedAt > 0 ? Math.max(0, Date.now() - modules['run-status'].state.requestStartedAt - modules['run-status'].state.approvalWaitAccum - (modules['run-status'].state.waitingApproval && modules['run-status'].state.approvalWaitSince > 0 ? Date.now() - modules['run-status'].state.approvalWaitSince : 0)) : 0;
      const rawDuration = modules['run-status'].pickDuration(args);
      modules['run-status'].assignLastRequestElapsed(modules['run-status'].formatElapsed(Number.isFinite(rawDuration) && rawDuration >= 0 ? rawDuration : measuredMs));
      modules['run-status'].assignRequestStartedAt(0);
      const status = typeof (args && args.status) === 'string' ? args.status : '';
      modules['diagnostics'].logStatus('request.finished', {
        status,
        errorCode: args && args.errorCode,
        stopReason: args && args.stopReason,
        durationMs: args && args.durationMs,
        measuredMs,
        inputTokens: args && args.inputTokens
      });
      if (status === 'error') {
        modules['run-status'].assignRetryCount(modules['run-status'].state.retryCount + (1));
        modules['run-status'].assignRetryLabel(modules['run-status'].errorLabel(args));
        modules['run-status'].assignRunPhase('retry');
        modules['run-status'].assignRequestStartedAt(Date.now());
        void modules['appearance'].setRetryPalette(true);
        if (settings.behavior.statusBubble !== false) {
          await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
        }
      } else if (status === 'cancelled') {
        modules['run-status'].assignRetryCount(0);
        modules['run-status'].assignRetryLabel('');
        void modules['appearance'].setRetryPalette(false);
      } else {
        modules['run-status'].assignRetryCount(0);
        modules['run-status'].assignRetryLabel('');
        void modules['appearance'].setRetryPalette(false);
        if (settings.behavior.statusBubble !== false && (modules['run-status'].state.runPhase === 'thinking' || modules['run-status'].state.runPhase === 'retry')) {
          modules['run-status'].assignRunPhase('done');
          modules['run-status'].pushPrevAction(modules['run-status'].fillTemplate(modules['run-status'].stateTemplate('ws_result', settings), { elapsed: modules['run-status'].state.lastRequestElapsed }));
          modules['run-status'].assignLastThinkingBody('');
          await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
        }
      }
      return { ok: true };
    },
    'hooks.toolFinished': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      modules['diagnostics'].logStatus('tool.finished', {
        callId: args && args.callId,
        toolName: args && args.toolName,
        status: args && args.status,
        durationMs: args && args.durationMs
      });
      const callId = args && args.callId;
      let finished = null;
      if (callId && modules['run-status'].state.activeTools.has(callId)) {
        finished = modules['run-status'].state.activeTools.get(callId);
        modules['run-status'].deleteActiveTools(callId);
      } else if (modules['run-status'].state.activeTools.size > 0) {
        const first = modules['run-status'].state.activeTools.keys().next().value;
        finished = modules['run-status'].state.activeTools.get(first);
        modules['run-status'].deleteActiveTools(first);
      }
      if (finished)
        modules['run-status'].pushPrevAction(finished.action);
      if (!modules['run-status'].state.busy) {
        modules['run-status'].assignRunPhase('');
        return { ok: true };
      }
      const remaining = modules['run-status'].latestActiveTool();
      if (remaining) {
        modules['run-status'].assignRunPhase(remaining.waiting ? 'waiting' : 'tool');
      } else {
        modules['run-status'].assignRunPhase('thinking');
        modules['run-status'].assignRequestStartedAt(Date.now());
        modules['run-status'].startStatusTicker();
      }
      const settings = await read();
      await modules['bubble'].pushStatus(modules['run-status'].runStateLine(settings), 0);
      return { ok: true };
    },
    'hooks.runFinished': async args => {
      if (!modules['run-status'].isMainScope(args))
        return { ok: true };
      modules['run-status'].noteRunContext(args);
      modules['diagnostics'].logStatus('run.finished', {
        status: args && args.status,
        errorCode: args && args.errorCode,
        toolCalls: args && args.toolCalls
      });
      await modules['lifecycle'].scheduleHold();
      modules['behavior'].stopWorkingLoop();
      modules['run-status'].stopStatusTicker();
      const status = args && args.status;
      const settings = await read();
      const total = modules['run-status'].formatElapsed(modules['run-status'].state.runStartedAt > 0 ? Date.now() - modules['run-status'].state.runStartedAt : 0);
      const line = status === 'error' ? modules['run-status'].fillTemplate(modules['run-status'].stateTemplate('ws_error', settings), { elapsed: total }) : status === 'cancelled' ? modules['run-status'].fillTemplate(modules['run-status'].state.voice().cancelled, { elapsed: total }) : modules['run-status'].fillTemplate(modules['run-status'].stateTemplate('ws_success', settings), { elapsed: total });
      modules['run-status'].assignActiveStateCategory(status === 'error' ? 'ws_error' : status === 'cancelled' ? '' : 'ws_success');
      modules['run-status'].assignRunPhase('');
      modules['run-status'].assignRunStartedAt(0);
      modules['run-status'].assignRequestStartedAt(0);
      modules['run-status'].assignRunToolCount(0);
      modules['run-status'].assignRetryCount(0);
      modules['run-status'].assignRetryLabel('');
      modules['run-status'].assignRetrySuppressed(true);
      void modules['appearance'].setRetryPalette(false);
      modules['run-status'].clearActiveTools();
      modules['run-status'].assignPrevActionLines([]);
      modules['run-status'].assignLastThinkingBody('');
      modules['run-status'].assignWaitingApproval(false);
      await modules['bubble'].pushStatus(line, 2600);
      if (settings.behavior.taskAlert === true && status !== 'cancelled') {
        await modules['timer'].setTaskAlert(status === 'error' ? 'error' : 'done', true);
      }
      return { ok: true };
    },
    'chat.open': async () => {
      const ok = await modules['chat'].openChat();
      return { ok };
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
