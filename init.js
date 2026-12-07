/* ===== سباق الكتابة — التهيئة ===== */
(function () {
  "use strict";
  var App = window.App;

  function boot() {
    App.load();
    App.refreshStreak();
    App.applySettings();
    App.bindNav();
    App.bindSettings();
    App.bindRace();
    App.bindResult();
    App.bindInstall();
    App.renderHome();
    App.nav("home");

    var q = new URLSearchParams(location.search);
    var go = q.get("go");

    /* تحدي وارد: من رابط فيه ?c= أو من مشاركة النظام (share_target) */
    var chCode = q.get("c");
    var shText = (q.get("text") || "") + " " + (q.get("url") || "");
    if (!chCode && shText.trim()) {
      var mm = shText.match(/[?&]c=([A-Za-z0-9_\-]+)/);
      if (mm) chCode = mm[1];
    }
    if (chCode) {
      var chData = App.decodeChallenge(chCode);
      if (chData && chData.t) {
        setTimeout(function () {
          if (App.startChallenge(chData)) {
            var cw = Number(chData.w) || 0;
            App.toast(cw ? "تحدي وارد — صاحبه جاب " + App.toAr(cw) + " كلمة/د" : "تحدي وارد — نفس النص", "🏁");
          }
        }, 350);
        return;
      }
    }
    /* مشاركة نص من تطبيق تاني: ابدأ بيه على طول */
    if (q.get("text") || q.get("url")) {
      var only = String(q.get("text") || "").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();
      if (only.length >= 20) {
        setTimeout(function () { App.startCustom(only); }, 350);
        return;
      }
    }

    if (go === "quick") setTimeout(function () { App.startQuick("medium"); }, 300);
    if (go === "daily") setTimeout(function () { App.startDaily(); }, 300);

    // اختصار: مسافة/Enter للانتقال إلى السباق من الرئيسية
    document.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && App.currentView() === "home") {
        var b = document.querySelector('[data-go="quick"]');
        if (b) b.click();
      }
    });

    if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }

    /* تذكير يومي واحد: عند الفتح، وعند الرجوع للتطبيق */
    setTimeout(function () { if (App.reminderCheck) App.reminderCheck(); }, 1500);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && App.reminderCheck) App.reminderCheck();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
