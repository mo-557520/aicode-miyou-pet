# 米游桌宠维护规则

## 开发目录与生效边界

- 本目录是 AiCode 开发模式使用的源码目录。页面文件修改可能实时生效，不能把“不复制到 installed”当作隔离。
- 跨模块重构先在独立副本完成，保存基线校验值；回写前确认目标文件没有新增改动。先写新增依赖和样式，再写入口及构建产物。
- `pages/config2.js`、`pages/pet.js`、`pages/chat.js`、`pages/bubble.js` 和 `dist/main.js` 是构建产物；禁止直接添加功能或修复。必须改下述模块并运行 `build.mjs`。

## 后台职责归属

| 位置 | 负责内容 |
| --- | --- |
| `src/main.mjs` | 组装模块、初始化顺序、注册 handler；不得放业务判断、定时器或直接调用宿主 |
| `src/runtime/runtime.mjs` | 插件版本与错误对象 |
| `src/runtime/lifecycle.mjs` | 启停协调、工作态余韵、显隐、浮层失败补建与重试 |
| `src/runtime/behavior.mjs` | 休眠/唤醒、闲聊、工作陪聊、点击合并与开机问候 |
| `src/runtime/run-status.mjs` | 请求/工具/授权状态、耗时计算、状态文本、模型重试识别 |
| `src/runtime/bubble.mjs` | 气泡定位所需的位置等待、布局、台词/状态显示仲裁、显示时序与隐藏 |
| `src/runtime/position.mjs` | 本体可视范围与贴边状态 |
| `src/runtime/timer.mjs` | 倒计时、暂停恢复、到点提醒与任务提醒 |
| `src/runtime/chat.mjs` | 面板开关、避让、面板状态快照与消息发送 |
| `src/runtime/appearance.mjs` | 本体/气泡配色、警示颜色 |
| `src/runtime/line-pool.mjs` | 台词抽取、洗牌、不重复与进度；不存台词正文 |
| `src/runtime/diagnostics.mjs` | 诊断记录、日志合并落盘与 flush |
| `src/runtime/*-handlers.mjs` | 对应宿主事件、设置/API入口的参数接收和协调，不复制其他模块算法 |
| `src/runtime/overlay-messages.mjs` | 页面消息路由与跨功能操作编排 |
| `src/settings.mjs` | 默认设置、归一化、迁移、串行持久化 |
| `src/timer-store.mjs` | 独立倒计时状态记录格式、文件读取和串行写入；计时行为归 runtime/timer |
| `package-plugin.mjs` | 隔离构建、引用文件收集、包体限制与归档完整性，不发布 |
| `tests/run-all.mjs`、`tests/fixtures/` | 一键回归调度、隔离宿主接口桩；禁止调用真实宿主 |
| `src/lines/fairy.mjs`、`fairy-status.mjs`、`paimon.mjs` | 对应本体的台词正文；`src/lines.mjs` 只导出和选本体 |
| `src/overlay.mjs` | 宿主浮层 API 封装、窗口创建/关闭/重建串行化 |
| `src/voice.mjs`、`toolLabels.mjs` | 固定语气文案与工具标签 |

## 前端职责归属

- `pages/modules/{config2,pet,chat,bubble}.mjs`：页面组装入口，禁止业务逻辑。
- `pages/modules/config2/`：`lines` 台词与样式编辑/筛选；`form` 表单映射与外观选项；`persistence` 保存队列/切本体/操作锁；`reset` 默认值与危险操作；`search` 设置定位搜索；`theme` 日夜切换；`diagnostics` 诊断展示；`feedback` 提示；`bridge` 桥与版本；`boot` 启动和进度刷新。
- `pages/modules/pet/`：`appearance` 本体视觉/眨眼/张望；`gestures` 拖拽/惯性/位置锁；`position` 缩放/屏幕变化/坐标保存；`idle` 半掩与低功耗姿态；`messages` 宿主消息；`bridge` 页面桥；`boot` 生命周期绑定。
- `pages/modules/chat/`：`timer` 倒计时显示/按钮/刷新生命周期；`wheels` 时间滚轮；`views` 页面导航与设置展示；`window` 拖拽区域/窗口缩放；`messages` 消息接收；`bridge` DOM/桥入口；`boot` 启动与清理。
- `pages/modules/bubble/`：`text` 文字/逐字动画/状态颜色；`window` 布局/定位/显示隐藏/主题；`messages` 消息接收；`bridge` DOM/桥入口；`boot` 启动与清理。
- 配置页新增布局样式归 `pages/styles/config2-layout.css`；分组与作用域标签在HTML，关联禁用和不透明度换算在form，常驻保存状态/重试在persistence，多行台词在lines，新分组恢复默认在reset。保持原存储字段，禁用控件不得清值。
- `pages/styles/{页面名}.css`：对应页面样式；HTML 负责页面结构。样式调整不得塞进无关模块。

