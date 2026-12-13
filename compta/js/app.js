/* =====================================================================
   Compta Facile — démarrage : installation (application), hors ligne,
   synchronisation.
   ===================================================================== */
'use strict';

const AppInstall = {
  prompt: null,
  get standalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || !!window.Capacitor; },
  ios: /iphone|ipad|ipod/i.test(navigator.userAgent),
  html() {
    if (this.standalone) return '';
    if (this.prompt) return '<button class="btn small install" data-act="installApp">📲 Installer l\'application</button>';
    if (this.ios && location.protocol.startsWith('http')) return '<button class="btn small install" data-act="installIOS">📲 Installer sur l\'iPhone</button>';
    return '';
  },
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); AppInstall.prompt = e; if (Store.c) UI.renderNav(); });
window.addEventListener('appinstalled', () => { AppInstall.prompt = null; UI.toast('Application installée !'); if (Store.c) UI.renderNav(); });
Actions.installApp = async () => { if (!AppInstall.prompt) return; AppInstall.prompt.prompt(); await AppInstall.prompt.userChoice; AppInstall.prompt = null; UI.renderNav(); };
Actions.installIOS = () => UI.modal({ titre: 'Installer sur iPhone / iPad', body: '<ol class="steps"><li>Ouvrez ce site dans <b>Safari</b>.</li><li>Touchez le bouton <b>Partager</b> (carré avec une flèche).</li><li>Choisissez <b>« Sur l\'écran d\'accueil »</b>, puis <b>Ajouter</b>.</li></ol><p>L\'icône Compta Facile apparaît sur votre écran d\'accueil et s\'ouvre comme une application, même sans connexion.</p>', footer: '<button class="btn" data-act="closeModal">Compris</button>' });

// Fonctionnement hors connexion (uniquement sur un site en https ou en local)
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !window.Capacitor) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* aperçu sans service worker */ }));
}
window.addEventListener('online', () => { document.body.classList.remove('offline'); if (typeof Sync !== 'undefined') Sync.planifier(500); });
window.addEventListener('offline', () => { document.body.classList.add('offline'); UI.toast('Vous êtes hors connexion : tout continue de fonctionner, la synchronisation reprendra plus tard.', 'ok', 5000); });

// on lit d'abord les justificatifs rangés sur l'appareil, puis on affiche
Coffre.charger().then(() => {
  Store.load();
  if (typeof Sync !== 'undefined') Sync.lireSession();
  UI.render();
  if (typeof Sync !== 'undefined') Sync.init().then(() => { if (typeof Banque !== 'undefined') Banque.auto(); });
});
