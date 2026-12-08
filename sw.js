const CACHE = "pos-shell-v5";
const CORE_ASSETS = ["./", "./index.html", "./manifest.json"];
const OPTIONAL_ASSETS = ["./icon.svg", "./icon-192.png", "./icon-shortcut-tx.png", "./icon-shortcut-shop.png", "./icon-shortcut-task.png", "./icon-shortcut-fit.png", "./icon-shortcut-foreign.png", "./icon-shortcut-mytask.png"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(async c => {
      await c.addAll(CORE_ASSETS);
      await Promise.allSettled(OPTIONAL_ASSETS.map(url => c.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE && k.indexOf("pos-shell") === 0).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(cached => {
      const netFetch = fetch(e.request).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => null);

      if (cached) {
        e.waitUntil(netFetch);
        return cached;
      }

      return netFetch.then(res => {
        if (res) return res;
        if (e.request.mode === "navigate") {
          return caches.match("./index.html", { ignoreSearch: true });
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      });
    })
  );
});