const APP_CACHE = 'skynav-v3';
const API_CACHE = 'skynav-api-v1';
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
          if (![APP_CACHE, API_CACHE, TILE_CACHE].includes(k)) return caches.delete(k);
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

function isTileRequest(url) {
  return (
    url.hostname.includes('tile.openstreetmap') ||
    url.hostname.includes('basemaps.cartocdn') ||
    url.hostname.includes('tile.openweathermap') ||
    url.hostname.includes('rainviewer') ||
    url.hostname.includes('gibs.earthdata') ||
    /\/\d+\/\d+\/\d+(\.png|\.jpg|\.webp)?$/.test(url.pathname)
  );
}

function isApiRequest(url) {
  return (
    url.pathname.includes('/_server/') ||
    url.pathname.includes('/api/') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('aviationweather.gov') ||
    url.hostname.includes('nominatim')
  );
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Map tiles — cache-first with LRU
  if (isTileRequest(url)) {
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

  // API / server fn — stale-while-revalidate with offline fallback
  if (isApiRequest(url)) {
    e.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        const network = fetch(e.request)
          .then((res) => {
            if (res && res.status === 200) cache.put(e.request, res.clone());
            return res;
          })
          .catch(() => null);
        return cached || (await network) || new Response(JSON.stringify({ offline: true }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      })
    );
    return;
  }

  // Same-origin app assets
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) {
        fetch(e.request).then((res) => {
          if (res && res.status === 200) {
            caches.open(APP_CACHE).then((c) => c.put(e.request, res));
          }
        }).catch(() => {});
        return cached;
      }
      return fetch(e.request).then((res) => {
        if (!res || res.status !== 200 || res.type !== 'basic') return res;
        const copy = res.clone();
        caches.open(APP_CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => {
        if (e.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('/');
        }
      });
    })
  );
});
