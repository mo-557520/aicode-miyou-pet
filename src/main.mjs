import { definePlugin } from '@jieapi/plugin-sdk';
import { createModule as createRuntime } from './runtime/runtime.mjs';
import { createModule as createRunStatus } from './runtime/run-status.mjs';
import { createModule as createLifecycle } from './runtime/lifecycle.mjs';
import { createModule as createDiagnostics } from './runtime/diagnostics.mjs';
import { createModule as createBubble } from './runtime/bubble.mjs';
import { createModule as createAppearance } from './runtime/appearance.mjs';
import { createModule as createLinePool } from './runtime/line-pool.mjs';
import { createModule as createBehavior } from './runtime/behavior.mjs';
import { createModule as createTimer } from './runtime/timer.mjs';
import { createModule as createChat } from './runtime/chat.mjs';
import { createModule as createPosition } from './runtime/position.mjs';
import { createModule as createLifecycleHandlers } from './runtime/lifecycle-handlers.mjs';
import { createModule as createRunHandlers } from './runtime/run-handlers.mjs';
import { createModule as createBackupHandlers } from './runtime/backup-handlers.mjs';
import { createModule as createOverlayMessages } from './runtime/overlay-messages.mjs';
import { createModule as createConfigHandlers } from './runtime/config-handlers.mjs';
import { createModule as createToolHandlers } from './runtime/tool-handlers.mjs';
const modules = {};
modules["runtime"] = createRuntime(modules);
modules["run-status"] = createRunStatus(modules);
modules["lifecycle"] = createLifecycle(modules);
modules["diagnostics"] = createDiagnostics(modules);
modules["bubble"] = createBubble(modules);
modules["appearance"] = createAppearance(modules);
modules["line-pool"] = createLinePool(modules);
modules["behavior"] = createBehavior(modules);
modules["timer"] = createTimer(modules);
modules["chat"] = createChat(modules);
modules["position"] = createPosition(modules);
modules["lifecycle-handlers"] = createLifecycleHandlers(modules);
modules["run-handlers"] = createRunHandlers(modules);
modules["backup-handlers"] = createBackupHandlers(modules);
modules["overlay-messages"] = createOverlayMessages(modules);
modules["config-handlers"] = createConfigHandlers(modules);
modules["tool-handlers"] = createToolHandlers(modules);
modules["runtime"].initializeState();
modules["run-status"].initializeState();
modules["lifecycle"].initializeState();
modules["diagnostics"].initializeState();
modules["bubble"].initializeState();
modules["appearance"].initializeState();
modules["line-pool"].initializeState();
modules["behavior"].initializeState();
modules["timer"].initializeState();
modules["chat"].initializeState();
modules["position"].initializeState();
modules["lifecycle-handlers"].initializeState();
modules["run-handlers"].initializeState();
modules["backup-handlers"].initializeState();
modules["overlay-messages"].initializeState();
modules["config-handlers"].initializeState();
modules["tool-handlers"].initializeState();

definePlugin({ handlers: {
...modules["lifecycle-handlers"].handlers,
...modules["run-handlers"].handlers,
...modules["backup-handlers"].handlers,
...modules["overlay-messages"].handlers,
...modules["config-handlers"].handlers,
...modules["tool-handlers"].handlers
} });
export const pickFor = modules["line-pool"].pickFor;


export const runtimeModules = modules;
