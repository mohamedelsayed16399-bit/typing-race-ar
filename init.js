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

    var go = new URLSearchParams(location.search).get("go");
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
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
