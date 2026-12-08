/* Version en ligne (claude.ai) : vos rendez-vous et pense-bêtes sont gardés dans votre espace privé,
   pour les retrouver sur le téléphone et l'ordinateur. Ailleurs (Hostinger), ce fichier ne fait rien. */
(async () => {
  'use strict';
  const R = window.RDV;
  if (!R) return;
  // Vos tâches s'affichent tout de suite, même avant la réponse de votre espace (une seule fois par appareil)
  try {
    if (Array.isArray(window.RDV_SEED) && !R.getMemos().length && !localStorage.getItem('rdv.seeded')) {
      R.replaceMemos(window.RDV_SEED.map(m => ({ ...m })));
    }
    localStorage.setItem('rdv.seeded', '1');
    // Petites corrections du planning (ex. pas de travail le samedi), une seule fois
    if (Array.isArray(window.RDV_SEED_FIX) && localStorage.getItem('rdv.seedfix') !== '1') {
      let n = 0;
      for (const f of window.RDV_SEED_FIX) {
        const m = R.getMemos().find(x => x.id === f.id);
        if (m && Object.entries(f.when).every(([k, v]) => m[k] === v)) { Object.assign(m, f.set); n++; }
      }
      if (n) R.saveMemos();
      localStorage.setItem('rdv.seedfix', '1');
    }
  } catch {}

  if (!window.claude || typeof window.claude.use !== 'function') return;

  const status = document.createElement('p');
  status.className = 'sync muted';
  status.textContent = '☁️ Connexion à votre espace…';
  document.querySelector('.foot').prepend(status);
  const say = t => { status.textContent = t; };

  const NO_CLOUD = '📱 Votre espace en ligne ne répond pas ici — les données restent sur cet appareil. Pour tout retrouver, ouvrez le lien dans Safari ou Chrome.';
  const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  let db = null, user = null, uid = null;
  try { [db, user] = await late(Promise.all([window.claude.use('db'), window.claude.use('user')]), 12000); } catch {}
  try { uid = user ? await late(user.id(), 8000) : null; } catch {}
  if (!db || !uid) { say(NO_CLOUD); return; }

  const base = db.doc('data/users/' + uid + '/lists/main');
  const LISTS = {
    items: { col: base.collection('rdv'), get: R.getItems, put: R.replaceItems },
    memos: { col: base.collection('memos'), get: R.getMemos, put: R.replaceMemos },
  };
  if (R.getApps) LISTS.apps = { col: base.collection('apps'), get: R.getApps, put: R.replaceApps };
  // Même texte pour le même contenu, quel que soit l'ordre des champs
  const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
  const synced = { items: new Map(), memos: new Map(), apps: new Map() }; // id -> JSON déjà enregistré en ligne
  const ready = { items: false, memos: false, apps: false };
  const chains = new Map(); // une écriture à la fois par document
  let failed = false;

  function write(name, id, body) {
    const key = name + '/' + id;
    const run = () => (body === null ? LISTS[name].col.doc(id).delete() : LISTS[name].col.doc(id).set(body))
      .catch(e => {
        if (e && (e.code === 'invalid_argument' || e.code === 'revoked' || e.code === 'quota_exceeded')) {
          failed = true; say('⚠️ Enregistrement en ligne impossible — données gardées sur cet appareil');
        }
      });
    const p = (chains.get(key) || Promise.resolve()).then(run);
    chains.set(key, p);
  }

  function push(name, list) {
    if (!LISTS[name] || !ready[name] || failed) return;
    const seen = new Set();
    for (const it of list) {
      if (!it || !it.id) continue;
      seen.add(it.id);
      const json = canon(it);
      if (synced[name].get(it.id) !== json) { synced[name].set(it.id, json); write(name, it.id, JSON.parse(json)); }
    }
    for (const id of [...synced[name].keys()]) if (!seen.has(id)) { synced[name].delete(id); write(name, id, null); }
  }
  R.savers.push(push);

  function listen(name) {
    const L = LISTS[name];
    const timer = setTimeout(() => { if (!ready[name]) say(NO_CLOUD); }, 10000);
    L.col.onSnapshot(snap => {
      if (snap.metadata.fromCache) return; // attendre la vraie réponse avant de décider quoi que ce soit
      const remote = snap.docs.filter(d => d.exists).map(d => ({ ...d.data(), id: d.id }));
      if (!ready[name]) {
        clearTimeout(timer);
        ready[name] = true;
        if (!remote.length) {
          // Première fois : on envoie ce qui est déjà dans cet appareil
          push(name, L.get());
        } else {
          for (const it of remote) synced[name].set(it.id, canon(it));
          // Premier branchement de cet appareil : garder aussi ce qu'il avait déjà, sans rien perdre
          let first = false; try { first = !localStorage.getItem('rdv.cloud.joined'); } catch {}
          const ids = new Set(remote.map(it => it.id));
          const extra = first ? L.get().filter(it => it && it.id && !ids.has(it.id)) : [];
          L.put(extra.length ? [...remote, ...extra] : remote);
          if (extra.length) push(name, L.get());
        }
        if (ready.items && ready.memos) { try { localStorage.setItem('rdv.cloud.joined', '1'); } catch {} say('☁️ Enregistré dans votre espace — retrouvez tout sur vos autres appareils'); R.checkReminders(); }
        return;
      }
      if (snap.metadata.hasPendingWrites) return; // nos propres changements en cours
      // Changement venu d'un autre appareil
      const changed = remote.length !== L.get().length || remote.some(it => synced[name].get(it.id) !== canon(it));
      if (!changed) return;
      synced[name] = new Map(remote.map(it => [it.id, canon(it)]));
      L.put(remote);
    }, () => { clearTimeout(timer); say(NO_CLOUD); });
  }
  listen('items');
  listen('memos');
  if (LISTS.apps) listen('apps');
})();
