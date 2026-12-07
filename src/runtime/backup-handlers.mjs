import { hostCall } from "@jieapi/plugin-sdk";
import { read, write } from "../settings.mjs";
export function createModule(modules) {
  const state = {};
  let self;
  const handlers = {
    'hooks.backupExport': async args => {
      const settings = await read();
      await hostCall('host.fs.write', {
        path: args.dir + '/global/fairy-settings.json',
        content: JSON.stringify(settings, null, 2)
      });
      return { logs: ['fairy settings exported'] };
    },
    'hooks.backupImport': async args => {
      const file = await hostCall('host.fs.read', { path: args.dir + '/global/fairy-settings.json' }).catch(() => null);
      if (file && typeof file.content === 'string') {
        try {
          await write(JSON.parse(file.content));
        } catch (error) {
          return { logs: ['fairy settings import failed'] };
        }
      }
      return { logs: ['fairy settings restored'] };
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
