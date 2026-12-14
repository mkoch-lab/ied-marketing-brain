const CACHE_NAME = "memoire-ied-pages-v2.35";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=2.35",
  "./app.js?v=2.35",
  "./manifest.json",
  "./vault.enc.json",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
];

function fetchWithFastTimeout(request, ms = 2000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), ms);
  const target = request.mode === "navigate" ? request.url : request;
  return fetch(target, { signal: ctrl.signal, cache: "no-cache" }).finally(() => clearTimeout(tid));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          STATIC_ASSETS.map((url) =>
            fetch(url, { cache: "no-cache" }).then((resp) => {
              if (resp && resp.ok) return cache.put(url, resp);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetchWithFastTimeout(event.request, 2000)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached = await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return caches.match("./index.html", { ignoreSearch: true });
        }
        return Response.error();
      })
  );
});
