export function createModule(modules) {
  const state = {};
  let self;
  function handleMessage(message) {
    if (message === null || typeof message !== 'object')
      return;
    switch (message.type) {
    case 'bubble.show':
      modules['window'].show(message);
      break;
    case 'bubble.anchor':
      modules['window'].updateAnchor(message);
      break;
    case 'bubble.hide':
      modules['window'].hide();
      break;
    case 'bubble.theme':
      modules['window'].applyTheme(message.body, message.text, message.outline);
      break;
    case 'bubble.alert':
      if (modules['bridge'].state.say !== null)
        modules['bridge'].state.say.classList.toggle('is-timer-alert', message.on === true);
      break;
    case 'resize':
      modules['window'].syncScale();
      break;
    case 'appState':
      if (message.foreground !== true)
        modules['window'].hide();
      break;
    default:
      break;
    }
  }
  function initializeState() {
  }
  function mount() {
  }
  self = {
    state,
    handleMessage,
    initializeState,
    mount
  };
  return self;
}
