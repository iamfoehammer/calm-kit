const CACHE_NAME = 'calm-kit-v130';
const ASSETS = [
  // Use explicit files (avoid relying on directory URLs like "./").
  './index.html',
  './manifest.webmanifest',
  './sw.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

function toCacheKey(req){
  try{
    const url = new URL(req.url);
    // Map absolute URLs back to our relative cache keys (within this SW scope).
    // This keeps caching working even when Calm Kit is served from a subfolder.
    const scopeUrl = new URL(self.registration.scope);
    const scopePath = scopeUrl.pathname.endsWith('/') ? scopeUrl.pathname : (scopeUrl.pathname + '/');

    let relPath = url.pathname;
    if (relPath.startsWith(scopePath)) relPath = relPath.slice(scopePath.length);

    if (relPath === '' || relPath === 'index.html') return './index.html';
    return './' + relPath;
  }catch{
    return req;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    // Cache core assets.
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => {
      // First install: activate right away so offline works immediately.
      // Updates: stay waiting until the grownup taps Update in Settings.
      try{ if (!self.registration || !self.registration.active) self.skipWaiting(); }catch{}
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    // Only clean up Calm Kit caches. (Don't delete unrelated caches on the same origin.)
    caches.keys().then(keys => Promise.all(keys.map(k => ((k === CACHE_NAME || !String(k).startsWith('calm-kit-')) ? null : caches.delete(k)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  try{
    const data = event.data || {};
    if (data && data.type === 'SKIP_WAITING') self.skipWaiting();
  }catch{}
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const key = toCacheKey(req);

  const accept = (req.headers && req.headers.get && req.headers.get('accept')) ? (req.headers.get('accept') || '') : '';
  const wantsHtml = req.mode === 'navigate' || accept.includes('text/html') || req.destination === 'document';

  event.respondWith(
    (wantsHtml
      ? fetch(req).then((res) => {
          // Only cache successful navigations, avoid caching error pages.
          try{
            if (res && res.ok){
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
            }
          }catch{}
          return res;
        }).catch(() => caches.match('./index.html'))
      : caches.match(key).then((cached) => cached || fetch(req).then((res) => {
          // Only cache successful responses.
          try{
            if (res && res.ok){
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(key, copy));
            }
          }catch{}
          return res;
        }).catch(() => cached || caches.match(key))))
  );
});
