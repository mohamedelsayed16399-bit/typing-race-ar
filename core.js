/* ===== سباق الكتابة — النواة: التخزين، الحالة، الأدوات، الصوت، البطاقة ===== */
(function () {
  "use strict";

  var KEY = "sabaaq_kitaba_v1";
  var App = (window.App = window.App || {});

  /* ---------- أدوات عامة ---------- */
  App.$ = function (sel, root) { return (root || document).querySelector(sel); };
  App.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  App.AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  App.toAr = function (n) {
    return String(n);
  };
  App.fmtTime = function (ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return App.toAr(m) + ":" + (r < 10 ? "0" : "") + App.toAr(r);
  };
  App.todayKey = function (d) {
    var x = d ? new Date(d) : new Date();
    return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  };
  App.dayDiff = function (a, b) {
    var A = new Date(a + "T00:00:00"), B = new Date(b + "T00:00:00");
    return Math.round((B - A) / 86400000);
  };
  App.hash = function (str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };
  App.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };
  App.pick = function (arr, rnd) {
    return arr[Math.floor((rnd ? rnd() : Math.random()) * arr.length)];
  };
  App.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------- الحالة الافتراضية ---------- */
  function isSmallScreen() {
    try {
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
      return window.innerWidth <= 600;
    } catch (e) { return false; }
  }
  App.isSmallScreen = isSmallScreen;
  function defaults() {
    return {
      v: 2,
      profile: { name: "", created: Date.now() },
      settings: { sound: true, keyboard: !isSmallScreen(), ghost: true, font: 1, light: false, kbUserSet: false,
        remind: { on: false, at: "20:00", last: "" } },
      stats: {
        races: 0, finished: 0, totalMs: 0, totalChars: 0,
        keystrokes: 0, errors: 0,
        bestWpm: 0, bestAcc: 0, bestStreak: 0
      },
      lessons: {},
      ghosts: {},
      daily: { last: "", streak: 0, best: 0, history: {}, count: 0 },
      achievements: {},
      history: [],
      seen: {},
      myTexts: [],
      lastCustom: "",
      xp: 0,
      goals: { date: "", items: { race: false, lesson: false, time: false }, done: false }
    };
  }

  var D = defaults();

  App.load = function () {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        D = Object.assign(defaults(), parsed);
        D.settings = Object.assign(defaults().settings, parsed.settings || {});
        D.stats = Object.assign(defaults().stats, parsed.stats || {});
        D.daily = Object.assign(defaults().daily, parsed.daily || {});
        D.profile = Object.assign(defaults().profile, parsed.profile || {});
        D.goals = Object.assign(defaults().goals, parsed.goals || {});
        D.goals.items = Object.assign(defaults().goals.items, (parsed.goals && parsed.goals.items) || {});
        // على الهواتف: لوحة الحروف المساعدة مغلقة افتراضيًا إلا لو المستخدم اختار بنفسه
        if (!D.settings.kbUserSet) D.settings.keyboard = !isSmallScreen();
      }
    } catch (e) { console.warn("تعذّر تحميل البيانات", e); }
    App.D = D;
    return D;
  };

  App.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(D)); }
    catch (e) { console.warn("تعذّر الحفظ", e); }
  };

  /* ---------- مهام اليوم ---------- */
  App.GOALS = [
    { k: "race", t: "أكمل أي سباق" },
    { k: "lesson", t: "أكمل درسًا من المنهج" },
    { k: "time", t: "العب سباق 60 ثانية" }
  ];
  App.ensureGoals = function () {
    var D = App.D, t = App.todayKey();
    if (!D.goals || D.goals.date !== t) {
      D.goals = { date: t, items: { race: false, lesson: false, time: false }, done: false };
      App.save();
    }
    return D.goals;
  };
  App.markGoal = function (key) {
    var g = App.ensureGoals();
    var changed = false;
    if (!g.items[key]) { g.items[key] = true; changed = true; }
    var n = 0;
    App.GOALS.forEach(function (x) { if (g.items[x.k]) n++; });
    if (n >= App.GOALS.length && !g.done) {
      g.done = true;
      App.toast("أكملت مهام اليوم الثلاث");
      App.audio.badge();
    }
    if (changed || g.done) App.save();
    return n;
  };

  App.reset = function () {
    D = defaults();
    App.D = D;
    App.save();
  };

  App.exportData = function () { return JSON.stringify(D, null, 2); };

  App.importData = function (text) {
    var parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !parsed.stats) throw new Error("ملف غير صالح");
    D = Object.assign(defaults(), parsed);
    D.settings = Object.assign(defaults().settings, parsed.settings || {});
    D.stats = Object.assign(defaults().stats, parsed.stats || {});
    D.daily = Object.assign(defaults().daily, parsed.daily || {});
    App.D = D;
    App.save();
  };

  /* ---------- تطبيع العربية للمقارنة ---------- */
  var NORM = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي" };
  App.normChar = function (c) { return NORM[c] || c; };
  App.norm = function (s) {
    return String(s)
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, "")
      .split("")
      .map(function (c) { return NORM[c] || c; })
      .join("");
  };

  /* ---------- الصوت (WebAudio، بلا ملفات) ---------- */
  var actx = null;
  App.audio = {
    ctx: function () {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      }
      if (actx && actx.state === "suspended") actx.resume();
      return actx;
    },
    tone: function (freq, dur, type, gain, delay) {
      if (!D.settings.sound) return;
      var ctx = App.audio.ctx();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    click: function () { App.audio.tone(1150, 0.045, "triangle", 0.035); },
    err: function () { App.audio.tone(150, 0.14, "sawtooth", 0.05); },
    count: function () { App.audio.tone(640, 0.12, "sine", 0.06); },
    go: function () { App.audio.tone(940, 0.22, "sine", 0.07); },
    win: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { App.audio.tone(f, 0.3, "triangle", 0.06, i * 0.11); });
    },
    lose: function () { [420, 330].forEach(function (f, i) { App.audio.tone(f, 0.22, "sine", 0.05, i * 0.14); }); },
    combo: function (n) { App.audio.tone(620 + Math.min(n, 40) * 16, 0.07, "triangle", 0.05); },
    badge: function () {
      [784, 988, 1318].forEach(function (f, i) { App.audio.tone(f, 0.25, "sine", 0.055, i * 0.09); });
    }
  };

  /* ---------- تنبيهات ---------- */
  App.toast = function (text, icon) {
    var wrap = App.$("#toastWrap");
    if (!wrap) return;
    var el = document.createElement("div");
    el.className = "toast";
    var icSpan = document.createElement("span");
    icSpan.className = "t-ico";
    if (icon && /^\s*</.test(String(icon))) icSpan.innerHTML = String(icon);
    else if (window.TICO && window.TICO[icon]) icSpan.innerHTML = window.ico(window.TICO[icon]);
    else icSpan.textContent = icon || "";
    var txSpan = document.createElement("span");
    txSpan.textContent = text;
    el.appendChild(icSpan);
    el.appendChild(txSpan);
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
    setTimeout(function () {
      el.style.transition = "opacity .35s, transform .35s";
      el.style.opacity = "0";
      el.style.transform = "translateY(-10px)";
      setTimeout(function () { el.remove(); }, 400);
    }, 2600);
  };

  App.modal = function (title, text, actions) {
    var m = App.$("#modal");
    App.$("#modalTitle").textContent = title;
    App.$("#modalText").textContent = text;
    var box = App.$("#modalActions");
    box.innerHTML = "";
    (actions || [{ label: "تم", primary: true }]).forEach(function (a) {
      var b = document.createElement("button");
      b.className = "btn btn-sm " + (a.primary ? "btn-primary" : "btn-ghost");
      b.textContent = a.label;
      b.onclick = function () { m.hidden = true; if (a.onClick) a.onClick(); };
      box.appendChild(b);
    });
    m.hidden = false;
  };

  /* ---------- الأوسمة والنقاط ---------- */
  App.unlock = function (id) {
    if (D.achievements[id]) return false;
    var meta = (window.ACHIEVEMENTS || []).find(function (a) { return a.id === id; });
    if (!meta) return false;
    D.achievements[id] = Date.now();
    App.save();
    App.toast("وسام جديد: " + meta.title, meta.icon);
    App.audio.badge();
    return true;
  };

  App.addXp = function (n) {
    D.xp = (D.xp || 0) + Math.max(0, Math.round(n));
    App.save();
  };
  App.level = function () {
    return Math.floor(Math.sqrt((D.xp || 0) / 60)) + 1;
  };
  App.levelProgress = function () {
    var lvl = App.level();
    var cur = 60 * Math.pow(lvl - 1, 2);
    var next = 60 * Math.pow(lvl, 2);
    return { pct: App.clamp(((D.xp - cur) / (next - cur)) * 100, 0, 100), next: next - D.xp };
  };

  App.checkAchievements = function (run) {
    var s = D.stats;
    if (s.finished >= 1) App.unlock("first_race");
    if (s.bestWpm >= 20) App.unlock("wpm20");
    if (s.bestWpm >= 30) App.unlock("wpm30");
    if (s.bestWpm >= 40) App.unlock("wpm40");
    if (s.bestWpm >= 50) App.unlock("wpm50");
    if (s.bestWpm >= 70) App.unlock("wpm70");
    if (run && run.mode === "time" && run.wpm >= 30) App.unlock("time30");
    if (run && run.mode === "time" && run.wpm >= 45) App.unlock("time45");
    if (D.goals && D.goals.done) App.unlock("goals_all");
    if (run && run.acc >= 100) App.unlock("acc100");
    if (run && run.acc >= 98) App.unlock("acc98");
    if (D.daily.streak >= 3) App.unlock("streak3");
    if (D.daily.streak >= 7) App.unlock("streak7");
    if (s.finished >= 10) App.unlock("races10");
    if (s.finished >= 50) App.unlock("races50");
    if (s.finished >= 100) App.unlock("races100");
    if (D.daily.count >= 5) App.unlock("daily5");
    var all = (window.CONTENT.units || []).every(function (u) {
      return u.lessons.every(function (l) { return D.lessons[l.id] && D.lessons[l.id].stars > 0; });
    });
    if (all) App.unlock("lessons_all");
  };

  /* ---------- السلسلة اليومية ---------- */
  App.refreshStreak = function () {
    var t = App.todayKey();
    if (!D.daily.last) { D.daily.streak = 0; return; }
    var diff = App.dayDiff(D.daily.last, t);
    if (diff > 1) { D.daily.streak = 0; App.save(); }
  };

  /* ---------- بطاقة المشاركة ---------- */
  App.drawShareCard = function (run) {
    var cv = App.$("#shareCanvas");
    if (!cv) return null;
    var W = cv.width, H = cv.height, c = cv.getContext("2d");
    var name = (D.profile.name || "لاعب").trim();
    var ar = function (v) { return App.toAr ? App.toAr(v) : String(v); };

    // خلفية
    var g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#0a1020");
    g.addColorStop(0.55, "#0b1a2e");
    g.addColorStop(1, "#071019");
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    var rg = c.createRadialGradient(W * 0.86, 40, 30, W * 0.86, 40, 620);
    rg.addColorStop(0, "rgba(34,211,238,.40)");
    rg.addColorStop(1, "rgba(34,211,238,0)");
    c.fillStyle = rg; c.fillRect(0, 0, W, H);

    var ag = c.createRadialGradient(70, H - 30, 20, 70, H - 30, 520);
    ag.addColorStop(0, "rgba(245,158,11,.30)");
    ag.addColorStop(1, "rgba(245,158,11,0)");
    c.fillStyle = ag; c.fillRect(0, 0, W, H);

    // إطار
    c.strokeStyle = "rgba(34,211,238,.35)";
    c.lineWidth = 3;
    roundRect(c, 30, 30, W - 60, H - 60, 44); c.stroke();

    c.direction = "rtl";
    c.textAlign = "center";

    // الشعار
    c.fillStyle = "#22d3ee";
    c.font = "900 60px Cairo, Tahoma, sans-serif";
    c.fillText("سباق الكتابة", W / 2, 120);
    c.fillStyle = "rgba(233,238,252,.60)";
    c.font = "700 30px Cairo, Tahoma, sans-serif";
    c.fillText("تحدّي سرعة الطباعة العربية", W / 2, 168);

    // خط الفصل
    c.strokeStyle = "rgba(255,255,255,.14)";
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(150, 202); c.lineTo(W - 150, 202); c.stroke();

    // شارة الرقم القياسي (مش على أول نتيجة في الوضع)
    if (run.newRecord && run.prevModeBest > 0) {
      c.fillStyle = "rgba(245,158,11,.18)";
      roundRect(c, W / 2 - 152, 212, 304, 52, 26); c.fill();
      c.strokeStyle = "rgba(245,158,11,.55)"; c.lineWidth = 2;
      roundRect(c, W / 2 - 152, 212, 304, 52, 26); c.stroke();
      c.fillStyle = "#ffcf7a";
      c.font = "800 30px Cairo, Tahoma, sans-serif";
      c.fillText("رقم قياسي جديد", W / 2, 248);
    }

    // السطر الكبير: الاسم + الرقم في نفس السطر
    // لو مفيش شارة رقم قياسي، الكتلة الوسطى بتتقرب لفوق عشان ميسيبش فراغ
    var hasBadge = run.newRecord && run.prevModeBest > 0;
    var SH = hasBadge ? -53 : -84;
    var SS = SH + 40;
    c.textAlign = "center";
    var shortRun = !!run.short;
    var line = shortRun ? (name + " خلّص في " + App.fmtTime(run.ms)) : (name + " وصل " + run.wpm);
    var fs = 132;
    c.font = "900 " + fs + "px Cairo, Tahoma, sans-serif";
    while (c.measureText(line).width > W - 170 && fs > 56) {
      fs -= 6;
      c.font = "900 " + fs + "px Cairo, Tahoma, sans-serif";
    }
    c.fillStyle = "#7de7f7";
    c.fillText(line, W / 2, 470 + SH);
    c.fillStyle = "rgba(233,238,252,.6)";
    c.font = "800 34px Cairo, Tahoma, sans-serif";
    if (!shortRun) c.fillText("كلمة في الدقيقة", W / 2, 540 + SH);

    // سطر الطلب
    c.fillStyle = "#ffcf7a";
    c.font = "900 46px Cairo, Tahoma, sans-serif";
    c.fillText("تقدر تجيب أكتر؟", W / 2, 604 + SH);

    // اللينك في شريحة مقروءة
    c.fillStyle = "rgba(34,211,238,.14)";
    roundRect(c, W / 2 - 420, 640 + SH, 840, 62, 31); c.fill();
    c.strokeStyle = "rgba(34,211,238,.45)"; c.lineWidth = 2;
    roundRect(c, W / 2 - 420, 640 + SH, 840, 62, 31); c.stroke();
    c.fillStyle = "#b6f0fa";
    c.font = "800 30px Cairo, Tahoma, sans-serif";
    c.fillText("mohamedelsayed16399-bit.github.io/typing-race-ar", W / 2, 682 + SH);

    // الإحصاءات (صغيرة تحت)
    /* الجولة القصيرة: الوقت أصلاً في العنوان، فمش بنكرره في صندوق */
    var stats = [
      { v: run.acc + "٪", l: "الدقة" },
      { v: App.fmtTime(run.ms), l: "الوقت" },
      { v: ar(run.chars), l: "حرفًا" }
    ];
    if (shortRun) stats.splice(1, 1);
    var cnt = stats.length;
    var boxW = cnt === 3 ? 290 : 360, gap = 28;
    var startX = (W - (boxW * cnt + gap * (cnt - 1))) / 2;
    stats.forEach(function (s, i) {
      var x = startX + i * (boxW + gap);
      c.fillStyle = "rgba(255,255,255,.06)";
      roundRect(c, x, 752 + SS, boxW, 118, 24); c.fill();
      c.strokeStyle = "rgba(255,255,255,.1)"; c.lineWidth = 2;
      roundRect(c, x, 752 + SS, boxW, 118, 24); c.stroke();
      c.fillStyle = "#e9eefc";
      c.font = "900 44px Cairo, Tahoma, sans-serif";
      c.fillText(s.v, x + boxW / 2, 806 + SS);
      c.fillStyle = "rgba(233,238,252,.55)";
      c.font = "700 24px Cairo, Tahoma, sans-serif";
      c.fillText(s.l, x + boxW / 2, 846 + SS);
    });

    // النوع والسلسلة
    c.fillStyle = "rgba(233,238,252,.72)";
    c.font = "700 30px Cairo, Tahoma, sans-serif";
    c.fillText(run.title || "سباق سريع", W / 2, 924);
    if (D.daily.streak > 0) {
      c.fillStyle = "#ffcf7a";
      c.font = "800 28px Cairo, Tahoma, sans-serif";
      c.fillText("سلسلة " + ar(D.daily.streak) + " يوم", W / 2, 966);
    }

    return cv.toDataURL("image/png");
  };

  // يتأكد إن خط Cairo محمّل قبل الرسم، وإلا الكانفس بيقع على خط تاني
  App.readyFonts = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load("900 300px Cairo", "123"),
      document.fonts.load("800 42px Cairo", "سباق"),
      document.fonts.load("700 30px Cairo", "سباق")
    ]).then(function () {}, function () {});
  };

  // البطاقة كـ blob: أضمن للتنزيل على الموبايل من data URL طويل
  App.shareCardBlob = function () {
    var cv = App.$("#shareCanvas");
    return new Promise(function (res, rej) {
      if (!cv || !cv.toBlob) return rej(new Error("no canvas"));
      cv.toBlob(function (b) { b ? res(b) : rej(new Error("no blob")); }, "image/png");
    });
  };

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  App.roundRect = roundRect;
})();
