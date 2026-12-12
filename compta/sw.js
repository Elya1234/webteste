/* Compta Facile — fonctionnement hors connexion.
   Les fichiers du site sont gardés en cache ; les données, elles, sont dans le navigateur (localStorage). */
const CACHE = 'compta-facile-v2';
const FILES = [
  './', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  './css/app.css', './css/print.css',
  './js/config.js', './js/store.js', './js/engine.js', './js/ui.js', './js/cloud-config.js', './js/sync.js', './vendor/supabase-2.120.0.js', './js/einvoice.js',
  './js/pages-base.js', './js/pages-saisie.js', './js/pages-decl.js', './js/pages-compta.js', './js/app.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (pour avoir toujours la dernière version), cache si hors connexion.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
