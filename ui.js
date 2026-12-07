/* ===== سباق الكتابة — الواجهات ===== */
(function () {
  "use strict";
  var App = window.App;
  var $ = App.$, $$ = App.$$;
  var D;
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  var SVG_SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 9.8h3L11 6.4v11.2l-3.8-3.4h-3z"/><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>';
  var SVG_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 9.8h3L11 6.4v11.2l-3.8-3.4h-3z"/><path d="M15.4 9.6l4.4 4.8M19.8 9.6l-4.4 4.8"/></svg>';

  var SVG_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.8 8.8 0 1 0 11 11z"/></svg>';
  var SVG_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/></svg>';

  var VIEWS = ["home", "lessons", "ghosts", "stats", "settings", "race", "result"];
  var current = "home";

  App.nav = function (view) {
    if (VIEWS.indexOf(view) < 0) view = "home";
    current = view;
    VIEWS.forEach(function (v) {
      var el = $("#view-" + v);
      if (el) el.classList.toggle("active", v === view);
    });
    document.body.classList.toggle("in-race", view === "race");
    $$(".tab").forEach(function (t) {
      t.classList.toggle("active", t.getAttribute("data-go") === view);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (view === "home") App.renderHome();
    if (view === "lessons") App.renderLessons();
    if (view === "ghosts") App.renderGhosts();
    if (view === "stats") App.renderStats();
    if (view === "settings") App.renderSettings();
    if (view === "race" && App.onRaceView) App.onRaceView();
  };
  App.currentView = function () { return current; };

  /* ---------- الرئيسية ---------- */
  App.renderHome = function () {
    D = App.D;
    var name = (D.profile.name || "").trim();
    $("#greetTitle").textContent = name ? "أهلًا " + name : "أهلًا بك في سباق الكتابة";
    var lvl = App.level();
    $("#greetSub").innerHTML = "المستوى " + App.toAr(lvl) + " — اكتب أسرع، بأخطاء أقل، وتدرّب كل يوم.";
    $("#homeBest").textContent = App.toAr(Math.round(D.stats.bestWpm));
    $("#homeAcc").textContent = App.toAr(Math.round(D.stats.bestAcc)) + "%";
    $("#homeRaces").textContent = App.toAr(D.stats.finished);
    var lp = App.levelProgress ? App.levelProgress() : null;
    if (lp) {
      var ln = $("#lvlNum"), lnx = $("#lvlNext"), lb = $("#lvlBar");
      if (ln) ln.textContent = App.toAr(lvl);
      if (lnx) lnx.textContent = "باقي " + App.toAr(Math.max(0, lp.next)) + " نقطة للمستوى " + App.toAr(lvl + 1);
      if (lb) lb.style.width = Math.round(lp.pct) + "%";
    }
    $("#streakVal").textContent = App.toAr(D.daily.streak);
    // السلسلة تختفي لو صفر — متعرضش صفر على لاعب جديد
    var sc = $("#streakChip");
    if (sc) sc.hidden = !(D.daily.streak > 0);
    var dsTitle = document.querySelector(".ds-title");
    if (dsTitle) {
      dsTitle.innerHTML = D.daily.streak > 0
        ? 'سلسلة <b id="dsStreak">' + App.toAr(D.daily.streak) + "</b> يوم"
        : "تحدي اليوم";
    }

    // لاعب جديد: صفر سباقات — بلاش أصفار وبلاش مداخل متساوية
    var isNew = (D.stats.finished || 0) === 0;
    var nb = $("#newbieBlock"), hs = $("#heroStats"), hl = $("#heroLvl"), tq = $("#tileQuick");
    if (nb) nb.hidden = !isNew;
    var nbB = $("#nbStart");
    if (nbB) nbB.onclick = function () { App.startQuick(D.settings.diff || "medium"); };
    if (hs) hs.hidden = isNew;
    if (hl) hl.hidden = isNew;
    if (tq) tq.hidden = isNew;
    var td = $("#tileDaily");
    if (td) td.classList.toggle("tile-wide", isNew);

    // تحدي الأسبوع
    var wkK = "weekly:" + App.weekKey();
    var wkBest2 = 0;
    (D.history || []).forEach(function (h) { if (h && h.key === wkK && h.wpm > wkBest2) wkBest2 = h.wpm; });
    var wd = $("#weeklyDesc");
    if (wd) wd.textContent = wkBest2 ? "أفضل جولة عندك: " + App.toAr(Math.round(wkBest2)) + " كلمة/د" : "نص جديد كل أسبوع";

    // تنبيه الغياب: ٧ أيام أو أكتر من غير جولة
    var awayEl = $("#awayCard");
    if (!awayEl) {
      awayEl = document.createElement("div");
      awayEl.id = "awayCard";
      awayEl.className = "card continue-card";
      awayEl.hidden = true;
      awayEl.innerHTML = '<div class="cc-left"><span class="cc-label">وحشتنا</span>' +
        '<span class="cc-title" id="awayTitle">—</span></div>' +
        '<button class="btn btn-sm" id="awayBtn" type="button">جولة دقيقة</button>';
      var qg = document.querySelector("#view-home .quick-grid");
      var hv = $("#view-home");
      if (qg && qg.parentNode) qg.parentNode.insertBefore(awayEl, qg);
      else if (hv) hv.appendChild(awayEl);
      var ab = $("#awayBtn");
      if (ab) ab.addEventListener("click", function () { App.startQuick(App.D.settings.diff || "medium"); });
    }
    var lastTs = 0;
    (D.history || []).forEach(function (h) { if (h && h.date > lastTs) lastTs = h.date; });
    var awayDays = lastTs ? Math.floor((Date.now() - lastTs) / 86400000) : 0;
    if (awayEl) {
      var showAway = lastTs > 0 && awayDays >= 7 && (D.stats.finished || 0) > 0;
      awayEl.hidden = !showAway;
      if (showAway) {
        var at = $("#awayTitle");
        if (at) at.textContent = "بقالك " + App.toAr(awayDays) + " يوم من غير جولة — جولة دقيقة ترجّعك";
      }
    }

    var doneToday = D.daily.last === App.todayKey();
    $("#dailyDesc").textContent = doneToday ? "أكملت تحدي اليوم ✓ — عد غدًا" : "نص واحد لكل الناس اليوم";
    $("#dsSub").textContent = doneToday
      ? "أكملت تحديك اليوم. حافظ على السلسلة غدًا."
      : "أكمل تحدي اليوم لتحافظ على السلسلة";

    // أيام الأسبوع
    var days = ["أحد", "اثن", "ثلا", "أرب", "خمي", "جمع", "سبت"];
    var box = $("#dsDays");
    box.innerHTML = "";
    var today = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(today.getTime() - i * 86400000);
      var k = App.todayKey(d);
      var el = document.createElement("div");
      el.className = "ds-day" + (D.daily.history[k] ? " on" : "");
      el.textContent = days[d.getDay()];
      el.title = k;
      box.appendChild(el);
    }

    // حروفك الضعيفة
    var wh = $("#weakHome");
    if (wh) {
      var ke0 = (D.stats.keyErrors || {});
      var wl = Object.keys(ke0).filter(function (k) { return ke0[k] > 0; })
        .sort(function (a, b) { return ke0[b] - ke0[a]; }).slice(0, 4);
      if (wl.length >= 2) {
        wh.hidden = false;
        $("#whLetters").innerHTML = wl.map(function (ch) {
          return '<span class="wh-l">' + ch + "<small>" + App.toAr(ke0[ch]) + "</small></span>";
        }).join("");
      } else wh.hidden = true;
    }

    // مهام اليوم
    var g = App.ensureGoals();
    var items = App.GOALS;
    var doneN = items.filter(function (x) { return g.items[x.k]; }).length;
    var gcN = $("#gcCount"), gcL = $("#gcList"), gcB = $("#gcBar");
    if (gcN) gcN.textContent = App.toAr(doneN) + "/" + App.toAr(items.length);
    if (gcB) gcB.style.width = Math.round((doneN / items.length) * 100) + "%";
    if (gcL) gcL.innerHTML = items.map(function (x) {
      var on = !!g.items[x.k];
      return '<div class="gc-row' + (on ? " on" : "") + '"><span class="gc-check">' +
        (on ? "✓" : "") + '</span><span class="gc-t">' + x.t + "</span></div>";
    }).join("");

    // الدرس التالي
    var next = App.nextLesson();
    var cc = $("#continueCard");
    if (next) {
      cc.hidden = false;
      var unit = App.unitOf(next.id);
      var isNew = !(D.stats && D.stats.finished > 0);
      var lbl = $("#ccLabel");
      if (lbl) lbl.textContent = isNew ? "ابدأ من هنا" : "تابع من حيث توقفت";
      cc.classList.toggle("cc-hero", false);
      $("#ccTitle").textContent = (unit ? unit.title.split(":")[0] + " — " : "") + next.title;
      $("#ccBtn").textContent = isNew ? "ابدأ الدرس الأول" : "ابدأ الدرس";
      $("#ccBtn").onclick = function () { App.startLesson(next.id); };
      $("#lessonDesc").textContent = "الدرس التالي: " + next.title;
    } else {
      cc.hidden = true;
      $("#lessonDesc").textContent = "أتممت كل الدروس — أعد أي درس";
    }

    var tipIdx = Math.floor(Date.now() / 86400000) % window.CONTENT.tips.length;
    $("#tipText").textContent = window.CONTENT.tips[tipIdx];

    var diff = D.settings.diff || "medium";
    App.$$("#diffRow .diff-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-diff") === diff);
    });

    var gCount = Object.keys(D.ghosts).length;
    $("#ghostDesc").textContent = gCount ? App.toAr(gCount) + " شبح جاهز للتسابق" : "تسابق مع أفضل نتائجك";
    $("#soundIcon").innerHTML = D.settings.sound ? SVG_SOUND : SVG_MUTE;
    var tIco = $("#themeIcon");
    if (tIco) tIco.innerHTML = D.settings.light ? SVG_SUN : SVG_MOON;

    // نصوصي المحفوظة
    var ml = $("#myTextsList");
    if (ml) {
      var mine = D.myTexts || [];
      ml.hidden = !mine.length;
      ml.innerHTML = mine.map(function (t, i) {
        var words = String(t.text).split(/\s+/).filter(Boolean).length;
        return '<div class="mt-item">' +
          '<button class="mt-go" data-mt="' + i + '" type="button">' +
            '<span class="mt-txt">' + esc(String(t.text).slice(0, 54)) + (t.text.length > 54 ? "…" : "") + "</span>" +
            '<span class="mt-w">' + App.toAr(words) + " كلمة</span>" +
          "</button>" +
          '<button class="mt-del" data-mtdel="' + i + '" type="button" aria-label="حذف النص">✕</button>' +
          "</div>";
      }).join("");
    }
  };

  App.updateOwnCount = function () {
    var ta = $("#ownArea"), c = $("#ownCount");
    if (!ta || !c) return;
    c.textContent = App.toAr((ta.value || "").length) + " حرف";
  };

  App.allLessons = function () {
    var out = [];
    (window.CONTENT.units || []).forEach(function (u, ui) {
      u.lessons.forEach(function (l, li) { out.push({ lesson: l, unit: u, ui: ui, li: li }); });
    });
    return out;
  };

  App.unitOf = function (id) {
    var found = null;
    (window.CONTENT.units || []).forEach(function (u) {
      if (u.lessons.some(function (l) { return l.id === id; })) found = u;
    });
    return found;
  };

  App.lessonUnlocked = function (idx) {
    if (idx === 0) return true;
    var all = App.allLessons();
    var prev = all[idx - 1];
    return !!(D.lessons[prev.lesson.id] && D.lessons[prev.lesson.id].stars > 0);
  };

  App.nextLesson = function () {
    var all = App.allLessons();
    for (var i = 0; i < all.length; i++) {
      if (!D.lessons[all[i].lesson.id] || !D.lessons[all[i].lesson.id].stars) {
        if (App.lessonUnlocked(i)) return all[i].lesson;
      }
    }
    return null;
  };

  /* ---------- الدروس ---------- */
  App.renderLessons = function () {
    D = App.D;
    var wrap = $("#unitsList");
    wrap.innerHTML = "";
    var flat = App.allLessons();
    var idx = 0;
    window.CONTENT.units.forEach(function (unit) {
      var u = document.createElement("div");
      u.className = "unit";
      var head = document.createElement("div");
      head.className = "unit-head";
      head.innerHTML = "<h3>" + esc(unit.title) + "</h3><span>" + esc(unit.subtitle) + "</span>";
      u.appendChild(head);

      unit.lessons.forEach(function (l) {
        var i = idx++;
        var unlocked = App.lessonUnlocked(i);
        var rec = D.lessons[l.id] || { stars: 0, bestWpm: 0, bestAcc: 0 };
        var b = document.createElement("button");
        b.className = "lesson" + (unlocked ? "" : " locked");
        var starsHtml = [1, 2, 3].map(function (n) {
          return '<span class="s' + (rec.stars >= n ? " on" : "") + '">★</span>';
        }).join("");
        b.innerHTML =
          '<div class="l-ico">' + (unlocked ? (rec.stars ? "✓" : App.toAr(i + 1)) : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>') + "</div>" +
          '<div class="l-body"><div class="l-title">' + esc(l.title) + "</div>" +
          '<div class="l-desc">' + esc(l.desc) + "</div>" +
          (rec.bestWpm ? '<div class="l-best">أفضل سرعة: ' + App.toAr(Math.round(rec.bestWpm)) + " كلمة/د</div>" : "") +
          "</div>" +
          '<div class="l-stars">' + starsHtml + "</div>";
        b.onclick = function () {
          if (!unlocked) { App.toast("أكمل الدرس السابق أولًا", "🔒"); return; }
          App.startLesson(l.id);
        };
        u.appendChild(b);
      });
      wrap.appendChild(u);
    });
  };

  App.startLesson = function (id) {
    var all = App.allLessons();
    var item = all.find(function (x) { return x.lesson.id === id; });
    if (!item) return;
    App.startRace({
      mode: "lesson",
      title: item.lesson.title,
      text: item.lesson.text,
      key: "lesson:" + id,
      lessonId: id,
      target: item.lesson.target
    });
  };

  /* ---------- الأشباح ---------- */
  App.renderGhosts = function () {
    D = App.D;
    var list = $("#ghostList");
    var keys = Object.keys(D.ghosts);
    list.innerHTML = "";
    if (!keys.length) {
      list.innerHTML = '<div class="empty"><span class="e-ico">' + ico("ghost") + '</span>لا يوجد شبح بعد.<br>أكمل أي سباق ليصبح لديك شبح تسابق معه.</div>';
      return;
    }
    keys.sort(function (a, b) { return (D.ghosts[b].date || 0) - (D.ghosts[a].date || 0); });
    keys.forEach(function (k) {
      var g = D.ghosts[k];
      var item = document.createElement("button");
      item.className = "ghost-item";
      item.innerHTML =
        '<div class="gi-ico">' + ico("ghost") + '</div>' +
        '<div class="gi-body"><div class="gi-title">' + esc(g.title || "سباق") + "</div>" +
        '<div class="gi-sub">' + esc((g.text || "").slice(0, 46)) + (g.text && g.text.length > 46 ? "…" : "") + "</div></div>" +
        '<div class="gi-wpm">' + App.toAr(Math.round(g.wpm)) + "<small>كلمة/د</small></div>";
      item.onclick = function () { App.startGhostRace(k); };
      list.appendChild(item);
    });
  };

  /* ---------- الإحصائيات ---------- */
  // قد إيه فاضل على كل وسام — عشان اللاعب يعرف السبب قبل ما الوسام يفتح
  App.badgeProg = function (id) {
    var s = D.stats || {};
    var bestTimeWpm = 0;
    (D.history || []).forEach(function (h) { if (h.mode === "time" && h.wpm > bestTimeWpm) bestTimeWpm = h.wpm; });
    var lessonsDone = 0, lessonsTotal = 0;
    (App.allLessons() || []).forEach(function (x) {
      lessonsTotal++;
      if (D.lessons[x.lesson.id] && D.lessons[x.lesson.id].stars > 0) lessonsDone++;
    });
    var goalsDone = 0;
    if (D.goals && D.goals.items) {
      Object.keys(D.goals.items).forEach(function (k) { if (D.goals.items[k]) goalsDone++; });
    }
    var map = {
      first_race: [s.finished || 0, 1],
      wpm20: [Math.round(s.bestWpm || 0), 20],
      wpm30: [Math.round(s.bestWpm || 0), 30],
      wpm40: [Math.round(s.bestWpm || 0), 40],
      wpm50: [Math.round(s.bestWpm || 0), 50],
      wpm70: [Math.round(s.bestWpm || 0), 70],
      time30: [Math.round(bestTimeWpm), 30],
      time45: [Math.round(bestTimeWpm), 45],
      goals_all: [goalsDone, 3],
      acc100: [Math.round(s.bestAcc || 0), 100],
      acc98: [Math.round(s.bestAcc || 0), 98],
      streak3: [D.daily.streak || 0, 3],
      streak7: [D.daily.streak || 0, 7],
      races10: [s.finished || 0, 10],
      races50: [s.finished || 0, 50],
      races100: [s.finished || 0, 100],
      daily5: [D.daily.count || 0, 5],
      lessons_all: [lessonsDone, lessonsTotal]
    };
    return map[id] || null;
  };

  App.renderStats = function () {
    D = App.D;
    var empty = !(D.stats.finished > 0 || (D.history || []).length);
    var se = $("#statsEmpty"), sb = $("#statsBody");
    if (se) se.hidden = !empty;
    if (sb) sb.hidden = empty;
    if (empty) return;
    D = App.D;
    var s = D.stats;
    var avg = s.finished ? (D.history && D.history.length
      ? D.history.slice(-10).reduce(function (a, r) { return a + r.wpm; }, 0) / Math.min(10, D.history.length)
      : 0) : 0;
    var acc = s.keystrokes ? Math.round((1 - s.errors / s.keystrokes) * 100) : 0;
    var totalMin = Math.round(s.totalMs / 60000);
    var items = [
      { v: App.toAr(Math.round(s.bestWpm)), l: "أفضل سرعة" },
      { v: App.toAr(Math.round(avg)), l: "متوسط آخر 10" },
      { v: App.toAr(Math.round(s.bestAcc)) + "%", l: "أفضل دقة" },
      { v: App.toAr(acc) + "%", l: "الدقة العامة" },
      { v: App.toAr(s.finished), l: "سباق مكتمل" },
      { v: App.toAr(s.totalChars), l: "حرف مكتوب" },
      { v: App.toAr(totalMin), l: "دقيقة تدريب" },
      { v: App.toAr(D.daily.streak), l: "سلسلة الأيام" },
      { v: App.toAr(s.bestStreak || 0), l: "أطول سلسلة" },
      { v: App.toAr(Object.keys(D.seen || {}).length), l: "نص خلّصته" }
    ];
    $("#statsGrid").innerHTML = items.map(function (i) {
      return '<div class="stat-box"><b>' + i.v + "</b><span>" + i.l + "</span></div>";
    }).join("");

    /* تقدّمك في كل مستوى: كم نص خلّصت من كل مستوى */
    var lpBox = $("#levelProgress");
    if (lpBox) {
      var seenMap = D.seen || {};
      var pools = (window.CONTENT && window.CONTENT.quick) || {};
      var names = [["easy", "سهل"], ["medium", "متوسط"], ["hard", "متقدم"]];
      lpBox.innerHTML = names.map(function (n) {
        var arr = pools[n[0]] || [];
        var done = 0;
        arr.forEach(function (t) { if (seenMap[App.hash(t)]) done++; });
        var pct = arr.length ? Math.round((done / arr.length) * 100) : 0;
        return '<div class="lp-row">' +
          '<span class="lp-name">' + n[1] + "</span>" +
          '<span class="lp-bar"><i style="width:' + pct + '%"></i></span>' +
          '<span class="lp-num">خلّصت ' + App.toAr(done) + " من " + App.toAr(arr.length) + " نص</span>" +
          "</div>";
      }).join("");
    }

    // أفضل نتيجة في كل وضع
    var mbEl = $("#modeBest");
    if (mbEl) {
      var modes = [
        { k: "quick", t: "سباق سريع" },
        { k: "daily", t: "تحدي اليوم" },
        { k: "lesson", t: "الدروس" },
        { k: "time", t: "60 ثانية" },
        { k: "custom", t: "نصّك" }
      ];
      mbEl.innerHTML = modes.map(function (m) {
        var bestW = 0;
        (D.history || []).forEach(function (h) { if (h.mode === m.k && h.wpm > bestW) bestW = h.wpm; });
        return '<div class="mb-item' + (bestW ? "" : " none") + '"><span>' + m.t + "</span><b>" +
          (bestW ? App.toAr(Math.round(bestW)) : "—") + "</b></div>";
      }).join("");
    }

    var best = (D.history || []).slice().sort(function (a, b) { return b.wpm - a.wpm; }).slice(0, 5);
    $("#bestList").innerHTML = best.length
      ? best.map(function (r) {
          return '<div class="best-row"><span>' + esc(r.title || "سباق") + "</span><b>" +
            App.toAr(Math.round(r.wpm)) + " كلمة/د · " + App.toAr(Math.round(r.acc)) + "%</b></div>";
        }).join("")
      : '<div class="empty" style="padding:18px">لا نتائج بعد. ابدأ أول سباق.</div>';

    $("#badgeGrid").innerHTML = (window.ACHIEVEMENTS || []).map(function (a) {
      var on = !!D.achievements[a.id];
      var pr = on ? null : App.badgeProg(a.id);
      var prHtml = pr && pr[1]
        ? '<span class="b-prog">' + App.toAr(Math.min(pr[0], pr[1])) + "/" + App.toAr(pr[1]) + "</span>"
        : "";
      return '<div class="badge' + (on ? " on" : "") + '" title="' + esc(a.desc) + '">' +
        a.icon + "<small>" + esc(a.title) + "</small>" + prHtml + "</div>";
    }).join("");

    var recent = (D.history || []).slice(-8).reverse();
    $("#recentList").innerHTML = recent.length
      ? recent.map(function (r) {
          return '<div class="recent-row"><span class="rr-title">' + esc(r.title || "سباق") + '</span>' +
            '<span class="rr-wpm">' + App.toAr(Math.round(r.wpm)) + '</span>' +
            '<span class="rr-acc">' + App.toAr(Math.round(r.acc)) + '%</span></div>';
        }).join("")
      : '<div class="empty" style="padding:16px">لا سباقات بعد.</div>';

    var ke = (D.stats.keyErrors || {});
    var letters = Object.keys(ke).filter(function (k) { return ke[k] > 0; })
      .sort(function (a, b) { return ke[b] - ke[a]; }).slice(0, 6);
    var wc = $("#weakCard");
    if (letters.length >= 2) {
      wc.hidden = false;
      $("#weakLetters").innerHTML = letters.map(function (ch) {
        return '<div class="weak-l">' + esc(ch) + "<small>" + App.toAr(ke[ch]) + "</small></div>";
      }).join("");
    } else {
      wc.hidden = true;
    }

    var bw = (D.stats.badWords || {});
    var bwords = Object.keys(bw).filter(function (k) { return bw[k] > 0; })
      .sort(function (a, b) { return bw[b] - bw[a]; }).slice(0, 6);
    var wdCard = $("#wordCard");
    if (wdCard) {
      if (bwords.length >= 3) {
        wdCard.hidden = false;
        $("#weakWords").innerHTML = bwords.map(function (w) {
          return '<div class="weak-l weak-word">' + esc(w) + "<small>" + App.toAr(bw[w]) + "</small></div>";
        }).join("");
      } else {
        wdCard.hidden = true;
      }
    }

    App.drawChart();
  };

  App.drawChart = function () {
    var cv = $("#progressChart");
    if (!cv) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = cv.clientWidth || 300, h = 180;
    cv.width = w * dpr; cv.height = h * dpr;
    var c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    var data = (App.D.history || []).slice(-20);
    if (data.length < 2) {
      c.fillStyle = "rgba(148,163,189,.8)";
      c.font = "600 13px Cairo, Tahoma, sans-serif";
      c.textAlign = "center";
      c.fillText("تحتاج سباقين على الأقل لرؤية التطور", w / 2, h / 2);
      return;
    }
    var max = Math.max.apply(null, data.map(function (r) { return r.wpm; })) * 1.15;
    var min = Math.min.apply(null, data.map(function (r) { return r.wpm; })) * 0.8;
    if (max - min < 5) max = min + 5;
    var pad = 8;
    var x = function (i) { return pad + (i / (data.length - 1)) * (w - pad * 2); };
    var y = function (v) { return h - pad - ((v - min) / (max - min)) * (h - pad * 2); };

    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(34,211,238,.35)");
    g.addColorStop(1, "rgba(34,211,238,0)");
    c.beginPath();
    c.moveTo(x(0), h - pad);
    data.forEach(function (r, i) { c.lineTo(x(i), y(r.wpm)); });
    c.lineTo(x(data.length - 1), h - pad);
    c.closePath(); c.fillStyle = g; c.fill();

    c.beginPath();
    data.forEach(function (r, i) { i ? c.lineTo(x(i), y(r.wpm)) : c.moveTo(x(i), y(r.wpm)); });
    c.strokeStyle = "#22d3ee"; c.lineWidth = 2.4; c.lineJoin = "round"; c.stroke();

    data.forEach(function (r, i) {
      c.beginPath(); c.arc(x(i), y(r.wpm), 3, 0, Math.PI * 2);
      c.fillStyle = "#0a1020"; c.fill();
      c.strokeStyle = "#22d3ee"; c.lineWidth = 2; c.stroke();
    });
  };

  /* ---------- الإعدادات ---------- */
  App.renderSettings = function () {
    D = App.D;
    $("#setName").value = D.profile.name || "";
    $("#setSound").checked = !!D.settings.sound;
    $("#setKeyboard").checked = !!D.settings.keyboard;
    $("#setGhost").checked = !!D.settings.ghost;
    $("#setFont").value = D.settings.font || 1;
    $("#setLight").checked = !!D.settings.light;

    // تذكير يومي
    var rc = $("#remindCard");
    if (!rc) {
      rc = document.createElement("div");
      rc.className = "card";
      rc.id = "remindCard";
      rc.innerHTML = '<h3 class="card-h">تذكير يومي</h3>' +
        '<label class="row"><span>تذكير واحد في اليوم</span><input id="setRemind" type="checkbox" class="switch" /></label>' +
        '<label class="row"><span>وقت التذكير</span><input id="setRemindAt" class="input" type="time" value="20:00" /></label>' +
        '<p class="muted">التذكير يظهر من المتصفح لو التطبيق مفتوح، أو أول ما تفتحه بعد الوقت اللي تختاره. مفيش أي إرسال لأي سيرفر.</p>';
      var sc2 = document.querySelector("#view-settings .settings-card");
      if (sc2 && sc2.parentNode) sc2.parentNode.insertBefore(rc, sc2.nextSibling);
      else $("#view-settings").appendChild(rc);
      var cbR = $("#setRemind"), tR = $("#setRemindAt");
      cbR.addEventListener("change", function () {
        var d = App.D;
        d.settings.remind = d.settings.remind || { at: "20:00", last: "" };
        d.settings.remind.on = cbR.checked;
        if (!cbR.checked) d.settings.remind.last = "";
        App.save();
        if (cbR.checked) App.askNotify();
        App.audio.click();
      });
      tR.addEventListener("change", function () {
        var d = App.D;
        d.settings.remind = d.settings.remind || { on: false, last: "" };
        d.settings.remind.at = tR.value || "20:00";
        App.save();
      });
    }
    var rm = D.settings.remind || {};
    var rcb = $("#setRemind"), rtb = $("#setRemindAt");
    if (rcb) rcb.checked = !!rm.on;
    if (rtb) rtb.value = rm.at || "20:00";
  };

  /* ---------- التذكير ---------- */
  App.askNotify = function () {
    try {
      if (!("Notification" in window)) { App.toast("المتصفح ده مش بيدعم التذكير", "⏰"); return; }
      if (Notification.permission === "granted") return;
      if (Notification.permission === "denied") { App.toast("التذكير مقفول من إعدادات المتصفح", "⏰"); return; }
      Notification.requestPermission();
    } catch (e) {}
  };

  App.notify = function (title, body) {
    var shown = false;
    try {
      if ("Notification" in window && Notification.permission === "granted" &&
          "serviceWorker" in navigator && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) {
            reg.showNotification(title, {
              body: body, icon: "icon-192.png", badge: "icon-192.png",
              tag: "daily-reminder", lang: "ar", dir: "rtl", data: { url: "./index.html" }
            });
          }
        }).catch(function () {});
        shown = true;
      }
    } catch (e) {}
    if (!shown) App.toast(title, "⏰");
    return shown;
  };

  App.reminderCheck = function () {
    var D2 = App.D;
    var r = D2.settings.remind || {};
    if (!r.on) return false;
    var today = App.todayKey();
    if (r.last === today) return false;
    if (D2.daily.last === today) return false; // سبق النهاردة
    var now = new Date();
    var hm = (now.getHours() < 10 ? "0" : "") + now.getHours() + ":" + (now.getMinutes() < 10 ? "0" : "") + now.getMinutes();
    if (hm < (r.at || "20:00")) return false;
    r.last = today;
    App.save();
    App.notify("جولة واحدة النهاردة", "دقيقة واحدة تحافظ على سلسلتك وتحرّك مستواك.");
    return true;
  };

  App.applySettings = function () {
    D = App.D;
    document.documentElement.setAttribute("data-theme", D.settings.light ? "light" : "dark");
    document.documentElement.style.setProperty("--type-size", (1.55 * (D.settings.font || 1)).toFixed(2) + "rem");
    var kb = $("#kb");
    if (kb) kb.style.display = D.settings.keyboard ? "" : "none";
    $("#soundIcon").innerHTML = D.settings.sound ? SVG_SOUND : SVG_MUTE;
  };

  App.renderLib = function (diff) {
    var box = $("#libList");
    if (!box) return;
    App.libDiff = diff;
    var pool = (window.CONTENT.quick || {})[diff] || [];
    var seen = App.D.seen || {};
    var searchEl = $("#libSearch");
    var term = (searchEl && searchEl.value ? searchEl.value : "").trim();
    var nTerm = term ? App.norm(term) : "";
    var idx = [];
    pool.forEach(function (t, i) {
      if (!nTerm || App.norm(String(t)).indexOf(nTerm) > -1) idx.push(i);
    });
    /* ترتيب حسب عدد الكلمات: الأقصر أولًا أو الأطول أولًا */
    var wc = {};
    pool.forEach(function (t, i) { wc[i] = String(t).split(/\s+/).filter(Boolean).length; });
    var dir = App.libSort === "long" ? -1 : 1;
    idx.sort(function (a, b) { return (wc[a] - wc[b]) * dir || a - b; });
    /* عدّاد على كل تاب مستوى */
    var allQ = window.CONTENT.quick || {};
    App.$$("#libChips .diff-chip").forEach(function (ch) {
      var k = ch.getAttribute("data-libdiff");
      ch.textContent = (ch.getAttribute("data-label") || "") + " " + App.toAr((allQ[k] || []).length);
    });
    var sortBtn = $("#libSort");
    if (sortBtn) sortBtn.textContent = App.libSort === "long" ? "الأطول" : "الأقصر";
    var cnt = $("#libCount");
    if (cnt) {
      if (nTerm) { cnt.textContent = App.toAr(idx.length) + " نتيجة"; }
      else {
        var all = window.CONTENT.quick || {}, tot = 0;
        Object.keys(all).forEach(function (k) { tot += (all[k] || []).length; });
        cnt.textContent = App.toAr(tot) + " نص";
      }
    }
    box.innerHTML = !pool.length
      ? '<div class="empty" style="padding:18px">لا نصوص في هذا المستوى.</div>'
      : !idx.length
      ? '<div class="empty" style="padding:18px">مفيش نص فيه «' + esc(term) + '»</div>'
      : idx.map(function (i) {
          var t = pool[i];
          var words = String(t).split(/\s+/).filter(Boolean).length;
          var done = !!seen[App.hash(t)];
          /* معاينة تنتهي عند آخر كلمة كاملة بدل ما تقصّ نص كلمة */
          var full = String(t), prev = "";
          if (full.length > 72) {
            prev = full.slice(0, 72);
            var cut = prev.lastIndexOf(" ");
            prev = (cut > 30 ? prev.slice(0, cut) : prev) + "…";
          } else {
            prev = full;
          }
          return '<div class="lib-item' + (done ? " done" : "") + '">' +
            '<button class="lib-go" data-lib="' + i + '" type="button">' +
              '<span class="lib-txt">' + esc(prev) + "</span>" +
              '<span class="lib-meta">' + App.toAr(words) + " كلمة" + (done ? " · جربته قبل كده" : "") + "</span>" +
            "</button>" +
            '<button class="lib-play" data-libplay="' + i + '" type="button" aria-label="ابدأ هذا النص">▶</button>' +
          "</div>";
        }).join("");
  };

  App.bindSettings = function () {
    $("#setName").addEventListener("input", function (e) {
      App.D.profile.name = e.target.value.slice(0, 24);
      App.save();
    });
    $("#setSound").addEventListener("change", function (e) {
      App.D.settings.sound = e.target.checked; App.save(); App.applySettings();
      if (e.target.checked) App.audio.click();
    });
    $("#setKeyboard").addEventListener("change", function (e) {
      App.D.settings.keyboard = e.target.checked; App.save(); App.applySettings();
    });
    $("#setGhost").addEventListener("change", function (e) {
      App.D.settings.ghost = e.target.checked; App.save();
    });
    $("#setFont").addEventListener("input", function (e) {
      App.D.settings.font = parseFloat(e.target.value); App.save(); App.applySettings();
    });
    $("#setLight").addEventListener("change", function (e) {
      App.D.settings.light = e.target.checked; App.save(); App.applySettings();
    });
    $("#btnExport").addEventListener("click", function () {
      var blob = new Blob([App.exportData()], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "sabaaq-backup-" + App.todayKey() + ".json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
      App.toast("تم تصدير نسخة من بياناتك", "⬇️");
    });
    $("#btnImport").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          App.importData(String(r.result));
          App.applySettings(); App.renderSettings(); App.renderHome();
          App.toast("تم استيراد البيانات", "✅");
        } catch (err) { App.toast("الملف غير صالح", "⚠️"); }
      };
      r.readAsText(f);
    });
    $("#btnReset").addEventListener("click", function () {
      App.modal("حذف كل البيانات؟", "سيتم حذف نتائجك ودروسك وأوسمتك من هذا الجهاز. لا يمكن التراجع.", [
        { label: "إلغاء" },
        { label: "احذف", primary: false, onClick: function () {
            App.reset(); App.applySettings(); App.renderSettings(); App.renderHome();
            App.toast("تم حذف البيانات", "🗑️");
          } }
      ]);
    });
  };

  /* ---------- التثبيت ---------- */
  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    var b = $("#installBtn");
    if (b) b.hidden = false;
  });
  App.bindInstall = function () {
    var b = $("#installBtn");
    if (!b) return;
    b.addEventListener("click", function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; b.hidden = true; });
      } else {
        App.modal("تثبيت التطبيق", "افتح قائمة المتصفح (⋮) ثم اختر «إضافة إلى الشاشة الرئيسية». سيعمل التطبيق بعدها بلا إنترنت.", [{ label: "تم", primary: true }]);
      }
    });
    if (window.matchMedia("(display-mode: standalone)").matches) b.hidden = true;
  };

  /* ---------- ربط التنقل العام ---------- */
  App.bindNav = function () {
    $$("[data-go]").forEach(function (el) {
      el.addEventListener("click", function () {
        var go = el.getAttribute("data-go");
        if (go === "quick") {
          App.startQuick(App.D.settings.diff || "medium");
        } else if (go === "daily") {
          App.startDaily();
        } else if (go === "time") {
          App.startTimeAttack();
        } else if (go === "weekly") {
          App.startWeekly();
        } else {
          App.nav(go);
        }
      });
    });
    App.$$("#diffRow .diff-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        App.D.settings.diff = b.getAttribute("data-diff");
        App.save();
        App.$$("#diffRow .diff-chip").forEach(function (x) { x.classList.toggle("active", x === b); });
        App.audio.click();
      });
    });

    var whb = $("#whBtn");
    if (whb) whb.addEventListener("click", function () { App.startWeakDrill(); });

    var thBtn = $("#btnTheme");
    if (thBtn) thBtn.addEventListener("click", function () {
      App.D.settings.light = !App.D.settings.light;
      App.save(); App.applySettings(); App.renderHome(); App.audio.click();
    });
    var seStart = $("#seStart");
    if (seStart) seStart.addEventListener("click", function () { App.startQuick(App.D.settings.diff || "medium"); });
    var libBtn = $("#btnLibrary");
    if (libBtn) libBtn.addEventListener("click", function () {
      $("#libSheet").hidden = false;
      App.renderLib(App.libDiff || App.D.settings.diff || "medium");
      var lw = $("#libList"); if (lw) lw.scrollTop = 0;
      App.$$("#libChips .diff-chip").forEach(function (x) {
        x.classList.toggle("active", x.getAttribute("data-libdiff") === (App.libDiff || App.D.settings.diff || "medium"));
      });
      App.audio.click();
    });
    var libClose = $("#libClose");
    if (libClose) libClose.addEventListener("click", function () {
      $("#libSheet").hidden = true;
      var se = $("#libSearch"); if (se) se.value = "";
    });
    var libSort = $("#libSort");
    if (libSort) libSort.addEventListener("click", function () {
      App.libSort = App.libSort === "long" ? "short" : "long";
      App.renderLib(App.libDiff || App.D.settings.diff || "medium");
      var lw3 = $("#libList"); if (lw3) lw3.scrollTop = 0;
    });
    var libSearch = $("#libSearch");
    if (libSearch) libSearch.addEventListener("input", function () {
      App.renderLib(App.libDiff || App.D.settings.diff || "medium");
      var lw2 = $("#libList"); if (lw2) lw2.scrollTop = 0;
    });
    App.$$("#libChips .diff-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        App.$$("#libChips .diff-chip").forEach(function (x) { x.classList.toggle("active", x === b); });
        App.renderLib(b.getAttribute("data-libdiff"));
      });
    });
    var libList = $("#libList");
    if (libList) libList.addEventListener("click", function (e) {
      var btn = (e.target.closest && (e.target.closest("[data-lib]") || e.target.closest("[data-libplay]"))) || null;
      if (!btn) return;
      var raw = btn.getAttribute("data-lib");
      if (raw === null) raw = btn.getAttribute("data-libplay");
      var i = parseInt(raw, 10);
      var pool = (window.CONTENT.quick || {})[App.libDiff] || [];
      var t = pool[i];
      if (!t) return;
      $("#libSheet").hidden = true;
      var lbl = App.libDiff === "easy" ? "سهل" : App.libDiff === "hard" ? "متقدم" : "متوسط";
      App.startRace({ mode: "quick", title: "من المكتبة — " + lbl, text: t, key: "quick:" + App.hash(t), difficulty: App.libDiff });
    });
    var ob = $("#btnOwnText");
    if (ob) ob.addEventListener("click", function () {
      var ed = $("#ownEditor");
      if (!ed) return;
      ed.hidden = !ed.hidden;
      if (!ed.hidden) {
        var ta = $("#ownArea");
        ta.value = App.D.lastCustom || "";
        App.updateOwnCount();
        try { ta.focus({ preventScroll: true }); } catch (e) {}
        ed.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      App.audio.click();
    });
    var oa = $("#ownArea");
    if (oa) oa.addEventListener("input", App.updateOwnCount);
    var os = $("#ownStart");
    if (os) os.addEventListener("click", function () {
      App.startCustom($("#ownArea").value || "");
    });
    var oc = $("#ownCancel");
    if (oc) oc.addEventListener("click", function () { $("#ownEditor").hidden = true; });
    var ml = $("#myTextsList");
    if (ml) ml.addEventListener("click", function (e) {
      var del = e.target.closest ? e.target.closest("[data-mtdel]") : null;
      if (del) {
        var di = parseInt(del.getAttribute("data-mtdel"), 10);
        if (!isNaN(di)) { (App.D.myTexts || []).splice(di, 1); App.save(); App.renderHome(); }
        return;
      }
      var go = e.target.closest ? e.target.closest("[data-mt]") : null;
      if (go) {
        var gi = parseInt(go.getAttribute("data-mt"), 10);
        var t = (App.D.myTexts || [])[gi];
        if (t) App.startCustom(t.text);
      }
    });
    var wdb = $("#btnWordDrill");
    if (wdb) wdb.addEventListener("click", function () { App.startWordDrill(); });

    var wb = $("#btnWeakDrill");
    if (wb) wb.addEventListener("click", function () { App.startWeakDrill(); });
    $("#btnSound").addEventListener("click", function () {
      App.D.settings.sound = !App.D.settings.sound;
      App.save(); App.applySettings();
      if (App.D.settings.sound) App.audio.click();
    });
    $("#streakChip").addEventListener("click", function () {
      App.modal("سلسلة التحدي اليومي",
        "أكمل تحدي اليوم كل يوم لتحافظ على السلسلة. سلسلتك الحالية: " +
        App.toAr(App.D.daily.streak) + " يوم، وأفضل سلسلة: " + App.toAr(App.D.stats.bestStreak) + " يوم.",
        [{ label: "تم", primary: true }]);
    });
  };
})();
