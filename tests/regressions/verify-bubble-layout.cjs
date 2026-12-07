// 验证气泡页：同尺寸同位置的状态刷新不再重复 resize，只更新文字
const fs = require('fs');
const vm = require('vm');

function makeEl() {
  const classes = {};
  return {
    textContent: '',
    offsetHeight: 68,
    style: { setProperty() {}, },
    classList: {
      contains: (c) => classes[c] === true,
      add: (c) => { classes[c] = true; },
      remove: (c) => { delete classes[c]; },
      toggle: (c, on) => { if (on) classes[c] = true; else delete classes[c]; }
    },
    querySelector: () => makeTextEl(),
    children: [],
    appendChild(child) { this.children.push(child); this.textContent += child.textContent; return child; },
    _classes: classes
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

const docEl = { clientWidth: 109, clientHeight: 53 };
const document = {
  getElementById: (id) => (id === 'wrap' ? wrap : id === 'bubble' ? root : null),
  documentElement: docEl,
  createElement: () => makeEl(),
  createTextNode: (text) => ({ textContent: String(text) })
};

const resizes = [];
const moves = [];
const posts = [];
const handlers = {};
const overlayApi = {
  postMessage: (p) => posts.push(p),
  resize: (w, h) => { resizes.push([w, h]); return Promise.resolve(); },
  onMessage: (fn) => { handlers.fn = fn; },
  self: () => Promise.resolve({ x: 193, y: 202 }),
  moveBy: (dx, dy) => { moves.push([dx, dy]); }
};
const window = { aicode: { overlay: overlayApi }, addEventListener() {}, innerWidth: 109, innerHeight: 53 };

const code = fs.readFileSync(require('node:path').join(process.env.MIYOU_TEST_ROOT, "pages/bubble.js"), 'utf8');
vm.runInNewContext(code, { window, document, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Math, Number, String, Array, Object, JSON });

const show = (text, extra) => handlers.fn(Object.assign({
  type: 'bubble.show',
  text,
  warn: false,
  warnText: 'WARN',
  mode: 'state',
  holdMs: 0,
  pos: { x: 193, y: 202 },
  tail: 'top',
  anchor: { x: 120, y: 250, width: 112, height: 108 },
  sizePct: 70,
  fontPx: 11.5
}, extra || {}));

(async () => {
  show('总用时 1 秒\n正在思考…1 秒', { warn: true });
  await new Promise((r) => setTimeout(r, 120));
  const first = resizes.length;
  const firstText0 = sayText.textContent;
  const firstWarn = sayWarn.textContent === 'WARN' && sayWarn._classes.on === true;

  show('总用时 2 秒\n正在思考…2 秒');
  await new Promise((r) => setTimeout(r, 120));
  const second = resizes.length;
  const text1 = sayText.textContent;
  const warnOff = sayWarn.textContent === '' && sayWarn._classes.on !== true;

  say.offsetHeight = 84; // 内容变高，必须重新 resize
  show('总用时 3 秒\n正在执行命令 · 很长的工具名 · 第 12 次');
  await new Promise((r) => setTimeout(r, 120));
  const third = resizes.length;

  const ok = first >= 1 && second === first && firstText0.indexOf('1 秒') >= 0 && text1.indexOf('2 秒') >= 0 && third > second && firstWarn && warnOff;
  console.log(JSON.stringify({ first, second, third, firstText0, text1, firstWarn, warnOff, moves, resizes, ok }, null, 2));
  process.exit(ok ? 0 : 1);
})();
