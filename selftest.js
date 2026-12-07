/* ===== سباق الكتابة — اختبار آلي ومعاينات (?selftest=1 / ?demo=...) ===== */
(function () {
  "use strict";
  var q = new URLSearchParams(location.search);
  if (!q.has("selftest") && !q.has("demo")) return;

  var App = window.App;
  var results = [];
  function ok(name, cond, info) { results.push({ name: name, pass: !!cond, info: info || "" }); }

  /* الجولات الآلية بتكتب النص كله في لحظة، واللعبة بترفض السرعات المستحيلة
     (خطأ قياس مش نتيجة)، فبنرجّع وقت البداية لورا عشان الجولة تبقى واقعية */
  function fast(secs) {
    var r = App.__race();
    if (r) r.startAt = performance.now() - (secs || 12) * 1000;
  }

  function dumpDebug() {
    setTimeout(function () {
      var ids = ["countdown", "modal", "typeText", "typeWrap", "view-race", "view-home", "view-lessons", "view-stats", "app", "main"];
      var out = {};
      ids.forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) { out[id] = "missing"; return; }
        var cs = getComputedStyle(el);
        out[id] = { hidden: el.hidden, display: cs.display, opacity: cs.opacity, pos: cs.position, z: cs.zIndex };
      });
      var d = document.createElement("div"); d.id = "dbg";
      d.textContent = "DBG " + JSON.stringify(out);
      document.body.appendChild(d);
    }, 1500);
  }

  function run() {
    try {
      var $ = App.$;
      ok("views exist", !!$("#view-home") && !!$("#view-race") && !!$("#view-result"));
      ok("home rendered", ($("#homeRaces").textContent || "").length > 0);
      App.nav("stats");
      ok("stats empty state", !$("#statsEmpty").hidden && $("#statsBody").hidden);
      App.nav("home");

      App.startQuick("easy");
      var R = App.__race();
      ok("race started", !!R && R.target.length > 5, R && R.target.length);
      ok("words rendered", App.$$("#typeText .w").length > 1, App.$$("#typeText .w").length);
      ok("caret visible", $("#caret").classList.contains("on"));

      var part = R.target.slice(0, Math.min(8, R.target.length - 1));
      App.__type(part);
      ok("partial typed", App.__race().pos === part.length, App.__race().pos);
      ok("progress text", $("#rsProg").textContent.length > 0, $("#rsProg").textContent);

      App.__type(part + "ز");
      var errsAfter = App.__race().errors;
      App.__type(part);
      ok("error counted", errsAfter > 0, errsAfter);

      fast();
      App.__type(R.target);
      ok("result shown", $("#view-result").classList.contains("active"));
      var run1 = App.lastRun;
      ok("wpm computed", !!run1 && run1.wpm > 0, run1 && run1.wpm);
      ok("accuracy high", !!run1 && run1.acc >= 90, run1 && run1.acc);
      ok("stats saved", App.D.stats.finished >= 1, App.D.stats.finished);
      ok("ghost saved", !!App.D.ghosts[run1.key]);
      ok("history saved", (App.D.history || []).length >= 1);

      App.startLesson("u1l1");
      var r2 = App.__race();
      ok("lesson loaded", !!r2 && r2.mode === "lesson", r2 && r2.mode);
      fast();
      App.__type(r2.target);
      ok("lesson stars", !!(App.D.lessons["u1l1"] && App.D.lessons["u1l1"].stars > 0),
        App.D.lessons["u1l1"] && App.D.lessons["u1l1"].stars);
      ok("next lesson unlocked", App.lessonUnlocked(1) === true);

      App.startDaily();
      var r3 = App.__race();
      ok("daily loaded", !!r3 && r3.mode === "daily");
      fast();
      App.__type(r3.target);
      ok("daily streak", App.D.daily.streak === 1, App.D.daily.streak);
      ok("daily last date", App.D.daily.last === App.todayKey(), App.D.daily.last);

      var keys = Object.keys(App.D.ghosts);
      if (keys.length) {
        App.startGhostRace(keys[0]);
        var r4 = App.__race();
        ok("ghost race loaded", !!r4 && r4.mode === "ghost" && !!r4.ghost);
        fast();
        App.__type(r4.target);
        ok("ghost race finished", !!App.lastRun);
      } else {
        ok("ghost race loaded", false, "no ghosts");
      }

      ["home", "lessons", "ghosts", "stats", "settings"].forEach(function (v) {
        App.nav(v);
        var el = $("#view-" + v);
        ok("render " + v, el && el.classList.contains("active") && el.innerHTML.length > 50);
      });
      App.nav("stats");
      ok("badges rendered", App.$$("#badgeGrid .badge").length > 5, App.$$("#badgeGrid .badge").length);
      ok("chart drawn", !!$("#progressChart").width);

      var url = App.drawShareCard(App.lastRun || { wpm: 42, acc: 98, ms: 30000, chars: 120, title: "سباق سريع" });
      ok("share card", !!url && url.length > 5000, url ? url.length : 0);

      App.nav("home");
      App.toast("وسام جديد: تجربة", window.ACHIEVEMENTS[0].icon);
      var tw = App.$("#toastWrap");
      ok("toast icon is svg", !!(tw && tw.lastChild && tw.lastChild.querySelector("svg")),
        tw && tw.lastChild ? tw.lastChild.textContent.slice(0, 24) : "none");
      ok("level bar", ($("#lvlNum").textContent || "").length > 0 && $("#lvlBar").style.width !== "",
        $("#lvlNum").textContent + "|" + $("#lvlBar").style.width);
      ok("no horizontal overflow", document.documentElement.scrollWidth <= window.innerWidth + 1,
        document.documentElement.scrollWidth + ">" + window.innerWidth);

      App.nav("settings");
      $("#setLight").checked = true;
      $("#setLight").dispatchEvent(new Event("change"));
      ok("light theme", document.documentElement.getAttribute("data-theme") === "light");
      $("#setLight").checked = false;
      $("#setLight").dispatchEvent(new Event("change"));

      App.nav("home");
      $("#btnLibrary").click();
      ok("library opens", !$("#libSheet").hidden && App.$$("#libList .lib-item").length > 5,
        App.$$("#libList .lib-item").length);
      $("#libList .lib-play").click();
      var rlib = App.__race();
      ok("library starts race", !!rlib && rlib.mode === "quick" && $("#libSheet").hidden, rlib && rlib.mode);

      $("#btnTheme").click();
      ok("theme toggle", document.documentElement.getAttribute("data-theme") === "light");
      $("#btnTheme").click();
      ok("theme back to dark", document.documentElement.getAttribute("data-theme") !== "light");

      document.getElementById("countdown").hidden = true;
      App.__type(rlib.target.slice(0, 5));
      $("#btnQuit").click();
      ok("quit asks first", !$("#modal").hidden && !!App.__race() && !!App.__race().pausedAt);
      var keepBtn = App.$$("#modalActions .btn")[0];
      keepBtn.click();
      ok("quit cancel resumes", $("#modal").hidden && !App.__race().pausedAt);
      fast();
      App.__type(App.__race().target);
      ok("race still finishable", !!App.lastRun && App.lastRun.mode === "quick");

      ok("achievements", Object.keys(App.D.achievements).length >= 1, Object.keys(App.D.achievements).length);

      // نص المستخدم
      App.nav("home");
      App.startCustom("هذا نص تجريبي أكتبه بنفسي لأرى كيف تعمل ميزة النص الخاص في التطبيق.");
      var rc = App.__race();
      ok("custom race started", !!rc && rc.mode === "custom", rc && rc.mode);
      ok("custom saved", (App.D.myTexts || []).length === 1, (App.D.myTexts || []).length);
      fast();
      App.__type(rc.target);
      ok("custom finished", !!App.lastRun && App.lastRun.mode === "custom", App.lastRun && App.lastRun.mode);
      App.nav("home");
      ok("my texts listed", App.$$("#myTextsList .mt-item").length === 1, App.$$("#myTextsList .mt-item").length);
      App.startCustom("قال المسؤول إن بناء المدرسة سيبدأ قريبًا، وإن المسألة تحتاج وقتًا.");
      var rm2 = App.__race();
      ok("marks stripped", rm2.chars.length === rm2.target.length, rm2.chars.length + "/" + rm2.target.length);
      fast();
      App.__type(rm2.target);
      ok("marked text finishable", !!App.lastRun && App.lastRun.acc === 100, App.lastRun && App.lastRun.acc);
      App.nav("stats");
      ok("mode best has custom", App.$$("#modeBest .mb-item").length === 5, App.$$("#modeBest .mb-item").length);
      App.nav("home");
    } catch (e) {
      results.push({ name: "EXCEPTION", pass: false, info: e && (e.message + " @ " + (e.stack || "").split("\n")[1]) });
    }

    var passed = results.filter(function (r) { return r.pass; }).length;
    var failed = results.filter(function (r) { return !r.pass; });
    var div = document.createElement("div");
    div.id = "selftest";
    div.textContent = "SELFTEST " + passed + "/" + results.length + " " + JSON.stringify(failed);
    document.body.appendChild(div);
    document.title = "SELFTEST " + passed + "/" + results.length;
  }

  function demo() {
    var what = q.get("demo");
    if (q.get("light") === "1") { App.D.settings.light = true; App.applySettings(); }
    if (what === "race") {
      App.startQuick("medium");
      var R = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(R.target.slice(0, Math.round(R.target.length * 0.42)));
      App.__race().startAt = performance.now() - 21000;
    } else if (what === "result") {
      App.startQuick("medium");
      var r = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__race().startAt = performance.now() - 52000;
      fast();
      App.__type(r.target);
      if (q.get("share") === "1") document.getElementById("btnShare").click();
    } else if (what === "time") {
      App.startTimeAttack();
      var rt = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(rt.target.slice(0, Math.round(rt.target.length * 0.22)));
      App.__race().startAt = performance.now() - 60500;
      document.title = "TIME len=" + rt.target.length + " limit=" + rt.limitMs;
    } else if (what === "timerun") {
      App.startTimeAttack();
      var ru = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(ru.target.slice(0, Math.round(ru.target.length * 0.18)));
      App.__race().startAt = performance.now() - 24000;
    } else if (what === "timelast") {
      App.startTimeAttack();
      var rl = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(rl.target.slice(0, Math.round(rl.target.length * 0.5)));
      App.__race().startAt = performance.now() - 56500;
    } else if (what === "goals") {
      App.startQuick("easy");
      var rg = App.__race();
      document.getElementById("countdown").hidden = true;
      fast();
      App.__type(rg.target);
      setTimeout(function () { App.nav("home"); window.scrollTo(0, 0); }, 300);
    } else if (what === "toast") {
      App.D.stats.finished = 0;
      App.startQuick("easy");
      var rt2 = App.__race();
      document.getElementById("countdown").hidden = true;
      fast();
      App.__type(rt2.target);
      var ta2 = window.ACHIEVEMENTS[2];
      App.toast("وسام جديد: " + ta2.title, ta2.icon);
    } else if (what === "lvlx") {
      App.D.xp = parseInt(q.get("xp") || "0", 10);
      App.nav("home");
      document.title = "LVL " + document.getElementById("lvlNum").textContent + " | " +
        document.getElementById("lvlNext").textContent + " | bar=" + document.getElementById("lvlBar").style.width;
    } else if (what === "statsempty") {
      App.nav("stats");
    } else if (what === "library") {
      App.nav("home");
      document.getElementById("btnLibrary").click();
    } else if (what === "quitask") {
      App.startQuick("easy");
      var rq = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(rq.target.slice(0, 8));
      App.__race().startAt = performance.now() - 9000;
      document.getElementById("btnQuit").click();
    } else if (what === "badges") {
      App.D.achievements = { first_race: 1, wpm20: 1, wpm30: 1, wpm40: 1 };
      App.nav("stats");
      setTimeout(function () {
        var g = document.getElementById("badgeGrid");
        if (g) document.documentElement.scrollTop = g.getBoundingClientRect().top + window.scrollY - 70;
      }, 400);
    } else if (what === "lvl") {
      App.D.xp = 430;
      App.D.stats.bestWpm = 52;
      App.D.stats.bestAcc = 97;
      App.D.stats.finished = 14;
      App.nav("home");
    } else if (what === "wordcard") {
      App.D.stats.keyErrors = { "\u0636": 9, "\u0638": 7, "\u063a": 5 };
      App.D.stats.badWords = { "\u0627\u0644\u0637\u0627\u0626\u0631": 4, "\u0645\u0633\u062a\u0634\u0641\u0649": 3, "\u0637\u0628\u064a\u0639\u0629": 3, "\u064a\u0633\u062a\u0637\u064a\u0639": 2, "\u0645\u062a\u0639\u0644\u0642": 2, "\u0627\u062e\u062a\u0644\u0641": 1 };
      App.D.stats.finished = 12;
      App.nav("stats");
      window.scrollTo(0, 0);
    } else if (what === "worddrill") {
      App.D.stats.badWords = { "\u0627\u0644\u0637\u0627\u0626\u0631": 4, "\u0645\u0633\u062a\u0634\u0641\u0649": 3, "\u0637\u0628\u064a\u0639\u0629": 3, "\u064a\u0633\u062a\u0637\u064a\u0639": 2, "\u0645\u062a\u0639\u0644\u0642": 2, "\u0627\u062e\u062a\u0644\u0641": 1 };
      App.startWordDrill();
      var rw = App.__race();
      document.getElementById("countdown").hidden = true;
      document.title = "WORDDRILL mode=" + (rw ? rw.mode : "none") + " words=" + (rw ? rw.target.split(" ").length : 0);
    } else if (what === "resulterr") {
      App.startQuick("medium");
      var rr = App.__race();
      document.getElementById("countdown").hidden = true;
      var L = rr.target.length;
      [0.18, 0.47, 0.76].forEach(function (f) {
        var k = Math.round(L * f);
        App.__type(rr.target.slice(0, k) + "\u0632");
        App.__type(rr.target.slice(0, k));
      });
      App.__race().startAt = performance.now() - 40000;
      App.__finishNow();
      window.scrollTo(0, 0);
    } else if (what === "units") {
      App.nav("lessons");
      document.title = "UNITS n=" + document.querySelectorAll(".unit-card, .unit").length;
    } else if (what === "weakhome") {
      App.D.stats.keyErrors = { "\u0636": 9, "\u0638": 7, "\u063a": 5, "\u0621": 4 };
      App.D.stats.finished = 12;
      App.nav("home");
      window.scrollTo(0, 0);
    } else if (what === "fresh") {
      var texts = [];
      for (var fi = 0; fi < 6; fi++) { App.startQuick("medium"); texts.push(App.__race().text); }
      var uniq = {};
      texts.forEach(function (t) { uniq[t] = 1; });
      document.title = "FRESH " + Object.keys(uniq).length + "/" + texts.length;
    } else if (what === "record") {
      App.D.stats.finished = 5;
      App.D.stats.bestWpm = 20;
      App.startQuick("easy");
      var rr2 = App.__race();
      document.getElementById("countdown").hidden = true;
      fast();
      App.__type(rr2.target);
    } else if (what === "errs") {
      App.startQuick("easy");
      var re = App.__race();
      document.getElementById("countdown").hidden = true;
      var pool = "\u063a\u0638\u0636\u0635\u062b\u0642\u0641";
      function badAt(t) { for (var bi = 0; bi < pool.length; bi++) if (pool[bi] !== t) return pool[bi]; return pool[0]; }
      var bad = re.target.slice(0, 6) + badAt(re.target[6]) + re.target.slice(7, 14) + badAt(re.target[14]) + re.target.slice(15);
      App.__type(bad);
      fast();
      App.__type(re.target);
      
    } else if (what === "lesson") {
      App.startLesson("u2l2");
      var r2 = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(r2.target.slice(0, Math.round(r2.target.length * 0.55)));
    } else if (what === "ownhome") {
      App.startCustom("الكتابة مهارة تُبنى بالتكرار، وكل يوم تكتب فيه سطرًا واحدًا تصبح أقرب إلى السرعة التي تريدها.");
      fast();
      App.__type(App.__race().target);
      App.startCustom("هذا نص تجريبي أكتبه بنفسي لأرى كيف تعمل ميزة النص الخاص في التطبيق.");
      App.nav("home");
      document.getElementById("ownEditor").hidden = false;
      App.updateOwnCount();
    } else if (what === "ownrace") {
      App.startCustom("الهمزة على السطر وعلى النبرة وعلى الواو تحتاج عينًا منتبهة ويدًا هادئة، ومع التكرار تصبح سهلة.");
      var ro = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(ro.target.slice(0, Math.round(ro.target.length * 0.4)));
      App.__race().startAt = performance.now() - 18000;
    } else if (what === "unit8") {
      App.startLesson("u8l3");
      var r8 = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(r8.target.slice(0, Math.round(r8.target.length * 0.45)));
      App.__race().startAt = performance.now() - 15000;
    } else if (what === "unit7") {
      App.startLesson("u7l3");
      var r7 = App.__race();
      document.getElementById("countdown").hidden = true;
      App.__type(r7.target.slice(0, Math.round(r7.target.length * 0.45)));
      App.__race().startAt = performance.now() - 16000;
    } else {
      App.nav(what || "home");
    }
    if (q.has("dbg")) dumpDebug();
  }

  if (q.has("selftest")) setTimeout(run, 400);
  else setTimeout(demo, 500);
})();
