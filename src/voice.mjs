// 固定文案按本体分开：警告、计时、开关提示等不进台词库的句子
// 台词库（LINES / LINES_PAIMON）管随机台词，这里管状态与提示

const FAIRY = {
  approval: '主人，有一项操作等你确认',
  cancelled: '已取消 · 用时 {elapsed}',
  workWarn: '——叮～警告：本系统工作中。主人，别点，别连击。',
  workFlingWarn: '——叮～警告：本系统正在工作。主人，禁止甩动，位移请求驳回。',
  timerDone: '时间到。点一下桌宠确认。',
  timerCancelled: '计时已取消。',
  timerStarted: '计时 {label}。到点我叫您。',
  timerZero: '计时已取消。',
  timerExtended: '多计 {label}。',
  countdown: '倒计时 {time}',
  countdownPaused: '倒计时 {time}（已暂停）',
  palette: '配色：{name}',
  updated: '已更新开关。',
  resetPos: '已复位到默认位置。',
  shown: '桌宠已显示。',
  hidden: '桌宠已隐藏。',
  saved: '设置已保存。',
  ackLater: '知道了。下次我会提前一点叫您。',
  taskErrorCleared: '好，我看过了。',
  noSession: '没有找到会话。',
  stopRequested: '已请求停止当前会话的轮次。',
  stopFailed: '停止失败：{error}'
};

const PAIMON = {
  approval: '旅行者，有个操作要你点头哦',
  cancelled: '取消啦 · 用了 {elapsed}',
  workWarn: '——喂喂！派蒙在忙呢，别戳别戳！',
  workFlingWarn: '——呀！派蒙在干活，不许甩！',
  timerDone: '时间到啦！快戳派蒙一下！',
  timerCancelled: '计时取消咯。',
  timerStarted: '派蒙计时 {label}，到点喊你！',
  timerZero: '唔，时间是零，派蒙不启动啦。',
  timerExtended: '派蒙帮你多计 {label}。',
  countdown: '倒计时 {time}',
  countdownPaused: '倒计时 {time}（暂停中）',
  palette: '换成{name}啦！',
  updated: '开关改好啦！',
  resetPos: '派蒙回到老位置啦。',
  shown: '派蒙出来啦！',
  hidden: '派蒙先躲起来。',
  saved: '设置存好啦！',
  ackLater: '知道啦，派蒙下次早点叫你。',
  taskErrorCleared: '派蒙知道啦，不闹咯。',
  noSession: '唔，没找到会话。',
  stopRequested: '派蒙去喊停了！',
  stopFailed: '唔，停不下来：{error}'
};

export const VOICES = { fairy: FAIRY, paimon: PAIMON };

export function voiceFor(body) {
  return body === 'paimon' ? PAIMON : FAIRY;
}
