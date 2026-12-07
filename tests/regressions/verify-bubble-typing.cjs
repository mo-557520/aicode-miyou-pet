// 验证台词逐字显示：普通台词打字 + 光标，状态类/工具调用类完整显示，hide 会中断打字
const fs = require('fs');
const vm = require('vm');

function makeEl() {
  const classes = {};
  const node = {
    _text: '',
    children: [],
    className: '',
    offsetHeight: 68,
    style: { setProperty() {} },
    classList: {
      contains: (c) => classes[c] === true,
      add: (c) => { classes[c] = true; },
      remove: (c) => { delete classes[c]; },
      toggle: (c, on) => { if (on) classes[c] = true; else delete classes[c]; }
    },
    appendChild(child) { node.children.push(child); child.parentNode = node; return child; },
    removeChild(child) {
      var i = node.children.indexOf(child);
      if (i >= 0) node.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    querySelector: () => makeTextEl(),
    _classes: classes
  };
  Object.defineProperty(node, 'textContent', {
    get() {
      if (node.children.length === 0) return node._text;
      return node.children.map((c) => c.textContent).join('');
    },
    set(v) { node._text = String(v); node.children.length = 0; }
  });
  return node;
}

function makeTextEl() {
  const node = {
    children: [],
    appendChild(child) { node.children.push(child); child.parentNode = node; return child; },
    removeChild(child) {
      var i = node.children.indexOf(child);
      if (i >= 0) node.children.splice(i, 1);
      child.parentNode = null;
      return child;
    }
  };
  Object.defineProperty(node, 'textContent', {
    get() {
      if (node.children.length === 0) return '';
      return node.children.map((c) => c.textContent).join('');
    },
    set() { node.children.length = 0; }
  });
  return node;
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

const code = fs.readFileSync(require('node:path').join(process.env.MIYOU_TEST_ROOT, "pages/bubble.js"), 'utf8');
vm.runInNewContext(code, { window, document, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Math, Number, String, Array, Object, JSON });

const show = (text, mode, holdMs) => handlers.fn({
  type: 'bubble.show',
  text,
  warn: false,
  warnText: '',
  mode,
  holdMs,
  pos: { x: 0, y: 0 },
  tail: 'top',
  anchor: { x: 0, y: 0, width: 0, height: 0 },
  sizePct: 70,
  fontPx: 11.5
});

const textOf = () => sayText.textContent;
const hasCaret = () => sayText.children.some((row) =>
  Array.isArray(row.children) && row.children.some((c) => c.className === 'say-caret')
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  show('你好世界', 'say', 2000);
  await sleep(30);
  const immediate = textOf();
  const caretAtStart = hasCaret();
  await sleep(60);
  const middleLen = Array.from(textOf()).length;
  await sleep(260);
  const done = textOf();
  const caretAfterDone = hasCaret();

  show('总用时 3 秒\n正在思考…3 秒', 'state', 0);
  const stateText = textOf();
  const stateCaret = hasCaret();

  show('一二三四五六七八九十', 'say', 3000);
  await sleep(60);
  const beforeHide = Array.from(textOf()).length;
  handlers.fn({ type: 'bubble.hide' });
  await sleep(200);
  const afterHide = Array.from(textOf()).length;
  const caretAfterHide = hasCaret();

  const ok =
    immediate === '你' &&
    caretAtStart === true &&
    middleLen > 1 &&
    middleLen < 4 &&
    done === '你好世界' &&
    caretAfterDone === false &&
    stateText === '总用时 3 秒正在思考…3 秒' &&
    stateCaret === false &&
    beforeHide > 0 &&
    afterHide === beforeHide &&
    caretAfterHide === false;
  console.log(JSON.stringify({
    immediate,
    caretAtStart,
    middleLen,
    done,
    caretAfterDone,
    stateText,
    stateCaret,
    beforeHide,
    afterHide,
    caretAfterHide,
    ok
  }, null, 2));
  process.exit(ok ? 0 : 1);
})();
