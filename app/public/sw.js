/* Offline shell and same-origin model/region caching for Fundi. */
const CACHE_VERSION = "fundi-shell-v2";
const SHELL_ASSETS = [
  "/", "/index.html", "/manifest.webmanifest", "/regions/KE.json",
  "/fundi-logo.png", "/favicon.png", "/apple-touch-icon.png",
  "/fundi-icon-192.png", "/fundi-icon-512.png",
];
const MODEL_ASSETS = ["/models/detector.onnx", "/models/battery.onnx", "/wasm/salvage_engine_bg.wasm"];
const TILE_HOST = "tile.openstreetmap.org";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.allSettled([...SHELL_ASSETS, ...MODEL_ASSETS].map(async (asset) => {
      const response = await fetch(asset, { cache: "no-cache" });
      if (response.ok) await cache.put(asset, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("fundi-") && key !== CACHE_VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (url.pathname.startsWith("/v1/regions/") || url.pathname.startsWith("/regions/")) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      const update = fetch(request).then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      });
      if (cached) {
        event.waitUntil(update.catch(() => undefined));
        return cached;
      }
      return update;
    })());
    return;
  }
  if (url.origin === self.location.origin || url.hostname === TILE_HOST) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok || response.type === "opaque") await cache.put(request, response.clone());
      return response;
    })());
  }
});
