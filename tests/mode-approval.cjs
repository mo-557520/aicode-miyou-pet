// Verify current mode, approval and divider behavior through the host stub and built page.
if (!process.env.MIYOU_TEST_BUNDLE) throw new Error('Run npm test to provide the isolated host stub');
require(process.env.MIYOU_TEST_BUNDLE);
const path = require('node:path');
const projectRoot = path.resolve(process.env.MIYOU_TEST_ROOT || path.join(__dirname, '..'));
const fs = require('fs');
const vm = require('vm');
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const APPROVAL = '主人，有一项操作等你确认';
const lastState = () => {
  const last = g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state').slice(-1)[0];
  return last ? String(last.text).split('\n') : [];
};

(async () => {
  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.bubble.durationSec = 0.3;
  await h['config.set']({ settings: base });
  await h['hooks.enabled']();
  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 100, y: 300, width: 71, height: 69 }, edge: null } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(300);

  const ctx = { scope: 'main', sessionId: 'session-main' };
  await h['hooks.runStarted'](Object.assign({ runId: 'r1', mode: 'BUILD' }, ctx));
  await h['hooks.requestStarted'](Object.assign({ requestId: 'q1', mode: 'BUILD' }, ctx));
  // 问候台词会占住气泡，先等它结束
  await sleep(4200);
  const buildThinking = lastState();

  g.__approvals.tool = { requestId: 'ap1', toolName: 'bash' };
  await sleep(1200);
  const buildWaiting = lastState();

  g.__approvals.tool = null;
  await sleep(1200);
  const buildResumed = lastState();

  await h['hooks.requestStarted'](Object.assign({ requestId: 'q2', mode: 'PLAN' }, ctx));
  g.__approvals.plan = { requestId: 'ap2' };
  await sleep(1200);
  const planWaiting = lastState();
  g.__approvals.plan = null;
  await sleep(1200);

  await h['hooks.requestStarted'](Object.assign({ requestId: 'q3', mode: 'AUTO' }, ctx));
  g.__approvals.tool = { requestId: 'ap3', toolName: 'bash' };
  await sleep(1500);
  const autoWaiting = lastState();
  g.__approvals.tool = null;

  const mainOk =
    buildThinking[0] === 'Build（构建模式）' &&
    buildThinking[1].indexOf('总用时 ') === 0 &&
    buildThinking[2] === '调用工具 0 次' &&
    buildThinking[3] === '执行中▾' &&
    buildThinking[4].indexOf('正在思考') === 0 &&
    buildWaiting.length === 5 &&
    buildWaiting[0] === 'Build（构建模式）' &&
    buildWaiting[4] === APPROVAL &&
    buildResumed[0] === 'Build（构建模式）' &&
    buildResumed.indexOf(APPROVAL) < 0 &&
    buildResumed[4].indexOf('正在思考') === 0 &&
    planWaiting[0] === 'Plan（计划模式）' &&
    planWaiting[planWaiting.length - 1] === APPROVAL &&
    autoWaiting[0] === 'Auto（自动模式）' &&
    autoWaiting.indexOf(APPROVAL) < 0;

  // Page mode classes and green approval classification.
  function makeEl(classes) {
    const cls = classes || {};
    return {
      textContent: '',
      className: '',
      offsetHeight: 68,
      style: { setProperty() {} },
      classList: {
        contains: (c) => cls[c] === true,
        add: (c) => { cls[c] = true; },
        remove: (c) => { delete cls[c]; },
        toggle: (c, on) => { if (on) cls[c] = true; else delete cls[c]; }
      },
      children: [],
      appendChild(child) { this.children.push(child); this.textContent += child.textContent; return child; },
      querySelector: () => makeTextEl(),
      _classes: cls
    };
  }
  function makeTextEl() {
    return {
      textContent: '',
      children: [],
      appendChild(child) { this.children.push(child); this.textContent += child.textContent; return child; }
    };
  }
  const say = makeEl();
  const sayText = makeTextEl();
  const sayWarn = makeEl();
  say.querySelector = (sel) => (sel === '.say-text' ? sayText : null);
  const wrap = makeEl();
  const root = makeEl();
  root.querySelector = (sel) =>
    sel === '.say' ? say : sel === '.say-text' ? sayText : sel === '.say-warn' ? sayWarn : null;
  const document = {
    getElementById: (id) => (id === 'wrap' ? wrap : id === 'bubble' ? root : null),
    documentElement: { clientWidth: 109, clientHeight: 53 },
    createElement: () => makeEl(),
    createTextNode: (text) => ({ textContent: String(text) })
  };
  const handlers = {};
  const overlayApi = {
    postMessage: () => {},
    resize: () => Promise.resolve(),
    onMessage: (fn) => { handlers.fn = fn; },
    self: () => Promise.resolve({ x: 0, y: 0 }),
    moveBy: () => {}
  };
  const window = { aicode: { overlay: overlayApi }, addEventListener() {}, innerWidth: 109, innerHeight: 53 };
  const code = fs.readFileSync(path.join(projectRoot, 'pages/bubble.js'), 'utf8');
  vm.runInNewContext(code, { window, document, setTimeout, clearTimeout, Promise, Date, Math, Number, String, Array, Object, JSON });

  const render = (text, approvalText) => {
    const mark = sayText.children.length;
    handlers.fn({
      type: 'bubble.show',
      text,
      warn: false,
      warnText: '',
      mode: 'state',
      holdMs: 0,
      pos: { x: 0, y: 0 },
      tail: 'top',
      anchor: { x: 0, y: 0, width: 0, height: 0 },
      sizePct: 70,
      fontPx: 11.5,
      approvalText
    });
    return new Promise((resolve) => setTimeout(() => resolve(sayText.children.slice(mark)), 30));
  };

  const buildRows = await render('Build（构建模式）\n总用时 4 秒\n调用工具 2 次\n执行中▾\n正在执行命令');
  const planRows = await render('Plan（计划模式）\n总用时 4 秒\n调用工具 2 次\n执行中▾\n主人，有一项操作等你确认', APPROVAL);
  const autoRows = await render('Auto（自动模式）\n总用时 4 秒\n调用工具 2 次\n执行中▾\n正在执行命令');

  const pageOk =
    buildRows[0]._classes['say-mode'] === true &&
    buildRows[0]._classes['mode-build'] === true &&
    planRows[0]._classes['mode-plan'] === true &&
    autoRows[0]._classes['mode-auto'] === true &&
    planRows[4]._classes['say-approval'] === true &&
    planRows[4]._classes['say-error'] !== true &&
    planRows[4].textContent === APPROVAL &&
    !planRows[4].children.some((c) => c.className === 'say-total');

  const result = { buildThinking, buildWaiting, buildResumed, planWaiting, autoWaiting, mainOk, pageOk };
  result.ok = mainOk && pageOk;
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
})();
