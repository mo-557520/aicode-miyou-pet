import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RUNTIME_LIMIT = 512 * 1024;
export const RUNTIME_WARNING = 480 * 1024;
export function validateRuntimeSize(bytes, warn = console.warn) {
  if (bytes > RUNTIME_LIMIT) throw new Error(`Runtime bundle ${bytes} bytes exceeds ${RUNTIME_LIMIT} bytes`);
  if (bytes >= RUNTIME_WARNING) warn(`Runtime bundle is ${bytes} bytes; only ${RUNTIME_LIMIT - bytes} bytes remain`);
}

export async function buildPlugin({ root, output = root, build, sdk, warn = console.warn }) {
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'miyou-build-'));
  const files = ['pages/config2.js', 'pages/pet.js', 'pages/chat.js', 'pages/bubble.js', 'dist/main.js'];
  const fingerprint = createHash('sha256');
  async function fingerprintFiles(directory) {
    for (const name of (await fs.readdir(path.join(root, directory))).sort()) {
      const relative = path.join(directory, name);
      if ((await fs.stat(path.join(root, relative))).isDirectory()) await fingerprintFiles(relative);
      else { fingerprint.update(relative); fingerprint.update(await fs.readFile(path.join(root, relative))); }
    }
  }
  for (const directory of ['src', 'pages/modules', 'pages/styles']) await fingerprintFiles(directory);
  fingerprint.update(await fs.readFile(path.join(root, 'plugin.json')));
  const buildId = fingerprint.digest('hex').slice(0, 12);
  const common = { bundle: true, charset: 'utf8', legalComments: 'none', logLevel: 'info', define: { __MIYOU_BUILD__: JSON.stringify(buildId) } };
  try {
    for (const page of ['config2', 'pet', 'chat', 'bubble']) {
      await build({ ...common, entryPoints: [path.join(root, 'pages/modules', page + '.mjs')], outfile: path.join(stage, 'pages', page + '.js'), platform: 'browser', format: 'iife', target: 'es2020' });
    }
    await build({ ...common, entryPoints: [path.join(root, 'src/main.mjs')], outfile: path.join(stage, 'dist/main.js'), platform: 'node', format: 'cjs', target: 'node18', ...(sdk ? { alias: { '@jieapi/plugin-sdk': path.resolve(sdk) } } : {}) });
    validateRuntimeSize((await fs.stat(path.join(stage, 'dist/main.js'))).size, warn);
    const previous = new Map();
    for (const file of files) {
      try { previous.set(file, await fs.readFile(path.join(output, file))); }
      catch (error) { if (error.code !== 'ENOENT') throw error; previous.set(file, null); }
    }
    const changed = [];
    try {
      for (const file of files) {
        const target = path.join(output, file);
        const content = await fs.readFile(path.join(stage, file));
        if (previous.get(file)?.equals(content)) continue;
        await fs.mkdir(path.dirname(target), { recursive: true });
        const temporary = target + '.miyou-next-' + randomUUID();
        try {
          await fs.writeFile(temporary, content, { flag: 'wx' });
          await fs.rename(temporary, target);
          changed.push(file);
        } finally { await fs.rm(temporary, { force: true }); }
      }
    } catch (error) {
      for (const file of changed.reverse()) {
        const target = path.join(output, file);
        const old = previous.get(file);
        if (old === null) await fs.rm(target, { force: true });
        else await fs.writeFile(target, old);
      }
      throw error;
    }
  } finally { await fs.rm(stage, { recursive: true, force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const { build } = process.env.MIYOU_ESBUILD ? await import(pathToFileURL(path.resolve(process.env.MIYOU_ESBUILD))) : await import('esbuild');
  await buildPlugin({ root, output: path.resolve(process.env.MIYOU_BUILD_OUT || root), build, sdk: process.env.MIYOU_SDK });
}
