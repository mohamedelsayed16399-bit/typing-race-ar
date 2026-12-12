/* سباق الكتابة — عامل الخدمة (عمل بلا إنترنت) */
var CACHE = "sabaaq-v2.4.31";
const PREFIX = 'sabaaq-';
const LEGACY = ['sabaaq-v2.4.29', 'sabaaq-v2.4.28', 'sabaaq-v2.4.27', 'sabaaq-v2.4.26', 'sabaaq-v2.4.25', 'sabaaq-v2.4.24', 'sabaaq-v2.4.23', 'sabaaq-v2.4.22', 'sabaaq-v2.4.21', 'sabaaq-v2.4.20', 'sabaaq-v2.4.19', 'sabaaq-v2.4.18', 'sabaaq-v2.4.17', 'sabaaq-v2.4.16', 'sabaaq-v2.4.15', 'sabaaq-v2.4.14', 'sabaaq-v2.4.13', 'sabaaq-v2.4.12', 'sabaaq-v2.4.11', 'sabaaq-v2.4.10', 'sabaaq-v2.4.9', 'sabaaq-v2.4.8', 'sabaaq-v2.4.7', 'sabaaq-v2.4.6', 'sabaaq-v2.4.5', 'sabaaq-v2.4.4', 'sabaaq-v2.4.3', 'sabaaq-v2.4.2', 'sabaaq-v2.4.1', 'typing-race-ar-v3'];
function isOwnCache(k) { return (k.startsWith(PREFIX) || LEGACY.indexOf(k) !== -1) && k !== CACHE; }
var ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./content.js",
  "./core.js",
  "./ui.js",
  "./race.js",
  "./init.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./maskable-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: "reload" }); }));
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(isOwnCache).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
        return res;
      }).catch(function () {
        return caches.match("./index.html").then(function (r) { return r || caches.match("./"); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) {
        fetch(req).then(function (res) {
          if (res && res.status === 200) caches.open(CACHE).then(function (c) { c.put(req, res); });
        }).catch(function () {});
        return hit;
      }
      return fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});

/* التذكير اليومي: دوسة على الإشعار تفتح التطبيق */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './index.html';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});


/* update: activate the new SW immediately so fixes reach installed clients */
self.addEventListener("install", function () { self.skipWaiting(); });
