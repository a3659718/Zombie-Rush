/* Zombie Rush: 180 service worker (generated at build time from src/sw-template.js). */
const CACHE = 'zr180-' + __CACHE_VERSION__;
const PRECACHE = __PRECACHE__;
const BASE = __BASE__;

// Some hosts (e.g. Cloudflare Pages) redirect /index.html -> /. A redirected response cannot be
// used to answer a navigation, so store a clean copy instead.
async function clean(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Responses may carry `Vary: Origin`; module scripts are requested with an Origin header while
// precache requests are not, so lookups must ignore Vary or every asset misses offline.
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        // resolve relative base ('./') against the SW scope
        PRECACHE.map(async (p) => {
          const url = new URL(p, self.registration.scope).href;
          const res = await fetch(url, { cache: 'reload' });
          if (!res.ok) throw new Error('precache failed: ' + url);
          await cache.put(url, await clean(res));
        }),
      ),
    ),
  );
  // do not skipWaiting automatically: the page asks the player first
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('zr180-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // navigations: network first (fresh index.html), fall back to the cached shell offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            clean(copy).then((c2) =>
              caches.open(CACHE).then((c) => c.put(new URL('index.html', self.registration.scope).href, c2)),
            );
          }
          return res;
        })
        .catch(
          async () =>
            (await caches.match(new URL('index.html', self.registration.scope).href, MATCH)) ||
            caches.match(self.registration.scope, MATCH),
        ),
    );
    return;
  }
  // hashed assets: cache first
  event.respondWith(
    caches.match(req, MATCH).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
void BASE;
