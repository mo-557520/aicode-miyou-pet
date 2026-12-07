export function createModule(modules) {
  const state = {};
  let self;
  function searchEntries() {
    var entries = [];
    Array.prototype.forEach.call(document.querySelectorAll('details.group'), function (group) {
      if (group.hidden)
        return;
      var titleNode = group.querySelector('.group-title');
      var title = titleNode ? titleNode.textContent : '';
      Array.prototype.forEach.call(group.querySelectorAll('.row'), function (row) {
        if (row.hidden)
          return;
        if (row.closest('#line-sets') !== null)
          return;
        var labelNode = row.querySelector('.label');
        if (labelNode === null)
          return;
        var text = labelNode.textContent.replace(/\s+/g, ' ').trim();
        if (text.length === 0)
          return;
        entries.push({
          group: group,
          target: row,
          title: title,
          label: text
        });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#line-sets details[data-category]'), function (details) {
      var labelNode = details.querySelector('.line-title');
      entries.push({
        group: details.closest('details.group'),
        target: details,
        title: '台词库',
        label: labelNode ? labelNode.textContent : '台词'
      });
    });
    return entries;
  }
  function focusEntry(entry) {
    if (entry.group !== null)
      entry.group.open = true;
    var lineGroup = entry.target.closest('details.line-group');
    if (lineGroup !== null)
      lineGroup.open = true;
    if (entry.target.tagName === 'DETAILS')
      entry.target.open = true;
    entry.target.scrollIntoView({ block: 'center' });
    entry.target.classList.remove('is-target');
    void entry.target.offsetWidth;
    entry.target.classList.add('is-target');
    setTimeout(function () {
      entry.target.classList.remove('is-target');
    }, 1700);
  }
  function renderSearch() {
    try {
      self.renderSearchInner();
    } catch (error) {
      modules['bridge'].debugLog('search.error', { message: String(error && error.message ? error.message : error).slice(0, 120) });
      var host = modules['bridge'].state.el('search-results');
      if (host === null)
        return;
      host.textContent = '';
      var fail = document.createElement('div');
      fail.className = 'search-empty';
      fail.textContent = '搜索出错\uFF1A' + (error && error.message ? error.message : error);
      host.appendChild(fail);
    }
  }
  function renderSearchInner() {
    var input = modules['bridge'].state.el('settings-search');
    var host = modules['bridge'].state.el('search-results');
    if (input === null || host === null) {
      modules['bridge'].debugLog('search.missing', {
        input: input !== null,
        host: host !== null
      });
      return;
    }
    var query = input.value.trim().toLowerCase();
    self.state.lastRenderedQuery = query;
    host.hidden = query.length === 0;
    if (self.state.searchClear !== null)
      self.state.searchClear.hidden = query.length === 0;
    modules['bridge'].debugLog('search.input', { q: query.slice(0, 24) });
    host.textContent = '';
    var hint = document.createElement('div');
    hint.className = 'search-empty';
    if (query.length === 0)
      return;
    var matched = self.searchEntries().filter(function (entry) {
      return entry.label.toLowerCase().indexOf(query) >= 0 || entry.title.toLowerCase().indexOf(query) >= 0;
    }).slice(0, 12);
    modules['bridge'].debugLog('search.result', {
      q: query.slice(0, 24),
      n: matched.length
    });
    if (matched.length === 0) {
      hint.textContent = '没有找到相关设置\u3002';
      host.appendChild(hint);
      return;
    }
    matched.forEach(function (entry) {
      var picked = false;
      var pick = function (event) {
        if (picked)
          return;
        picked = true;
        if (event && typeof event.preventDefault === 'function')
          event.preventDefault();
        modules['bridge'].debugLog('search.pick', {
          label: entry.label.slice(0, 20),
          via: event ? event.type : ''
        });
        if (self.state.settingsSearchInput !== null) {
          self.state.settingsSearchInput.value = '';
          self.state.settingsSearchInput.blur();
        }
        self.setSearchOpen(false);
        setTimeout(function () {
          self.focusEntry(entry);
          self.renderSearch();
        }, 60);
      };
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'search-item';
      var tag = document.createElement('span');
      tag.className = 'search-group';
      tag.textContent = entry.title;
      button.appendChild(tag);
      button.appendChild(document.createTextNode(entry.label));
      button.addEventListener('pointerdown', pick);
      button.addEventListener('touchstart', pick, { passive: false });
      button.addEventListener('click', pick);
      host.appendChild(button);
    });
    var firstItem = host.querySelector('.search-item');
    var hostRect = host.getBoundingClientRect();
    var itemRect = firstItem === null ? null : firstItem.getBoundingClientRect();
    var hostStyle = getComputedStyle(host);
    var barRect = self.state.searchBar === null ? null : self.state.searchBar.getBoundingClientRect();
    modules['bridge'].debugLog('search.layout', {
      n: matched.length,
      host: Math.round(hostRect.width) + 'x' + Math.round(hostRect.height) + '@' + Math.round(hostRect.top),
      hostScroll: host.scrollHeight,
      hostStyle: hostStyle.display + '/' + hostStyle.maxHeight + '/' + hostStyle.overflow,
      bar: barRect === null ? null : Math.round(barRect.width) + 'x' + Math.round(barRect.height) + '@' + Math.round(barRect.top),
      item: itemRect === null ? null : Math.round(itemRect.width) + 'x' + Math.round(itemRect.height) + '@' + Math.round(itemRect.top),
      color: firstItem === null ? '' : getComputedStyle(firstItem).color,
      opacity: firstItem === null ? '' : getComputedStyle(firstItem).opacity,
      display: firstItem === null ? '' : getComputedStyle(firstItem).display
    });
  }
  function syncSearchValue() {
    if (self.state.searchBar === null || self.state.searchBar.hidden)
      return;
    var input = modules['bridge'].state.el('settings-search');
    if (input === null)
      return;
    if (input.value.trim().toLowerCase() === self.state.lastRenderedQuery)
      return;
    modules['bridge'].debugLog('search.poll', { q: input.value.slice(0, 24) });
    self.renderSearch();
  }
  function setSearchOpen(open) {
    modules['bridge'].debugLog('search.toggle', {
      open: open,
      bar: self.state.searchBar !== null,
      input: self.state.settingsSearchInput !== null
    });
    if (self.state.searchBar !== null)
      self.state.searchBar.hidden = !open;
    if (self.state.searchToggle !== null)
      self.state.searchToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (self.state.settingsSearchInput === null)
      return;
    if (!open) {
      if (self.state.searchPoll !== null) {
        clearInterval(self.state.searchPoll);
        self.state.searchPoll = null;
      }
      self.state.settingsSearchInput.blur();
      return;
    }
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
    self.state.settingsSearchInput.focus();
    self.state.settingsSearchInput.select();
    self.renderSearch();
    if (self.state.searchPoll === null)
      self.state.searchPoll = setInterval(self.syncSearchValue, 300);
  }
  function initializeState() {
    state.searchToggle = modules['bridge'].state.el('search-toggle');
    state.searchBar = modules['bridge'].state.el('search-bar');
    state.searchClear = modules['bridge'].state.el('search-clear');
    state.settingsSearchInput = modules['bridge'].state.el('settings-search');
    state.lastRenderedQuery = null;
    state.searchPoll = null;
  }
  function mount() {
    if (self.state.settingsSearchInput !== null) {
      var onSearchInput = function () {
        setTimeout(function () {
          modules['bridge'].debugLog('search.event', { q: self.state.settingsSearchInput.value.slice(0, 24) });
          self.renderSearch();
        }, 0);
      };
      self.state.settingsSearchInput.addEventListener('input', onSearchInput);
      self.state.settingsSearchInput.addEventListener('compositionend', onSearchInput);
      self.state.settingsSearchInput.addEventListener('change', onSearchInput);
      self.state.settingsSearchInput.addEventListener('keyup', onSearchInput);
      self.state.settingsSearchInput.addEventListener('search', onSearchInput);
      self.state.settingsSearchInput.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape')
          return;
        self.state.settingsSearchInput.value = '';
        self.renderSearch();
        self.setSearchOpen(false);
      });
    }
    if (self.state.searchToggle !== null) {
      self.state.searchToggle.addEventListener('click', function (event) {
        event.stopPropagation();
        self.setSearchOpen(self.state.searchToggle.getAttribute('aria-expanded') !== 'true');
      });
    }
    if (self.state.searchClear !== null) {
      self.state.searchClear.addEventListener('click', function () {
        if (self.state.settingsSearchInput === null)
          return;
        self.state.settingsSearchInput.value = '';
        self.renderSearch();
        self.state.settingsSearchInput.focus();
      });
    }
  }
  self = {
    state,
    searchEntries,
    focusEntry,
    renderSearch,
    renderSearchInner,
    syncSearchValue,
    setSearchOpen,
    initializeState,
    mount
  };
  return self;
}
