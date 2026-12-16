// Mes Rendez-vous — fonctionne même sans internet, et ouvre l'appli quand on touche un rappel.
const CACHE = 'rdv-v30';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'memos.js', 'cloud.js', 'icons.js', 'coach.js', 'planning.js', 'taches.js', 'voix.js', 'projet.js', 'rappels.js', 'journee.js', 'ui.js', 'seed.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (pour avoir les mises à jour), sinon la copie gardée en mémoire.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('ia.php')) return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.tag;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) { c.focus(); c.postMessage({ open: id }); return; }
    return self.clients.openWindow('./');
  }));
});
