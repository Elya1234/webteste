// Service worker : rend l'app installable (« Ajouter à l'écran d'accueil ») et l'ouvre même hors ligne.
// Les données des bots, elles, sont toujours lues en direct.
const CACHE = 'tradebots-v18';
const SHELL = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // seulement les pages de ce site (jamais l'API des bots, ni les autres adresses)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {                                          // réseau d'abord, copie en cache
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))
    .then(r => r || new Response('Pas de connexion internet. Réessaie dans un instant.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}}))));
});
