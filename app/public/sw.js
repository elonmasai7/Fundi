/* Offline shell and same-origin model/region caching for Fundi. */
const CACHE_VERSION = "fundi-shell-v3";
const SHELL_ASSETS = [
  "/", "/index.html", "/verify", "/manifest.webmanifest", "/regions/KE.json", "/regions/DE.json",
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
    await cacheKnownRegionAliases(cache);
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
      const update = fetch(request).then(async (response) => {
        if (response.ok) {
          await cache.put(request, response.clone());
          const region = regionFromPackPath(url.pathname);
          if (region) await putVersionedPack(cache, region, response.clone());
        }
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

async function cacheKnownRegionAliases(cache) {
  for (const region of ["KE", "DE"]) {
    const response = await cache.match(`/regions/${region}.json`);
    if (response) await putVersionedPack(cache, region, response);
  }
}

function regionFromPackPath(pathname) {
  const match = /^\/regions\/([A-Z]{2})\.json$/.exec(pathname);
  return match ? match[1] : null;
}

async function putVersionedPack(cache, region, response) {
  try {
    const pack = await response.clone().json();
    if (!Number.isSafeInteger(pack.version) || pack.version < 1) return;
    const url = new URL(
      `/regions/${region}/${encodeURIComponent(String(pack.version))}.json`,
      self.location.origin,
    );
    await cache.put(new Request(url), response.clone());
  } catch {
    // Invalid pack JSON is never added under a versioned verification key.
  }
}
