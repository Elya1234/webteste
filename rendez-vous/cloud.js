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
  const chip = (state, text) => R.saveChip && R.saveChip(state, text);
  chip('wait', 'Connexion…');

  const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  // Espace en ligne injoignable : on le dit clairement en haut de l'écran
  function noCloud() {
    say('📱 Votre espace en ligne ne répond pas ici.');
    chip('warn', 'Pas enregistré en ligne');
    if (document.getElementById('cloud-warn')) return;
    const w = document.createElement('div');
    w.id = 'cloud-warn'; w.className = 'cloud-warn';
    w.innerHTML = `<b>Attention : ici, vos changements risquent de ne pas être gardés.</b><span>Pour que tout reste enregistré, utilisez l’icône « Mes RDV » installée sur votre téléphone, ou ouvrez ce lien dans Safari ou Chrome.</span><button type="button" aria-label="Fermer">✕</button>`;
    w.querySelector('button').onclick = () => w.remove();
    document.querySelector('header.top').after(w);
  }
  let db = null, user = null, uid = null;
  try { [db, user] = await late(Promise.all([window.claude.use('db'), window.claude.use('user')]), 12000); } catch {}
  try { uid = user ? await late(user.id(), 8000) : null; } catch {}
  if (!db || !uid) return noCloud();

  const base = db.doc('data/users/' + uid + '/lists/main');
  const LISTS = {
    items: { col: base.collection('rdv'), get: R.getItems, put: R.replaceItems },
    memos: { col: base.collection('memos'), get: R.getMemos, put: R.replaceMemos },
  };
  if (R.getApps) LISTS.apps = { col: base.collection('apps'), get: R.getApps, put: R.replaceApps };
  const NAMES = Object.keys(LISTS);
  // Même texte pour le même contenu, quel que soit l'ordre des champs
  const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);

  // Ce que le serveur a confirmé, gardé sur l'appareil : sert à savoir ce qui a changé ici depuis
  const KKEY = 'rdv.cloud.known.v1';
  let known = {}; try { known = JSON.parse(localStorage.getItem(KKEY) || '{}') || {}; } catch {}
  for (const n of NAMES) known[n] = known[n] || {};
  const saveKnown = () => { try { localStorage.setItem(KKEY, JSON.stringify(known)); } catch {} };
  const inflight = { items: new Map(), memos: new Map(), apps: new Map() }; // id -> texte en cours d'envoi
  const ready = { items: false, memos: false, apps: false };
  const chains = new Map();
  let pending = 0, retryT = null, lastErr = false;

  const refresh = () => {
    if (pending) return chip('wait', 'Enregistrement…');
    if (lastErr) return chip('warn', 'Pas encore enregistré en ligne — nouvel essai…');
    const d = new Date();
    chip('ok', 'Enregistré'); say(`☁️ Tout est enregistré dans votre espace (${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')})`);
  };

  function write(name, id, json) {
    const key = name + '/' + id;
    inflight[name].set(id, json); pending++; refresh();
    const run = () => (json === null ? LISTS[name].col.doc(id).delete() : LISTS[name].col.doc(id).set(JSON.parse(json)))
      .then(() => {
        if (json === null) delete known[name][id]; else known[name][id] = json;
        saveKnown(); lastErr = false;
      }, () => {
        lastErr = true;
        clearTimeout(retryT); retryT = setTimeout(() => NAMES.forEach(n => push(n, LISTS[n].get())), 15000);
      })
      .finally(() => { if (inflight[name].get(id) === json) inflight[name].delete(id); pending--; refresh(); });
    const p = (chains.get(key) || Promise.resolve()).then(run);
    chains.set(key, p);
  }

  // Envoie ce qui a changé sur cet appareil par rapport à ce que le serveur a confirmé
  function push(name, list) {
    if (!LISTS[name] || !ready[name]) return;
    const seen = new Set();
    for (const it of list) {
      if (!it || !it.id) continue;
      seen.add(it.id);
      const json = canon(it);
      if (known[name][it.id] !== json && inflight[name].get(it.id) !== json) write(name, it.id, json);
    }
    for (const id of Object.keys(known[name])) if (!seen.has(id) && inflight[name].get(id) !== null) write(name, id, null);
  }
  R.savers.push(push);

  // Fusion à trois : ce qui a changé ici depuis le dernier enregistrement gagne, le reste vient du serveur
  function merge(name, remote) {
    const K = known[name], local = new Map(LISTS[name].get().filter(x => x && x.id).map(x => [x.id, x]));
    const rem = new Map(remote.map(x => [x.id, x]));
    const ids = new Set([...local.keys(), ...rem.keys(), ...Object.keys(K)]);
    const out = [];
    for (const id of ids) {
      const l = local.get(id), lj = l ? canon(l) : undefined, kj = K[id];
      if (lj !== kj) { if (l) out.push(l); }        // modifié ou effacé ici : on garde la version de cet appareil
      else if (rem.has(id)) out.push(rem.get(id));  // sinon : la version en ligne (peut venir d'un autre appareil)
    }
    known[name] = Object.fromEntries(remote.map(x => [x.id, canon(x)])); saveKnown();
    // garder l'ordre de cet appareil, les nouveautés à la fin
    const order = [...local.keys()];
    out.sort((a, b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
    return out;
  }

  function listen(name) {
    const L = LISTS[name];
    const timer = setTimeout(() => { if (!ready[name]) noCloud(); }, 12000);
    L.col.onSnapshot(snap => {
      if (snap.metadata.fromCache) return; // attendre la vraie réponse
      const remote = snap.docs.filter(d => d.exists).map(d => ({ ...d.data(), id: d.id }));
      if (!ready[name]) {
        clearTimeout(timer);
        let joined = false; try { joined = !!localStorage.getItem('rdv.cloud.joined'); } catch {}
        let list;
        if (!joined && !Object.keys(known[name]).length) {
          // Tout premier branchement de cet appareil : on garde ce qu'il y a des deux côtés
          const ids = new Set(remote.map(it => it.id));
          list = [...remote, ...L.get().filter(it => it && it.id && !ids.has(it.id))];
          known[name] = Object.fromEntries(remote.map(x => [x.id, canon(x)])); saveKnown();
        } else list = merge(name, remote);
        ready[name] = true;
        L.put(list);
        push(name, L.get());
        if (NAMES.every(n => ready[n] || (n === 'apps'))) {
          try { localStorage.setItem('rdv.cloud.joined', '1'); } catch {}
          const w = document.getElementById('cloud-warn'); if (w) w.remove();
          refresh(); R.checkReminders();
        }
        return;
      }
      if (snap.metadata.hasPendingWrites) return; // nos propres changements en cours
      const list = merge(name, remote);
      const now = L.get();
      if (list.length === now.length && list.every((x, i) => now[i] && canon(x) === canon(now[i]))) return;
      L.put(list);
      push(name, L.get());
    }, () => { clearTimeout(timer); noCloud(); });
  }
  NAMES.forEach(listen);
  // Avant de quitter l'appli : dernier envoi
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') NAMES.forEach(n => push(n, LISTS[n].get())); });
})();
