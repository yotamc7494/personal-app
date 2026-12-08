const CACHE = "pos-shell-v11";
const CORE_ASSETS = ["./", "./index.html", "./manifest.json"];
const OPTIONAL_ASSETS = ["./icon.svg", "./icon-192.png", "./notif-badge.png", "./icon-shortcut-tx.png", "./icon-shortcut-shop.png", "./icon-shortcut-task.png", "./icon-shortcut-fit.png", "./icon-shortcut-foreign.png", "./icon-shortcut-mytask.png"];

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

self.addEventListener("push", e => {
  let payload = {};
  try { payload = e.data ? e.data.json() : {}; } catch (err) {
    try { payload = { notification: { title: "Node", body: e.data ? e.data.text() : "" } }; } catch (e2) {}
  }
  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || "Node — Personal OS";
  const body = notif.body || data.body || "";
  const url = data.url || "./";
  const opts = {
    body,
    icon: "./icon-192.png",
    badge: "./notif-badge.png",
    dir: "rtl",
    lang: "he",
    data: { url }
  };
  if (data.tag) opts.tag = String(data.tag);
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const rawUrl = (e.notification && e.notification.data && e.notification.data.url) || "./";
  let resolvedUrl = rawUrl;
  try {
    if (!/^https?:\/\//i.test(rawUrl)) {
      const rel = rawUrl.startsWith("?") ? ("./index.html" + rawUrl) : rawUrl;
      resolvedUrl = new URL(rel, self.registration.scope).href;
    }
  } catch (err) {}
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ("focus" in client) {
          client.focus();
          client.postMessage({ type: "NOTIF_NAV", url: resolvedUrl });
          return;
        }
      }
      if (clients.openWindow) return clients.openWindow(resolvedUrl);
    })
  );
});
