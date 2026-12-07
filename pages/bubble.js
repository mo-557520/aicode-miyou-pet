(() => {
  // pages/modules/bubble/window.mjs
  function createModule(modules2) {
    const state = {};
    let self;
    function syncScale() {
      if (modules2["bridge"].state.wrap === null)
        return;
      if (Date.now() < self.state.layoutLockUntil && self.state.targetW > 0)
        return;
      var width = document.documentElement.clientWidth || window.innerWidth || 0;
      var height = document.documentElement.clientHeight || window.innerHeight || 0;
      if (!(width > 0))
        return;
      var scale = width / self.state.BASE_WIDTH;
      var offsetY = Math.max(0, (height - self.state.wrapHeight * scale) / 2);
      modules2["bridge"].state.wrap.style.transform = "translate(0px, " + offsetY + "px) scale(" + scale + ")";
    }
    function show(message) {
      if (modules2["bridge"].state.say === null)
        return;
      self.state.showCount += 1;
      var seq = ++self.state.showSeq;
      var wasVisible = modules2["bridge"].state.say.classList.contains("on");
      var requestedSize = Number(message.sizePct) > 0 ? Number(message.sizePct) : self.state.DEFAULT_SIZE_PCT;
      var availableHeight = window.screen && window.screen.height;
      modules2["bridge"].state.say.style.maxHeight = availableHeight > 0 ? Math.max(40, (availableHeight - 20) / (requestedSize / 100) - self.state.TAIL_GAP) + "px" : "";
      modules2["bridge"].state.say.style.overflowY = "auto";
      var fullText = String(message.text === void 0 || message.text === null ? "" : message.text);
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var typing = message.mode !== "state" && fullText.length > 0 && !reduced;
      modules2["bridge"].state.say.style.visibility = "";
      modules2["text"].stopTyping();
      modules2["bridge"].state.say.style.minHeight = "";
      modules2["bridge"].post({
        type: "bubble.diag",
        diag: {
          phase: "show",
          n: self.state.showCount,
          wasVisible,
          mode: message.mode,
          holdMs: message.holdMs,
          text: fullText.slice(0, 20)
        }
      });
      modules2["text"].assignApprovalLine(String(message.approvalText || ""));
      modules2["text"].assignWaitingLine(String(message.waitingText || ""));
      modules2["text"].assignStateStyle(message.stateStyle && typeof message.stateStyle === "object" ? message.stateStyle : null);
      if (message.mode === "state" && message.statusPresentation) modules2["text"].renderStatusCard(message.statusPresentation);
      else modules2["text"].renderSayText(fullText);
      var warnText = message.warn === true ? String(message.warnText || "") : "";
      if (modules2["bridge"].state.sayWarn !== null) {
        modules2["bridge"].state.sayWarn.textContent = warnText;
        modules2["bridge"].state.sayWarn.classList.toggle("on", warnText.length > 0);
      }
      var fontPx = Number(message.fontPx);
      modules2["bridge"].state.say.style.setProperty("--say-font", (fontPx > 0 ? fontPx : self.state.DEFAULT_FONT) + "px");
      var alpha = typeof message.opacity === "number" ? message.opacity : NaN;
      if (!Number.isFinite(alpha))
        alpha = self.state.GLASS_ALPHA_DEFAULT;
      alpha = Math.min(self.state.GLASS_ALPHA_MAX, Math.max(self.state.GLASS_ALPHA_MIN, alpha));
      modules2["bridge"].state.say.style.setProperty("--glass-alpha", String(alpha));
      modules2["bridge"].state.say.classList.toggle("bold", message.bold === true);
      if (document.body && document.body.classList)
        document.body.classList.toggle("show-outline", message.outline === true);
      var tail = message.tail;
      modules2["bridge"].state.say.classList.toggle("state", message.mode === "state");
      function applyTail(winWv, winHv, xv, yv) {
        modules2["bridge"].state.say.classList.toggle("tail-top", tail === "top");
        modules2["bridge"].state.say.classList.toggle("tail-bottom", tail === "bottom");
        modules2["bridge"].state.say.classList.toggle("tail-left", tail === "left");
        modules2["bridge"].state.say.classList.toggle("tail-right", tail === "right");
        if (!anchor || typeof anchor !== "object")
          return;
        var horizontal = tail === "top" || tail === "bottom" || tail === void 0;
        if (horizontal) {
          var pctX = ((Number(anchor.x) || 0) + (Number(anchor.width) || 0) / 2 - xv) / winWv * 100;
          modules2["bridge"].state.say.style.setProperty("--tail-x", Math.min(94, Math.max(6, pctX)).toFixed(1) + "%");
        } else {
          var pctY = ((Number(anchor.y) || 0) + (Number(anchor.height) || 0) / 2 - yv) / winHv * 100;
          modules2["bridge"].state.say.style.setProperty("--tail-y", Math.min(94, Math.max(6, pctY)).toFixed(1) + "%");
        }
      }
      if (!wasVisible)
        modules2["bridge"].state.say.classList.remove("on");
      const tailElement = modules2["bridge"].state.say.querySelector(".tail");
      const tailDisplay = tailElement ? tailElement.style.display : "";
      if (tailElement) tailElement.style.display = "none";
      const overflowing = availableHeight > 0 && modules2["bridge"].state.say.scrollHeight > modules2["bridge"].state.say.clientHeight;
      if (tailElement) tailElement.style.display = tailDisplay;
      modules2["bridge"].state.say.style.pointerEvents = overflowing ? "auto" : "none";
      modules2["bridge"].state.say.style.overflowY = overflowing ? "auto" : "visible";
      self.state.wrapHeight = (modules2["bridge"].state.say.offsetHeight || 0) + self.state.TAIL_GAP;
      modules2["bridge"].state.wrap.style.height = self.state.wrapHeight + "px";
      if (typing)
        modules2["bridge"].state.say.style.minHeight = (modules2["bridge"].state.say.offsetHeight || 0) + "px";
      var sizePct = Number(message.sizePct);
      if (!(sizePct > 0))
        sizePct = self.state.DEFAULT_SIZE_PCT;
      var winW = Math.round(self.state.BASE_WIDTH * sizePct / 100);
      var winH = Math.round(self.state.wrapHeight * (winW / self.state.BASE_WIDTH));
      var x = message.pos ? Number(message.pos.x) || 0 : 0;
      var y = message.pos ? Number(message.pos.y) || 0 : 0;
      var anchor = message.anchor;
      var anchorYv = null;
      var anchorHv = 0;
      if (anchor && typeof anchor === "object") {
        anchorYv = Number(anchor.y) || 0;
        anchorHv = Number(anchor.height) || 0;
        if (tail === "top")
          y = anchorYv + anchorHv;
        else if (tail === "bottom")
          y = anchorYv - winH;
        else
          y = anchorYv + (anchorHv - winH) / 2;
      }
      var targetX = Math.round(x);
      var targetY = Math.round(y);
      applyTail(winW, winH, targetX, targetY);
      var holdMs = Number(message.holdMs) || 0;
      if (reduced && message.mode !== "state" && holdMs > 0) holdMs = Math.max(0, holdMs - Math.max(0, Array.from(fullText).length - 1) * modules2["text"].state.TYPE_MS);
      if (wasVisible && self.state.lastLayout !== null && self.state.lastLayout.w === winW && self.state.lastLayout.h === winH && self.state.lastLayout.x === targetX && self.state.lastLayout.y === targetY && self.state.lastLayout.tail === tail) {
        if (self.state.hideTimer !== null) {
          clearTimeout(self.state.hideTimer);
          self.state.hideTimer = null;
        }
        if (typing)
          modules2["text"].startTyping(fullText, holdMs);
        else if (holdMs > 0) {
          self.state.hideTimer = setTimeout(function() {
            self.state.hideTimer = null;
            self.hide();
          }, holdMs);
        }
        return;
      }
      var relocating = wasVisible;
      if (relocating)
        modules2["bridge"].state.say.style.visibility = "hidden";
      var showScale = winW / self.state.BASE_WIDTH;
      var showOffsetY = Math.max(0, (winH - self.state.wrapHeight * showScale) / 2);
      modules2["bridge"].state.wrap.style.transform = "translate(0px, " + showOffsetY + "px) scale(" + showScale + ")";
      self.state.targetW = winW;
      self.state.layoutLockUntil = Date.now() + 1200;
      self.state.lastLayout = {
        w: winW,
        h: winH,
        x: targetX,
        y: targetY,
        tail
      };
      var resized = modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.resize === "function" ? modules2["bridge"].state.overlayApi.resize(winW, winH) : Promise.resolve();
      Promise.resolve(resized).catch(function() {
      }).then(function() {
        if (seq !== self.state.showSeq)
          return;
        return self.waitForWindowSize(winW, winH, 600, function() {
          if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.resize === "function") {
            try {
              modules2["bridge"].state.overlayApi.resize(winW, winH);
            } catch (error) {
            }
          }
        }, function() {
          return seq !== self.state.showSeq;
        });
      }).then(function() {
        if (seq !== self.state.showSeq)
          return;
        var el = document.documentElement;
        var aw = el.clientWidth || winW;
        var ah = el.clientHeight || winH;
        if (aw !== winW || ah !== winH) {
          winW = aw;
          winH = ah;
          self.state.targetW = aw;
          var finalScale = aw / self.state.BASE_WIDTH;
          var finalOffsetY = Math.max(0, (ah - self.state.wrapHeight * finalScale) / 2);
          modules2["bridge"].state.wrap.style.transform = "translate(0px, " + finalOffsetY + "px) scale(" + finalScale + ")";
          if (anchorYv !== null) {
            if (tail === "top")
              y = anchorYv + anchorHv;
            else if (tail === "bottom")
              y = anchorYv - ah;
            else
              y = anchorYv + (anchorHv - ah) / 2;
          }
          applyTail(aw, ah, Math.round(x), Math.round(y));
        }
        var screenW = window.screen && window.screen.width;
        var screenH = window.screen && window.screen.height;
        if (screenW > 0) x = Math.max(0, Math.min(x, Math.max(0, screenW - winW)));
        if (screenH > 0) y = Math.max(0, Math.min(y, Math.max(0, screenH - winH)));
        applyTail(winW, winH, Math.round(x), Math.round(y));
        return self.settleWindow(Math.round(x), Math.round(y), function() {
          return seq !== self.state.showSeq;
        });
      }).then(function() {
        if (seq !== self.state.showSeq)
          return;
        if (relocating)
          modules2["bridge"].state.say.style.visibility = "";
        if (!wasVisible)
          modules2["bridge"].addSayClassList("on");
        if (typing)
          modules2["text"].startTyping(fullText, holdMs);
        self.state.layoutLockUntil = Date.now() + 300;
        if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.self === "function") {
          Promise.resolve(modules2["bridge"].state.overlayApi.self()).then(function(cur) {
            if (cur) {
              modules2["bridge"].post({
                type: "bubble.box",
                box: {
                  x: cur.x,
                  y: cur.y,
                  width: cur.width,
                  height: cur.height
                }
              });
            }
          }).catch(function() {
          });
        }
        modules2["bridge"].post({
          type: "bubble.diag",
          diag: {
            phase: "layout",
            wantW: winW,
            wantH: winH,
            clientW: document.documentElement.clientWidth || 0,
            clientH: document.documentElement.clientHeight || 0
          }
        });
      });
      if (self.state.hideTimer !== null) {
        clearTimeout(self.state.hideTimer);
        self.state.hideTimer = null;
      }
      if (!typing)
        modules2["text"].scheduleHide(holdMs);
    }
    function waitForWindowSize(w, h, timeoutMs, retry, cancelled) {
      var startedAt = Date.now();
      var lastRetry = 0;
      return new Promise(function(resolve) {
        var tick = function() {
          if (cancelled && cancelled())
            return resolve();
          var el = document.documentElement;
          var cw = el.clientWidth || 0;
          var ch = el.clientHeight || 0;
          if (Math.abs(cw - w) <= 2 && Math.abs(ch - h) <= 2)
            return resolve();
          if (Date.now() - startedAt > timeoutMs)
            return resolve();
          if (retry && Date.now() - lastRetry >= 90) {
            lastRetry = Date.now();
            retry();
          }
          setTimeout(tick, 20);
        };
        tick();
      });
    }
    function settleWindow(targetX, targetY, cancelled) {
      if (modules2["bridge"].state.overlayApi === null || typeof modules2["bridge"].state.overlayApi.self !== "function" || typeof modules2["bridge"].state.overlayApi.moveBy !== "function") {
        return Promise.resolve();
      }
      return Promise.resolve(modules2["bridge"].state.overlayApi.self()).then(function(cur) {
        if (!cur)
          return;
        if (cancelled && cancelled())
          return;
        var curX = Math.round(Number(cur.x) || 0);
        var curY = Math.round(Number(cur.y) || 0);
        var dx = targetX - curX;
        var dy = targetY - curY;
        if (dx === 0 && dy === 0)
          return;
        modules2["bridge"].post({
          type: "bubble.diag",
          diag: {
            wantX: targetX,
            wantY: targetY,
            curX,
            curY,
            dx,
            dy
          }
        });
        modules2["bridge"].state.overlayApi.moveBy(dx, dy);
      }).catch(function() {
      });
    }
    function updateAnchor(message) {
      if (!self.state.lastLayout || !modules2["bridge"].state.say.classList.contains("on")) return;
      const { w, h } = self.state.lastLayout;
      const anchor = message.anchor;
      const tail = message.tail;
      let x = message.pos.x;
      let y = tail === "top" ? anchor.y + anchor.height : tail === "bottom" ? anchor.y - h : anchor.y + (anchor.height - h) / 2;
      x = Math.max(0, Math.min(x, Math.max(0, window.screen.width - w)));
      y = Math.max(0, Math.min(y, Math.max(0, window.screen.height - h)));
      const say = modules2["bridge"].state.say;
      for (const direction of ["top", "bottom", "left", "right"]) say.classList.toggle("tail-" + direction, tail === direction);
      const horizontal = tail === "top" || tail === "bottom";
      const fraction = horizontal ? (anchor.x + anchor.width / 2 - x) / w : (anchor.y + anchor.height / 2 - y) / h;
      say.style.setProperty(horizontal ? "--tail-x" : "--tail-y", Math.max(6, Math.min(94, fraction * 100)) + "%");
      self.state.lastLayout = { ...self.state.lastLayout, x: Math.round(x), y: Math.round(y), tail };
      void self.settleWindow(Math.round(x), Math.round(y));
    }
    function hide() {
      if (modules2["bridge"].state.say === null)
        return;
      self.state.hideCount += 1;
      self.state.showSeq += 1;
      modules2["text"].stopTyping();
      modules2["bridge"].state.say.style.minHeight = "";
      modules2["bridge"].post({
        type: "bubble.diag",
        diag: {
          phase: "hide",
          n: self.state.hideCount
        }
      });
      modules2["bridge"].state.say.classList.remove("on");
      modules2["bridge"].state.say.classList.remove("state");
      modules2["bridge"].state.say.classList.remove("tail-top");
      modules2["bridge"].state.say.classList.remove("tail-bottom");
      modules2["bridge"].state.say.classList.remove("tail-left");
      modules2["bridge"].state.say.classList.remove("tail-right");
      modules2["bridge"].state.say.classList.remove("bold");
      modules2["bridge"].state.say.classList.remove("is-timer-alert");
      modules2["bridge"].state.say.style.visibility = "";
      if (self.state.hideTimer !== null) {
        clearTimeout(self.state.hideTimer);
        self.state.hideTimer = null;
      }
    }
    function applyTheme(body, text, outline) {
      if (typeof body === "string" && body.length > 0)
        modules2["bridge"].state.root.style.setProperty("--fairy-body", body);
      if (typeof text === "string" && text.length > 0)
        modules2["bridge"].state.root.style.setProperty("--say-text", text);
      if (document.body && document.body.classList)
        document.body.classList.toggle("show-outline", outline === true);
    }
    function initializeState() {
      state.BASE_WIDTH = 156;
      state.TAIL_GAP = 8;
      state.DEFAULT_FONT = 11.5;
      state.DEFAULT_SIZE_PCT = 70;
      state.GLASS_ALPHA_DEFAULT = 0.7;
      state.GLASS_ALPHA_MIN = 0.2;
      state.GLASS_ALPHA_MAX = 1;
      state.hideTimer = null;
      state.wrapHeight = 94;
      state.showCount = 0;
      state.hideCount = 0;
      state.targetW = 0;
      state.layoutLockUntil = 0;
      state.lastLayout = null;
      state.showSeq = 0;
    }
    function mount() {
    }
    function assignHideTimer(value) {
      state.hideTimer = value;
      return value;
    }
    self = {
      assignHideTimer,
      state,
      syncScale,
      show,
      waitForWindowSize,
      settleWindow,
      updateAnchor,
      hide,
      applyTheme,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/bubble/text.mjs
  function createModule2(modules2) {
    const state = {};
    let self;
    function renderSayText(text) {
      if (modules2["bridge"].state.sayText === null)
        return;
      modules2["bridge"].state.sayText.textContent = "";
      var source = String(text === void 0 || text === null ? "" : text);
      var lines = source.split("\n");
      lines.forEach(function(line, idx) {
        var row = document.createElement("span");
        row.className = "say-line";
        var modeMatch = /^(Build|Plan|Auto)（/.exec(line);
        if (modeMatch) {
          row.classList.add("say-mode");
          row.classList.add("mode-" + modeMatch[1].toLowerCase());
          row.textContent = line;
        } else if (line === "执行中▾") {
          row.classList.add("say-divider");
          row.textContent = line;
        } else if (self.state.approvalLine.length > 0 && line.indexOf(self.state.approvalLine) >= 0 || self.state.waitingLine.length > 0 && line.indexOf(self.state.waitingLine) >= 0) {
          row.classList.add("say-approval");
          row.textContent = line;
        } else if (/服务[端器]错误/.test(line)) {
          row.classList.add("say-error");
          row.textContent = line;
        } else if (/^调用工具\s*\d+\s*次$/.test(line)) {
          var tools = document.createElement("strong");
          tools.className = "say-total";
          tools.textContent = line;
          row.appendChild(tools);
        } else {
          line.split(/(总用时[^，。；·\n]*)/).forEach(function(part) {
            if (part.length === 0)
              return;
            if (part.indexOf("总用时") === 0) {
              var total = document.createElement("strong");
              total.className = "say-total";
              total.textContent = part;
              row.appendChild(total);
            } else {
              row.appendChild(document.createTextNode(part));
            }
          });
        }
        modules2["bridge"].state.sayText.appendChild(row);
        if (idx === lines.length - 1 && self.state.stateStyle !== null) {
          if (!row.classList.contains("say-mode") && !row.classList.contains("say-divider")) {
            if (self.state.stateStyle.color && self.state.STATE_COLOR_MAP[self.state.stateStyle.color])
              row.style.color = self.state.STATE_COLOR_MAP[self.state.stateStyle.color];
            if (self.state.stateStyle.bold === true)
              row.style.fontWeight = "700";
          }
        }
      });
    }
    function renderStatusCard(card) {
      const host = modules2["bridge"].state.sayText;
      if (host === null) return;
      host.textContent = "";
      function add(parent, name, value) {
        const node = document.createElement("span");
        node.className = name;
        node.textContent = String(value || "");
        parent.appendChild(node);
        return node;
      }
      if (card.mode) {
        const mode = add(host, "status-mode say-mode", card.mode);
        const key = /^(Build|Plan|Auto)/.exec(card.mode);
        if (key) mode.classList.add("mode-" + key[1].toLowerCase());
      }
      const metrics = add(host, "status-metrics", "");
      add(metrics, "status-elapsed say-total", card.elapsed);
      add(metrics, "status-tools", card.tools);
      const current = add(host, "status-current", card.current || "正在准备下一步");
      if (self.state.approvalLine && current.textContent.includes(self.state.approvalLine) || self.state.waitingLine && current.textContent.includes(self.state.waitingLine)) current.classList.add("say-approval");
      else if (/服务[端器]错误/.test(current.textContent)) current.classList.add("say-error");
      if (self.state.stateStyle !== null) {
        const style = self.state.stateStyle;
        if (self.state.STATE_COLOR_MAP[style.color]) current.style.color = self.state.STATE_COLOR_MAP[style.color];
        if (style.bold === true) current.style.fontWeight = "700";
      }
      if (Array.isArray(card.history) && card.history.length) {
        const history = add(host, "status-history", "");
        add(history, "status-history-label", "最近动作");
        card.history.forEach((line) => add(history, "status-history-item", line));
      }
    }
    function ensureCaret() {
      if (modules2["bridge"].state.sayText === null)
        return;
      if (self.state.caretEl === null) {
        self.state.caretEl = document.createElement("span");
        self.state.caretEl.className = "say-caret";
        self.state.caretEl.style.opacity = "1";
      }
      var rows = modules2["bridge"].state.sayText.children;
      var last = rows.length > 0 ? rows[rows.length - 1] : modules2["bridge"].state.sayText;
      last.appendChild(self.state.caretEl);
      if (self.state.caretTimer === null) {
        self.state.caretTimer = setInterval(function() {
          if (self.state.caretEl === null)
            return;
          self.state.caretEl.style.opacity = self.state.caretEl.style.opacity === "0" ? "1" : "0";
        }, 500);
      }
    }
    function stopTyping() {
      if (self.state.typingTimer !== null) {
        clearTimeout(self.state.typingTimer);
        self.state.typingTimer = null;
      }
      if (self.state.caretTimer !== null) {
        clearInterval(self.state.caretTimer);
        self.state.caretTimer = null;
      }
      if (self.state.caretEl !== null && self.state.caretEl.parentNode)
        self.state.caretEl.parentNode.removeChild(self.state.caretEl);
      self.state.caretEl = null;
      self.state.typingText = "";
      self.state.typingChars = [];
      self.state.typingIndex = 0;
      self.state.typingHoldMs = 0;
    }
    function scheduleHide(holdMs) {
      if (modules2["window"].state.hideTimer !== null) {
        clearTimeout(modules2["window"].state.hideTimer);
        modules2["window"].assignHideTimer(null);
      }
      if (holdMs > 0) {
        modules2["window"].assignHideTimer(setTimeout(function() {
          modules2["window"].assignHideTimer(null);
          modules2["window"].hide();
        }, holdMs));
      }
    }
    function finishTyping() {
      var full = self.state.typingText;
      var hold = self.state.typingHoldMs;
      var typingMs = Math.max(0, self.state.typingChars.length - 1) * self.state.TYPE_MS;
      self.stopTyping();
      self.renderSayText(full);
      self.scheduleHide(hold > 0 ? Math.max(0, hold - typingMs) : 0);
    }
    function startTyping(text, holdMs) {
      self.stopTyping();
      self.state.typingText = text;
      self.state.typingChars = Array.from(text);
      self.state.typingIndex = 0;
      self.state.typingHoldMs = holdMs;
      self.renderSayText("");
      self.ensureCaret();
      if (self.state.typingChars.length === 0) {
        self.finishTyping();
        return;
      }
      self.state.typingIndex = 1;
      self.renderSayText(self.state.typingChars[0]);
      self.ensureCaret();
      if (self.state.typingIndex >= self.state.typingChars.length) {
        self.finishTyping();
        return;
      }
      var step = function() {
        self.state.typingTimer = null;
        if (self.state.typingChars.length === 0)
          return;
        self.state.typingIndex += 1;
        self.renderSayText(self.state.typingChars.slice(0, self.state.typingIndex).join(""));
        self.ensureCaret();
        if (self.state.typingIndex >= self.state.typingChars.length)
          self.finishTyping();
        else
          self.state.typingTimer = setTimeout(step, self.state.TYPE_MS);
      };
      self.state.typingTimer = setTimeout(step, self.state.TYPE_MS);
    }
    function initializeState() {
      state.TYPE_MS = 45;
      state.approvalLine = "";
      state.waitingLine = "";
      state.stateStyle = null;
      state.STATE_COLOR_MAP = {
        red: "#c22f3b",
        orange: "#d1791c",
        yellow: "#d9a400",
        green: "#2e8b57",
        blue: "#2f5bd3",
        indigo: "#4b3fbf",
        purple: "#7a4bd6"
      };
      state.typingTimer = null;
      state.caretTimer = null;
      state.caretEl = null;
      state.typingText = "";
      state.typingChars = [];
      state.typingIndex = 0;
      state.typingHoldMs = 0;
    }
    function mount() {
    }
    function assignApprovalLine(value) {
      state.approvalLine = value;
      return value;
    }
    function assignWaitingLine(value) {
      state.waitingLine = value;
      return value;
    }
    function assignStateStyle(value) {
      state.stateStyle = value;
      return value;
    }
    self = {
      assignApprovalLine,
      assignWaitingLine,
      assignStateStyle,
      state,
      renderSayText,
      renderStatusCard,
      ensureCaret,
      stopTyping,
      scheduleHide,
      finishTyping,
      startTyping,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/bubble/bridge.mjs
  function createModule3(modules2) {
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
      state.wrap = document.getElementById("wrap");
      state.root = document.getElementById("bubble");
      state.say = self.state.root.querySelector(".say");
      state.sayText = self.state.root.querySelector(".say-text");
      state.sayWarn = self.state.root.querySelector(".say-warn");
      state.overlayApi = window.aicode && window.aicode.overlay ? window.aicode.overlay : null;
      state.disposed = false;
    }
    function mount() {
    }
    function assignDisposed(value) {
      state.disposed = value;
      return value;
    }
    function addSayClassList(...args) {
      return state.say.classList.add(...args);
    }
    self = {
      addSayClassList,
      assignDisposed,
      state,
      post,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/bubble/messages.mjs
  function createModule4(modules2) {
    const state = {};
    let self;
    function handleMessage(message) {
      if (message === null || typeof message !== "object")
        return;
      switch (message.type) {
        case "bubble.show":
          modules2["window"].show(message);
          break;
        case "bubble.anchor":
          modules2["window"].updateAnchor(message);
          break;
        case "bubble.hide":
          modules2["window"].hide();
          break;
        case "bubble.theme":
          modules2["window"].applyTheme(message.body, message.text, message.outline);
          break;
        case "bubble.alert":
          if (modules2["bridge"].state.say !== null)
            modules2["bridge"].state.say.classList.toggle("is-timer-alert", message.on === true);
          break;
        case "resize":
          modules2["window"].syncScale();
          break;
        case "appState":
          if (message.foreground !== true)
            modules2["window"].hide();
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

  // pages/modules/bubble/boot.mjs
  function createModule5(modules2) {
    const state = {};
    let self;
    function initializeState() {
    }
    function mount() {
      if (modules2["bridge"].state.overlayApi !== null && typeof modules2["bridge"].state.overlayApi.onMessage === "function") {
        modules2["bridge"].state.overlayApi.onMessage(modules2["messages"].handleMessage);
      }
      modules2["window"].syncScale();
      window.addEventListener("resize", modules2["window"].syncScale);
      window.addEventListener("beforeunload", function() {
        modules2["bridge"].assignDisposed(true);
        modules2["text"].stopTyping();
        if (modules2["window"].state.hideTimer !== null)
          clearTimeout(modules2["window"].state.hideTimer);
      });
      modules2["bridge"].post({ type: "bubble.ready" });
    }
    self = {
      state,
      initializeState,
      mount
    };
    return self;
  }

  // pages/modules/bubble.mjs
  var modules = {};
  modules["window"] = createModule(modules);
  modules["text"] = createModule2(modules);
  modules["bridge"] = createModule3(modules);
  modules["messages"] = createModule4(modules);
  modules["boot"] = createModule5(modules);
  modules["bridge"].initializeState();
  modules["text"].initializeState();
  modules["window"].initializeState();
  modules["messages"].initializeState();
  modules["boot"].initializeState();
  modules["boot"].mount();
  var pageModules = modules;
})();
