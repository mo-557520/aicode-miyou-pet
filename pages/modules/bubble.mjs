import { createModule as createWindow } from './bubble/window.mjs';
import { createModule as createText } from './bubble/text.mjs';
import { createModule as createBridge } from './bubble/bridge.mjs';
import { createModule as createMessages } from './bubble/messages.mjs';
import { createModule as createBoot } from './bubble/boot.mjs';
const modules = {};
modules["window"] = createWindow(modules);
modules["text"] = createText(modules);
modules["bridge"] = createBridge(modules);
modules["messages"] = createMessages(modules);
modules["boot"] = createBoot(modules);
modules["bridge"].initializeState();
modules["text"].initializeState();
modules["window"].initializeState();
modules["messages"].initializeState();
modules["boot"].initializeState();
modules["boot"].mount();

export const pageModules = modules;
