export function createModule(modules) {
  const state = {};
  let self;
  function currentTheme() {
    return state.themeRoot.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  function applyTheme(theme) {
    state.themeRoot.setAttribute('data-theme', theme);
    if (state.themeToggle) state.themeToggle.setAttribute('aria-label', theme === 'dark' ? '切换到白天' : '切换到黑夜');
  }
  function readStoredTheme() {
    try { const value = window.localStorage.getItem(state.THEME_KEY); return value === 'light' || value === 'dark' ? value : null; }
    catch (error) { return null; }
  }
  function lockPageScroll() {
    if (state.scrollLocked) return;
    state.scrollLocked = true;
    state.themeRoot.classList.add('theme-switching');
    window.addEventListener('touchmove', state.blockScroll, {passive:false});
    window.addEventListener('wheel', state.blockScroll, {passive:false});
  }
  function unlockPageScroll() {
    if (!state.scrollLocked) return;
    state.scrollLocked = false;
    state.themeRoot.classList.remove('theme-switching');
    window.removeEventListener('touchmove', state.blockScroll);
    window.removeEventListener('wheel', state.blockScroll);
  }
  async function revealTheme(next) {
    if (state.themeSwitching) return;
    state.themeSwitching = true;
    let transition = null;
    let watchdog = null;
    let released = false;
    const finish = () => {
      if (released) return;
      released = true;
      if (watchdog !== null) clearTimeout(watchdog);
      for (const name of ['--reveal-x','--reveal-y','--reveal-end']) state.themeRoot.style.removeProperty(name);
      unlockPageScroll();
      state.themeSwitching = false;
      if (modules['boot'].refreshProgress) void modules['boot'].refreshProgress();
    };
    try {
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || typeof document.startViewTransition !== 'function') { applyTheme(next); return; }
      const rect = state.themeToggle.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const reach = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 48);
      state.themeRoot.style.setProperty('--reveal-x', x + 'px');
      state.themeRoot.style.setProperty('--reveal-y', y + 'px');
      state.themeRoot.style.setProperty('--reveal-end', reach + 'px');
      lockPageScroll();
      transition = document.startViewTransition(() => { if (!released) applyTheme(next); });
      watchdog = setTimeout(() => {
        if (transition && typeof transition.skipTransition === 'function') transition.skipTransition();
        applyTheme(next);
        finish();
      }, 1800);
      await transition.finished;
    } catch (error) {
      if (released) return;
      if (transition && typeof transition.skipTransition === 'function') transition.skipTransition();
      applyTheme(next);
    } finally { finish(); }
  }
  function initializeState() {
    state.THEME_KEY = 'miyou-pet-config-theme';
    state.themeRoot = document.documentElement;
    state.themeToggle = document.getElementById('theme-toggle');
    state.themeSwitching = false;
    state.scrollLocked = false;
    state.blockScroll = event => event.preventDefault();
  }
  function mount() {
    applyTheme(readStoredTheme() || 'dark');
    if (state.themeToggle) state.themeToggle.addEventListener('click', event => {
      event.stopPropagation();
      if (state.themeSwitching) return;
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      void revealTheme(next);
      try { window.localStorage.setItem(state.THEME_KEY, next); } catch (error) {}
      modules['bridge'].debugLog('theme.toggle', {theme:next});
    });
  }
  self = {state,currentTheme,applyTheme,readStoredTheme,lockPageScroll,unlockPageScroll,revealTheme,initializeState,mount};
  return self;
}
