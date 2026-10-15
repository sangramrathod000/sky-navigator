// Sky Navigator service worker (web/PWA only; never registered inside the Capacitor APK).
// SAFETY RULES (audit PWA-01): never cache API / weather responses and never cache time-varying
// weather tiles (radar, satellite). A stale cached answer looks identical to a live one.
const APP_CACHE = 'skynav-v4';
const TILE_CACHE = 'skynav-tiles-v1';
const TILE_CACHE_MAX = 400; // ~50MB

const ASSETS = ['/', '/manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(APP_CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((k) => {
          // also deletes the old skynav-api-v1 cache that stored API responses
          if (![APP_CACHE, TILE_CACHE].includes(k)) return caches.delete(k);
        })
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxItems) return;
  for (let i = 0; i < keys.length - maxItems; i++) await cache.delete(keys[i]);
}

// Static base-map tiles only (these do not change minute to minute).
function isBaseTileRequest(url) {
  return (
    url.hostname.includes('tile.openstreetmap') ||
    url.hostname.includes('basemaps.cartocdn')
  );
}

// Weather overlays that change over time: never cache.
function isLiveWeatherTile(url) {
  return (
    url.hostname.includes('tile.openweathermap') ||
    url.hostname.includes('rainviewer') ||
    url.hostname.includes('gibs.earthdata')
  );
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Live weather tiles and every API call: network only, never cached.
  if (isLiveWeatherTile(url)) return;
  if (
    url.pathname.includes('/_server/') ||
    url.pathname.includes('/api/') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('aviationweather.gov') ||
    url.hostname.includes('nominatim')
  ) {
    return;
  }

  // Base map tiles: cache-first with simple LRU trim
  if (isBaseTileRequest(url)) {
    e.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        try {
          const res = await fetch(e.request);
          if (res && res.status === 200) {
            cache.put(e.request, res.clone());
            trimCache(TILE_CACHE, TILE_CACHE_MAX);
          }
          return res;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Same-origin app files only
  if (url.origin !== self.location.origin) return;

  // Navigations: network first, fall back to the cached app shell only when offline
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }

  // Immutable build assets, manifest and icons: cache-first
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/manifest.json' ||
    /^\/icon-[^/]+\.png$/.test(url.pathname)
  ) {
    e.respondWith(
      caches.match(e.request).then(
        (cached) =>
          cached ||
          fetch(e.request).then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const copy = res.clone();
              caches.open(APP_CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          })
      )
    );
  }
});
