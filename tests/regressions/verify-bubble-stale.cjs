// 验证气泡页：甩动期间发出的旧位置布局请求在甩停后完成时不能回跳、不能显示
const fs = require('fs');
const vm = require('vm');

function makeEl() {
  const classes = {};
  return {
    textContent: '',
    offsetHeight: 68,
    style: { setProperty() {} },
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
say.querySelector = (selector) => selector === '.tail' ? null : sayText;

const wrap = makeEl();
const root = makeEl();
root.querySelector = (sel) =>
  sel === '.say' ? say : sel === '.say-text' ? sayText : sel === '.say-warn' ? sayWarn : null;

const docEl = { clientWidth: 109, clientHeight: 65 };
const document = {
  getElementById: (id) => (id === 'wrap' ? wrap : id === 'bubble' ? root : null),
  documentElement: docEl,
  createElement: () => makeEl(),
  createTextNode: (text) => ({ textContent: String(text) })
};

const posts = [];
const handlers = {};
const moves = [];
const overlayApi = {
  postMessage: (p) => posts.push(p),
  resize: () => Promise.resolve(),
  onMessage: (fn) => { handlers.fn = fn; },
  self: () => Promise.resolve({ x: 0, y: 0 }),
  moveBy: (dx, dy) => { moves.push([dx, dy]); }
};
const window = { aicode: { overlay: overlayApi }, addEventListener() {}, innerWidth: 109, innerHeight: 65 };

const code = fs.readFileSync(require('node:path').join(process.env.MIYOU_TEST_ROOT, "pages/bubble.js"), 'utf8');
vm.runInNewContext(code, { window, document, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Math, Number, String, Array, Object, JSON });

const show = (text, y) => handlers.fn({
  type: 'bubble.show',
  text,
  warn: false,
  warnText: '',
  mode: 'state',
  holdMs: 0,
  pos: { x: 0, y },
  tail: 'top',
  anchor: { x: 0, y, width: 0, height: 0 },
  sizePct: 70,
  fontPx: 11.5
});

(async () => {
  // 旧请求：请求的窗口高度与当前 65 不符，会等待宿主 resize 直到 600ms 超时
  say.offsetHeight = 30;
  show('甩动中的旧位置', 100);

  // 200ms 后甩停，新请求用新位置且尺寸命中，立刻完成
  await new Promise((r) => setTimeout(r, 200));
  say.offsetHeight = 84;
  show('甩停后的新位置', 500);
  await new Promise((r) => setTimeout(r, 120));
  const movedToNew = moves.length > 0 && moves[moves.length - 1][1] === 500;
  const textAfterNew = sayText.textContent;

  // 等旧请求超时点（600ms）过去，旧链不能把窗口移回 100，也不能覆盖文字
  await new Promise((r) => setTimeout(r, 500));
  const noStaleMove = !moves.some((m) => m[1] === 100);
  const finalText = sayText.textContent;
  const visible = say._classes.on === true && say.style.visibility !== 'hidden';
  const finalY = moves.length > 0 ? moves[moves.length - 1][1] : null;

  // hide 之后在途请求也不能重新显示或移动
  const movesBeforeHide = moves.length;
  show('应该被收起', 300);
  handlers.fn({ type: 'bubble.hide' });
  await new Promise((r) => setTimeout(r, 700));
  const hidden = say._classes.on !== true;
  const noMoveAfterHide = moves.length === movesBeforeHide;

  const ok =
    movedToNew &&
    textAfterNew === '甩停后的新位置' &&
    noStaleMove &&
    finalText === '甩停后的新位置' &&
    visible &&
    finalY === 500 &&
    hidden &&
    noMoveAfterHide;
  console.log(JSON.stringify({
    movedToNew,
    textAfterNew,
    noStaleMove,
    finalText,
    visible,
    finalY,
    hidden,
    noMoveAfterHide,
    moves,
    ok
  }, null, 2));
  process.exit(ok ? 0 : 1);
})();
