// 状态类每句颜色/加粗：bubble 末行按 stateStyle 渲染；main 按当前状态类别下发 stateStyle
require(process.env.MIYOU_TEST_BUNDLE);
const fs = require('fs');
const vm = require('vm');
const g = globalThis;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeEl() {
  const classes = {};
  return {
    textContent: '',
    className: '',
    offsetHeight: 68,
    style: { setProperty() {} },
    classList: {
      contains: (c) => classes[c] === true,
      add: (c) => { classes[c] = true; },
      remove: (c) => { delete classes[c]; },
      toggle: (c, on) => { if (on) classes[c] = true; else delete classes[c]; }
    },
    children: [],
    appendChild(child) {
      this.children.push(child);
      this.textContent += child.textContent;
      return child;
    },
    _classes: classes
  };
}

function makeTextEl() {
  return {
    textContent: '',
    children: [],
    appendChild(child) {
      this.children.push(child);
      this.textContent += child.textContent;
      return child;
    }
  };
}

async function pageCheck() {
  const say = makeEl();
  const sayText = makeTextEl();
  const sayWarn = makeEl();
  say.querySelector = (sel) => (sel === '.say-text' ? sayText : null);
  const wrap = makeEl();
  const root = makeEl();
  root.querySelector = (sel) => (sel === '.say' ? say : sel === '.say-text' ? sayText : sel === '.say-warn' ? sayWarn : null);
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
  const code = fs.readFileSync(require('node:path').join(process.env.MIYOU_TEST_ROOT, "pages/bubble.js"), 'utf8');
  vm.runInNewContext(code, { window, document, setTimeout, clearTimeout, Promise, Date, Math, Number, String, Array, Object, JSON });

  const show = (text, opts) =>
    handlers.fn(
      Object.assign(
        {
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
          approvalText: '',
          waitingText: '',
          stateStyle: null
        },
        opts
      )
    );
  const rowsOf = async (text, opts) => {
    const start = sayText.children.length;
    show(text, opts);
    await new Promise((r) => setTimeout(r, 20));
    return sayText.children.slice(start);
  };

  const rows = await rowsOf('总用时 6 秒\n调用工具 1 次\n执行中▾\n正在读取文件', { stateStyle: { color: 'red', bold: true } });
  const last = rows[rows.length - 1];
  const first = rows[0];
  const applied = !!(last && last.style.color === '#c22f3b' && String(last.style.fontWeight) === '700');
  const firstUnaffected = !!(first && first.style.color === undefined);

  const approvalRows = await rowsOf('总用时 6 秒\n——\n主人，有一项操作等你确认', {
    approvalText: '主人，有一项操作等你确认'
  });
  const approvalLast = approvalRows[approvalRows.length - 1];
  const approvalGreenDefault = !!(approvalLast && approvalLast._classes['say-approval'] && approvalLast.style.color === undefined);

  const approvalOverRows = await rowsOf('总用时 6 秒\n——\n主人，有一项操作等你确认', {
    approvalText: '主人，有一项操作等你确认',
    stateStyle: { color: 'red', bold: false }
  });
  const approvalOverLast = approvalOverRows[approvalOverRows.length - 1];
  const approvalOverridden = !!(approvalOverLast && approvalOverLast.style.color === '#c22f3b');

  const waitingRows = await rowsOf('总用时 6 秒\n——\n等待您的选择', { waitingText: '等待您的选择', stateStyle: { color: 'blue', bold: false } });
  const waitingLast = waitingRows[waitingRows.length - 1];
  const waitingOverridden = !!(waitingLast && waitingLast.style.color === '#2f5bd3');

  const errorRows = await rowsOf('总用时 6 秒\n——\n服务端错误 500，正在重试', { stateStyle: { color: 'green', bold: false } });
  const errorLast = errorRows[errorRows.length - 1];
  const errorOverridden = !!(errorLast && errorLast.style.color === '#2e8b57');

  return {
    applied,
    firstUnaffected,
    approvalGreenDefault,
    approvalOverridden,
    waitingOverridden,
    errorOverridden,
    lastColor: last && last.style.color,
    lastWeight: last && last.style.fontWeight
  };
}

(async () => {
  const page = await pageCheck();

  const h = g.__plugin.handlers;
  const base = JSON.parse(JSON.stringify((await h['config.get']()).settings));
  base.greet = { enabled: false };
  base.sleep = { enabled: false, afterMin: 10 };
  base.behavior.statusBubble = true;
  base.lineStyles = { ws_thinking: { color: 'red', bold: true } };
  await h['config.set']({ settings: base });
  await h['hooks.enabled']();
  await h['overlay.message']({ payload: { type: 'pet.ready' } });
  await h['overlay.message']({ payload: { type: 'pet.pos', pos: { x: 100, y: 300, width: 71, height: 69 }, edge: null } });
  await h['overlay.message']({ payload: { type: 'bubble.ready' } });
  await sleep(300);

  const ctx = { scope: 'main', sessionId: 's-st' };
  await h['hooks.runStarted'](Object.assign({ runId: 'r1', mode: 'BUILD' }, ctx));
  await sleep(150);
  const shows = g.__bubbles.filter((b) => b.type === 'bubble.show' && b.mode === 'state');
  const lastBubble = shows.slice(-1)[0] || {};
  const mainState = { color: lastBubble.stateStyle ? lastBubble.stateStyle.color : null, bold: lastBubble.stateStyle ? lastBubble.stateStyle.bold : null };

  const checks = {
    pageApplied: page.applied,
    pageFirstUnaffected: page.firstUnaffected,
    pageApprovalGreenDefault: page.approvalGreenDefault,
    pageApprovalOverridden: page.approvalOverridden,
    pageWaitingOverridden: page.waitingOverridden,
    pageErrorOverridden: page.errorOverridden,
    mainStateStyle: !!(lastBubble.stateStyle && lastBubble.stateStyle.color === 'red' && lastBubble.stateStyle.bold === true)
  };
  console.log(JSON.stringify({ page, mainState, checks }, null, 2));
  process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
})();
