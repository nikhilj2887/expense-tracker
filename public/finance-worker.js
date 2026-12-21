const cacheName = "family-capture-v1";
const assets = ["/offline.html", "/capture.js", "/finance.svg"];
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (assets.includes(url.pathname))
    event.respondWith(
      caches
        .open(cacheName)
        .then((c) => c.match(url.pathname))
        .then((hit) => hit || fetch(req)),
    );
  else if (
    req.mode === "navigate" &&
    ["/", "/transactions", "/planner", "/analytics"].includes(url.pathname)
  ) {
    event.respondWith(
      fetch(req).catch(() =>
        caches.open(cacheName).then((c) => c.match("/offline.html")),
      ),
    );
  }
});
