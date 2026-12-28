const CACHE = "bisdig-v2";
const FILE = ["./", "index.html", "style.css", "app.js", "manifest.json", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
});

self.addEventListener("fetch", e => {
  // Data dr Google Sheets selalu ambil yg terbaru, ga di-cache
  if (e.request.url.includes("script.google.com")) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const salin = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, salin));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});