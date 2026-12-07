/* ===== سباق الكتابة — محرك الكتابة والسباق ===== */
(function () {
  "use strict";
  var App = window.App, $ = App.$;
  var R = null;
  var raf = 0;
  var cdTimers = [];

  App.__race = function () { return R; };

  /* ---------- تجهيز النص ---------- */
  var MARKS = /[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g;
  function stripMarks(t) { return String(t == null ? "" : t).replace(MARKS, ""); }

  function prepare(text) {
    var clean = stripMarks(text).replace(/\s+/g, " ").trim();
    var words = [];
    var idx = 0;
    clean.split(" ").forEach(function (w) {
      if (!w) return;
      words.push({ start: idx, len: w.length, text: w });
      idx += w.length + 1;
    });
    return { target: clean, words: words };
  }

  function wordIndexAt(pos) {
    for (var i = 0; i < R.words.length; i++) {
      var w = R.words[i];
      if (pos <= w.start + w.len) return i;
    }
    return R.words.length - 1;
  }

  /* ---------- بدء السباقات ---------- */
  App.startQuick = function (diff) {
    diff = diff || "medium";
    var all = window.CONTENT.quick[diff] || window.CONTENT.quick.medium;
    // فضّل النصوص اللي ما كتبهاش قبل كده
    var seen = App.D.seen || {};
    var fresh = all.filter(function (t) { return !seen[App.hash(t)]; });
    var pool = fresh.length ? fresh : all;
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    var rnd = App.rng(seed);
    var n = diff === "hard" ? 1 : (diff === "easy" ? 2 : 2);
    /* الطول بيحدده القياس: أي سباق لازم يبقى ٣٠ كلمة على الأقل،
       عشان أسرع لاعب (١٥٠ ك/د) ياخده في ١٢ ثانية على الأقل،
       وكلمة/دقيقة تفضل رقم بيتقارن في كل المستويات. */
    var MIN_WORDS = 30;
    var parts = [], used = {}, words = 0;
    for (var i = 0; (i < n || words < MIN_WORDS) && parts.length < 20; i++) {
      var k = Math.floor(rnd() * pool.length);
      var guard = 0;
      while (used[k] && guard++ < 20) k = Math.floor(rnd() * pool.length);
      used[k] = 1;
      parts.push(pool[k]);
      words += pool[k].trim().split(/\s+/).length;
      seen[App.hash(pool[k])] = 1;
    }
    App.D.seen = seen;
    App.save();
    var text = parts.join(" ");
    App.startRace({
      mode: "quick",
      title: "سباق سريع — " + (diff === "easy" ? "سهل" : diff === "hard" ? "متقدم" : "متوسط"),
      text: text,
      key: "quick:" + App.hash(text),
      difficulty: diff
    });
  };

  /* ---------- سباق 60 ثانية ---------- */
  App.TIME_LIMIT = 60000;
  App.startTimeAttack = function () {
    var pool = (window.CONTENT.timeattack || []).concat(window.CONTENT.quick.medium || []);
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    var rnd = App.rng(seed);
    var parts = [], len = 0, guard = 0;
    while (len < 1200 && guard++ < 200) {
      var p = pool[Math.floor(rnd() * pool.length)];
      if (!p) break;
      parts.push(p);
      len += p.length + 1;
    }
    App.startRace({
      mode: "time",
      title: "سباق 60 ثانية",
      text: parts.join(" "),
      key: "time60",
      limitMs: App.TIME_LIMIT
    });
  };

  App.startDaily = function () {
    var t = App.todayKey();
    var rnd = App.rng(parseInt(App.hash("daily-" + t), 36));
    var pool = window.CONTENT.daily;
    var text = pool[Math.floor(rnd() * pool.length)];
    App.startRace({
      mode: "daily",
      title: "تحدي اليوم — " + t,
      text: text,
      key: "daily:" + t
    });
  };

  App.startGhostRace = function (key) {
    var g = App.D.ghosts[key];
    if (!g) return;
    App.startRace({
      mode: "ghost",
      title: "سباق الشبح — " + (g.title || ""),
      text: g.text,
      key: key,
      forceGhost: true
    });
  };

  /* ---------- نص المستخدم ---------- */
  App.startCustom = function (text) {
    var clean = stripMarks(text).replace(/\s+/g, " ").trim().slice(0, 900);
    if (clean.length < 20) { App.toast("النص قصير جدًا — 20 حرفًا على الأقل", "⚠"); return; }
    App.D.lastCustom = clean;
    var list = (App.D.myTexts || []).filter(function (t) { return t.text !== clean; });
    list.unshift({ text: clean, ts: Date.now() });
    App.D.myTexts = list.slice(0, 6);
    App.save();
    App.startRace({
      mode: "custom",
      title: "نصّك الخاص",
      text: clean,
      key: "custom:" + App.hash(clean)
    });
  };

  App.startRace = function (cfg) {
    var p = prepare(cfg.text);
    var ghost = App.D.ghosts[cfg.key] || null;
    R = {
      mode: cfg.mode,
      title: cfg.title || "سباق",
      text: p.target,
      key: cfg.key || "quick:" + App.hash(p.target),
      lessonId: cfg.lessonId || null,
      target: p.target,
      chars: App.norm(p.target).split(""),
      words: p.words,
      pos: 0,
      raw: "",
      keystrokes: 0,
      errors: 0,
      badWords: {},
      correct: 0,
      combo: 0,
      maxCombo: 0,
      startAt: 0,
      endAt: 0,
      samples: [],
      keyErrors: {},
      wErr: {},
      done: false,
      ghost: cfg.mode === "ghost" || App.D.settings.ghost ? ghost : (cfg.forceGhost ? ghost : null),
      ghostWin: false,
      targetWpm: cfg.target || 0,
      lastSample: 0,
      lastClickAt: 0,
      armed: false,
      limitMs: cfg.limitMs || 0,
      challenge: cfg.challenge || null
    };
    if (cfg.limitMs) R.ghost = null;
    if (cfg.mode === "quick" && !App.D.settings.ghost) R.ghost = null;
    if (cfg.mode === "lesson" || cfg.mode === "daily") R.ghost = ghost;

    // الواجهة
    $("#raceMode").textContent = R.limitMs ? "60 ثانية" : R.title;
    if (cfg.target) {
      $("#raceTarget").hidden = false;
      $("#raceTargetVal").textContent = App.toAr(cfg.target);
    } else if (cfg.limitMs) {
      var bestT = 0;
      (App.D.history || []).forEach(function (h) { if (h.mode === "time" && h.wpm > bestT) bestT = h.wpm; });
      if (bestT) {
        $("#raceTarget").hidden = false;
        $("#raceTargetVal").textContent = App.toAr(bestT);
      } else $("#raceTarget").hidden = true;
    } else {
      $("#raceTarget").hidden = true;
    }
    $("#raceTimer").textContent = R.limitMs ? App.fmtTime(R.limitMs) : "0:00";
    $("#raceTimer").classList.remove("low");
    $("#rsWpm").textContent = "0";
    $("#rsAcc").textContent = "100%";
    $("#rsProg").textContent = R.limitMs ? "0" : "0%";
    var progLbl = $("#rsProg").nextElementSibling;
    if (progLbl) progLbl.textContent = R.limitMs ? "كلمة" : "تقدم";
    $("#view-race").classList.toggle("time-mode", !!R.limitMs);
    $("#track").hidden = !!R.limitMs;
    var banner = $("#timeBanner");
    if (banner) banner.textContent = R.limitMs ? "اكتب بسرعة — ينتهي السباق عند نهاية الدقيقة" : "";
    $("#raceHint").textContent = "اضغط على النص ثم اكتب";
    var cb0 = $("#comboBadge"); if (cb0) cb0.hidden = true;
    $("#carPlayer").style.right = "0px";
    $("#carGhost").style.right = "0px";
    $("#laneGhost").style.visibility = R.ghost ? "visible" : "hidden";
    $("#track").classList.toggle("solo", !R.ghost);
    $("#ghostLabel").textContent = R.ghost ? "شبح " + App.toAr(Math.round(R.ghost.wpm)) + " كلمة/د" : "";
    $("#countdown").hidden = false;
    $("#countdown").querySelector("span").textContent = "3";

    var ta = $("#type-input");
    ta.value = "";
    ta.disabled = false;

    renderText();
    buildKeyboard();
    App.nav("race");
    App.applySettings();
    paint();
    document.body.classList.toggle("kb-on", !!App.D.settings.keyboard);
    var kbB = $("#btnKb");
    if (kbB) {
      kbB.setAttribute("aria-pressed", App.D.settings.keyboard ? "true" : "false");
      var lb = $("#btnKbLabel");
      if (lb) lb.textContent = App.D.settings.keyboard ? "إخفاء لوحة الحروف" : "لوحة الحروف";
    }
    focusInput();
    if (App.syncViewport) App.syncViewport();
    startCountdown();
  };

  function startCountdown() {
    clearCd();
    var seq = ["3", "2", "1", "انطلق!"];
    var i = 0;
    var el = $("#countdown");
    el.hidden = false;
    var tick = function () {
      if (!R) return;
      if (i >= seq.length) {
        el.hidden = true;
        R.armed = true;
        focusInput();
        return;
      }
      el.querySelector("span").textContent = seq[i];
      el.querySelector("span").style.animation = "none";
      void el.querySelector("span").offsetWidth;
      el.querySelector("span").style.animation = "pop .5s ease";
      if (i === seq.length - 1) { App.audio.go(); } else { App.audio.count(); }
      i++;
      cdTimers.push(setTimeout(tick, 620));
    };
    tick();
  }
  function clearCd() {
    cdTimers.forEach(clearTimeout); cdTimers = [];
  }

  function focusInput() {
    var ta = $("#type-input");
    try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); }
    if (R && !R.done && !R.startAt) $("#raceHint").textContent = "اكتب أول حرف لتبدأ";
  }

  /* ---------- تكيّف مع لوحة مفاتيح الجهاز ---------- */
  function syncViewport() {
    var vv = window.visualViewport;
    var h = vv ? Math.round(vv.height) : window.innerHeight;
    try { document.documentElement.style.setProperty("--vvh", h + "px"); } catch (e) {}
    var open = !!(vv && vv.height < window.innerHeight - 140);
    if (document.body) document.body.classList.toggle("kb-open", open);
    if (R && !R.done) paint();
  }
  App.syncViewport = syncViewport;
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  window.addEventListener("resize", syncViewport);
  window.addEventListener("orientationchange", function () { setTimeout(syncViewport, 250); });

  /* ---------- إيقاف مؤقت لما يخرج اللاعب من التطبيق ---------- */
  document.addEventListener("visibilitychange", function () {
    if (!R || R.done || !R.startAt || !R.armed) return;
    if (document.hidden) {
      R.pausedAt = performance.now();
      var hint = $("#raceHint");
      if (hint) hint.textContent = "توقف مؤقت — ارجع للتطبيق لتكمل";
      document.body.classList.add("race-paused");
    } else if (R.pausedAt) {
      R.startAt += performance.now() - R.pausedAt;
      R.pausedAt = 0;
      document.body.classList.remove("race-paused");
      var h2 = $("#raceHint");
      if (h2) h2.textContent = "";
      focusInput();
    }
  });

  App.onRaceView = function () {
    if (R && !R.done) {
      setTimeout(function () {
        if (R && !R.done) { focusInput(); }
      }, 700);
    }
  };

  /* ---------- رسم النص ---------- */
  function renderText() {
    var box = $("#typeText");
    box.innerHTML = "";
    R.words.forEach(function (w, i) {
      var span = document.createElement("span");
      span.className = "w";
      span.setAttribute("data-i", i);
      span.textContent = w.text;
      box.appendChild(span);
      if (i < R.words.length - 1) box.appendChild(document.createTextNode(" "));
    });
    R.els = Array.prototype.slice.call(box.children).filter(function (n) { return n.nodeType === 1; });
  }

  function wordState(i) {
    var w = R.words[i];
    if (R.pos <= w.start) return R.pos === w.start ? "cur" : "";
    var end = w.start + w.len;
    var typedLen = Math.min(R.pos, end) - w.start;
    var ok = true;
    for (var k = 0; k < typedLen; k++) {
      if (App.normChar(R.raw[w.start + k]) !== R.chars[w.start + k]) { ok = false; break; }
    }
    if (!ok) return "err";
    if (R.pos >= end) return "done";
    return "cur";
  }

  function paint() {
    if (!R || !R.els) return;
    for (var i = 0; i < R.els.length; i++) {
      var st = wordState(i);
      var el = R.els[i];
      if (el._st !== st) { el.className = "w" + (st ? " " + st : ""); el._st = st; }
    }
    placeCaret();
    updateKeyboard();
  }

  function placeCaret() {
    var caret = $("#caret");
    var box = $("#typeText");
    if (!R || R.done || !R.els || !R.els.length) { caret.classList.remove("on"); return; }
    var wi = wordIndexAt(R.pos);
    var w = R.words[wi], el = R.els[wi];
    if (!w || !el) { caret.classList.remove("on"); return; }
    var offset = App.clamp(R.pos - w.start, 0, w.len);
    var rect = null;
    try {
      var node = el.firstChild;
      if (node && node.nodeType === 3) {
        var range = document.createRange();
        if (offset < w.len) {
          range.setStart(node, offset); range.setEnd(node, offset + 1);
        } else {
          range.setStart(node, w.len); range.setEnd(node, w.len);
        }
        var r = range.getBoundingClientRect();
        if (r && r.height) rect = r;
      }
    } catch (e) { rect = null; }
    if (!rect) rect = el.getBoundingClientRect();
    var boxRect = box.getBoundingClientRect();
    var x = (offset < w.len ? rect.left : rect.left) - boxRect.left;
    caret.style.height = Math.max(18, rect.height * 0.92) + "px";
    caret.style.left = (x - 1) + "px";
    caret.style.top = (rect.top - boxRect.top + 2) + "px";
    caret.classList.add("on");
    scrollTextIntoView(box, rect, boxRect);
  }

  function scrollTextIntoView(box, rect, boxRect) {
    if (box.scrollHeight <= box.clientHeight + 2) return;
    var top = rect.top - boxRect.top;
    var h = box.clientHeight;
    var minY = h * 0.18, maxY = h * 0.62;
    var moved = false;
    if (top < minY) { box.scrollTop += top - minY; moved = true; }
    else if (top > maxY) { box.scrollTop += top - maxY; moved = true; }
    if (moved) {
      /* نثبّت التمرير على حدود السطر: مفيش سطر مقصوص من فوق أو تحت */
      var lh = parseFloat(getComputedStyle(box).lineHeight) || 0;
      if (lh > 4) box.scrollTop = Math.max(0, Math.round(box.scrollTop / lh) * lh);
    }
  }

  /* ---------- لوحة المفاتيح ---------- */
  /* صفوف من ٧ مفاتيح بالكتير: على شاشة ٣٢٠ المفتاح بيبقى ~٣٧ بكسل عرض و٤٤ ارتفاع
     بدل ٢٠×٣٠ اللي كانت مستحيل تتقرا أو تتضغط */
  var KB_ROWS = [
    ["ض", "ص", "ث", "ق", "ف", "غ", "ع"],
    ["ه", "خ", "ح", "ج", "د", "ش", "س"],
    ["ي", "ب", "ل", "ا", "ت", "ن", "م"],
    ["ك", "ط", "ئ", "ء", "ؤ", "ر", "لا"],
    ["ى", "ة", "و", "ز", "ظ"]
  ];
  function buildKeyboard() {
    var kb = $("#kb");
    if (!kb) return;
    kb.innerHTML = "";
    KB_ROWS.forEach(function (row) {
      var r = document.createElement("div");
      r.className = "kb-row";
      row.forEach(function (k) {
        var el = document.createElement("div");
        el.className = "key";
        el.textContent = k;
        r.appendChild(el);
      });
      kb.appendChild(r);
    });
    var r2 = document.createElement("div");
    r2.className = "kb-row";
    var sp = document.createElement("div");
    sp.className = "key space";
    sp.textContent = "مسافة";
    r2.appendChild(sp);
    kb.appendChild(r2);
  }
  function updateKeyboard() {
    var kb = $("#kb");
    if (!kb || !kb.children.length) return;
    var keys = kb.querySelectorAll(".key");
    for (var i = 0; i < keys.length; i++) keys[i].classList.remove("next");
    if (!R || R.done || R.pos >= R.chars.length) return;
    var ch = R.target[R.pos];
    var target = ch === " " ? "مسافة" : App.normChar(ch);
    for (var j = 0; j < keys.length; j++) {
      if (keys[j].textContent === target) { keys[j].classList.add("next"); break; }
    }
  }

  /* ---------- الكتابة ---------- */
  function countCorrect(v) {
    var n = 0;
    for (var i = 0; i < v.length; i++) if (App.normChar(v[i]) === R.chars[i]) n++;
    return n;
  }

  function updateCombo() {
    var b = $("#comboBadge");
    if (!b) return;
    if (!R || R.done || R.combo < 4) { b.hidden = true; return; }
    b.hidden = false;
    $("#comboNum").textContent = App.toAr(R.combo);
    b.classList.toggle("hot", R.combo >= 15);
    b.classList.remove("pop");
    void b.offsetWidth;
    b.classList.add("pop");
    if (R.combo % 10 === 0) App.audio.combo(R.combo);
  }

  /* الكلمات اللي غلط فيها: بنسجّل الكلمة لحظة الغلطة ومعاها اللي كتبه،
     وبنحدّث اللي كتبه طول ما هو لسه غلطان فيها (لو صلّحها، آخر شكل غلط بيفضل)،
     وكل كلمة بتتحسب مرة واحدة مهما غلط فيها أكتر من مرة */
  function syncWErr(v) {
    if (!R || !R.wErr) return;
    Object.keys(R.wErr).forEach(function (k) {
      var o = R.wErr[k], s = +k, e = s + o.exp.length;
      var now = v.slice(s, Math.min(e, v.length));
      if (stripMarks(now) !== stripMarks(o.exp)) o.typed = now;
    });
  }

  function wordErrList(wErr) {
    var out = [], seen = {};
    Object.keys(wErr || {}).map(Number).sort(function (a, b) { return a - b; })
      .forEach(function (s) {
        var o = wErr[s], key = stripMarks(o.exp);
        if (!o.exp || seen[key]) return;
        seen[key] = 1;
        out.push({ exp: o.exp, typed: o.typed || "" });
      });
    return out;
  }

  function onInput() {
    if (!R || R.done) return;
    var ta = $("#type-input");
    if (!R.armed) { if (ta.value) ta.value = ""; return; }
    var v = ta.value;
    /* لوحة الجهاز أو التصحيح التلقائي ممكن يحطّ تشكيل أو تطويل: نشيله قبل المقارنة
       عشان «مَ» تتحسب «م»، ومحدش ياخد غلطة على حرف مش موجود في النص */
    var vClean = v.replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, "");
    if (vClean !== v) { v = vClean; ta.value = v; }
    if (v.length > R.target.length) { v = v.slice(0, R.target.length); ta.value = v; }
    if (!v.length && !R.startAt) { paint(); return; }

    if (!R.startAt && v.length) {
      R.startAt = performance.now();
      R.lastSample = 0;
      $("#raceHint").textContent = "";
      startLoop();
    }

    var prev = R.raw;
    var hadError = false;
    if (v.length > prev.length) {
      for (var i = prev.length; i < v.length; i++) {
        R.keystrokes++;
        var ok = App.normChar(v[i]) === R.chars[i];
        if (ok) {
          R.combo++;
          if (R.combo > R.maxCombo) R.maxCombo = R.combo;
          updateCombo();
        } else {
          R.errors++; R.combo = 0; hadError = true;
          updateCombo();
          var exp = R.target[i];
          if (exp && exp !== " ") R.keyErrors[exp] = (R.keyErrors[exp] || 0) + 1;
          var tW = R.target, wS = i, wE = i;
          while (wS > 0 && tW[wS - 1] !== " ") wS--;
          while (wE < tW.length && tW[wE] !== " ") wE++;
          var bw = tW.slice(wS, wE).replace(/[^\u0621-\u064Aa-zA-Z\u0660-\u0669]/g, "");
          if (bw.length >= 3 && R.badWords) R.badWords[bw] = 1;
          if (R.wErr && !R.wErr[wS]) {
            R.wErr[wS] = { exp: tW.slice(wS, wE), typed: v.slice(wS, Math.min(wE, v.length)) };
          }
        }
      }
      if (hadError) App.audio.err(); else App.audio.click();
    } else if (v.length < prev.length) {
      R.combo = 0;
    }

    R.raw = v;
    syncWErr(v);
    R.pos = v.length;
    R.correct = countCorrect(v);
    paint();

    if (R.pos === R.target.length && R.correct === R.target.length) finish();
  }

  function startLoop() {
    cancelAnimationFrame(raf);
    var loop = function () {
      if (!R || R.done) return;
      if (R.pausedAt) { raf = requestAnimationFrame(loop); return; }
      var t = performance.now() - R.startAt;
      var mins = t / 60000;
      var wpm = mins > 0 ? Math.round((R.correct / 5) / mins) : 0;
      var acc = R.keystrokes ? Math.round(((R.keystrokes - R.errors) / R.keystrokes) * 100) : 100;
      if (R.limitMs) {
        var left = Math.max(0, R.limitMs - t);
        $("#raceTimer").textContent = App.fmtTime(left);
        $("#raceTimer").classList.toggle("low", left <= 10000);
        if (left <= 5000 && left > 0) {
          var sec = Math.ceil(left / 1000);
          if (R.beepSec !== sec) {
            R.beepSec = sec;
            App.audio.count();
            var tEl = $("#raceTimer");
            tEl.classList.add("flash");
            setTimeout(function () { tEl.classList.remove("flash"); }, 260);
          }
        }
        if (t >= R.limitMs) { finish(true); return; }
      } else {
        $("#raceTimer").textContent = App.fmtTime(t);
      }
      $("#rsWpm").textContent = App.toAr(wpm);
      $("#rsAcc").textContent = App.toAr(App.clamp(acc, 0, 100)) + "%";
      var prog = R.pos / R.target.length;
      speedFeel(wpm);
      if (R.limitMs) {
        $("#rsProg").textContent = App.toAr(wordIndexAt(R.pos));
      } else {
        $("#rsProg").textContent = App.toAr(Math.round(prog * 100)) + "%";
        moveCar($("#carPlayer"), prog);
      }
      if (R.ghost) {
        var gp = ghostProgressAt(t);
        if (gp !== null) {
          moveCar($("#carGhost"), gp);
          if (gp >= 1 && !R.ghostDone) {
            R.ghostDone = true;
            $("#ghostLabel").textContent = "الشبح وصل!";
          }
        }
      }
      if (t - R.lastSample > 200) {
        R.lastSample = t;
        R.samples.push({ t: Math.round(t), p: +prog.toFixed(3) });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  var lastFast = false;
  function speedFeel(wpm) {
    var track = $("#track");
    if (!track) return;
    var fast = wpm >= 35 && !R.done;
    if (fast !== lastFast) { track.classList.toggle("fast", fast); lastFast = fast; }
    if (fast) {
      var dur = Math.max(0.28, Math.min(1.1, 60 / Math.max(35, wpm)));
      track.style.setProperty("--speed-dur", dur.toFixed(2) + "s");
    }
    var car = $("#carPlayer");
    if (car) car.classList.toggle("hot", !!(R && R.combo >= 15));
  }

  function moveCar(car, p) {
    if (!car) return;
    var track = $("#track");
    var w = track.clientWidth - car.clientWidth - 26;
    car.style.right = Math.round(App.clamp(p, 0, 1) * w) + "px";
  }

  function ghostProgressAt(t) {
    var g = R.ghost;
    if (!g || !g.timeline || g.timeline.length < 2) return null;
    var tl = g.timeline;
    if (t >= tl[tl.length - 1].t) return 1;
    for (var i = 1; i < tl.length; i++) {
      if (tl[i].t >= t) {
        var a = tl[i - 1], b = tl[i];
        var span = b.t - a.t || 1;
        return a.p + (b.p - a.p) * ((t - a.t) / span);
      }
    }
    return 1;
  }

  /* ---------- النهاية ---------- */
  function finish(byTime) {
    if (!R || R.done) return;
    R.done = true;
    R.wordErrors = wordErrList(R.wErr);
    try { $("#type-input").blur(); } catch (e) {}
    R.endAt = performance.now();
    cancelAnimationFrame(raf);
    var dur = Math.max(1, R.endAt - R.startAt);
    var wpm, chars;
    if (R.limitMs) {
      var span = Math.max(1000, Math.min(dur, R.limitMs));
      wpm = Math.min(320, Math.round((R.correct / 5) / (span / 60000)));
      chars = R.correct;
    } else {
      wpm = Math.min(320, Math.round((R.target.length / 5) / (dur / 60000)));
      chars = R.target.length;
    }
    var acc = R.keystrokes ? Math.round(((R.keystrokes - R.errors) / R.keystrokes) * 100) : 100;
    /* حماية من القياس المستحيل: لصق أو اقتراحات كيبورد بتحقن نص كامل في لحظة،
       فالناتج بيطلع رقم مش بشري. ده خطأ قياس مش نتيجة: مش بيتحفظ ومفيش بطاقة. */
    /* الرفض بشرطين مع بعض، مش برقم سرعة لوحده:
       - سرعة فوق ٢٠٠ مهما كانت المدة (مستحيل لبني آدم)
       - مدة أقل من ثانية مهما كانت السرعة (مفيش حد بيكتب في أقل من ثانية)
       - سرعة عالية في مدة قصيرة (أقل من ٥ ثواني + أكثر من ١٣ حرف/ث) = نص محقون
       لاعب ١٧٣ ك/د في سباق ٢٠ ثانية مش مرفوض: دي مدة كفاية، والرقم ممكن لبني آدم */
    var cps = chars / Math.max(0.001, dur / 1000);
    var burst = dur < 5000 && cps > 13;
    if (wpm > 200 || dur < 1000 || burst) {
      R.done = true;
      App.toast("الجولة مش محسوبة — السرعة مش منطقية. اكتب النص بإيدك", "⚠️");
      setTimeout(function () { App.nav("home"); }, 60);
      return;
    }
    R.samples.push({ t: Math.round(dur), p: R.limitMs ? +(R.pos / R.target.length).toFixed(3) : 1 });
    var run = {
      mode: R.mode, title: R.title, text: R.text, key: R.key,
      wpm: wpm, acc: acc, ms: Math.round(dur), chars: chars,
      date: Date.now(), lessonId: R.lessonId, combo: R.maxCombo, limitMs: R.limitMs,
      words: R.limitMs ? wordIndexAt(R.pos) : 0,
      wordErrors: R.wordErrors, errors: R.errors,
      challenge: R.challenge || null,
      /* جولة قصيرة: الرقم بيتحسب بس مش بيتعرض — قسمة على وقت صغير مش قياس */
      short: dur < 15000
    };
    App.saveRun(run, R);
    App.audio.win();
    $("#carPlayer").style.right = "";
    moveCar($("#carPlayer"), 1);
    showResult(run);
  }

  App.saveRun = function (run, race) {
    var D = App.D, s = D.stats;
    var prevBest = s.bestWpm;
    var modePrev = 0;
    (D.history || []).forEach(function (h) { if (h.mode === run.mode && h.wpm > modePrev) modePrev = h.wpm; });
    run.prevModeBest = modePrev;
    s.finished++;
    s.totalMs += run.ms;
    s.totalChars += run.chars;
    s.keystrokes += race.keystrokes;
    s.errors += race.errors;
    s.keyErrors = s.keyErrors || {};
    Object.keys(race.keyErrors || {}).forEach(function (k) {
      s.keyErrors[k] = (s.keyErrors[k] || 0) + race.keyErrors[k];
    });
    s.badWords = s.badWords || {};
    Object.keys(race.badWords || {}).forEach(function (k) {
      s.badWords[k] = (s.badWords[k] || 0) + 1;
    });
    var bwKeys = Object.keys(s.badWords);
    if (bwKeys.length > 60) {
      bwKeys.sort(function (x, y) { return s.badWords[y] - s.badWords[x]; })
        .slice(60).forEach(function (k) { delete s.badWords[k]; });
    }
    if (run.wpm > s.bestWpm) s.bestWpm = run.wpm;
    if (run.acc > s.bestAcc) s.bestAcc = run.acc;
    D.history = (D.history || []).concat([{
      wpm: run.wpm, acc: run.acc, ms: run.ms, date: run.date,
      title: run.title, mode: run.mode
    }]).slice(-100);
    D.xp = (D.xp || 0) + run.wpm * 2 + run.acc;

    // الدروس
    if (run.mode === "lesson" && run.lessonId) {
      var l = D.lessons[run.lessonId] || { stars: 0, bestWpm: 0, bestAcc: 0 };
      var target = race.targetWpm || 0;
      var stars = 1;
      if (target && run.wpm >= target) stars = 2;
      if (target && run.wpm >= Math.round(target * 1.25) && run.acc >= 96) stars = 3;
      l.stars = Math.max(l.stars, stars);
      l.bestWpm = Math.max(l.bestWpm, run.wpm);
      l.bestAcc = Math.max(l.bestAcc, run.acc);
      l.date = run.date;
      D.lessons[run.lessonId] = l;
    }

    // التحدي اليومي
    var today = App.todayKey();
    if (run.mode === "daily") {
      if (D.daily.last !== today) {
        var diff = D.daily.last ? App.dayDiff(D.daily.last, today) : 99;
        D.daily.streak = diff === 1 ? (D.daily.streak || 0) + 1 : 1;
        D.daily.last = today;
        D.daily.count = (D.daily.count || 0) + 1;
        if (D.daily.streak > s.bestStreak) s.bestStreak = D.daily.streak;
      }
      D.daily.history[today] = { wpm: run.wpm, acc: run.acc };
      if (run.wpm > (D.daily.best || 0)) D.daily.best = run.wpm;
    }

    // الشبح
    var g = D.ghosts[run.key];
    var beatGhost = !!(race.ghost && run.wpm > race.ghost.wpm);
    if (beatGhost) { run.ghostWin = true; App.unlock("ghost_win"); }
    if (!g || run.wpm > g.wpm) {
      D.ghosts[run.key] = {
        key: run.key, title: run.title, text: run.text, wpm: run.wpm,
        acc: run.acc, ms: run.ms, date: run.date,
        timeline: race.samples.slice(-160)
      };
      if (D.ghosts[run.key].timeline.length > 120) {
        D.ghosts[run.key].timeline = D.ghosts[run.key].timeline.filter(function (_, i) { return i % 2 === 0 || i === D.ghosts[run.key].timeline.length - 1; });
      }
    }
    run.newRecord = run.wpm > prevBest;

    /* الكلمات اللي بتتكرر في الغلط: عدد الأخطاء، وسلسلة الكتابة الصح.
       الكلمة تخرج لما تتكتب صح ٣ مرات ورا بعض */
    D.weak = D.weak || {};
    var wrongSet = {};
    (R.wordErrors || []).forEach(function (o) { wrongSet[stripMarks(o.exp)] = 1; });
    var seenW = {};
    /* التدريب مش بيغيّر القايمة: لا بيزوّد ولا بيشيل.
       الكلمة بتقل أو بتخرج في السباق الحقيقي بس */
    if (run.mode !== "drill") (R.words || []).forEach(function (w) {
      var raw = stripMarks(w.text);
      var key = raw.replace(/[^\u0621-\u064Aa-zA-Z\u0660-\u0669]/g, "");
      if (key.length < 2 || seenW[key]) return;
      seenW[key] = 1;
      if (wrongSet[raw]) {
        var rec = D.weak[key] || { e: 0, s: 0 };
        rec.e = (rec.e || 0) + 1;
        rec.s = 0;
        D.weak[key] = rec;
      } else if (D.weak[key]) {
        D.weak[key].s = (D.weak[key].s || 0) + 1;
        if (D.weak[key].s >= 3) delete D.weak[key];
      }
    });

    App.save();
    if (App.markGoal) {
      App.markGoal("race");
      if (run.mode === "lesson") App.markGoal("lesson");
      if (run.mode === "time") App.markGoal("time");
    }
    App.checkAchievements(run);
  };

  /* ---------- شاشة النتيجة ---------- */
  function showResult(run) {
    App.lastRun = run;
    var D = App.D;
    $("#resMode").textContent = run.mode === "lesson" ? "درس — " + run.title : run.title;
    var againBtn = $("#btnAgain");
    if (againBtn) againBtn.textContent = run.mode === "lesson" ? "أعد الدرس" : "أعد السباق";
    $("#resDate").textContent = new Date(run.date).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
    var shortRun = !!run.short || run.mode === "lesson";
    var wpmSpan = $("#resWpm").parentNode.querySelector("span");
    var sideBoxes = document.querySelectorAll("#view-result .res-side > div");
    if (shortRun) {
      $("#resWpm").textContent = App.toAr((run.ms / 1000).toFixed(1));
      $("#resWpm").style.fontSize = "2.9rem";
      if (wpmSpan) wpmSpan.textContent = "ثانية";
      if (sideBoxes[1]) sideBoxes[1].style.display = "none";
    } else {
      $("#resWpm").textContent = App.toAr(run.wpm);
      $("#resWpm").style.fontSize = String(run.wpm).length >= 3 ? "2.9rem" : "";
      if (wpmSpan) wpmSpan.textContent = "كلمة في الدقيقة";
      if (sideBoxes[1]) sideBoxes[1].style.display = "";
    }
    $("#resAcc").textContent = App.toAr(run.acc) + "%";
    $("#resTime").textContent = App.toAr((run.ms / 1000).toFixed(1)) + "ث";
    /* الدرس بيعرض وقت + دقة + حروف: الوقت بقى الرقم الكبير، فالمربع الجانبي
       بيحوّل من الوقت لعدد الحروف. */
    var tBox = sideBoxes[1];
    if (tBox) {
      var tB = tBox.querySelector("b"), tS = tBox.querySelector("span");
      if (run.mode === "lesson") {
        tBox.style.display = "";
        if (tB) tB.textContent = App.toAr(run.chars || 0);
        if (tS) tS.textContent = "حرفًا";
      } else {
        if (tB) tB.textContent = App.toAr((run.ms / 1000).toFixed(1)) + "ث";
        if (tS) tS.textContent = "الوقت";
      }
    }
    $("#resName").textContent = (D.profile.name ? D.profile.name + " — " : "") + "سباق الكتابة";

    var stars = 0;
    if (run.mode === "lesson") {
      var rec = D.lessons[run.lessonId];
      stars = rec ? rec.stars : 1;
    } else {
      stars = run.acc >= 98 ? 3 : run.acc >= 92 ? 2 : 1;
    }
    var starsEl = $("#resStars");
    starsEl.innerHTML = [1, 2, 3].map(function (n) {
      return '<span class="s' + (stars >= n ? " on" : "") + '">★</span>';
    }).join("");

    var rb = $("#resRibbon");
    if (rb) rb.hidden = !(run.newRecord && D.stats.finished > 1);
    var flags = [];
    if (run.newRecord && D.stats.finished > 1) flags.push({ t: "رقم قياسي شخصي", gold: true });
    if (run.acc === 100) flags.push({ t: "بلا خطأ" });
    if (run.ghostWin) flags.push({ t: "غلبت شبحك", gold: true });
    if (run.mode === "daily") flags.push({ t: "تحدي اليوم مكتمل", gold: true });
    if (run.mode === "weekly") flags.push({ t: "تحدي الأسبوع", gold: true });
    if (run.challenge) flags.push({ t: "تحدي وارد", gold: true });
    if (run.mode === "time") flags.push({ t: "٦٠ ثانية · " + App.toAr(run.words || 0) + " كلمة", gold: true });
    if (run.mode === "lesson" && stars === 3) flags.push({ t: "درس متقن" });
    if (run.mode === "lesson" && R && R.targetWpm && run.wpm >= R.targetWpm && stars < 3) flags.push({ t: "تجاوزت الهدف" });
    if (run.short) flags.push({ t: "جولة قصيرة — الوقت والدقة بس" });
    $("#resFlags").innerHTML = flags.map(function (f) {
      return '<span class="flag' + (f.gold ? " gold" : "") + '">' + f.t + "</span>";
    }).join("");

    /* مقارنة بمرجع: متوسط الناس في العربي ٢٥ كلمة/دقيقة (المصادر: ٢٠–٣٠) */
    /* المقارنة الأساسية بمتوسط اللاعب نفسه: من ١٠ جولات حقيقية (مش دروس
       ومش جولات قصيرة) — لو أقل، الشريط كله بيختفي بدل ما يقارنه بمجهول.
       الرقم المرجعي ٢٥ (متوسط المتعلمين) بيفضل سطر صغير تحت الشريط. */
    var cmpEl = $("#resCmp");
    var hist = (D.history || []).filter(function (h) {
      return h && h.mode !== "lesson" && (h.ms || 0) >= 15000 && h.wpm > 0;
    });
    var recent10 = hist.slice(-10);
    var playerAvg = recent10.length ? Math.round(recent10.reduce(function (a, h) { return a + h.wpm; }, 0) / recent10.length) : 0;
    var showCmp = !shortRun && hist.length >= 10;
    if (cmpEl) cmpEl.style.display = showCmp ? "" : "none";
    if (cmpEl && showCmp) {
      /* مقياس ثابت ٠–١٠٠: العلامة على متوسطك، وإنت اللي بتتحرك */
      var AVG = playerAvg, MAX = 100;
      var pctYou = Math.max(3, Math.min(100, run.wpm / MAX * 100));
      $("#cmpYou").textContent = App.toAr(run.wpm);
      var avgEl = $("#cmpAvg");
      if (avgEl) avgEl.textContent = App.toAr(playerAvg);
      $("#cmpFill").style.width = pctYou.toFixed(1) + "%";
      $("#cmpTick").style.insetInlineStart = (AVG / MAX * 100).toFixed(1) + "%";
      var cmpBarEl = $("#cmpBar");
      if (cmpBarEl) cmpBarEl.className = "cmp-bar" + (run.wpm > MAX ? " over" : "");
      var line;
      if (run.wpm > MAX) {
        line = "عدّيت آخر الشريط — أسرع من المتوسط بكثير";
      } else if (run.wpm >= 75) {
        line = "أسرع من متوسطك بكثير";
      } else if (run.wpm >= AVG) {
        line = "فوق متوسطك";
      } else {
        line = "فاضل " + App.toAr(AVG - run.wpm) + " كلمة/دقيقة وتوصل لمتوسطك";
      }
      $("#cmpLine").textContent = line;
    }
    /* تحدي وارد: رقم صاحبك هو المرجع — بيتعرض دايمًا حتى لو متوسطك لسه مش ظاهر */
    if (run.challenge && run.challenge.wpm > 0 && !shortRun) {
      var cw = Math.round(run.challenge.wpm);
      var who = run.challenge.name ? String(run.challenge.name).slice(0, 24) : "اللي بعتلك التحدي";
      var dw = Math.round(run.wpm) - cw;
      var cLine = dw >= 0
        ? "عدّيت تحدي " + who + " بـ " + App.toAr(dw) + " كلمة/دقيقة"
        : "فاضل " + App.toAr(-dw) + " كلمة/دقيقة وتعدّي تحدي " + who + " (" + App.toAr(cw) + ")";
      var cEl = $("#cmpChallenge");
      if (!cEl) {
        cEl = document.createElement("div");
        cEl.id = "cmpChallenge";
        cEl.className = "cmp-line";
        var holder = $("#resCompare");
        if (holder && holder.parentNode) holder.parentNode.insertBefore(cEl, holder);
      }
      cEl.hidden = false;
      cEl.textContent = cLine;
    }

    // تحدي الأسبوع: أفضل نتيجة لك في الأسبوع ده
    if (run.mode === "weekly" && run.key) {
      var wEl = $("#resWeek");
      if (!wEl) {
        wEl = document.createElement("div");
        wEl.id = "resWeek";
        wEl.className = "res-compare";
        var h2 = $("#resCompare");
        if (h2 && h2.parentNode) h2.parentNode.insertBefore(wEl, h2.nextSibling);
      }
      var wkBest = 0;
      (D.history || []).forEach(function (h) {
        if (h && h.key === run.key && h.wpm > wkBest) wkBest = h.wpm;
      });
      wEl.hidden = false;
      wEl.textContent = wkBest > run.wpm
        ? "أفضل جولة في الأسبوع ده: " + App.toAr(Math.round(wkBest)) + " كلمة/دقيقة"
        : "أفضل جولة لك في الأسبوع ده — " + App.toAr(Math.round(run.wpm)) + " كلمة/دقيقة";
    }

    var cmp = $("#resCompare");
    if (cmp) cmp.style.display = shortRun ? "none" : "";
    if (cmp && !shortRun) {
      var pb = run.prevModeBest || 0;
      cmp.className = "res-compare";
      if (!pb) {
        cmp.textContent = "أول نتيجة لك في هذا الوضع";
      } else if (run.wpm > pb) {
        cmp.textContent = "أفضل من ذي قبل بـ " + App.toAr(run.wpm - pb) + " كلمة/دقيقة";
        cmp.classList.add("up");
      } else if (run.wpm === pb) {
        cmp.textContent = "مثل أفضل نتيجة لك في هذا الوضع";
      } else {
        cmp.textContent = "أقل من أفضل نتيجة بـ " + App.toAr(pb - run.wpm) + " كلمة/دقيقة";
        cmp.classList.add("down");
      }
    }

    var erEl = $("#resErrors");
    if (erEl) erEl.hidden = true;

    /* بلوك واحد: الكلمات اللي بتغلط فيها، بعدد أخطائها الكلي،
       وجنب الكلمة اللي كتبته لو غلطت فيها في الجولة دي */
    var wkEl = $("#resWeak");
    if (wkEl) {
      var typedMap = {};
      ((R && R.wordErrors) || []).forEach(function (o) {
        var k = stripMarks(o.exp).replace(/[^\u0621-\u064Aa-zA-Z\u0660-\u0669]/g, "");
        if (k && !typedMap[k]) typedMap[k] = o.typed || "";
      });
      var wkList = Object.keys(D.weak || {}).map(function (k) {
        return { w: k, e: (D.weak[k] || {}).e || 0, typed: typedMap[k] || "" };
      }).filter(function (o) { return o.e > 0; })
        .sort(function (a, b) { return b.e - a.e; }).slice(0, 5);
      wkEl.hidden = false;
      var drillNote = (run.mode === "drill")
        ? '<div class="re-clean re-drillnote">خلصت التدريب ✓ — الكلمة مش بتتشال بالتدريب. اكتبها صح ٣ مرات في سباق عادي وهيختفي.</div>'
        : "";
      if (wkList.length) {
        wkEl.innerHTML = drillNote + '<div class="re-head">الكلمات اللي بتغلط فيها</div>' +
          '<div class="re-rows">' + wkList.map(function (o) {
            return '<div class="re-row"><span class="re-word"><span class="re-exp">' + o.w + "</span>" +
              (o.typed ? '<span class="re-sub">كتبت: ' + o.typed + "</span>" : "") + "</span>" +
              '<span class="re-times">×' + App.toAr(o.e) + "</span></div>";
          }).join("") + "</div>" +
          '<button class="btn btn-primary btn-sm re-drill" id="btnRepeatDrill" type="button">تدرّب على اللي بتغلط فيه</button>';
      } else {
        wkEl.innerHTML = drillNote + '<div class="re-clean">' +
          ((R && R.errors) ? "مفيش كلمات متكررة — تمام" : "جولة نضيفة — مفيش ولا غلطة") + "</div>";
      }
    }

    var gEl = $("#resGhost");
    if (run.mode === "ghost" || (R && R.ghost)) {
      var gh = R && R.ghost;
      if (gh) {
        var delta = run.wpm - Math.round(gh.wpm);
        gEl.hidden = false;
        gEl.textContent = delta >= 0
          ? "تجاوزت شبحك بـ " + App.toAr(delta) + " كلمة/دقيقة. شبح جديد سيحل مكانه."
          : "شبحك كان أسرع بـ " + App.toAr(Math.abs(delta)) + " كلمة/دقيقة. حاول مرة أخرى.";
      } else gEl.hidden = true;
    } else gEl.hidden = true;

    $("#sharePreview").hidden = true;
    App.nav("result");
    if (run.newRecord && D.stats.finished > 1) App.audio.badge();
  }

  /* ---------- أزرار النتيجة ---------- */
  App.bindResult = function () {
    var erBox = $("#resErrors");
    if (erBox) erBox.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("#btnErrDrill") : null;
      if (b) App.startWeakDrill();
      var mBtn = e.target.closest ? e.target.closest("#btnMistakeDrill") : null;
      if (mBtn) App.startMistakeDrill(((R && R.wordErrors) || []).map(function (o) { return o.exp; }));
      var bwBtn = e.target.closest ? e.target.closest("#btnRunWordDrill") : null;
      if (bwBtn) App.startRunWordDrill(Object.keys((R && R.badWords) || {}));
    });
    var wkBox = $("#resWeak");
    if (wkBox) wkBox.addEventListener("click", function (e) {
      var wb = e.target.closest ? e.target.closest("#btnRepeatDrill") : null;
      if (wb) App.startRepeatDrill();
    });
    $("#btnAgain").addEventListener("click", function () {
      if (!App.lastRun) return App.nav("home");
      var r = App.lastRun;
      if (r.mode === "lesson") App.startLesson(r.lessonId);
      else if (r.mode === "daily") App.startDaily();
      else if (r.mode === "ghost") App.startGhostRace(r.key);
      else if (r.mode === "time") App.startTimeAttack();
      else if (r.mode === "drill") App.startRace({ mode: "drill", title: r.title, text: r.text, key: r.key });
      else if (r.mode === "custom") App.startCustom(r.text);
      else App.startRace({ mode: "quick", title: r.title, text: r.text, key: r.key });
    });

    $("#btnNext").addEventListener("click", function () {
      var r = App.lastRun;
      if (r && r.mode === "lesson") {
        var all = App.allLessons();
        var i = all.findIndex(function (x) { return x.lesson.id === r.lessonId; });
        if (i >= 0 && i + 1 < all.length) return App.startLesson(all[i + 1].lesson.id);
        return App.nav("lessons");
      }
      if (r && r.mode === "daily") return App.nav("home");
      App.startQuick("medium");
    });

    $("#btnShare").addEventListener("click", function () {
      var run = App.lastRun;
      if (!run) return;
      App.readyFonts().then(function () {
        var url = App.drawShareCard(run);
        if (!url) { App.toast("تعذّر إنشاء البطاقة", "⚠️"); return; }
        App.shareUrl = url;
        var a = $("#shareDownload"), img = $("#shareImg");
        img.src = url;
        a.href = url;
        a.download = "sabaaq-" + run.wpm + "wpm.png";
        $("#sharePreview").hidden = false;
        var nameRow = $("#shareNameRow");
        if (nameRow) nameRow.hidden = !!(App.D.profile.name || "").trim();
        $("#sharePreview").scrollIntoView({ behavior: "smooth", block: "center" });
        return App.shareCardBlob().then(function (blob) {
          if (App.shareBlobUrl) { try { URL.revokeObjectURL(App.shareBlobUrl); } catch (e) {} }
          App.shareBlobUrl = URL.createObjectURL(blob);
          a.href = App.shareBlobUrl;
        });
      }).catch(function () { App.toast("تعذّر تجهيز الصورة للتنزيل", "⚠️"); });
    });

    var nameSave = $("#shareNameSave");
    if (nameSave) nameSave.addEventListener("click", function () {
      var inp = $("#shareNameIn");
      var v = (inp && inp.value ? inp.value : "").trim().slice(0, 24);
      if (v) { App.D.profile.name = v; App.save(); }
      var row = $("#shareNameRow");
      if (row) row.hidden = true;
      $("#btnShare").click();
    });

    $("#shareNative").addEventListener("click", function () {
      if (!App.shareUrl) return;
      if (navigator.canShare && window.File) {
        fetch(App.shareBlobUrl || App.shareUrl).then(function (r) { return r.blob(); }).then(function (blob) {
          var file = new File([blob], "sabaaq-result.png", { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: "سباق الكتابة", text: App.shareText() });
          } else {
            navigator.share({ title: "سباق الكتابة", text: App.shareText() });
          }
        }).catch(function () { App.toast("المشاركة غير متاحة هنا", "⚠️"); });
      } else {
        App.toast("المشاركة غير متاحة في هذا المتصفح — نزّل الصورة", "ℹ️");
      }
    });

    $("#shareCopy").addEventListener("click", function () {
      var t = App.shareText();
      navigator.clipboard && navigator.clipboard.writeText(t).then(function () {
        App.toast("تم نسخ النص", "📋");
      }).catch(function () { App.toast("تعذّر النسخ", "⚠️"); });
    });

    function quitRace() {
      R = null; cancelAnimationFrame(raf); clearCd();
      document.body.classList.remove("race-paused");
      App.nav("home");
    }
    $("#btnQuit").addEventListener("click", function () {
      var started = !!(R && R.startAt && !R.done && R.pos > 0);
      if (!started) { quitRace(); return; }
      if (!R.pausedAt) R.pausedAt = performance.now();
      document.body.classList.add("race-paused");
      App.modal("تخرج من السباق؟", "سباقك لسه شغال، ولو خرجت هتخسر النتيجة الحالية. السباق متوقف مؤقتًا لحد ما تقرر.", [
        { label: "أكمل السباق", primary: true, onClick: function () {
            if (R && R.pausedAt) { R.startAt += performance.now() - R.pausedAt; R.pausedAt = 0; }
            document.body.classList.remove("race-paused");
            focusInput();
          } },
        { label: "اخرج", onClick: quitRace }
      ]);
    });
  };

  App.shareText = function () {
    var run = App.lastRun;
    if (!run) return "";
    var link = App.challengeUrl(run);
    return "🚗 سباق الكتابة — تحدي\n" +
      (App.D.profile.name ? App.D.profile.name + ": " : "") + run.wpm + " كلمة/دقيقة · دقة " + run.acc + "%\n" +
      "اكتب نفس النص وسابقني: " + link;
  };

  /* ---------- تحدي بالرابط (وارد وصادر) ---------- */
  App.weekKey = function (d) {
    var t = d ? new Date(d) : new Date();
    var day = (t.getDay() + 6) % 7; // الاثنين = 0
    var mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - day);
    return mon.getFullYear() + "-" + (mon.getMonth() + 1) + "-" + mon.getDate();
  };

  App.encodeChallenge = function (o) {
    try {
      var s = JSON.stringify(o);
      var b = btoa(unescape(encodeURIComponent(s)));
      return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    } catch (e) { return ""; }
  };
  App.decodeChallenge = function (b) {
    try {
      var s = String(b || "").replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      return JSON.parse(decodeURIComponent(escape(atob(s))));
    } catch (e) { return null; }
  };
  App.challengeUrl = function (run) {
    var base = location.origin + location.pathname.replace(/[^\/]*$/, "");
    if (!/^https?:/.test(location.protocol)) base = "https://mohamedelsayed16399-bit.github.io/typing-race-ar/";
    return base + "index.html?c=" + App.encodeChallenge({
      t: run.text, ti: run.title, m: run.mode, w: Math.round(run.wpm), n: (App.D.profile.name || "")
    });
  };

  App.startChallenge = function (data) {
    if (!data || !data.t) return false;
    var txt = String(data.t).slice(0, 900);
    if (txt.replace(/\s+/g, " ").trim().length < 20) return false;
    App.startRace({
      mode: "challenge",
      title: "تحدي وارد",
      text: txt,
      key: "challenge:" + App.hash(txt),
      challenge: { wpm: Number(data.w) || 0, name: String(data.n || "").slice(0, 24) }
    });
    return true;
  };

  App.startWeekly = function () {
    var wk = App.weekKey();
    var pool = window.CONTENT.daily;
    var di = Math.floor(App.rng(parseInt(App.hash("daily-" + App.todayKey()), 36))() * pool.length);
    var wi = Math.floor(App.rng(parseInt(App.hash("weekly-" + wk), 36))() * pool.length);
    if (wi === di && pool.length > 1) wi = (wi + 1) % pool.length; // مش نفس نص اليوم
    App.startRace({
      mode: "weekly",
      title: "تحدي الأسبوع — " + new Date(wk.replace(/-/g, "/")).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }),
      text: pool[wi],
      key: "weekly:" + wk
    });
  };

  /* ---------- التهيئة ---------- */
  App.bindRace = function () {
    var ta = $("#type-input");
    ta.addEventListener("input", onInput);
    ta.addEventListener("paste", function (e) {
      e.preventDefault();
      App.toast("اللصق ممنوع في السباق — اكتب بيدك", "🚫");
    });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Tab") return;
      if (e.key === "Enter") { e.preventDefault(); return; }
      if (!R || R.done) return;
      if (e.key === "Backspace" && !R.raw.length) e.preventDefault();
    });
    $("#typeWrap").addEventListener("click", function () { focusInput(); });
    var kbBtn = $("#btnKb");
    if (kbBtn) kbBtn.addEventListener("click", function () {
      var on = !document.body.classList.contains("kb-on");
      document.body.classList.toggle("kb-on", on);
      App.D.settings.keyboard = on;
      App.D.settings.kbUserSet = true;
      App.save();
      kbBtn.setAttribute("aria-pressed", on ? "true" : "false");
      var lb = $("#btnKbLabel");
      if (lb) lb.textContent = on ? "إخفاء لوحة الحروف" : "لوحة الحروف";
      App.applySettings();
      if (on) { $("#kb").style.display = "grid"; } else { $("#kb").style.display = "none"; }
      if (R && !R.done) paint();
    });
    window.addEventListener("resize", function () { if (R && !R.done) paint(); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && R && !R.done && R.startAt) {
        // لا نوقف السباق، لكن نتركه يعمل عند العودة
      }
    });
    window.addEventListener("keydown", function (e) {
      if (App.currentView() === "race" && (e.key === "Escape")) {
        R = null; cancelAnimationFrame(raf); clearCd(); App.nav("home");
      }
    });
  };

  App.startWeakDrill = function () {
    var D = App.D;
    var ke = (D.stats.keyErrors || {});
    var letters = Object.keys(ke).sort(function (a, b) { return ke[b] - ke[a]; }).slice(0, 5);
    if (!letters.length) return App.startQuick("medium");
    var pool = [], seen = {};
    (window.CONTENT.units || []).forEach(function (u) {
      u.lessons.forEach(function (l) {
        (l.text || "").split(/\s+/).forEach(function (w) {
          if (w.length > 2 && !seen[w] && letters.some(function (ch) { return w.indexOf(ch) >= 0; })) {
            seen[w] = 1; pool.push(w);
          }
        });
      });
    });
    if (pool.length < 8) {
      pool = pool.concat(letters.map(function (ch) { return ch + " " + ch + ch; }));
    }
    var rnd = App.rng((Date.now() / 1000) | 0);
    var picked = [], used = {};
    var guard = 0;
    while (picked.length < Math.min(14, pool.length) && guard++ < 400) {
      var i = Math.floor(rnd() * pool.length);
      if (used[i]) continue;
      used[i] = 1; picked.push(pool[i]);
    }
    var text = picked.join(" ");
    App.startRace({
      mode: "drill",
      title: "تدريب على حروفي: " + letters.join(" "),
      text: text,
      key: "drill:" + App.hash(text)
    });
  };

  /* سباق قصير على نفس الكلمات اللي غلط فيها، بنفس ترتيب ظهورها */
  App.startMistakeDrill = function (words) {
    words = (words || []).filter(function (w) { return w && w.trim().length > 1; }).slice(0, 5);
    if (!words.length) return;
    App.startRace({
      mode: "drill",
      title: "تدريب على اللي غلطت فيه",
      text: words.concat(words).join(" "),
      key: "mistakes:" + words.join("|")
    });
  };

  /* سباق قصير على أعلى ٥ كلمات بعدد أخطائها في كل الجلسات */
  App.startRepeatDrill = function () {
    var D = App.D;
    var list = Object.keys(D.weak || {}).map(function (k) {
      return { w: k, e: (D.weak[k] || {}).e || 0 };
    }).filter(function (o) { return o.e > 0; })
      .sort(function (a, b) { return b.e - a.e; })
      .slice(0, 5).map(function (o) { return o.w; });
    if (!list.length) return;
    App.startRace({
      mode: "drill",
      title: "تدريب على اللي بتغلط فيه دايمًا",
      text: list.concat(list).join(" "),
      key: "repeat:" + list.join("|")
    });
  };

  App.startRunWordDrill = function (words) {
    words = (words || []).filter(function (w) { return w && w.length > 2; }).slice(0, 12);
    if (words.length < 2) { App.startWeakDrill(); return; }
    var rnd = App.rng((Date.now() / 1000) | 0);
    var picked = [];
    while (picked.length < 12) picked.push(words[Math.floor(rnd() * words.length)]);
    var text = picked.join(" ");
    App.startRace({
      mode: "worddrill",
      title: "تدريب على كلمات هذا السباق",
      text: text,
      key: "worddrill:" + App.hash(text)
    });
  };

  App.startWordDrill = function () {
    var D = App.D;
    var bw = (D.stats && D.stats.badWords) || {};
    var words = Object.keys(bw).sort(function (a, b) { return bw[b] - bw[a]; }).slice(0, 16);
    if (words.length < 3) { App.toast("لسه محتاج شوية سباقات — الكلمات الصعبة بتتجمّع لوحدها", "⚠"); return; }
    var rnd = App.rng((Date.now() / 1000) | 0);
    var picked = [];
    while (picked.length < 14) {
      picked.push(words[Math.floor(rnd() * words.length)]);
    }
    var text = picked.join(" ");
    App.startRace({
      mode: "worddrill",
      title: "تدريب على كلماتي الصعبة",
      text: text,
      key: "worddrill:" + App.hash(text)
    });
  };

  /* ---------- أدوات الاختبار الآلي ---------- */
  App.__type = function (str) {
    var ta = $("#type-input");
    if (R) R.armed = true;
    ta.value = str;
    onInput();
  };
  App.__finishNow = function () {
    if (!R) return null;
    if (!R.startAt) { R.startAt = performance.now() - 30000; startLoop(); }
    R.raw = R.target; R.pos = R.target.length; R.keystrokes = R.target.length; R.errors = 0;
    R.correct = R.target.length;
    finish();
    return App.lastRun;
  };
})();