## 新增、调整、修复纪律

1. 动手前根据上表定位职责；已有职责就在原模块改，不因为入口容易找到就堆回入口。
2. 新功能有多层时分别落在对应层：如计时后台规则到 runtime/timer，面板显示到 chat/timer，样式到 chat.css，路由只调用它们。
3. 每个模块拥有自己的 `state`；其他模块读取快照，写入必须通过拥有者公开方法。`assign*` 是已有状态同步接口，不允许绕过接口直接赋值。
4. `modules` 只用于组合明确的服务，禁止使用 eval、动态注入任意属性、再造全局业务状态仓库。新增复杂状态转换应由拥有者实现具名业务方法。
5. 工厂阶段不启动宿主操作或监听。先组装所有模块，再 initializeState，最后 mount 绑定；变更初始化顺序必须测试。
6. 不建立相互 import 的同层模块；同层服务依赖通过组合入口注入，底层纯数据/工具可正常 import。
7. 模块新增/移动/职责调整时同步本规则与 `module-map.json`。入口超过预算或职责模块超过 850 行时先审视边界，台词纯数据文件不适用此行数限制。
8. 不改存储字段、消息协议和对外行为来迁就拆分；确需行为变更单独说明并补测试。

## 构建与验证

- 构建：`node build.mjs`，先在临时目录构建全部脚本，体积检查通过后才更新目标；480 KiB 起警告，超过512 KiB拒绝更新。逐文件原子替换、失败尝试回滚，不保证多文件同时切换。`MIYOU_BUILD_OUT` 可指定隔离输出目录。
- 本机依赖定位：`MIYOU_ESBUILD` 可指定 esbuild JS 入口；`MIYOU_SDK` 可指定已验证 SDK 入口。不要替换 SDK 版本或擅自安装环境。
- 全量回归：`npm test` 或 `node tests/run-all.mjs`；产物在临时目录，测试使用项目内宿主桩，不依赖外部harness。自动包检查需要Python 3标准库。
- 倒计时恢复：重载/意外重启保留，暂停不耗时，过期提醒直到确认；主动停用取消。状态独立于settings，写入失败必须反馈，不得声称恢复成功；进程关闭期间不能即时提醒。
- 单项回归：`node tests/review-fixes.cjs`、`node tests/render-performance.cjs`、`node tests/structure.mjs`；新增行为测试直接导入对应模块，不从构建产物里按字符串截取函数。
- 结构检查核对实际模块与清单一一对应，检查常见嵌套业务状态写入、集合修改和单级别名；不是完备的静态类型分析。bridge中的DOM与宿主句柄允许界面操作，不能借此存放业务状态。
- 新增测试：`node tests/pet-gestures.mjs`、`node tests/build-protection.mjs`；授权回归使用 `MIYOU_TEST_BUNDLE=<宿主桩构建产物> node tests/mode-approval.cjs`，可用MIYOU_TEST_ROOT指定页面产物目录。
- 布局回归使用 `tests/create-layout-fixture.mjs` 生成隔离页，由浏览器执行12组合实际尺寸/命中检查；纯Node结构断言不能替代渲染检查。完整交互链路测试归tests/interaction-chain，构建一致性提示归config2/bridge与boot，构建编号归build脚本/runtime。
- 状态去重仅针对不变的本体state；ready必须force，同步失败不得写成功缓存。日志只聚合同类型同错误的30秒窗口，保留次数/最近时间，不吞掉不同错误或动态进度。
- 状态卡片数据归run-status.statusPresentation，携sourceText匹配气泡正文防串场；渲染归bubble/text，尺寸/屏幕约束归bubble/window。必须保留模式/总用时/工具次数、当前自定义动作和配置行数，不靠解析台词猜结构。
- 面板计时确认归chat/timer，切页解除确认；主入口关闭仅关面板。面板布局归chat-layout.css，气泡分层归bubble-layout.css；测试夹具create-panel-fixture生成24尺寸/字体/页面组合，仅模拟桥。
- 半掩气泡锚点由pet/position测量当前本体图形与窗口交集，以归一化pet.visual报告；后台position拥有可视范围，bubble.anchor仅更新气泡位置，不重播台词或重置显示时长。四边半掩调度归pet/idle。
- 页面和样式变化使用模拟桥检查，并保留真机待验说明。仅模拟通过不能声称真机通过。
- 打包包含页面脚本、HTML 与 `pages/styles/`，排除 `pages/modules/`、旧 `config.html/config.js`、测试夹具和源码。版本、发布与正式版日志确认沿用现有 rc 规则。
