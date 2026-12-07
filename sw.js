// Service worker : mise en cache de l'application pour un fonctionnement 100 % hors ligne.
const CACHE = 'diag-maths-v3-lot3';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './css/app.css', './icons/icon.svg',
  './js/main.js', './js/util.js', './js/db.js', './js/store.js', './js/importer.js', './js/xlsx-reader.js', './js/backup.js', './js/events.js', './js/identities.js', './js/roster.js', './js/grid.js', './js/ui.js', './js/views-grid.js', './js/views-correction.js', './js/analysis.js', './js/crypto-vault.js', './data/grille-pilote-2ac.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Réseau d'abord (toujours la dernière version en ligne), cache en secours (hors ligne). Délai max 4 s avant de se rabattre sur le cache.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(e.request, { signal: ctrl.signal, cache: 'no-cache' }); clearTimeout(t);
      if (r.ok) { const c = await caches.open(CACHE); c.put(e.request, r.clone()); }
      return r;
    } catch { return (await caches.match(e.request, { ignoreSearch: true })) || (await caches.match('./index.html')); }
  })());
});
