(() => {
  // pages/modules/config2/bridge.mjs
  function createModule(modules2) {
    const state = {};
    let self;
    function versionTag(version) {
      if (typeof version !== "string" || version.length === 0)
        return "unknown";
      var match = version.match(/(?:^|-)(rc\.\d+)$/);
      return match ? match[1] : version;
    }
    function applyPageVersion(version) {
      if (typeof version !== "string" || version.length === 0)
        return;
      self.state.PAGE_VERSION = version;
      document.documentElement.setAttribute("data-version", version);
      var label = document.querySelector(".ver");
      if (label !== null)
        label.textContent = self.versionTag(version);
    }
    function showBuildStatus(data) {
      const node = self.state.el("build-status");
      if (!node) return;
      const pageBuild = true ? "715247e5c951" : "unknown";
      const backendBuild = data && data.buildId || "unknown";
      const mismatch = pageBuild !== backendBuild;
      node.textContent = "页面 " + pageBuild + " · 后台 " + backendBuild + (mismatch ? " · 未同步" : " · 已同步");
      node.dataset.mismatch = String(mismatch);
      const notice = self.state.el("build-notice");
      if (notice) {
        notice.textContent = mismatch ? "页面已更新，请关闭设置页后重新打开。" : "";
        notice.hidden = !mismatch;
      }
    }
    function debugLog(event, detail) {
      if (self.state.api === void 0 || typeof self.state.api.invoke !== "function")
        return;
      try {
        var payload = {
          event,
          v: self.state.PAGE_VERSION
        };
        if (detail) {
          Object.keys(detail).forEach(function(key) {
            payload[key] = detail[key];
          });
        }
        void self.state.api.invoke("config.debug", payload);
      } catch (error) {
      }
    }
    function initializeState() {
      state.api = window.aicode;
      state.PAGE_VERSION = document.documentElement.getAttribute("data-version") || "unknown";
      state.headerNode = document.querySelector("header");
      state.el = function(id) {
        return document.getElementById(id);
      };
    }
    function mount() {
      if (self.state.api !== void 0 && typeof self.state.api.context === "function") {
        Promise.resolve(self.state.api.context()).then(function(context) {
          if (context && typeof context.version === "string")
            self.applyPageVersion(context.version);
        }).catch(function() {
        });
      }
      if (self.state.headerNode !== null && getComputedStyle(self.state.headerNode).position === "static") {
        self.state.headerNode.style.position = "relative";
      }
      self.debugLog("page.ready", {
        href: location.href.slice(-36),
        html: document.documentElement.getAttribute("data-version"),
        toggle: modules2["search"].state.searchToggle !== null,
        bar: modules2["search"].state.searchBar !== null,
        clear: modules2["search"].state.searchClear !== null,
        input: modules2["search"].state.settingsSearchInput !== null,
        bridge: self.state.api !== void 0 && typeof self.state.api.invoke === "function"
      });
    }
    self = {
      state,
      versionTag,
      applyPageVersion,
      showBuildStatus,
      debugLog,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/theme.mjs
  function createModule2(modules2) {
    const state = {};
    let self;
    function currentTheme() {
      return state.themeRoot.getAttribute("data-theme") === "light" ? "light" : "dark";
    }
    function applyTheme(theme) {
      state.themeRoot.setAttribute("data-theme", theme);
      if (state.themeToggle) state.themeToggle.setAttribute("aria-label", theme === "dark" ? "切换到白天" : "切换到黑夜");
    }
    function readStoredTheme() {
      try {
        const value = window.localStorage.getItem(state.THEME_KEY);
        return value === "light" || value === "dark" ? value : null;
      } catch (error) {
        return null;
      }
    }
    function lockPageScroll() {
      if (state.scrollLocked) return;
      state.scrollLocked = true;
      state.themeRoot.classList.add("theme-switching");
      window.addEventListener("touchmove", state.blockScroll, { passive: false });
      window.addEventListener("wheel", state.blockScroll, { passive: false });
    }
    function unlockPageScroll() {
      if (!state.scrollLocked) return;
      state.scrollLocked = false;
      state.themeRoot.classList.remove("theme-switching");
      window.removeEventListener("touchmove", state.blockScroll);
      window.removeEventListener("wheel", state.blockScroll);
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
        for (const name of ["--reveal-x", "--reveal-y", "--reveal-end"]) state.themeRoot.style.removeProperty(name);
        unlockPageScroll();
        state.themeSwitching = false;
        if (modules2["boot"].refreshProgress) void modules2["boot"].refreshProgress();
      };
      try {
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced || typeof document.startViewTransition !== "function") {
          applyTheme(next);
          return;
        }
        const rect = state.themeToggle.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        const reach = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 48);
        state.themeRoot.style.setProperty("--reveal-x", x + "px");
        state.themeRoot.style.setProperty("--reveal-y", y + "px");
        state.themeRoot.style.setProperty("--reveal-end", reach + "px");
        lockPageScroll();
        transition = document.startViewTransition(() => {
          if (!released) applyTheme(next);
        });
        watchdog = setTimeout(() => {
          if (transition && typeof transition.skipTransition === "function") transition.skipTransition();
          applyTheme(next);
          finish();
        }, 1800);
        await transition.finished;
      } catch (error) {
        if (released) return;
        if (transition && typeof transition.skipTransition === "function") transition.skipTransition();
        applyTheme(next);
      } finally {
        finish();
      }
    }
    function initializeState() {
      state.THEME_KEY = "miyou-pet-config-theme";
      state.themeRoot = document.documentElement;
      state.themeToggle = document.getElementById("theme-toggle");
      state.themeSwitching = false;
      state.scrollLocked = false;
      state.blockScroll = (event) => event.preventDefault();
    }
    function mount() {
      applyTheme(readStoredTheme() || "dark");
      if (state.themeToggle) state.themeToggle.addEventListener("click", (event) => {
        event.stopPropagation();
        if (state.themeSwitching) return;
        const next = currentTheme() === "dark" ? "light" : "dark";
        void revealTheme(next);
        try {
          window.localStorage.setItem(state.THEME_KEY, next);
        } catch (error) {
        }
        modules2["bridge"].debugLog("theme.toggle", { theme: next });
      });
    }
    self = { state, currentTheme, applyTheme, readStoredTheme, lockPageScroll, unlockPageScroll, revealTheme, initializeState, mount };
    return self;
  }

  // pages/modules/config2/form.mjs
  function createModule3(modules2) {
    const state = {};
    let self;
    function syncRangeLabel(id) {
      var label = modules2["bridge"].state.el(id + "-value");
      var format = self.state.RANGE_LABELS[id];
      if (label === null || format === void 0)
        return;
      label.textContent = format(modules2["bridge"].state.el(id).value);
    }
    function renderSwatches(hostId, items, current, onPick) {
      var host = modules2["bridge"].state.el(hostId);
      if (host === null)
        return;
      host.textContent = "";
      items.forEach(function(preset) {
        var button = document.createElement("button");
        button.type = "button";
        button.setAttribute("data-id", preset.id);
        button.setAttribute("aria-pressed", preset.id === current ? "true" : "false");
        var dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = preset.colors ? "linear-gradient(135deg, " + preset.colors[0] + ", " + preset.colors[1] + ")" : preset.color;
        button.appendChild(dot);
        button.appendChild(document.createTextNode(preset.name));
        button.addEventListener("click", function() {
          onPick(preset.id);
          Array.prototype.forEach.call(host.querySelectorAll("button"), function(node) {
            node.setAttribute("aria-pressed", node.getAttribute("data-id") === preset.id ? "true" : "false");
          });
          modules2["persistence"].scheduleSave();
        });
        host.appendChild(button);
      });
    }
    function renderPalettes() {
      self.renderSwatches("palettes", self.state.PALETTES, self.state.currentPalette, function(id) {
        self.state.currentPalette = id;
      });
      self.renderSwatches("alert-palettes", self.state.PALETTES, self.state.currentAlertPalette, function(id) {
        self.state.currentAlertPalette = id;
      });
      self.renderSwatches("bubble-colors", self.state.PALETTES, self.state.currentBubbleColor, function(id) {
        self.state.currentBubbleColor = id;
      });
      self.renderSwatches("bubble-alert-colors", self.state.PALETTES, self.state.currentBubbleAlert, function(id) {
        self.state.currentBubbleAlert = id;
      });
      self.renderSwatches("bubble-text-colors", self.state.TEXT_COLORS, self.state.currentTextColor, function(id) {
        self.state.currentTextColor = id;
      });
    }
    function renderBodies() {
      var host = modules2["bridge"].state.el("bodies");
      if (host === null)
        return;
      host.textContent = "";
      self.state.BODIES.forEach(function(body) {
        var button = document.createElement("button");
        button.type = "button";
        button.setAttribute("data-body", body.id);
        button.setAttribute("aria-pressed", body.id === self.state.currentBody ? "true" : "false");
        var thumb = document.createElement("img");
        thumb.className = "body-thumb";
        thumb.src = body.thumb;
        thumb.alt = "";
        var name = document.createElement("span");
        name.className = "body-name";
        name.textContent = body.name;
        button.appendChild(thumb);
        button.appendChild(name);
        button.addEventListener("click", function() {
          void modules2["persistence"].switchBody(body.id);
        });
        host.appendChild(button);
      });
    }
    function applyBodyVisibility() {
      var paimon = self.state.currentBody === "paimon";
      Array.prototype.forEach.call(document.querySelectorAll("[data-fairy-only]"), function(node) {
        node.hidden = paimon;
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-paimon-only]"), function(node) {
        node.hidden = !paimon;
      });
    }
    function syncDependencies() {
      const el = modules2["bridge"].state.el;
      const rules = [["whisper-sec", "whisper-enabled"], ["sleep-min", "sleep-enabled"], ["status-lines", "status-bubble"]];
      rules.forEach(function(pair) {
        const control = el(pair[0]);
        const inactive = !el(pair[1]).checked;
        control.disabled = inactive || modules2["persistence"].state.formOperation;
        control.closest(".row").classList.toggle("is-dependent-off", inactive);
      });
      const bodyName = self.state.currentBody === "paimon" ? "派蒙" : "Fairy";
      const editing = el("editing-body");
      if (editing) editing.textContent = "正在编辑：" + bodyName;
      document.querySelectorAll("[data-body-scope]").forEach(function(node) {
        node.textContent = bodyName + " 独立";
      });
    }
    function readForm() {
      return {
        enabled: modules2["bridge"].state.el("en-enabled").checked,
        visibilityPolicy: modules2["bridge"].state.el("vis-policy").value,
        sizePct: Number(modules2["bridge"].state.el("size-pct").value),
        palette: self.state.currentPalette,
        body: self.state.currentBody,
        bubble: {
          sizePct: Number(modules2["bridge"].state.el("bubble-size").value),
          fontPx: Number(modules2["bridge"].state.el("bubble-font").value),
          durationSec: Number(modules2["bridge"].state.el("bubble-duration").value),
          bold: modules2["bridge"].state.el("bubble-bold").checked,
          transparency: 100 - Number(modules2["bridge"].state.el("bubble-transparency").value),
          color: self.state.currentBubbleColor,
          alertColor: self.state.currentBubbleAlert,
          textColor: self.state.currentTextColor,
          outline: modules2["bridge"].state.el("bubble-outline").checked
        },
        motion: {
          bobPx: Number(modules2["bridge"].state.el("bob-px").value),
          bobSec: Number(modules2["bridge"].state.el("bob-sec").value),
          tilt: Number(modules2["bridge"].state.el("tilt").value)
        },
        blink: {
          sec: Number(modules2["bridge"].state.el("blink-sec").value),
          jitterPct: Number(modules2["bridge"].state.el("blink-jitter").value),
          doubleChance: Number(modules2["bridge"].state.el("blink-double").value) / 100
        },
        behavior: {
          clickSpeak: modules2["bridge"].state.el("click-speak").checked,
          statusBubble: modules2["bridge"].state.el("status-bubble").checked,
          statusLines: Number(modules2["bridge"].state.el("status-lines").value),
          workingSec: Number(modules2["bridge"].state.el("working-sec").value),
          timerBubble: self.state.currentSettings && self.state.currentSettings.behavior ? self.state.currentSettings.behavior.timerBubble === true : false,
          edgeHide: modules2["bridge"].state.el("edge-hide").checked,
          edgeSnap: modules2["bridge"].state.el("edge-snap").checked,
          fling: modules2["bridge"].state.el("fling-enabled").checked,
          taskAlert: modules2["bridge"].state.el("task-alert").checked,
          lockPos: self.state.currentSettings && self.state.currentSettings.behavior ? self.state.currentSettings.behavior.lockPos === true : false
        },
        lineSets: modules2["lines"].collectLineSets(),
        lineStyles: modules2["lines"].collectLineStyles(),
        toolLabels: modules2["lines"].collectToolLabels(),
        work: {
          halfEye: modules2["bridge"].state.el("half-eye").checked,
          scan: modules2["bridge"].state.el("scan").checked,
          holdMs: Number(modules2["bridge"].state.el("hold-ms").value)
        },
        whisper: {
          enabled: modules2["bridge"].state.el("whisper-enabled").checked,
          intervalSec: Number(modules2["bridge"].state.el("whisper-sec").value)
        },
        sleep: {
          enabled: modules2["bridge"].state.el("sleep-enabled").checked,
          afterMin: self.state.SLEEP_STEPS[Number(modules2["bridge"].state.el("sleep-min").value)] || 10
        },
        greet: { enabled: modules2["bridge"].state.el("greet-enabled").checked },
        art: {
          opacity: Number(modules2["bridge"].state.el("art-opacity").value) / 100,
          outline: modules2["bridge"].state.el("outline-enabled").checked
        },
        cape: { enabled: modules2["bridge"].state.el("cape-enabled").checked },
        alertPalette: self.state.currentAlertPalette,
        performance: {
          grain: modules2["bridge"].state.el("perf-grain").checked,
          glow: modules2["bridge"].state.el("perf-glow").checked,
          glitch: modules2["bridge"].state.el("perf-glitch").checked
        }
      };
    }
    function fill(settings, opts) {
      self.state.currentSettings = settings;
      modules2["lines"].assignCurrentLineStyles(settings.lineStyles || {});
      self.state.currentPalette = settings.palette;
      self.state.currentAlertPalette = settings.alertPalette || "crimson";
      self.state.currentBubbleColor = settings.bubble.color || "gem";
      self.state.currentBubbleAlert = settings.bubble.alertColor || "crimson";
      self.state.currentTextColor = settings.bubble.textColor || "ink";
      self.state.currentBody = settings.body === "paimon" ? "paimon" : "fairy";
      self.state.lastSizePct = settings.sizePct;
      modules2["bridge"].state.el("diag-size").textContent = Math.round(self.state.SIZE_BASE.width * settings.sizePct / 100) + "×" + Math.round(self.state.SIZE_BASE.height * settings.sizePct / 100) + "（" + settings.sizePct + "%）";
      modules2["bridge"].state.el("diag-bubble-size").textContent = Math.round(self.state.BUBBLE_BASE.width * settings.bubble.sizePct / 100) + "×" + Math.round(self.state.BUBBLE_BASE.height * settings.bubble.sizePct / 100) + "（" + settings.bubble.sizePct + "%）";
      modules2["bridge"].state.el("en-enabled").checked = settings.enabled === true;
      modules2["bridge"].state.el("vis-policy").value = settings.visibilityPolicy;
      modules2["bridge"].state.el("size-pct").value = String(settings.sizePct);
      var artOpacity = Math.round((Number(settings.art && settings.art.opacity) || 1) * 100);
      modules2["bridge"].state.el("art-opacity").value = String(Math.max(30, Math.min(100, artOpacity)));
      modules2["bridge"].state.el("bob-px").value = String(settings.motion.bobPx);
      modules2["bridge"].state.el("bob-sec").value = String(settings.motion.bobSec);
      modules2["bridge"].state.el("tilt").value = String(settings.motion.tilt);
      modules2["bridge"].state.el("bubble-size").value = String(settings.bubble.sizePct);
      modules2["bridge"].state.el("bubble-font").value = String(settings.bubble.fontPx);
      modules2["bridge"].state.el("bubble-duration").value = String(settings.bubble.durationSec);
      modules2["bridge"].state.el("bubble-transparency").value = String(100 - settings.bubble.transparency);
      modules2["bridge"].state.el("bubble-bold").checked = settings.bubble.bold === true;
      modules2["bridge"].state.el("bubble-outline").checked = settings.bubble.outline === true;
      modules2["bridge"].state.el("blink-sec").value = String(settings.blink.sec);
      modules2["bridge"].state.el("blink-jitter").value = String(settings.blink.jitterPct);
      modules2["bridge"].state.el("blink-double").value = String(Math.round(settings.blink.doubleChance * 100));
      modules2["bridge"].state.el("click-speak").checked = settings.behavior.clickSpeak === true;
      modules2["bridge"].state.el("status-bubble").checked = settings.behavior.statusBubble !== false;
      modules2["bridge"].state.el("status-lines").value = String(settings.behavior.statusLines || 2);
      modules2["bridge"].state.el("working-sec").value = String(settings.behavior.workingSec === 0 ? 0 : settings.behavior.workingSec || 300);
      modules2["bridge"].state.el("edge-hide").checked = settings.behavior.edgeHide !== false;
      modules2["bridge"].state.el("edge-snap").checked = settings.behavior.edgeSnap !== false;
      modules2["bridge"].state.el("fling-enabled").checked = settings.behavior.fling !== false;
      modules2["bridge"].state.el("task-alert").checked = settings.behavior.taskAlert === true;
      modules2["bridge"].state.el("outline-enabled").checked = !!(settings.art && settings.art.outline);
      modules2["bridge"].state.el("cape-enabled").checked = !(settings.cape && settings.cape.enabled === false);
      var custom = {};
      var sets = settings.lineSets || {};
      Object.keys(sets).forEach(function(key) {
        custom[key] = sets[key];
      });
      if (!custom.tap) {
        var legacy = settings.behavior ? settings.behavior.lines : null;
        var defTap = modules2["lines"].state.lineDefaults.tap || [];
        var sameAsDefault = Array.isArray(legacy) && legacy.length === defTap.length && legacy.every(function(line, index) {
          return line === defTap[index];
        });
        if (Array.isArray(legacy) && legacy.length > 0 && !sameAsDefault)
          custom.tap = legacy;
      }
      if (!(opts && opts.keepLines === true))
        modules2["lines"].buildLineSets(null, custom, settings.toolLabels || {});
      modules2["bridge"].state.el("half-eye").checked = settings.work.halfEye === true;
      modules2["bridge"].state.el("scan").checked = settings.work.scan === true;
      modules2["bridge"].state.el("hold-ms").value = String(settings.work.holdMs);
      modules2["bridge"].state.el("whisper-enabled").checked = settings.whisper ? settings.whisper.enabled === true : false;
      var whisperChoices = [
        1,
        5,
        10,
        30,
        60
      ];
      var whisperSec = Number(settings.whisper ? settings.whisper.intervalSec : 60);
      var nearest = whisperChoices[0];
      var bestDist = Infinity;
      whisperChoices.forEach(function(choice) {
        var dist = Math.abs(choice - whisperSec);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = choice;
        }
      });
      modules2["bridge"].state.el("whisper-sec").value = String(nearest);
      modules2["bridge"].state.el("sleep-enabled").checked = settings.sleep ? settings.sleep.enabled !== false : true;
      var sleepMinutes = settings.sleep ? settings.sleep.afterMin : 10;
      var sleepIndex = 0;
      var sleepBest = Infinity;
      self.state.SLEEP_STEPS.forEach(function(step, index) {
        var diff = Math.abs(step - sleepMinutes);
        if (diff < sleepBest) {
          sleepBest = diff;
          sleepIndex = index;
        }
      });
      modules2["bridge"].state.el("sleep-min").value = String(sleepIndex);
      modules2["bridge"].state.el("greet-enabled").checked = settings.greet ? settings.greet.enabled !== false : true;
      modules2["bridge"].state.el("perf-grain").checked = settings.performance.grain === true;
      modules2["bridge"].state.el("perf-glow").checked = settings.performance.glow === true;
      modules2["bridge"].state.el("perf-glitch").checked = settings.performance.glitch === true;
      Object.keys(self.state.RANGE_LABELS).forEach(self.syncRangeLabel);
      self.renderPalettes();
      self.renderBodies();
      self.applyBodyVisibility();
      self.syncDependencies();
      modules2["bridge"].state.el("config-error").hidden = true;
      modules2["persistence"].assignSavedForm(JSON.stringify(self.readForm()));
      if (modules2["persistence"].state.formOperation)
        modules2["persistence"].lockFormControls();
    }
    function initializeState() {
      state.currentSettings = null;
      state.PALETTES = [
        {
          id: "gem",
          name: "宝石蓝",
          colors: [
            "#2b46c8",
            "#3481cd"
          ]
        },
        {
          id: "sakura",
          name: "樱粉",
          colors: [
            "#cf6b93",
            "#e081a6"
          ]
        },
        {
          id: "celadon",
          name: "青瓷",
          colors: [
            "#6fa495",
            "#7fb3a4"
          ]
        },
        {
          id: "amber",
          name: "琥珀金",
          colors: [
            "#d99b22",
            "#e6ac3c"
          ]
        },
        {
          id: "mono",
          name: "灰白",
          colors: [
            "#8a93a3",
            "#9aa4b5"
          ]
        },
        {
          id: "crimson",
          name: "绯红",
          colors: [
            "#c22f3b",
            "#d94a56"
          ]
        }
      ];
      state.BODIES = [
        {
          id: "fairy",
          name: "Fairy",
          thumb: "./body-fairy.svg"
        },
        {
          id: "paimon",
          name: "派蒙",
          thumb: "./paimon.webp"
        }
      ];
      state.TEXT_COLORS = [
        {
          id: "ink",
          name: "深灰",
          color: "#2b3348"
        },
        {
          id: "blue",
          name: "蓝",
          color: "#2f5bd3"
        },
        {
          id: "violet",
          name: "紫",
          color: "#7a4bd6"
        },
        {
          id: "green",
          name: "绿",
          color: "#2e8b57"
        },
        {
          id: "orange",
          name: "橙",
          color: "#d1791c"
        },
        {
          id: "red",
          name: "红",
          color: "#c22f3b"
        }
      ];
      state.currentPalette = "gem";
      state.currentAlertPalette = "crimson";
      state.currentBubbleColor = "gem";
      state.currentBubbleAlert = "crimson";
      state.currentTextColor = "ink";
      state.currentBody = "fairy";
      state.lastSizePct = null;
      state.SIZE_BASE = {
        width: 204,
        height: 196
      };
      state.BUBBLE_BASE = {
        width: 156,
        height: 94
      };
      state.SLEEP_STEPS = [
        0.5,
        1,
        1.5,
        2,
        3,
        5,
        10,
        20,
        30
      ];
      state.RANGE_LABELS = {
        "size-pct": function(value) {
          var pct = Number(value);
          return pct + "%\n" + Math.round(self.state.SIZE_BASE.width * pct / 100) + " × " + Math.round(self.state.SIZE_BASE.height * pct / 100);
        },
        "bubble-size": function(value) {
          return value + "%";
        },
        "bubble-font": function(value) {
          return value + "px";
        },
        "bubble-duration": function(value) {
          return Number(value).toFixed(1) + " 秒";
        },
        "bubble-transparency": function(value) {
          return value + "%";
        },
        "art-opacity": function(value) {
          return value + "%";
        },
        "bob-px": function(value) {
          return value + "px";
        },
        "bob-sec": function(value) {
          return value + " 秒";
        },
        tilt: function(value) {
          return value + "°";
        },
        "blink-sec": function(value) {
          return value + " 秒";
        },
        "blink-jitter": function(value) {
          return value + "%";
        },
        "blink-double": function(value) {
          return value + "%";
        },
        "hold-ms": function(value) {
          return Number(value) / 1e3 + " 秒";
        },
        "sleep-min": function(value) {
          var minutes = self.state.SLEEP_STEPS[Number(value)];
          if (!(minutes > 0))
            return "";
          if (minutes < 1)
            return Math.round(minutes * 60) + " 秒";
          if (minutes === 1)
            return "1 分钟";
          if (minutes === 1.5)
            return "1 分 30 秒";
          return minutes + " 分钟";
        },
        "whisper-sec": function(value) {
          var sec = Number(value);
          return sec < 60 ? sec + " 秒" : "1 分钟";
        },
        "status-lines": function(value) {
          return value === "1" ? "1 行（仅当前）" : value + " 行";
        },
        "working-sec": function(value) {
          var sec = Number(value);
          if (!(sec > 0))
            return "关闭";
          return sec >= 60 ? sec / 60 + " 分钟" : sec + " 秒";
        }
      };
    }
    function mount() {
      ["whisper-enabled", "sleep-enabled", "status-bubble"].forEach(function(id) {
        modules2["bridge"].state.el(id).addEventListener("change", self.syncDependencies);
      });
      Object.keys(self.state.RANGE_LABELS).forEach(function(id) {
        var input = modules2["bridge"].state.el(id);
        input.addEventListener("input", function() {
          self.syncRangeLabel(id);
          modules2["persistence"].scheduleSave();
        });
      });
      [
        "en-enabled",
        "vis-policy",
        "click-speak",
        "status-bubble",
        "edge-hide",
        "edge-snap",
        "fling-enabled",
        "task-alert",
        "whisper-enabled",
        "whisper-sec",
        "sleep-enabled",
        "greet-enabled",
        "outline-enabled",
        "cape-enabled",
        "half-eye",
        "scan",
        "perf-grain",
        "perf-glow",
        "perf-glitch",
        "bubble-bold",
        "bubble-outline"
      ].forEach(function(id) {
        modules2["bridge"].state.el(id).addEventListener("change", modules2["persistence"].scheduleSave);
      });
      Array.prototype.forEach.call(document.querySelectorAll('input[type="range"]'), function(range) {
        var startX = 0;
        var startY = 0;
        var startValue = "";
        var axis = null;
        range.addEventListener("touchstart", function(event) {
          var touch = event.touches[0];
          if (!touch)
            return;
          startX = touch.clientX;
          startY = touch.clientY;
          startValue = range.value;
          axis = null;
        }, { passive: true });
        range.addEventListener("touchmove", function(event) {
          var touch = event.touches[0];
          if (!touch || axis === "x")
            return;
          var dx = Math.abs(touch.clientX - startX);
          var dy = Math.abs(touch.clientY - startY);
          if (axis === null) {
            if (dx < 6 && dy < 6)
              return;
            axis = dy > dx ? "y" : "x";
          }
          if (axis === "y")
            range.value = startValue;
        }, { passive: true });
      });
    }
    function assignCurrentBody(value) {
      state.currentBody = value;
      return value;
    }
    function assignCurrentPalette(value) {
      state.currentPalette = value;
      return value;
    }
    function assignCurrentAlertPalette(value) {
      state.currentAlertPalette = value;
      return value;
    }
    function assignCurrentBubbleColor(value) {
      state.currentBubbleColor = value;
      return value;
    }
    function assignCurrentBubbleAlert(value) {
      state.currentBubbleAlert = value;
      return value;
    }
    function assignCurrentTextColor(value) {
      state.currentTextColor = value;
      return value;
    }
    self = {
      syncDependencies,
      assignCurrentBody,
      assignCurrentPalette,
      assignCurrentAlertPalette,
      assignCurrentBubbleColor,
      assignCurrentBubbleAlert,
      assignCurrentTextColor,
      state,
      syncRangeLabel,
      renderSwatches,
      renderPalettes,
      renderBodies,
      applyBodyVisibility,
      readForm,
      fill,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/lines.mjs
  function createModule4(modules2) {
    const state = {};
    let self;
    function lineValues(details) {
      if (details._pendingLines !== null && details._pendingLines !== void 0) {
        return details._pendingLines.map(function(line) {
          return line.trim();
        }).filter(function(line) {
          return line.length > 0;
        });
      }
      var out = [];
      Array.prototype.forEach.call(details.querySelectorAll(".line-item input, .line-item textarea"), function(input) {
        var value = input.value.trim();
        if (value.length > 0)
          out.push(value);
      });
      return out;
    }
    function updateLineTitle(details) {
      var key = details.getAttribute("data-category");
      var list = details.querySelector(".line-list");
      var title = details.querySelector(".line-title");
      if (list === null || title === null)
        return;
      var lines = self.lineValues(details);
      var def = self.state.lineDefaults[key] || [];
      var same = lines.length === def.length && lines.every(function(line, index) {
        return line === def[index];
      });
      title.textContent = (self.state.LINE_LABELS[key] || key) + "（" + lines.length + " 句" + (same ? "" : "，已自定义") + "）";
      var progressNode = details.querySelector(".line-progress");
      if (progressNode !== null) {
        var info = self.state.currentLineProgress[key];
        var seen = info && typeof info.seen === "number" ? info.seen : 0;
        progressNode.textContent = seen + "/" + lines.length;
      }
      Array.prototype.forEach.call(details.querySelectorAll(".line-item"), function(item, index) {
        var no = item.querySelector(".line-no");
        if (no !== null)
          no.textContent = String(index + 1);
      });
    }
    function resizeLineEditor(input) {
      input.style.height = "auto";
      input.style.height = Math.max(40, input.scrollHeight) + "px";
    }
    function buildLineRow(details, value) {
      var row = document.createElement("div");
      row.className = "line-item";
      var no = document.createElement("span");
      no.className = "line-no";
      var input = document.createElement("textarea");
      input.rows = 1;
      input.setAttribute("aria-label", "台词内容");
      input.value = value;
      input.addEventListener("focus", function() {
        self.resizeLineEditor(input);
      });
      input.addEventListener("blur", function() {
        if (!input.value.includes("\n")) input.style.height = "";
      });
      input.maxLength = 200;
      input.spellcheck = false;
      input.addEventListener("input", function() {
        self.resizeLineEditor(input);
        self.updateLineTitle(details);
        modules2["persistence"].scheduleSave();
      });
      var del = document.createElement("button");
      del.type = "button";
      del.className = "line-del";
      del.setAttribute("aria-label", "删除这一句");
      del.textContent = "×";
      del.addEventListener("click", function() {
        row.remove();
        self.updateLineTitle(details);
        modules2["persistence"].scheduleSave();
      });
      row.appendChild(no);
      row.appendChild(input);
      row.appendChild(del);
      var key = details.getAttribute("data-category");
      if (self.state.SINGLE_LINE_KEYS[key] === true) {
        row.classList.add("has-style");
        row.appendChild(self.buildLineStyle(key));
      }
      return row;
    }
    function buildLineStyle(key) {
      var wrap = document.createElement("div");
      wrap.className = "line-style";
      var dots = document.createElement("span");
      dots.className = "style-dots";
      var style = self.state.currentLineStyles[key] || {};
      var inherited = self.state.TEXT_TO_STATE[modules2["form"].state.currentTextColor] || "";
      var shown = style.color || self.state.STATE_DEFAULT[key] || inherited;
      self.state.STATE_COLORS.forEach(function(preset) {
        var dot = document.createElement("button");
        dot.type = "button";
        dot.className = "style-dot";
        dot.setAttribute("data-color", preset.id);
        dot.style.setProperty("--c", preset.color);
        if (shown === preset.id)
          dot.classList.add("is-on");
        dot.addEventListener("click", function(event) {
          event.preventDefault();
          var cur = self.state.currentLineStyles[key] || {};
          var nextColor = cur.color === preset.id ? "" : preset.id;
          self.state.currentLineStyles[key] = {
            color: nextColor,
            bold: cur.bold === true
          };
          var after = nextColor || self.state.STATE_DEFAULT[key] || inherited;
          Array.prototype.forEach.call(dots.querySelectorAll(".style-dot"), function(node) {
            node.classList.toggle("is-on", node.getAttribute("data-color") === after);
          });
          modules2["persistence"].scheduleSave();
        });
        dots.appendChild(dot);
      });
      var bold = document.createElement("button");
      bold.type = "button";
      bold.className = "style-bold";
      bold.textContent = "B";
      if (style.bold === true)
        bold.classList.add("is-on");
      bold.addEventListener("click", function(event) {
        event.preventDefault();
        var cur = self.state.currentLineStyles[key] || {};
        var nextBold = cur.bold !== true;
        self.state.currentLineStyles[key] = {
          color: cur.color || "",
          bold: nextBold
        };
        bold.classList.toggle("is-on", nextBold);
        modules2["persistence"].scheduleSave();
      });
      wrap.appendChild(dots);
      wrap.appendChild(bold);
      return wrap;
    }
    function renderLineList(details) {
      if (details._pendingLines === null || details._pendingLines === void 0)
        return;
      var list = details.querySelector(".line-list");
      if (list === null)
        return;
      var lines = details._pendingLines;
      details._pendingLines = null;
      lines.forEach(function(line) {
        list.appendChild(self.buildLineRow(details, line));
      });
      self.updateLineTitle(details);
      if (modules2["persistence"].state.formOperation)
        modules2["persistence"].lockFormControls();
    }
    function fillLineList(details, lines) {
      var list = details.querySelector(".line-list");
      if (list === null)
        return;
      list.textContent = "";
      details._pendingLines = lines.slice();
      if (details.open)
        self.renderLineList(details);
    }
    function createLineGroup(title) {
      var group = document.createElement("details");
      group.className = "line-group";
      group.setAttribute("data-line-group", title);
      var summary = document.createElement("summary");
      var name = document.createElement("span");
      name.className = "line-group-name";
      name.textContent = title;
      var arrow = document.createElement("span");
      arrow.className = "group-arrow";
      summary.appendChild(name);
      summary.appendChild(arrow);
      var body = document.createElement("div");
      body.className = "line-group-body";
      group.appendChild(summary);
      group.appendChild(body);
      return {
        group,
        body
      };
    }
    function buildLineSets(defaults, custom, customTools) {
      if (defaults)
        self.state.lineDefaults = defaults;
      var host = modules2["bridge"].state.el("line-sets");
      if (host === null)
        return;
      var openedGroups = {};
      Array.prototype.forEach.call(host.querySelectorAll("details.line-group"), function(group) {
        openedGroups[group.getAttribute("data-line-group")] = group.open === true;
      });
      var opened = {};
      Array.prototype.forEach.call(host.querySelectorAll("details[data-category][open]"), function(details) {
        opened[details.getAttribute("data-category")] = true;
      });
      self.state.lineGroupOpen = openedGroups;
      host.textContent = "";
      self.state.LINE_GROUPS.forEach(function(group) {
        var node = self.createLineGroup(group.title);
        group.items.forEach(function(pair) {
          var key = pair[0];
          var single = self.state.SINGLE_LINE_KEYS[key] === true;
          var customList = custom && Array.isArray(custom[key]) ? custom[key] : null;
          var list = customList || self.state.lineDefaults[key] || [];
          if (single)
            list = list.slice(0, 1);
          var details = document.createElement("details");
          details.className = "line-cat";
          details.setAttribute("data-category", key);
          var summary = document.createElement("summary");
          var title = document.createElement("span");
          title.className = "line-title";
          var resetBtn = document.createElement("button");
          resetBtn.type = "button";
          resetBtn.className = "line-reset";
          resetBtn.textContent = "恢复默认";
          summary.appendChild(title);
          if (!single && key !== "tool-labels") {
            var progress = document.createElement("span");
            progress.className = "line-progress";
            var info = self.state.currentLineProgress[key];
            var seen = info && typeof info.seen === "number" ? info.seen : 0;
            progress.textContent = seen + "/" + list.length;
            summary.appendChild(progress);
          }
          var listNode = document.createElement("div");
          listNode.className = "line-list";
          resetBtn.addEventListener("click", function(event) {
            event.preventDefault();
            event.stopPropagation();
            modules2["reset"].confirmDanger(resetBtn, "再点确认", function() {
              var def = self.state.lineDefaults[key] || [];
              delete self.state.currentLineStyles[key];
              self.fillLineList(details, single ? def.slice(0, 1) : def);
              self.updateLineTitle(details);
              modules2["persistence"].scheduleSave();
              modules2["feedback"].flash("已恢复「" + (self.state.LINE_LABELS[key] || key) + "」");
            });
          });
          details.appendChild(summary);
          details.appendChild(resetBtn);
          details.appendChild(listNode);
          if (!single) {
            var addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "action line-add";
            addBtn.textContent = "添加一句";
            addBtn.addEventListener("click", function() {
              self.renderLineList(details);
              if (listNode.querySelectorAll(".line-item").length >= 200) {
                modules2["feedback"].flash("每类最多 200 句");
                return;
              }
              var row = self.buildLineRow(details, "");
              listNode.appendChild(row);
              self.updateLineTitle(details);
              var input = row.querySelector("input, textarea");
              if (input !== null)
                input.focus();
            });
            details.appendChild(addBtn);
          }
          if (opened[key])
            details.setAttribute("open", "");
          self.fillLineList(details, list);
          self.updateLineTitle(details);
          details.addEventListener("toggle", function() {
            if (details.open)
              self.renderLineList(details);
          });
          node.body.appendChild(details);
        });
        if (openedGroups[group.title] === true)
          node.group.setAttribute("open", "");
        host.appendChild(node.group);
      });
      self.buildToolLabels(customTools);
      self.applyLinesFilter();
    }
    function updateToolTitle(details) {
      var title = details.querySelector(".line-title");
      if (title === null)
        return;
      var total = 0;
      var changed = 0;
      Array.prototype.forEach.call(details.querySelectorAll("input[data-tool-key]"), function(input) {
        total += 1;
        var key = input.getAttribute("data-tool-key");
        var value = input.value.trim();
        if (value.length > 0 && value !== (self.state.toolDefaults[key] || ""))
          changed += 1;
      });
      title.textContent = changed > 0 ? "工具动作（" + changed + " / " + total + " 项已自定义）" : "工具动作（默认）";
    }
    function resetToolLabels() {
      var details = modules2["bridge"].state.el("tool-label-group");
      if (details === null)
        return;
      Array.prototype.forEach.call(details.querySelectorAll("input[data-tool-key]"), function(input) {
        var key = input.getAttribute("data-tool-key");
        input.value = self.state.toolDefaults[key] || "";
      });
      self.updateToolTitle(details);
    }
    function buildToolLabels(customTools) {
      var host = modules2["bridge"].state.el("line-sets");
      if (host === null || self.state.toolItems.length === 0)
        return;
      var custom = customTools || {};
      var groupNode = self.createLineGroup("工具调用类");
      var details = document.createElement("details");
      details.id = "tool-label-group";
      details.className = "line-cat";
      details.setAttribute("data-category", "tool-labels");
      var summary = document.createElement("summary");
      var title = document.createElement("span");
      title.className = "line-title";
      var resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "line-reset";
      resetBtn.textContent = "全部恢复默认";
      summary.appendChild(title);
      var desc = document.createElement("div");
      desc.className = "hint";
      desc.textContent = "工具调用时 {action} 的取值；改动即时保存，MCP 与插件用 {name} 占位。";
      var list = document.createElement("div");
      list.className = "line-list";
      self.state.toolItems.forEach(function(pair) {
        var key = pair[0];
        var row = document.createElement("div");
        row.className = "line-item";
        var label = document.createElement("span");
        label.className = "line-no tool-no";
        label.textContent = pair[1];
        var input = document.createElement("input");
        input.type = "text";
        input.value = custom[key] || self.state.toolDefaults[key] || "";
        input.maxLength = 60;
        input.spellcheck = false;
        input.setAttribute("data-tool-key", key);
        input.addEventListener("input", function() {
          self.updateToolTitle(details);
          modules2["persistence"].scheduleSave();
        });
        row.appendChild(label);
        row.appendChild(input);
        list.appendChild(row);
      });
      resetBtn.addEventListener("click", function(event) {
        event.preventDefault();
        event.stopPropagation();
        modules2["reset"].confirmDanger(resetBtn, "再点确认", function() {
          self.resetToolLabels();
          modules2["persistence"].scheduleSave();
          modules2["feedback"].flash("工具动作已恢复默认");
        });
      });
      details.appendChild(summary);
      details.appendChild(resetBtn);
      details.appendChild(desc);
      details.appendChild(list);
      self.updateToolTitle(details);
      groupNode.body.appendChild(details);
      if (self.state.lineGroupOpen["工具调用类"] === true)
        groupNode.group.setAttribute("open", "");
      host.appendChild(groupNode.group);
    }
    function resetAllLineSets() {
      Array.prototype.forEach.call(document.querySelectorAll("#line-sets details[data-category]"), function(details) {
        if (details.getAttribute("data-category") === "tool-labels")
          return;
        var key = details.getAttribute("data-category");
        self.fillLineList(details, self.state.lineDefaults[key] || []);
        self.updateLineTitle(details);
      });
      self.resetToolLabels();
      modules2["persistence"].save();
      modules2["feedback"].flash("台词与工具动作已恢复默认");
    }
    function sameLineSets(left, right) {
      var a = left || {};
      var b = right || {};
      var ka = Object.keys(a);
      var kb = Object.keys(b);
      if (ka.length !== kb.length)
        return false;
      for (var i = 0; i < ka.length; i += 1) {
        var la = a[ka[i]];
        var lb = b[ka[i]];
        if (!Array.isArray(la) || !Array.isArray(lb) || la.length !== lb.length)
          return false;
        for (var j = 0; j < la.length; j += 1) {
          if (la[j] !== lb[j])
            return false;
        }
      }
      return true;
    }
    function sameToolLabels(left, right) {
      var a = left || {};
      var b = right || {};
      var ka = Object.keys(a);
      var kb = Object.keys(b);
      if (ka.length !== kb.length)
        return false;
      for (var i = 0; i < ka.length; i += 1) {
        if (a[ka[i]] !== b[ka[i]])
          return false;
      }
      return true;
    }
    function collectToolLabels() {
      var out = {};
      Array.prototype.forEach.call(document.querySelectorAll("#tool-label-group input[data-tool-key]"), function(input) {
        var key = input.getAttribute("data-tool-key");
        var value = input.value.trim();
        if (value.length === 0 || value === (self.state.toolDefaults[key] || ""))
          return;
        out[key] = value;
      });
      return out;
    }
    function collectLineSets() {
      var out = {};
      Array.prototype.forEach.call(document.querySelectorAll("#line-sets details[data-category]"), function(details) {
        var key = details.getAttribute("data-category");
        if (key === "tool-labels")
          return;
        if (details.querySelector(".line-list") === null)
          return;
        var lines = self.lineValues(details);
        var def = self.state.lineDefaults[key] || [];
        var same = lines.length === def.length && lines.every(function(line, index) {
          return line === def[index];
        });
        if (!same)
          out[key] = lines;
      });
      return out;
    }
    function collectLineStyles() {
      var out = {};
      Object.keys(self.state.currentLineStyles).forEach(function(key) {
        var style = self.state.currentLineStyles[key];
        if (style && (style.color || style.bold === true)) {
          out[key] = {
            color: style.color || "",
            bold: style.bold === true
          };
        }
      });
      return out;
    }
    function matchesLineRow(row, query) {
      if (row.textContent.toLowerCase().indexOf(query) >= 0)
        return true;
      var input = row.querySelector("input, textarea");
      return input !== null && input.value.toLowerCase().indexOf(query) >= 0;
    }
    function applyLinesFilter() {
      var input = modules2["bridge"].state.el("lines-search");
      var host = modules2["bridge"].state.el("line-sets");
      if (input === null || host === null)
        return;
      var query = input.value.trim().toLowerCase();
      var empty = modules2["bridge"].state.el("lines-empty");
      var groups = host.querySelectorAll("details.line-group");
      if (query.length === 0) {
        Array.prototype.forEach.call(groups, function(group) {
          group.hidden = false;
          Array.prototype.forEach.call(group.querySelectorAll("details[data-category]"), function(details) {
            details.hidden = false;
            Array.prototype.forEach.call(details.querySelectorAll(".line-item"), function(row) {
              row.hidden = false;
            });
          });
        });
        if (self.state.linesSearchOpen !== null) {
          Array.prototype.forEach.call(groups, function(group) {
            group.open = self.state.linesSearchOpen.groups[group.getAttribute("data-line-group")] === true;
            Array.prototype.forEach.call(group.querySelectorAll("details[data-category]"), function(details) {
              details.open = self.state.linesSearchOpen.cats[details.getAttribute("data-category")] === true;
            });
          });
          self.state.linesSearchOpen = null;
        }
        if (empty !== null)
          empty.hidden = true;
        return;
      }
      if (self.state.linesSearchOpen === null) {
        self.state.linesSearchOpen = {
          groups: {},
          cats: {}
        };
        Array.prototype.forEach.call(groups, function(group) {
          self.state.linesSearchOpen.groups[group.getAttribute("data-line-group")] = group.open === true;
          Array.prototype.forEach.call(group.querySelectorAll("details[data-category]"), function(details) {
            self.state.linesSearchOpen.cats[details.getAttribute("data-category")] = details.open === true;
          });
        });
      }
      var anyVisible = false;
      Array.prototype.forEach.call(groups, function(group) {
        var groupHit = false;
        Array.prototype.forEach.call(group.querySelectorAll("details[data-category]"), function(details) {
          var title = details.querySelector(".line-title");
          var titleHit = title !== null && title.textContent.toLowerCase().indexOf(query) >= 0;
          var rowHit = false;
          if (details._pendingLines !== null && details._pendingLines !== void 0) {
            var contentHit = self.lineValues(details).some(function(line) {
              return line.toLowerCase().indexOf(query) >= 0;
            });
            if (titleHit || contentHit)
              self.renderLineList(details);
          }
          Array.prototype.forEach.call(details.querySelectorAll(".line-item"), function(row) {
            var hit = titleHit || self.matchesLineRow(row, query);
            row.hidden = !hit;
            if (hit)
              rowHit = true;
          });
          var visible = titleHit || rowHit;
          details.hidden = !visible;
          details.open = visible;
          if (visible) {
            groupHit = true;
            anyVisible = true;
          }
        });
        group.hidden = !groupHit;
        if (groupHit)
          group.open = true;
      });
      if (empty !== null)
        empty.hidden = anyVisible;
    }
    function syncLinesClear() {
      if (self.state.linesClear !== null)
        self.state.linesClear.hidden = !(self.state.linesSearchInput !== null && self.state.linesSearchInput.value.length > 0);
    }
    function initializeState() {
      state.LINE_GROUPS = [
        {
          title: "问候类",
          items: [
            [
              "boot",
              "开机问候"
            ],
            [
              "morning",
              "早上"
            ],
            [
              "evening",
              "晚上"
            ],
            [
              "late_night",
              "深夜"
            ]
          ]
        },
        {
          title: "行为类",
          items: [
            [
              "tap",
              "单击"
            ],
            [
              "tap_many",
              "连点"
            ],
            [
              "fling",
              "被甩动"
            ],
            [
              "edge",
              "贴边"
            ]
          ]
        },
        {
          title: "闲聊类",
          items: [
            [
              "idle_long",
              "久置"
            ],
            [
              "random",
              "碎碎念"
            ],
            [
              "working",
              "工作陪聊"
            ]
          ]
        },
        {
          title: "睡眠类",
          items: [
            [
              "sleep",
              "入睡"
            ],
            [
              "wake",
              "被叫醒"
            ]
          ]
        },
        {
          title: "状态类",
          single: true,
          items: [
            [
              "ws_thinking",
              "思考中"
            ],
            [
              "ws_working",
              "工具调用"
            ],
            [
              "ws_waiting",
              "等待确认"
            ],
            [
              "ws_retry",
              "模型重试"
            ],
            [
              "ws_result",
              "思考完成"
            ],
            [
              "ws_success",
              "完成"
            ],
            [
              "ws_error",
              "出错"
            ]
          ]
        }
      ];
      state.SINGLE_LINE_KEYS = {};
      self.state.LINE_GROUPS.forEach(function(group) {
        if (group.single !== true)
          return;
        group.items.forEach(function(pair) {
          self.state.SINGLE_LINE_KEYS[pair[0]] = true;
        });
      });
      state.LINE_CATEGORIES = [];
      self.state.LINE_GROUPS.forEach(function(group) {
        group.items.forEach(function(pair) {
          self.state.LINE_CATEGORIES.push(pair);
        });
      });
      state.lineDefaults = {};
      state.toolDefaults = {};
      state.toolItems = [];
      state.lineGroupOpen = {};
      state.LINE_LABELS = {};
      self.state.LINE_CATEGORIES.forEach(function(pair) {
        self.state.LINE_LABELS[pair[0]] = pair[1];
      });
      state.STATE_COLORS = [
        {
          id: "red",
          color: "#c22f3b"
        },
        {
          id: "orange",
          color: "#d1791c"
        },
        {
          id: "yellow",
          color: "#d9a400"
        },
        {
          id: "green",
          color: "#2e8b57"
        },
        {
          id: "blue",
          color: "#2f5bd3"
        },
        {
          id: "indigo",
          color: "#4b3fbf"
        },
        {
          id: "purple",
          color: "#7a4bd6"
        }
      ];
      state.TEXT_TO_STATE = {
        blue: "blue",
        violet: "purple",
        green: "green",
        orange: "orange",
        red: "red"
      };
      state.STATE_DEFAULT = {
        ws_retry: "red",
        ws_waiting: "green"
      };
      state.currentLineStyles = {};
      state.currentLineProgress = {};
      state.linesSearchOpen = null;
      state.linesSearchInput = modules2["bridge"].state.el("lines-search");
      state.linesClear = modules2["bridge"].state.el("lines-clear");
    }
    function mount() {
      if (self.state.linesSearchInput !== null) {
        self.state.linesSearchInput.addEventListener("input", function() {
          self.syncLinesClear();
          self.applyLinesFilter();
        });
      }
      if (self.state.linesClear !== null && self.state.linesSearchInput !== null) {
        self.state.linesClear.addEventListener("click", function() {
          self.state.linesSearchInput.value = "";
          self.syncLinesClear();
          self.applyLinesFilter();
          self.state.linesSearchInput.focus();
        });
        self.syncLinesClear();
      }
    }
    function assignCurrentLineStyles(value) {
      state.currentLineStyles = value;
      return value;
    }
    function assignLineDefaults(value) {
      state.lineDefaults = value;
      return value;
    }
    function assignToolDefaults(value) {
      state.toolDefaults = value;
      return value;
    }
    function assignToolItems(value) {
      state.toolItems = value;
      return value;
    }
    function assignCurrentLineProgress(value) {
      state.currentLineProgress = value;
      return value;
    }
    self = {
      resizeLineEditor,
      assignCurrentLineStyles,
      assignLineDefaults,
      assignToolDefaults,
      assignToolItems,
      assignCurrentLineProgress,
      state,
      lineValues,
      updateLineTitle,
      buildLineRow,
      buildLineStyle,
      renderLineList,
      fillLineList,
      createLineGroup,
      buildLineSets,
      updateToolTitle,
      resetToolLabels,
      buildToolLabels,
      resetAllLineSets,
      sameLineSets,
      sameToolLabels,
      collectToolLabels,
      collectLineSets,
      collectLineStyles,
      matchesLineRow,
      applyLinesFilter,
      syncLinesClear,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/feedback.mjs
  function createModule5(modules2) {
    const state = {};
    let self;
    function hideFlash() {
      if (self.state.flashTimer !== null) {
        clearTimeout(self.state.flashTimer);
        self.state.flashTimer = null;
      }
      var node = modules2["bridge"].state.el("flash-toast");
      if (node !== null)
        node.classList.remove("on");
    }
    function placeFlash(node, target) {
      var width = node.offsetWidth;
      var height = node.offsetHeight;
      if (!(width > 0 && height > 0))
        return;
      var rect = target && typeof target.getBoundingClientRect === "function" ? target.getBoundingClientRect() : null;
      var left;
      var top;
      if (rect !== null && rect.width > 0 && rect.height > 0) {
        left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
        top = rect.top - height - 8;
        if (top < 8)
          top = rect.bottom + 8;
      } else {
        left = Math.max(8, (window.innerWidth - width) / 2);
        top = 72;
      }
      if (top + height > window.innerHeight - 8)
        top = Math.max(8, window.innerHeight - height - 8);
      node.style.left = Math.round(left) + "px";
      node.style.top = Math.round(top) + "px";
    }
    function flash(text, anchor) {
      var node = modules2["bridge"].state.el("flash-toast");
      if (node === null)
        return;
      node.textContent = text;
      node.classList.add("on");
      self.placeFlash(node, anchor || self.state.lastChangedEl);
      if (self.state.flashTimer !== null)
        clearTimeout(self.state.flashTimer);
      self.state.flashTimer = setTimeout(function() {
        self.state.flashTimer = null;
        node.classList.remove("on");
      }, 1800);
    }
    function markChanged(event) {
      var target = event.target;
      if (target === null || typeof target !== "object")
        return;
      if (typeof target.closest === "function" && target.closest("header"))
        return;
      if (typeof target.matches === "function" && target.matches("input, select, textarea, button")) {
        self.state.lastChangedEl = target;
        return;
      }
      if (typeof target.closest === "function") {
        var button = target.closest("button");
        if (button !== null)
          self.state.lastChangedEl = button;
      }
    }
    function showSizeNote(text) {
      var node = modules2["bridge"].state.el("size-note");
      if (node === null) {
        self.flash(text);
        return;
      }
      node.textContent = text;
      node.hidden = false;
      if (self.state.sizeNoteTimer !== null)
        clearTimeout(self.state.sizeNoteTimer);
      self.state.sizeNoteTimer = setTimeout(function() {
        self.state.sizeNoteTimer = null;
        node.hidden = true;
      }, 4e3);
    }
    function initializeState() {
      state.lastChangedEl = null;
      state.flashTimer = null;
      state.sizeNoteTimer = null;
    }
    function mount() {
      [
        "input",
        "change",
        "click"
      ].forEach(function(name) {
        document.addEventListener(name, self.markChanged, true);
      });
      window.addEventListener("scroll", self.hideFlash, { passive: true });
    }
    self = {
      state,
      hideFlash,
      placeFlash,
      flash,
      markChanged,
      showSizeNote,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/persistence.mjs
  function createModule6(modules2) {
    const state = {};
    let self;
    async function switchBody(id) {
      if (id === modules2["form"].state.currentBody || self.state.formOperation)
        return;
      await self.runFormOperation(async function() {
        var result = await modules2["bridge"].state.api.invoke("config.body", { body: id });
        if (!result || !result.settings) {
          modules2["feedback"].flash("切换失败");
          return;
        }
        modules2["form"].assignCurrentBody(result.settings.body);
        if (result.lineDefaults)
          modules2["lines"].assignLineDefaults(result.lineDefaults);
        if (result.toolDefaults)
          modules2["lines"].assignToolDefaults(result.toolDefaults);
        if (Array.isArray(result.toolItems))
          modules2["lines"].assignToolItems(result.toolItems);
        modules2["lines"].assignCurrentLineProgress(result.lineProgress || {});
        modules2["form"].fill(result.settings);
        modules2["diagnostics"].renderDiag(result.overlay, result.metrics, result.bubbleBox);
        modules2["diagnostics"].renderPos(result.petPos, result.petBox, result.petEdge, result.snapCount);
        modules2["feedback"].flash(modules2["form"].state.currentBody === "paimon" ? "已切换到派蒙" : "已切换到 Fairy");
      }, "切换失败");
    }
    function setSaveStatus(kind) {
      const el = modules2["bridge"].state.el;
      if (typeof el !== "function") return;
      const label = el("save-state");
      if (label === null) return;
      const labels = { loading: "正在读取…", pending: "有修改待保存", saving: "正在保存…", saved: "已保存", error: "保存失败，修改已保留" };
      label.textContent = labels[kind] || kind;
      label.dataset.state = kind;
      const retry = el("save-retry");
      if (retry) retry.hidden = kind !== "error";
    }
    function save() {
      if (self.state.saveTimer !== null) {
        clearTimeout(self.state.saveTimer);
        self.state.saveTimer = null;
      }
      if (self.state.savePromise !== null)
        return self.state.savePromise;
      if (modules2["bridge"].state.api === void 0 || typeof modules2["bridge"].state.api.invoke !== "function") {
        self.setSaveStatus("error");
        modules2["feedback"].flash("页面桥不可用");
        return Promise.resolve(false);
      }
      if (modules2["form"].state.currentSettings === null)
        return Promise.resolve(false);
      self.setSaveStatus("saving");
      self.state.savePromise = async function() {
        try {
          while (true) {
            var form = modules2["form"].readForm();
            var snapshot = JSON.stringify(form);
            if (snapshot === self.state.savedForm) {
              self.setSaveStatus("saved");
              return true;
            }
            var beforeSize = modules2["form"].state.lastSizePct;
            var result = await modules2["bridge"].state.api.invoke("config.set", { settings: form });
            if (!result || !result.settings)
              throw new Error("保存结果缺少设置");
            self.state.savedForm = snapshot;
            if (JSON.stringify(modules2["form"].readForm()) !== snapshot)
              continue;
            var keepLines = modules2["lines"].sameLineSets(form.lineSets, result.settings.lineSets) && modules2["lines"].sameToolLabels(form.toolLabels, result.settings.toolLabels);
            modules2["form"].fill(result.settings, { keepLines });
            modules2["diagnostics"].renderDiag(result.overlay, result.metrics, result.bubbleBox);
            modules2["diagnostics"].renderPos(result.petPos, result.petBox, result.petEdge, result.snapCount);
            if (beforeSize !== null && modules2["form"].state.lastSizePct !== beforeSize) {
              modules2["feedback"].showSizeNote("尺寸已改，若窗口没变请点重建");
            }
            self.setSaveStatus("saved");
            return true;
          }
        } catch (error) {
          self.setSaveStatus("error");
          return false;
        }
      }().finally(function() {
        self.state.savePromise = null;
      });
      return self.state.savePromise;
    }
    function lockFormControls() {
      Array.prototype.forEach.call(document.querySelectorAll("input, select, textarea, button"), function(node) {
        if (node.disabled)
          return;
        self.state.lockedControls.push(node);
        node.disabled = true;
      });
    }
    async function runFormOperation(run, failureText) {
      if (self.state.formOperation)
        return;
      self.state.formOperation = true;
      self.lockFormControls();
      try {
        if (modules2["form"].state.currentSettings !== null && !await self.save())
          return;
        await run();
      } catch (error) {
        modules2["feedback"].flash(failureText);
      } finally {
        self.state.lockedControls.forEach(function(node) {
          node.disabled = false;
        });
        self.state.lockedControls = [];
        self.state.formOperation = false;
        if (modules2["form"].syncDependencies) modules2["form"].syncDependencies();
      }
    }
    function scheduleSave() {
      self.setSaveStatus("pending");
      if (self.state.saveTimer !== null)
        clearTimeout(self.state.saveTimer);
      self.state.saveTimer = setTimeout(function() {
        self.state.saveTimer = null;
        self.save();
      }, 250);
    }
    function initializeState() {
      state.saveTimer = null;
      state.savePromise = null;
      state.savedForm = null;
      state.formOperation = false;
      state.lockedControls = [];
    }
    function mount() {
      const retry = modules2["bridge"].state.el("save-retry");
      if (retry) retry.addEventListener("click", () => {
        void self.save();
      });
    }
    function assignSavedForm(value) {
      state.savedForm = value;
      self.setSaveStatus("saved");
      return value;
    }
    self = {
      setSaveStatus,
      assignSavedForm,
      state,
      switchBody,
      save,
      lockFormControls,
      runFormOperation,
      scheduleSave,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/diagnostics.mjs
  function createModule7(modules2) {
    const state = {};
    let self;
    function renderPos(petPos, petBox, petEdge, snapCount) {
      var node = modules2["bridge"].state.el("diag-pos");
      if (node === null)
        return;
      var base = "未获取";
      if (petPos)
        base = petPos.x + ", " + petPos.y + "（" + petPos.width + "×" + petPos.height + "）";
      else if (petBox)
        base = petBox.x + ", " + petBox.y + "（来自窗口）";
      var edge = petEdge ? " · 贴" + (self.state.EDGE_LABELS[petEdge] || petEdge) + "边" : "";
      var snaps = snapCount ? " · 吸附 " + snapCount + " 次" : "";
      node.textContent = base + edge + snaps;
    }
    function renderDiag(overlayInfo, metrics, bubbleBox) {
      if (overlayInfo === void 0 || overlayInfo === null)
        return;
      modules2["bridge"].state.el("diag-overlay").textContent = overlayInfo.petId ? "本体 " + overlayInfo.petId + (overlayInfo.bubbleId ? " / 气泡 " + overlayInfo.bubbleId : "") : "未创建";
      var code = overlayInfo.lastError ? String(overlayInfo.lastError) : "";
      modules2["bridge"].state.el("diag-error").textContent = code.length > 0 ? self.state.OVERLAY_ERROR_HINTS[code] ? self.state.OVERLAY_ERROR_HINTS[code] + "（" + code + "）" : code : "无";
      self.renderBubblePos(bubbleBox);
    }
    function renderBubblePos(box) {
      var node = modules2["bridge"].state.el("diag-bubble-pos");
      if (node === null)
        return;
      node.textContent = box ? box.x + ", " + box.y + "（" + box.width + "×" + box.height + "）" : "未获取（显示气泡后更新）";
    }
    function formatClock(at) {
      if (!at)
        return "--:--:--";
      var d = new Date(at);
      if (isNaN(d.getTime()))
        return String(at).slice(11, 19) || "--:--:--";
      var p = function(n) {
        return (n < 10 ? "0" : "") + n;
      };
      return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }
    function summarizeEvent(entry) {
      if (!entry || typeof entry !== "object")
        return "";
      if (typeof entry.text === "string" && entry.text)
        return entry.text;
      if (typeof entry.durationMs === "number" || typeof entry.measuredMs === "number") {
        return "宿主时长 " + (entry.durationMs === void 0 ? "空" : entry.durationMs + "ms") + " / 本地实测 " + (entry.measuredMs === void 0 ? "空" : entry.measuredMs + "ms");
      }
      if (typeof entry.toolName === "string" && entry.toolName)
        return entry.toolName;
      if (typeof entry.status === "string" && entry.status)
        return entry.status;
      if (typeof entry.error === "string" && entry.error)
        return entry.error + (entry.repeated > 1 ? " · 重复 " + entry.repeated + " 次，最近 " + self.formatClock(entry.lastAt) : "");
      try {
        return JSON.stringify(entry).slice(0, 60);
      } catch (error) {
        return "";
      }
    }
    function renderTimeline(log) {
      var node = modules2["bridge"].state.el("status-timeline");
      if (node === null)
        return;
      node.textContent = "";
      var list = Array.isArray(log) ? log.slice().reverse() : [];
      if (list.length === 0) {
        var empty = document.createElement("li");
        empty.className = "empty";
        empty.textContent = "暂无事件";
        node.appendChild(empty);
        return;
      }
      list.slice(0, 50).forEach(function(entry) {
        var li = document.createElement("li");
        var time = document.createElement("span");
        time.className = "tl-time";
        time.textContent = self.formatClock(entry && entry.at);
        var kind = document.createElement("span");
        kind.className = "tl-kind";
        kind.textContent = String(entry && entry.kind || "");
        var text = document.createElement("span");
        text.className = "tl-text";
        text.textContent = self.summarizeEvent(entry);
        li.appendChild(time);
        li.appendChild(kind);
        li.appendChild(text);
        node.appendChild(li);
      });
    }
    function showConfigError(text) {
      var node = modules2["bridge"].state.el("config-error");
      node.textContent = text;
      node.hidden = false;
    }
    function initializeState() {
      state.EDGE_LABELS = {
        left: "左",
        right: "右",
        top: "上",
        bottom: "下"
      };
      state.OVERLAY_ERROR_HINTS = {
        OVERLAY_NOT_AUTHORIZED: "未授权：请在插件详情开启浮层授权",
        OVERLAY_SYSTEM_PERMISSION_MISSING: "缺少系统悬浮窗权限",
        OVERLAY_TIMEOUT: "宿主浮层服务无响应，稍后自动重试",
        HOST_ERROR: "宿主暂不可用，稍后自动重试"
      };
      state.READ_ERROR_HINTS = { PLUGIN_RUNTIME_UNAVAILABLE: "无法显示本体：请先安装并初始化容器" };
    }
    function mount() {
    }
    self = {
      state,
      renderPos,
      renderDiag,
      renderBubblePos,
      formatClock,
      summarizeEvent,
      renderTimeline,
      showConfigError,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/reset.mjs
  function createModule8(modules2) {
    const state = {};
    let self;
    function resetGroup(key) {
      if (key === "lines") {
        modules2["lines"].resetAllLineSets();
        return;
      }
      const el = modules2["bridge"].state.el;
      const values = {
        appearance: { "en-enabled": true, "vis-policy": "always", "size-pct": modules2["form"].state.currentBody === "paimon" ? 50 : 35, "art-opacity": 100 },
        interaction: { "bob-px": 6, "bob-sec": 3.6, tilt: 0, "blink-sec": 5.2, "blink-jitter": 40, "blink-double": 22, "cape-enabled": true, "click-speak": true, "fling-enabled": true, "edge-snap": true, "edge-hide": true },
        speech: { "bubble-size": 70, "bubble-transparency": 70, "bubble-font": 11.5, "bubble-bold": true, "bubble-duration": 5, "whisper-enabled": false, "whisper-sec": 60, "greet-enabled": true },
        ai: { "status-bubble": true, "status-lines": 2, "working-sec": 300, "half-eye": modules2["form"].state.currentBody !== "paimon", scan: modules2["form"].state.currentBody !== "paimon", "hold-ms": 2600, "task-alert": false },
        sleep: { "sleep-enabled": true, "sleep-min": 6, "perf-grain": modules2["form"].state.currentBody !== "paimon", "perf-glow": true, "perf-glitch": modules2["form"].state.currentBody !== "paimon" }
      }[key];
      if (!values) return;
      Object.keys(values).forEach(function(id) {
        if (typeof values[id] === "boolean") el(id).checked = values[id];
        else el(id).value = String(values[id]);
      });
      if (key === "appearance") {
        modules2["form"].assignCurrentPalette("gem");
        modules2["form"].assignCurrentAlertPalette("crimson");
      }
      if (key === "speech") {
        modules2["form"].assignCurrentBubbleColor("gem");
        modules2["form"].assignCurrentBubbleAlert("crimson");
        modules2["form"].assignCurrentTextColor("ink");
      }
      modules2["form"].renderPalettes();
      Object.keys(modules2["form"].state.RANGE_LABELS).forEach(modules2["form"].syncRangeLabel);
      modules2["form"].syncDependencies();
      void modules2["persistence"].save();
    }
    function confirmDanger(button, armedText, run) {
      if (button._dangerArmed === true) {
        button._dangerArmed = false;
        if (button._dangerTimer !== null) {
          clearTimeout(button._dangerTimer);
          button._dangerTimer = null;
        }
        button.classList.remove("danger-armed");
        button.textContent = button._dangerLabel;
        run();
        return;
      }
      button._dangerArmed = true;
      button._dangerLabel = button.textContent;
      button.classList.add("danger-armed");
      button.textContent = armedText;
      if (button._dangerTimer !== null)
        clearTimeout(button._dangerTimer);
      button._dangerTimer = setTimeout(function() {
        button._dangerTimer = null;
        if (button._dangerArmed !== true)
          return;
        button._dangerArmed = false;
        button.classList.remove("danger-armed");
        button.textContent = button._dangerLabel;
      }, 4e3);
    }
    function disarmReset() {
      self.state.resetArmed = false;
      if (self.state.resetTimer !== null) {
        clearTimeout(self.state.resetTimer);
        self.state.resetTimer = null;
      }
      var button = modules2["bridge"].state.el("btn-reset");
      button.classList.remove("danger-armed");
      button.textContent = "重置全部数据";
    }
    function initializeState() {
      state.resetArmed = false;
      state.resetTimer = null;
    }
    function mount() {
      Array.prototype.forEach.call(document.querySelectorAll("[data-reset]"), function(button) {
        button.addEventListener("click", function() {
          self.confirmDanger(button, "再点一次确认", function() {
            self.resetGroup(button.getAttribute("data-reset"));
          });
        });
      });
      modules2["bridge"].state.el("btn-reset").addEventListener("click", async function() {
        var button = modules2["bridge"].state.el("btn-reset");
        if (!self.state.resetArmed) {
          self.state.resetArmed = true;
          button.classList.add("danger-armed");
          button.textContent = "再点一次确认：重置全部数据";
          self.state.resetTimer = setTimeout(self.disarmReset, 4e3);
          return;
        }
        self.disarmReset();
        await modules2["persistence"].runFormOperation(async function() {
          var result = await modules2["bridge"].state.api.invoke("config.reset", {});
          if (result && result.settings)
            modules2["form"].fill(result.settings);
          modules2["diagnostics"].renderDiag(result ? result.overlay : null, result ? result.metrics : null, result ? result.bubbleBox : null);
          modules2["diagnostics"].renderPos(result ? result.petPos : null, result ? result.petBox : null, result ? result.petEdge : null, result ? result.snapCount : 0);
          modules2["feedback"].flash(result && result.ok ? "已重置全部数据" : "已重置，窗口待重建");
        }, "重置失败");
      });
      modules2["bridge"].state.el("btn-refresh").addEventListener("click", async function() {
        await modules2["persistence"].runFormOperation(async function() {
          var data = await modules2["bridge"].state.api.invoke("config.get", {});
          if (data && data.settings)
            modules2["form"].fill(data.settings);
          modules2["diagnostics"].renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
          modules2["diagnostics"].renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
          modules2["diagnostics"].renderTimeline(data ? data.statusLog : null);
          modules2["feedback"].flash("已刷新");
        }, "刷新失败");
      });
      modules2["bridge"].state.el("btn-recreate").addEventListener("click", async function() {
        await modules2["persistence"].runFormOperation(async function() {
          var rebuilt = await modules2["bridge"].state.api.invoke("overlay.recreate", {});
          var data = await modules2["bridge"].state.api.invoke("config.get", {});
          if (data && data.settings)
            modules2["form"].fill(data.settings);
          modules2["diagnostics"].renderDiag(data ? data.overlay : null, data ? data.metrics : null, data ? data.bubbleBox : null);
          modules2["diagnostics"].renderPos(data ? data.petPos : null, data ? data.petBox : null, data ? data.petEdge : null, data ? data.snapCount : 0);
          modules2["diagnostics"].renderTimeline(data ? data.statusLog : null);
          modules2["feedback"].flash(rebuilt && rebuilt.ok ? "已重建悬浮窗" : "重建失败");
        }, "重建失败");
      });
    }
    self = {
      state,
      resetGroup,
      confirmDanger,
      disarmReset,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2/search.mjs
  function createModule9(modules2) {
    const state = {};
    let self;
    function searchEntries() {
      var entries = [];
      Array.prototype.forEach.call(document.querySelectorAll("details.group"), function(group) {
        if (group.hidden)
          return;
        var titleNode = group.querySelector(".group-title");
        var title = titleNode ? titleNode.textContent : "";
        Array.prototype.forEach.call(group.querySelectorAll(".row"), function(row) {
          if (row.hidden)
            return;
          if (row.closest("#line-sets") !== null)
            return;
          var labelNode = row.querySelector(".label");
          if (labelNode === null)
            return;
          var text = labelNode.textContent.replace(/\s+/g, " ").trim();
          if (text.length === 0)
            return;
          entries.push({
            group,
            target: row,
            title,
            label: text
          });
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll("#line-sets details[data-category]"), function(details) {
        var labelNode = details.querySelector(".line-title");
        entries.push({
          group: details.closest("details.group"),
          target: details,
          title: "台词库",
          label: labelNode ? labelNode.textContent : "台词"
        });
      });
      return entries;
    }
    function focusEntry(entry) {
      if (entry.group !== null)
        entry.group.open = true;
      var lineGroup = entry.target.closest("details.line-group");
      if (lineGroup !== null)
        lineGroup.open = true;
      if (entry.target.tagName === "DETAILS")
        entry.target.open = true;
      entry.target.scrollIntoView({ block: "center" });
      entry.target.classList.remove("is-target");
      void entry.target.offsetWidth;
      entry.target.classList.add("is-target");
      setTimeout(function() {
        entry.target.classList.remove("is-target");
      }, 1700);
    }
    function renderSearch() {
      try {
        self.renderSearchInner();
      } catch (error) {
        modules2["bridge"].debugLog("search.error", { message: String(error && error.message ? error.message : error).slice(0, 120) });
        var host = modules2["bridge"].state.el("search-results");
        if (host === null)
          return;
        host.textContent = "";
        var fail = document.createElement("div");
        fail.className = "search-empty";
        fail.textContent = "搜索出错：" + (error && error.message ? error.message : error);
        host.appendChild(fail);
      }
    }
    function renderSearchInner() {
      var input = modules2["bridge"].state.el("settings-search");
      var host = modules2["bridge"].state.el("search-results");
      if (input === null || host === null) {
        modules2["bridge"].debugLog("search.missing", {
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
      modules2["bridge"].debugLog("search.input", { q: query.slice(0, 24) });
      host.textContent = "";
      var hint = document.createElement("div");
      hint.className = "search-empty";
      if (query.length === 0)
        return;
      var matched = self.searchEntries().filter(function(entry) {
        return entry.label.toLowerCase().indexOf(query) >= 0 || entry.title.toLowerCase().indexOf(query) >= 0;
      }).slice(0, 12);
      modules2["bridge"].debugLog("search.result", {
        q: query.slice(0, 24),
        n: matched.length
      });
      if (matched.length === 0) {
        hint.textContent = "没有找到相关设置。";
        host.appendChild(hint);
        return;
      }
      matched.forEach(function(entry) {
        var picked = false;
        var pick = function(event) {
          if (picked)
            return;
          picked = true;
          if (event && typeof event.preventDefault === "function")
            event.preventDefault();
          modules2["bridge"].debugLog("search.pick", {
            label: entry.label.slice(0, 20),
            via: event ? event.type : ""
          });
          if (self.state.settingsSearchInput !== null) {
            self.state.settingsSearchInput.value = "";
            self.state.settingsSearchInput.blur();
          }
          self.setSearchOpen(false);
          setTimeout(function() {
            self.focusEntry(entry);
            self.renderSearch();
          }, 60);
        };
        var button = document.createElement("button");
        button.type = "button";
        button.className = "search-item";
        var tag = document.createElement("span");
        tag.className = "search-group";
        tag.textContent = entry.title;
        button.appendChild(tag);
        button.appendChild(document.createTextNode(entry.label));
        button.addEventListener("pointerdown", pick);
        button.addEventListener("touchstart", pick, { passive: false });
        button.addEventListener("click", pick);
        host.appendChild(button);
      });
      var firstItem = host.querySelector(".search-item");
      var hostRect = host.getBoundingClientRect();
      var itemRect = firstItem === null ? null : firstItem.getBoundingClientRect();
      var hostStyle = getComputedStyle(host);
      var barRect = self.state.searchBar === null ? null : self.state.searchBar.getBoundingClientRect();
      modules2["bridge"].debugLog("search.layout", {
        n: matched.length,
        host: Math.round(hostRect.width) + "x" + Math.round(hostRect.height) + "@" + Math.round(hostRect.top),
        hostScroll: host.scrollHeight,
        hostStyle: hostStyle.display + "/" + hostStyle.maxHeight + "/" + hostStyle.overflow,
        bar: barRect === null ? null : Math.round(barRect.width) + "x" + Math.round(barRect.height) + "@" + Math.round(barRect.top),
        item: itemRect === null ? null : Math.round(itemRect.width) + "x" + Math.round(itemRect.height) + "@" + Math.round(itemRect.top),
        color: firstItem === null ? "" : getComputedStyle(firstItem).color,
        opacity: firstItem === null ? "" : getComputedStyle(firstItem).opacity,
        display: firstItem === null ? "" : getComputedStyle(firstItem).display
      });
    }
    function syncSearchValue() {
      if (self.state.searchBar === null || self.state.searchBar.hidden)
        return;
      var input = modules2["bridge"].state.el("settings-search");
      if (input === null)
        return;
      if (input.value.trim().toLowerCase() === self.state.lastRenderedQuery)
        return;
      modules2["bridge"].debugLog("search.poll", { q: input.value.slice(0, 24) });
      self.renderSearch();
    }
    function setSearchOpen(open) {
      modules2["bridge"].debugLog("search.toggle", {
        open,
        bar: self.state.searchBar !== null,
        input: self.state.settingsSearchInput !== null
      });
      if (self.state.searchBar !== null)
        self.state.searchBar.hidden = !open;
      if (self.state.searchToggle !== null)
        self.state.searchToggle.setAttribute("aria-expanded", open ? "true" : "false");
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
        behavior: "smooth"
      });
      self.state.settingsSearchInput.focus();
      self.state.settingsSearchInput.select();
      self.renderSearch();
      if (self.state.searchPoll === null)
        self.state.searchPoll = setInterval(self.syncSearchValue, 300);
    }
    function initializeState() {
      state.searchToggle = modules2["bridge"].state.el("search-toggle");
      state.searchBar = modules2["bridge"].state.el("search-bar");
      state.searchClear = modules2["bridge"].state.el("search-clear");
      state.settingsSearchInput = modules2["bridge"].state.el("settings-search");
      state.lastRenderedQuery = null;
      state.searchPoll = null;
    }
    function mount() {
      if (self.state.settingsSearchInput !== null) {
        var onSearchInput = function() {
          setTimeout(function() {
            modules2["bridge"].debugLog("search.event", { q: self.state.settingsSearchInput.value.slice(0, 24) });
            self.renderSearch();
          }, 0);
        };
        self.state.settingsSearchInput.addEventListener("input", onSearchInput);
        self.state.settingsSearchInput.addEventListener("compositionend", onSearchInput);
        self.state.settingsSearchInput.addEventListener("change", onSearchInput);
        self.state.settingsSearchInput.addEventListener("keyup", onSearchInput);
        self.state.settingsSearchInput.addEventListener("search", onSearchInput);
        self.state.settingsSearchInput.addEventListener("keydown", function(event) {
          if (event.key !== "Escape")
            return;
          self.state.settingsSearchInput.value = "";
          self.renderSearch();
          self.setSearchOpen(false);
        });
      }
      if (self.state.searchToggle !== null) {
        self.state.searchToggle.addEventListener("click", function(event) {
          event.stopPropagation();
          self.setSearchOpen(self.state.searchToggle.getAttribute("aria-expanded") !== "true");
        });
      }
      if (self.state.searchClear !== null) {
        self.state.searchClear.addEventListener("click", function() {
          if (self.state.settingsSearchInput === null)
            return;
          self.state.settingsSearchInput.value = "";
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

  // pages/modules/config2/boot.mjs
  function createModule10(modules2) {
    const state = {};
    let self;
    let progressRequest = null;
    async function refreshProgress() {
      if (progressRequest !== null) return progressRequest;
      if (modules2["theme"].state.themeSwitching || document.hidden) return;
      if (!modules2["bridge"].state.api || typeof modules2["bridge"].state.api.invoke !== "function") return;
      progressRequest = modules2["bridge"].state.api.invoke("config.progress", {}).then(function(res) {
        if (modules2["theme"].state.themeSwitching || document.hidden || !res || !res.lineProgress) return;
        modules2["lines"].assignCurrentLineProgress(res.lineProgress);
        document.querySelectorAll("#line-sets details[data-category]").forEach(function(details) {
          const node = details.querySelector(".line-progress");
          if (node === null) return;
          const info = res.lineProgress[details.getAttribute("data-category")];
          node.textContent = (info && typeof info.seen === "number" ? info.seen : 0) + "/" + modules2["lines"].lineValues(details).length;
        });
      }).catch(function() {
      }).finally(function() {
        progressRequest = null;
      });
      return progressRequest;
    }
    function initializeState() {
    }
    function mount() {
      (async function boot() {
        if (modules2["bridge"].state.api === void 0 || typeof modules2["bridge"].state.api.invoke !== "function") {
          modules2["diagnostics"].showConfigError("页面桥不可用");
          return;
        }
        try {
          var data = await modules2["bridge"].state.api.invoke("config.get", {});
          modules2["bridge"].showBuildStatus(data);
          modules2["lines"].assignToolDefaults(data.toolDefaults || {});
          modules2["lines"].assignToolItems(Array.isArray(data.toolItems) ? data.toolItems : []);
          modules2["lines"].assignCurrentLineProgress(data.lineProgress || {});
          modules2["lines"].assignLineDefaults(data.lineDefaults || {});
          modules2["form"].fill(data.settings);
          modules2["diagnostics"].renderDiag(data.overlay, data.metrics, data.bubbleBox);
          modules2["diagnostics"].renderPos(data.petPos, data.petBox, data.petEdge, data.snapCount);
          modules2["diagnostics"].renderTimeline(data.statusLog);
        } catch (error) {
          var reason = "";
          if (typeof error === "string")
            reason = error;
          else if (error !== null && typeof error === "object")
            reason = String(error.code || error.message || "");
          var hint = modules2["diagnostics"].state.READ_ERROR_HINTS[reason];
          modules2["diagnostics"].showConfigError(hint !== void 0 ? hint + "（" + reason + "）" : reason.length > 0 ? "无法读取设置：" + reason.slice(0, 60) : "无法读取设置");
        }
      })();
      document.addEventListener("visibilitychange", function() {
        if (!document.hidden && modules2["bridge"].state.api && typeof modules2["bridge"].state.api.invoke === "function") {
          modules2["bridge"].state.api.invoke("config.build", {}).then(modules2["bridge"].showBuildStatus).catch(function() {
          });
        }
      });
      setInterval(() => {
        void self.refreshProgress();
      }, 2500);
    }
    self = {
      refreshProgress,
      state,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/config2.mjs
  var modules = {};
  modules["bridge"] = createModule(modules);
  modules["theme"] = createModule2(modules);
  modules["form"] = createModule3(modules);
  modules["lines"] = createModule4(modules);
  modules["feedback"] = createModule5(modules);
  modules["persistence"] = createModule6(modules);
  modules["diagnostics"] = createModule7(modules);
  modules["reset"] = createModule8(modules);
  modules["search"] = createModule9(modules);
  modules["boot"] = createModule10(modules);
  modules["bridge"].initializeState();
  modules["theme"].initializeState();
  modules["lines"].initializeState();
  modules["form"].initializeState();
  modules["feedback"].initializeState();
  modules["diagnostics"].initializeState();
  modules["persistence"].initializeState();
  modules["reset"].initializeState();
  modules["search"].initializeState();
  modules["boot"].initializeState();
  modules["bridge"].mount();
  modules["theme"].mount();
  modules["lines"].mount();
  modules["form"].mount();
  modules["feedback"].mount();
  modules["persistence"].mount();
  modules["reset"].mount();
  modules["search"].mount();
  modules["boot"].mount();
  var pageModules = modules;
})();
