// Service worker : mise en cache de l'application pour un fonctionnement 100 % hors ligne.
const CACHE = 'diag-maths-v1-lot1';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './css/app.css', './icons/icon.svg',
  './js/main.js', './js/util.js', './js/db.js', './js/store.js', './js/importer.js', './js/xlsx-reader.js', './js/backup.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok && new URL(e.request.url).origin === location.origin) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match('./index.html'))));
});
