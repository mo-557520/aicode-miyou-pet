(() => {
  // pages/modules/chat/views.mjs
  function createModule(modules2) {
    const state = {};
    let self;
    function setView(name) {
      self.state.currentView = name;
      modules2["timer"].disarmFinish();
      modules2["timer"].syncTick();
      [
        "main",
        "timer",
        "appearance",
        "more"
      ].forEach(function(view) {
        var node = modules2["bridge"].state.el("view-" + view);
        if (node !== null)
          node.classList.toggle("hidden", view !== name);
      });
      if (name !== "more")
        self.disarmReset();
      if (name === "timer") {
        modules2["timer"].tick();
        requestAnimationFrame(function() {
          requestAnimationFrame(modules2["wheels"].restoreWheels);
        });
      }
      modules2["window"].syncDragRegion();
    }
    function setStatus(text) {
      if (typeof text !== "string" || text.length === 0)
        return;
      modules2["bridge"].state.status.textContent = text;
      modules2["bridge"].addStatusClassList("on");
      if (self.state.statusTimer !== null)
        clearTimeout(self.state.statusTimer);
      self.state.statusTimer = setTimeout(function() {
        self.state.statusTimer = null;
        modules2["bridge"].state.status.classList.remove("on");
      }, 3e3);
    }
    function formatElapsed(sec) {
      var total = Math.max(0, Math.round(Number(sec) || 0));
      if (total < 60)
        return total + " 秒";
      var m = Math.floor(total / 60);
      var s = total % 60;
      return s === 0 ? m + " 分" : m + " 分 " + s + " 秒";
    }
    function phaseText() {
      if (self.state.run.sleeping)
        return "睡眠中";
      if (!self.state.run.running)
        return "空闲";
      if (self.state.run.phase === "waiting")
        return self.state.run.action || "等待您的选择";
      if (self.state.run.phase === "tool")
        return self.state.run.action || "正在调用工具";
      if (self.state.run.phase === "retry")
        return "服务端错误，正在重试";
      if (self.state.run.phase === "done")
        return "思考完成";
      return "正在思考";
    }
    function renderRun() {
      var state2 = modules2["bridge"].state.el("run-state");
      state2.textContent = self.bodyName() + " · " + self.phaseText();
      state2.classList.toggle("is-error", self.state.run.running && self.state.run.phase === "retry");
      modules2["bridge"].state.el("run-meta").textContent = self.state.run.running ? "总用时 " + self.formatElapsed(self.state.run.elapsedSec) + " · 工具 " + self.state.run.tools + " 次" : "长按打开，点一下或拖动我";
      modules2["bridge"].state.el("btn-stop").hidden = !self.state.run.running;
    }
    function isOn(key) {
      if (self.state.settings === null)
        return false;
      var behavior = self.state.settings.behavior || {};
      if (key === "clickSpeak")
        return behavior.clickSpeak !== false;
      if (key === "statusBubble")
        return behavior.statusBubble !== false;
      if (key === "timerBubble")
        return behavior.timerBubble === true;
      if (key === "edgeHide")
        return behavior.edgeHide !== false;
      if (key === "fling")
        return behavior.fling !== false;
      if (key === "lockPos")
        return behavior.lockPos === true;
      if (key === "whisper")
        return self.state.settings.whisper ? self.state.settings.whisper.enabled === true : false;
      if (key === "sleep")
        return self.state.settings.sleep ? self.state.settings.sleep.enabled !== false : false;
      return false;
    }
    function togglePatch(key) {
      if (self.state.settings === null)
        return null;
      var behavior = self.state.settings.behavior || {};
      var on = self.isOn(key);
      if (key === "clickSpeak" || key === "statusBubble" || key === "timerBubble" || key === "edgeHide" || key === "fling" || key === "lockPos") {
        var next = {};
        next[key] = !on;
        return { behavior: Object.assign({}, behavior, next) };
      }
      if (key === "whisper") {
        return { whisper: Object.assign({}, self.state.settings.whisper, { enabled: !on }) };
      }
      if (key === "sleep") {
        return { sleep: Object.assign({}, self.state.settings.sleep, { enabled: !on }) };
      }
      return null;
    }
    function patchSettings(part) {
      if (part !== null)
        modules2["bridge"].post({
          type: "tool.set",
          patch: part
        });
    }
    function renderSwitches() {
      Array.prototype.forEach.call(document.querySelectorAll("[data-key]"), function(btn) {
        const enabled = self.isOn(btn.getAttribute("data-key"));
        btn.setAttribute("aria-pressed", enabled ? "true" : "false");
        const indicator = btn.querySelector(".switch-state");
        if (indicator) indicator.textContent = enabled ? "开" : "关";
      });
    }
    function renderBodies() {
      if (self.state.bodyList !== null) {
        self.state.bodyList.textContent = "";
        self.state.BODIES.forEach(function(body) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.setAttribute("aria-pressed", body.id === self.state.currentBody ? "true" : "false");
          var img = document.createElement("img");
          img.src = body.icon;
          img.alt = body.name;
          var label = document.createElement("span");
          label.textContent = body.name;
          btn.appendChild(img);
          btn.appendChild(label);
          btn.addEventListener("click", function() {
            modules2["bridge"].post({
              type: "tool.body",
              body: body.id
            });
          });
          self.state.bodyList.appendChild(btn);
        });
      }
      if (self.state.bodyTile !== null)
        self.state.bodyTile.textContent = self.state.currentBody === "paimon" ? "切换到 Fairy" : "切换到派蒙";
    }
    function renderAppearance() {
      if (self.state.settings === null)
        return;
      var bubble = self.state.settings.bubble || {
        sizePct: 70,
        fontPx: 11.5
      };
      var art = self.state.settings.art || { opacity: 1 };
      modules2["bridge"].state.el("set-size").value = String(Number(self.state.settings.sizePct) || 35);
      modules2["bridge"].state.el("set-size-val").textContent = (Number(self.state.settings.sizePct) || 35) + "%";
      modules2["bridge"].state.el("set-bubble-size").value = String(Number(bubble.sizePct) || 70);
      modules2["bridge"].state.el("set-bubble-size-val").textContent = (Number(bubble.sizePct) || 70) + "%";
      modules2["bridge"].state.el("set-bubble-font").value = String(Number(bubble.fontPx) || 11.5);
      modules2["bridge"].state.el("set-bubble-font-val").textContent = String(Number(bubble.fontPx) || 11.5);
      var opacity = Math.round((Number(art.opacity) || 1) * 100);
      modules2["bridge"].state.el("set-art-opacity").value = String(opacity);
      modules2["bridge"].state.el("set-art-opacity-val").textContent = opacity + "%";
    }
    function renderPetButton() {
      if (self.state.petBtn !== null)
        self.state.petBtn.textContent = self.state.petVisible ? "隐藏桌宠" : "显示桌宠";
    }
    function renderFooter() {
      modules2["bridge"].state.el("version").textContent = self.state.version ? "v" + self.state.version : "";
      modules2["bridge"].state.el("about-info").textContent = "米游桌宠 · " + (self.state.version ? "v" + self.state.version : "—");
    }
    function renderPos() {
      var node = modules2["bridge"].state.el("pos-info");
      if (node === null)
        return;
      if (self.state.petPos === null || typeof self.state.petPos !== "object") {
        node.textContent = "位置：未获取";
        return;
      }
      var edgeText = self.state.petEdge && self.state.EDGE_LABELS[self.state.petEdge] ? " · 贴" + self.state.EDGE_LABELS[self.state.petEdge] : "";
      var snapText = self.state.snapCount > 0 ? " · 吸附 " + self.state.snapCount + " 次" : "";
      node.textContent = "位置：" + Math.round(Number(self.state.petPos.x) || 0) + ", " + Math.round(Number(self.state.petPos.y) || 0) + edgeText + snapText;
    }
    function bodyName() {
      return self.state.currentBody === "paimon" ? "派蒙" : "Fairy";
    }
    function renderMore() {
      if (self.state.moreHeadline !== null) {
        var size = self.state.settings === null ? 0 : Math.round(Number(self.state.settings.sizePct) || 0);
        self.state.moreHeadline.textContent = self.bodyName() + (size > 0 ? " · " + size + "%" : "");
      }
      if (self.state.moreLockMeta !== null)
        self.state.moreLockMeta.textContent = self.isOn("lockPos") ? "已锁定，禁止拖动" : "未锁定";
    }
    function disarmReset() {
      self.state.resetArmed = false;
      if (self.state.resetTimer !== null) {
        clearTimeout(self.state.resetTimer);
        self.state.resetTimer = null;
      }
      if (self.state.moreResetTitle !== null)
        self.state.moreResetTitle.textContent = "恢复默认设置";
    }
    function armReset() {
      self.state.resetArmed = true;
      if (self.state.moreResetTitle !== null)
        self.state.moreResetTitle.textContent = "再点一次确认";
      if (self.state.resetTimer !== null)
        clearTimeout(self.state.resetTimer);
      self.state.resetTimer = setTimeout(self.disarmReset, 5e3);
    }
    function renderAll() {
      self.renderRun();
      self.renderSwitches();
      self.renderAppearance();
      self.renderBodies();
      self.renderPetButton();
      self.renderFooter();
      self.renderPos();
      self.renderMore();
    }
    function bindSlider(id, labelId, format, apply) {
      var input = modules2["bridge"].state.el(id);
      var label = modules2["bridge"].state.el(labelId);
      input.addEventListener("input", function() {
        label.textContent = format(Number(input.value));
      });
      input.addEventListener("change", function() {
        self.patchSettings(apply(Number(input.value)));
      });
    }
    function initializeState() {
      state.BODIES = [
        {
          id: "fairy",
          name: "Fairy",
          icon: "./body-fairy.svg"
        },
        {
          id: "paimon",
          name: "派蒙",
          icon: "./paimon-still.svg"
        }
      ];
      state.EDGE_LABELS = {
        left: "左边",
        right: "右边",
        top: "顶部",
        bottom: "底部"
      };
      state.bodyList = modules2["bridge"].state.el("body-list");
      state.bodyTile = modules2["bridge"].state.el("tile-body");
      state.petBtn = modules2["bridge"].state.el("toggle-pet");
      state.moreHeadline = modules2["bridge"].state.el("more-headline");
      state.moreLockMeta = modules2["bridge"].state.el("more-lock-meta");
      state.moreResetTitle = modules2["bridge"].state.el("more-reset-title");
      state.settings = null;
      state.run = {
        running: false,
        phase: "",
        action: "",
        elapsedSec: 0,
        tools: 0,
        sleeping: false
      };
      state.version = function() {
        try {
          var ctx = window.aicode && typeof window.aicode.context === "function" ? window.aicode.context() : null;
          return ctx && typeof ctx.version === "string" ? ctx.version : "";
        } catch (error) {
          return "";
        }
      }();
      state.petPos = null;
      state.petEdge = null;
      state.snapCount = 0;
      state.petVisible = true;
      state.currentBody = "fairy";
      state.resetArmed = false;
      state.resetTimer = null;
      state.currentView = "main";
      state.chatVisible = false;
      state.statusTimer = null;
    }
    function mount() {
      document.querySelectorAll(".switch-grid [data-key]").forEach(function(button) {
        const indicator = document.createElement("span");
        indicator.className = "switch-state";
        button.appendChild(indicator);
      });
      document.querySelectorAll('input[type="range"]').forEach(function(range) {
        let startX = 0, startY = 0, original = "", vertical = false;
        range.addEventListener("touchstart", function(event) {
          const touch = event.touches[0];
          if (!touch) return;
          startX = touch.clientX;
          startY = touch.clientY;
          original = range.value;
          vertical = false;
        }, { passive: true });
        range.addEventListener("touchmove", function(event) {
          const touch = event.touches[0];
          if (!touch) return;
          if (Math.abs(touch.clientY - startY) > Math.max(6, Math.abs(touch.clientX - startX))) vertical = true;
          if (vertical) range.value = original;
        }, { passive: true });
        range.addEventListener("change", function() {
          if (vertical) {
            range.value = original;
            vertical = false;
            range.dispatchEvent(new Event("input"));
          }
        }, true);
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function(btn) {
        btn.addEventListener("click", function() {
          self.setView(btn.getAttribute("data-go"));
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-back]"), function(btn) {
        btn.addEventListener("click", function() {
          self.setView(btn.getAttribute("data-back"));
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-act]"), function(btn) {
        btn.addEventListener("click", function() {
          var act = btn.getAttribute("data-act");
          if (act === "say")
            modules2["bridge"].post({ type: "tool.say" });
          else if (act === "body")
            modules2["bridge"].post({ type: "tool.body" });
          else if (act === "resetpos")
            modules2["bridge"].post({ type: "tool.resetpos" });
          else if (act === "reset") {
            if (self.state.resetArmed) {
              self.disarmReset();
              modules2["bridge"].post({ type: "tool.reset" });
            } else {
              self.armReset();
            }
          }
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-key]"), function(btn) {
        btn.addEventListener("click", function() {
          self.patchSettings(self.togglePatch(btn.getAttribute("data-key")));
        });
      });
      modules2["bridge"].state.el("btn-stop").addEventListener("click", function() {
        modules2["bridge"].post({ type: "tool.stop" });
      });
      modules2["bridge"].state.el("open-settings").addEventListener("click", function() {
        self.setStatus("设置 → 插件 → 米游桌宠 → 设置页");
      });
      self.state.petBtn.addEventListener("click", function() {
        modules2["bridge"].post({
          type: "tool.visible",
          visible: !self.state.petVisible
        });
      });
      self.bindSlider("set-size", "set-size-val", function(value) {
        return value + "%";
      }, function(value) {
        return { sizePct: value };
      });
      self.bindSlider("set-bubble-size", "set-bubble-size-val", function(value) {
        return value + "%";
      }, function(value) {
        return { bubble: Object.assign({}, self.state.settings ? self.state.settings.bubble : {}, { sizePct: value }) };
      });
      self.bindSlider("set-bubble-font", "set-bubble-font-val", function(value) {
        return String(value);
      }, function(value) {
        return { bubble: Object.assign({}, self.state.settings ? self.state.settings.bubble : {}, { fontPx: value }) };
      });
      self.bindSlider("set-art-opacity", "set-art-opacity-val", function(value) {
        return value + "%";
      }, function(value) {
        return { art: Object.assign({}, self.state.settings ? self.state.settings.art : {}, { opacity: value / 100 }) };
      });
      modules2["bridge"].state.el("close").addEventListener("click", function() {
        self.state.chatVisible = false;
        modules2["timer"].stopTick();
        modules2["bridge"].post({ type: "chat.close" });
      });
    }
    function assignSettings(value) {
      state.settings = value;
      return value;
    }
    function assignRun(value) {
      state.run = value;
      return value;
    }
    function assignVersion(value) {
      state.version = value;
      return value;
    }
    function assignCurrentBody(value) {
      state.currentBody = value;
      return value;
    }
    function assignPetVisible(value) {
      state.petVisible = value;
      return value;
    }
    function assignPetPos(value) {
      state.petPos = value;
      return value;
    }
    function assignPetEdge(value) {
      state.petEdge = value;
      return value;
    }
    function assignSnapCount(value) {
      state.snapCount = value;
      return value;
    }
    function assignChatVisible(value) {
      state.chatVisible = value;
      return value;
    }
    self = {
      assignSettings,
      assignRun,
      assignVersion,
      assignCurrentBody,
      assignPetVisible,
      assignPetPos,
      assignPetEdge,
      assignSnapCount,
      assignChatVisible,
      state,
      setView,
      setStatus,
      formatElapsed,
      phaseText,
      renderRun,
      isOn,
      togglePatch,
      patchSettings,
      renderSwitches,
      renderBodies,
      renderAppearance,
      renderPetButton,
      renderFooter,
      renderPos,
      bodyName,
      renderMore,
      disarmReset,
      armReset,
      renderAll,
      bindSlider,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/bridge.mjs
  function createModule2(modules2) {
    const state = {};
    let self;
    function post(payload) {
      if (self.state.overlayApi === null)
        return;
      try {
        self.state.overlayApi.postMessage(payload);
      } catch (error) {
      }
    }
    function initializeState() {
      state.el = function(id) {
        return document.getElementById(id);
      };
      state.dragbar = self.state.el("dragbar");
      state.status = self.state.el("status");
      state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
    }
    function mount() {
    }
    function addStatusClassList(...args) {
      return state.status.classList.add(...args);
    }
    self = {
      addStatusClassList,
      state,
      post,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/timer.mjs
  function createModule3(modules2) {
    const state = {};
    let self;
    function formatClock(ms) {
      var total = Math.max(0, Math.round(ms / 1e3));
      var h = Math.floor(total / 3600);
      var m = Math.floor(total % 3600 / 60);
      var s = total % 60;
      var mm = (m < 10 ? "0" : "") + m;
      var ss = (s < 10 ? "0" : "") + s;
      return h > 0 ? (h < 10 ? "0" : "") + h + ":" + mm + ":" + ss : mm + ":" + ss;
    }
    function setTimerMode(mode) {
      if (self.state.timerPicker !== null)
        self.state.timerPicker.classList.toggle("hidden", mode !== "picker");
      if (self.state.timerRun !== null)
        self.state.timerRun.classList.toggle("hidden", mode !== "run");
      if (mode === "picker") {
        requestAnimationFrame(function() {
          requestAnimationFrame(modules2["wheels"].restoreWheels);
        });
      }
    }
    function renderPauseButton() {
      if (self.state.pauseBtn !== null)
        self.state.pauseBtn.textContent = self.state.timerPaused ? "继续" : "暂停";
    }
    function timerLeft() {
      if (!self.state.timerRunning)
        return self.state.timerSeconds * 1e3;
      if (self.state.timerPaused)
        return self.state.timerPausedMs;
      return Math.max(0, self.state.timerEnd - Date.now());
    }
    function renderRing(left) {
      if (self.state.ringTime !== null)
        self.state.ringTime.textContent = self.formatClock(left);
      if (self.state.ringLabel !== null)
        self.state.ringLabel.textContent = self.state.timerPaused ? "已暂停" : "倒计时";
      if (self.state.timerRun !== null)
        self.state.timerRun.classList.toggle("paused", self.state.timerPaused);
      if (self.state.ringProgress !== null) {
        var total = self.state.timerTotalMs > 0 ? self.state.timerTotalMs : left;
        var fraction = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
        var circumference = 2 * Math.PI * 52;
        self.state.ringProgress.style.strokeDashoffset = String(circumference * (1 - fraction));
      }
    }
    function tick() {
      var left = self.timerLeft();
      self.state.clock.textContent = self.formatClock(left);
      if (self.state.timerRunning)
        self.renderRing(left);
      self.syncTick();
    }
    function stopTick() {
      if (self.state.tickTimer === null)
        return;
      clearInterval(self.state.tickTimer);
      self.state.tickTimer = null;
    }
    function syncTick() {
      var needed = modules2["views"].state.chatVisible && !document.hidden && modules2["views"].state.currentView === "timer" && self.state.timerRunning && !self.state.timerPaused && self.state.timerEnd > Date.now();
      if (!needed) {
        self.stopTick();
        return;
      }
      if (self.state.tickTimer === null)
        self.state.tickTimer = setInterval(self.tick, 500);
    }
    function initializeState() {
      state.clock = modules2["bridge"].state.el("clock");
      state.timerPicker = modules2["bridge"].state.el("timer-picker");
      state.timerRun = modules2["bridge"].state.el("timer-run");
      state.ringProgress = modules2["bridge"].state.el("ring-progress");
      state.ringTime = modules2["bridge"].state.el("ring-time");
      state.ringLabel = modules2["bridge"].state.el("ring-label");
      state.pauseBtn = modules2["bridge"].state.el("timer-pause");
      state.timerSeconds = 600;
      state.timerEnd = 0;
      state.timerRunning = false;
      state.timerPaused = false;
      state.timerPausedMs = 0;
      state.timerTotalMs = 0;
      state.tickTimer = null;
    }
    let finishTimer = null;
    let finishArmed = false;
    function disarmFinish() {
      finishArmed = false;
      if (finishTimer !== null) clearTimeout(finishTimer);
      finishTimer = null;
      const button = modules2["bridge"].state.el("timer-due");
      if (button) button.textContent = "立即结束";
    }
    function mount() {
      modules2["bridge"].state.el("timer-start").addEventListener("click", function() {
        modules2["wheels"].syncTimerFromWheels();
        if (self.state.timerSeconds <= 0) {
          modules2["views"].setStatus("先把时间拨到 0 以上");
          return;
        }
        self.state.timerTotalMs = self.state.timerSeconds * 1e3;
        self.state.timerRunning = true;
        self.state.timerPaused = false;
        self.state.timerPausedMs = 0;
        self.state.timerEnd = Date.now() + self.state.timerTotalMs;
        self.setTimerMode("run");
        self.renderPauseButton();
        self.tick();
        modules2["bridge"].post({
          type: "tool.timer",
          seconds: self.state.timerSeconds
        });
      });
      modules2["bridge"].state.el("timer-reset").addEventListener("click", function() {
        modules2["wheels"].setWheel(modules2["wheels"].state.wheelHour, 0);
        modules2["wheels"].setWheel(modules2["wheels"].state.wheelMinute, 0);
        modules2["wheels"].setWheel(modules2["wheels"].state.wheelSecond, 0);
        self.state.timerSeconds = 0;
        self.tick();
      });
      modules2["bridge"].state.el("timer-pause").addEventListener("click", function() {
        if (!self.state.timerRunning)
          return;
        if (self.state.timerPaused) {
          self.state.timerEnd = Date.now() + self.state.timerPausedMs;
          self.state.timerPaused = false;
          modules2["bridge"].post({
            type: "tool.timerControl",
            action: "resume"
          });
        } else {
          self.state.timerPausedMs = Math.max(0, self.state.timerEnd - Date.now());
          self.state.timerPaused = true;
          self.state.timerEnd = 0;
          modules2["bridge"].post({
            type: "tool.timerControl",
            action: "pause"
          });
        }
        self.renderPauseButton();
        self.tick();
      });
      modules2["bridge"].state.el("timer-close").addEventListener("click", function() {
        disarmFinish();
        self.state.timerRunning = false;
        self.state.timerPaused = false;
        self.state.timerPausedMs = 0;
        self.state.timerTotalMs = 0;
        self.state.timerEnd = 0;
        self.setTimerMode("picker");
        self.tick();
        modules2["bridge"].post({
          type: "tool.timerControl",
          action: "cancel"
        });
      });
      modules2["bridge"].state.el("timer-extend").addEventListener("click", function() {
        if (!self.state.timerRunning)
          return;
        if (self.state.timerPaused) {
          self.state.timerPausedMs += 60 * 1e3;
        } else {
          self.state.timerEnd += 60 * 1e3;
        }
        self.state.timerTotalMs += 60 * 1e3;
        self.tick();
        modules2["bridge"].post({
          type: "tool.timerControl",
          action: "extend",
          seconds: 60
        });
      });
      modules2["bridge"].state.el("timer-due").addEventListener("click", function() {
        if (!self.state.timerRunning) return;
        if (!finishArmed) {
          finishArmed = true;
          modules2["bridge"].state.el("timer-due").textContent = "再点确认结束";
          finishTimer = setTimeout(disarmFinish, 4e3);
          return;
        }
        disarmFinish();
        self.state.timerEnd = Date.now();
        if (self.state.timerPaused) {
          self.state.timerPaused = false;
          self.state.timerPausedMs = 0;
          self.renderPauseButton();
        }
        self.tick();
        modules2["bridge"].post({
          type: "tool.timerControl",
          action: "due"
        });
      });
    }
    function assignTimerSeconds(value) {
      state.timerSeconds = value;
      return value;
    }
    function assignTimerRunning(value) {
      state.timerRunning = value;
      return value;
    }
    function assignTimerTotalMs(value) {
      state.timerTotalMs = value;
      return value;
    }
    function assignTimerPaused(value) {
      state.timerPaused = value;
      return value;
    }
    function assignTimerPausedMs(value) {
      state.timerPausedMs = value;
      return value;
    }
    function assignTimerEnd(value) {
      state.timerEnd = value;
      return value;
    }
    self = {
      disarmFinish,
      assignTimerSeconds,
      assignTimerRunning,
      assignTimerTotalMs,
      assignTimerPaused,
      assignTimerPausedMs,
      assignTimerEnd,
      state,
      formatClock,
      setTimerMode,
      renderPauseButton,
      timerLeft,
      renderRing,
      tick,
      stopTick,
      syncTick,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/wheels.mjs
  function createModule4(modules2) {
    const state = {};
    let self;
    function wheelRow() {
      var probe = self.state.wheelHour === null ? null : self.state.wheelHour.querySelector(".wheel-item");
      var height = probe === null ? 0 : probe.getBoundingClientRect().height;
      return height > 0 ? height : 34;
    }
    function wheelKey(wheel) {
      if (wheel === self.state.wheelHour)
        return "hour";
      if (wheel === self.state.wheelMinute)
        return "minute";
      return "second";
    }
    function applyWheel(wheel, index) {
      if (wheel === null)
        return;
      var max = Number(wheel.getAttribute("data-max"));
      var value = Math.max(0, Math.min(max, Number(index) || 0));
      wheel.scrollTop = value * self.wheelRow();
      self.markWheel(wheel);
    }
    function restoreWheels() {
      self.state.wheelRestoring = true;
      self.applyWheel(self.state.wheelHour, self.state.wheelSelection.hour);
      self.applyWheel(self.state.wheelMinute, self.state.wheelSelection.minute);
      self.applyWheel(self.state.wheelSecond, self.state.wheelSelection.second);
      setTimeout(function() {
        self.state.wheelRestoring = false;
        self.syncTimerFromWheels();
      }, 160);
    }
    function wheelValue(wheel) {
      if (wheel === null)
        return 0;
      var max = Number(wheel.getAttribute("data-max"));
      var index = Math.round(wheel.scrollTop / self.wheelRow());
      if (!isFinite(index))
        index = 0;
      return Math.max(0, Math.min(max, index));
    }
    function syncTimerFromWheels() {
      modules2["timer"].assignTimerSeconds(self.state.wheelSelection.hour * 3600 + self.state.wheelSelection.minute * 60 + self.state.wheelSelection.second);
      if (modules2["timer"].state.timerEnd === 0)
        modules2["timer"].tick();
    }
    function markWheel(wheel) {
      if (wheel === null)
        return;
      var index = self.wheelValue(wheel);
      wheel._index = index;
      var items = wheel.querySelectorAll(".wheel-item");
      Array.prototype.forEach.call(items, function(node, i) {
        node.classList.toggle("is-sel", i === index);
      });
    }
    function buildWheel(wheel) {
      if (wheel === null)
        return;
      var max = Number(wheel.getAttribute("data-max"));
      var top = document.createElement("div");
      top.className = "wheel-spacer";
      wheel.appendChild(top);
      for (var i = 0; i <= max; i += 1) {
        var item = document.createElement("div");
        item.className = "wheel-item";
        item.textContent = (i < 10 ? "0" : "") + i;
        wheel.appendChild(item);
      }
      var bottom = document.createElement("div");
      bottom.className = "wheel-spacer";
      wheel.appendChild(bottom);
      var pending = false;
      wheel.addEventListener("pointerdown", function() {
        self.state.wheelTouched = true;
      });
      wheel.addEventListener("touchstart", function() {
        self.state.wheelTouched = true;
      }, { passive: true });
      wheel.addEventListener("scroll", function() {
        if (pending)
          return;
        pending = true;
        requestAnimationFrame(function() {
          pending = false;
          self.markWheel(wheel);
          if (self.state.wheelTouched && !self.state.wheelRestoring)
            self.state.wheelSelection[self.wheelKey(wheel)] = self.wheelValue(wheel);
          self.syncTimerFromWheels();
        });
      }, { passive: true });
      self.markWheel(wheel);
    }
    function setWheel(wheel, value) {
      if (wheel === null)
        return;
      var max = Number(wheel.getAttribute("data-max"));
      var index = Math.max(0, Math.min(max, Number(value) || 0));
      self.state.wheelSelection[self.wheelKey(wheel)] = index;
      wheel.scrollTop = index * self.wheelRow();
      self.markWheel(wheel);
    }
    function initializeState() {
      state.wheelHour = modules2["bridge"].state.el("wheel-hour");
      state.wheelMinute = modules2["bridge"].state.el("wheel-minute");
      state.wheelSecond = modules2["bridge"].state.el("wheel-second");
      state.wheelSelection = {
        hour: 0,
        minute: 10,
        second: 0
      };
      state.wheelRestoring = false;
      state.wheelTouched = false;
    }
    function mount() {
      self.buildWheel(self.state.wheelHour);
      self.buildWheel(self.state.wheelMinute);
      self.buildWheel(self.state.wheelSecond);
      self.state.wheelRestoring = true;
      self.setWheel(self.state.wheelHour, 0);
      self.setWheel(self.state.wheelMinute, 10);
      self.setWheel(self.state.wheelSecond, 0);
      modules2["timer"].assignTimerSeconds(600);
      modules2["timer"].tick();
      setTimeout(function() {
        self.state.wheelRestoring = false;
        self.restoreWheels();
      }, 200);
    }
    self = {
      state,
      wheelRow,
      wheelKey,
      applyWheel,
      restoreWheels,
      wheelValue,
      syncTimerFromWheels,
      markWheel,
      buildWheel,
      setWheel,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/window.mjs
  function createModule5(modules2) {
    const state = {};
    let self;
    function syncDragRegion() {
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.setDragRegion !== "function" || modules2["bridge"].state.dragbar === null)
        return;
      var box = modules2["bridge"].state.dragbar.getBoundingClientRect();
      if (box.width < 1 || box.height < 1)
        return;
      try {
        modules2["bridge"].state.overlayApi.setDragRegion({
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height
        });
      } catch (error) {
      }
    }
    function initializeState() {
      state.handle = modules2["bridge"].state.el("resize");
      state.dragState = null;
      state.lastResize = 0;
    }
    function mount() {
      self.state.handle.addEventListener("pointerdown", function(event) {
        event.preventDefault();
        self.state.dragState = {
          x: event.clientX,
          y: event.clientY,
          w: document.documentElement.clientWidth || 0,
          h: document.documentElement.clientHeight || 0
        };
        try {
          self.state.handle.setPointerCapture(event.pointerId);
        } catch (error) {
        }
      });
      self.state.handle.addEventListener("pointermove", function(event) {
        if (self.state.dragState === null || modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.resize !== "function")
          return;
        var now = Date.now();
        if (now - self.state.lastResize < 60)
          return;
        self.state.lastResize = now;
        var width = Math.max(260, Math.min(420, self.state.dragState.w + (event.clientX - self.state.dragState.x)));
        var height = Math.max(240, Math.min(520, self.state.dragState.h + (event.clientY - self.state.dragState.y)));
        try {
          modules2["bridge"].state.overlayApi.resize(Math.round(width), Math.round(height));
        } catch (error) {
        }
      });
      self.state.handle.addEventListener("pointerup", function() {
        self.state.dragState = null;
      });
      self.state.handle.addEventListener("pointercancel", function() {
        self.state.dragState = null;
      });
    }
    self = {
      state,
      syncDragRegion,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/messages.mjs
  function createModule6(modules2) {
    const state = {};
    let self;
    function applyState(message) {
      if (message.settings !== void 0 && message.settings !== null)
        modules2["views"].assignSettings(message.settings);
      if (message.run !== void 0 && message.run !== null)
        modules2["views"].assignRun(message.run);
      if (typeof message.version === "string")
        modules2["views"].assignVersion(message.version);
      if (message.settings !== void 0 && message.settings !== null && typeof message.settings.body === "string") {
        modules2["views"].assignCurrentBody(message.settings.body === "paimon" ? "paimon" : "fairy");
      }
      if (typeof message.petVisible === "boolean")
        modules2["views"].assignPetVisible(message.petVisible);
      if (message.pos !== void 0)
        modules2["views"].assignPetPos(message.pos);
      if (message.edge !== void 0)
        modules2["views"].assignPetEdge(message.edge);
      if (typeof message.snaps === "number")
        modules2["views"].assignSnapCount(message.snaps);
      if (message.timerActive === true) {
        var minutes = Number(message.timerMinutes) > 0 ? Number(message.timerMinutes) : modules2["timer"].state.timerSeconds / 60;
        var leftMs = minutes * 60 * 1e3;
        modules2["timer"].assignTimerRunning(true);
        modules2["timer"].assignTimerTotalMs(Math.max(modules2["timer"].state.timerTotalMs, leftMs));
        if (message.timerPaused === true) {
          modules2["timer"].assignTimerPaused(true);
          modules2["timer"].assignTimerPausedMs(leftMs);
          modules2["timer"].assignTimerEnd(0);
        } else {
          modules2["timer"].assignTimerPaused(false);
          modules2["timer"].assignTimerPausedMs(0);
          if (Number.isFinite(message.timerEndsAt) && message.timerEndsAt > 0) modules2["timer"].assignTimerEnd(message.timerEndsAt);
          else if (modules2["timer"].state.timerEnd === 0) modules2["timer"].assignTimerEnd(Date.now() + leftMs);
        }
        modules2["timer"].setTimerMode("run");
        modules2["timer"].renderPauseButton();
        modules2["timer"].tick();
      } else if (message.timerActive === false) {
        modules2["timer"].assignTimerEnd(0);
        modules2["timer"].assignTimerRunning(false);
        modules2["timer"].assignTimerPaused(false);
        modules2["timer"].assignTimerPausedMs(0);
        modules2["timer"].assignTimerTotalMs(0);
        modules2["timer"].setTimerMode("picker");
        modules2["timer"].tick();
      }
      modules2["views"].renderAll();
    }
    function handleMessage(message) {
      if (message === null || typeof message !== "object")
        return;
      switch (message.type) {
        case "tool.state":
          self.applyState(message);
          break;
        case "tool.run":
          if (message.run) {
            modules2["views"].assignRun(message.run);
            modules2["views"].renderRun();
          }
          break;
        case "tool.toast":
          if (typeof message.text === "string")
            modules2["views"].setStatus(message.text);
          break;
        case "chat.open":
          modules2["views"].assignChatVisible(true);
          document.body.classList.remove("is-pending");
          modules2["views"].setView("main");
          break;
        case "chat.hide":
          modules2["views"].assignChatVisible(false);
          modules2["timer"].syncTick();
          document.body.classList.add("is-pending");
          break;
        case "resize":
          modules2["window"].syncDragRegion();
          break;
        default:
          break;
      }
    }
    function initializeState() {
    }
    function mount() {
      if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.onMessage === "function") {
        modules2["bridge"].state.overlayApi.onMessage(self.handleMessage);
      }
    }
    self = {
      state,
      applyState,
      handleMessage,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat/boot.mjs
  function createModule7(modules2) {
    const state = {};
    let self;
    function initializeState() {
    }
    function mount() {
      modules2["views"].renderAll();
      modules2["timer"].tick();
      modules2["window"].syncDragRegion();
      modules2["views"].setView("main");
      document.addEventListener("visibilitychange", function() {
        if (document.hidden)
          modules2["timer"].stopTick();
        else
          modules2["timer"].tick();
      });
      window.addEventListener("beforeunload", modules2["timer"].stopTick);
      window.addEventListener("resize", function() {
        modules2["window"].syncDragRegion();
        requestAnimationFrame(function() {
          [
            modules2["wheels"].state.wheelHour,
            modules2["wheels"].state.wheelMinute,
            modules2["wheels"].state.wheelSecond
          ].forEach(function(wheel) {
            if (wheel === null)
              return;
            var index = typeof wheel._index === "number" ? wheel._index : 0;
            wheel.scrollTop = index * modules2["wheels"].wheelRow();
            modules2["wheels"].markWheel(wheel);
          });
          modules2["wheels"].syncTimerFromWheels();
        });
      });
      modules2["bridge"].post({ type: "chat.ready" });
    }
    self = {
      state,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/chat.mjs
  var modules = {};
  modules["views"] = createModule(modules);
  modules["bridge"] = createModule2(modules);
  modules["timer"] = createModule3(modules);
  modules["wheels"] = createModule4(modules);
  modules["window"] = createModule5(modules);
  modules["messages"] = createModule6(modules);
  modules["boot"] = createModule7(modules);
  modules["bridge"].initializeState();
  modules["views"].initializeState();
  modules["timer"].initializeState();
  modules["wheels"].initializeState();
  modules["messages"].initializeState();
  modules["window"].initializeState();
  modules["boot"].initializeState();
  modules["views"].mount();
  modules["timer"].mount();
  modules["wheels"].mount();
  modules["messages"].mount();
  modules["window"].mount();
  modules["boot"].mount();
  var pageModules = modules;
})();
