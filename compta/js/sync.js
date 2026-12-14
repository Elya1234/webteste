/* =====================================================================
   Compta Facile — comptes utilisateurs et base de données en ligne
   (serveur PHP + MySQL sur l'hébergement Hostinger, dossier api/).
   - Les données restent d'abord dans l'appareil (fonctionne hors connexion).
   - Connecté, chaque modification est enregistrée en ligne quelques secondes après.
   - Chaque version est gardée dans l'historique : on peut revenir en arrière.
   - Ouvert sur un autre appareil, le site récupère la dernière version.
   - Si deux appareils ont modifié en même temps, l'utilisateur choisit (ou fusionne).
   ===================================================================== */
'use strict';

const SESSION_KEY = 'compta-facile-session';

const Sync = {
  user: null, jeton: null, etat: 'off', // off | ok | busy | err
  message: '', timer: null, applying: false, hashes: new Map(), enCours: null,

  /* Adresse du serveur : même site en ligne, adresse complète dans l'application mobile */
  get api() {
    const c = window.COMPTA_CLOUD || {};
    if (c.api) return c.api.replace(/\/?$/, '/');
    if (/^https?:$/.test(location.protocol) && !U.native() && !/^(localhost|127\.)/.test(location.hostname)) return new URL('api/', location.href).href;
    return 'https://compta.corpushovdjo.com/api/';
  },
  get configure() { return true; },
  get meta() { Store.data.sync = Store.data.sync || { version: 0, dirty: false, last: null, userId: null, justifs: [] }; return Store.data.sync; },
  appareil() { const ua = navigator.userAgent; return (U.native() ? 'Application ' : '') + (/iphone|ipad/i.test(ua) ? 'iPhone/iPad' : /android/i.test(ua) ? 'Android' : /mac/i.test(ua) ? 'Mac' : /win/i.test(ua) ? 'Windows' : /linux/i.test(ua) ? 'Linux' : 'Navigateur'); },

  /* Appel au serveur */
  async appel(r, corps, opts = {}) {
    const h = { 'Content-Type': 'application/json' };
    if (Sync.jeton) h['X-Compta-Token'] = Sync.jeton;
    let res;
    try {
      res = await fetch(Sync.api + '?r=' + r + (opts.qs || ''), { method: corps === undefined ? 'GET' : 'POST', headers: h, body: corps === undefined ? undefined : JSON.stringify(corps), cache: 'no-store' });
    } catch (e) { throw Object.assign(new Error('Connexion au serveur impossible : vérifiez votre réseau.'), { reseau: true }); }
    let d = {}; try { d = await res.json(); } catch (e) { d = { erreur: 'Réponse du serveur illisible (' + res.status + ').' }; }
    if (res.status === 401 && Sync.jeton && !opts.sansDeconnexion) { Sync.oublierSession(); UI.toast('Votre connexion a expiré : reconnectez-vous.', 'error', 6000); Sync.maj(); }
    if (!res.ok && !(res.status === 409 && d.justificatifs_manquants)) throw Object.assign(new Error(d.erreur || ('Erreur ' + res.status)), { status: res.status, d });
    return d;
  },

  /* Connexion avec double authentification : le serveur peut demander le code à 6 chiffres */
  async appelAvecCode(r, corps) {
    let res = await Sync.appel(r, corps);
    while (res && res.deuxieme_facteur) {
      const code = await Sync.demanderCode(res.erreur2fa);
      if (!code) throw new Error('Connexion annulée : le code de l\'application est demandé.');
      try { res = await Sync.appel(r, Object.assign({}, corps, { code })); }
      catch (e) { if (e.d && e.d.deuxieme_facteur) res = { deuxieme_facteur: true, erreur2fa: e.message }; else throw e; }
    }
    return res;
  },
  demanderCode(erreur) {
    return new Promise(fini => {
      let rendu = false;
      const fin = v => { if (!rendu) { rendu = true; fini(v); } };
      UI.modal({
        titre: 'Code de sécurité',
        body: `<p>Ouvrez votre application d'authentification (Google Authenticator, Microsoft Authenticator…) et tapez le code à <b>6 chiffres</b> affiché pour « Compta Facile ».</p>
          ${erreur ? `<p class="tag neg">${U.esc(erreur)}</p>` : ''}
          <form id="tfaForm" class="form"><label>Code<input name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" placeholder="123 456" maxlength="9" spellcheck="false" required></label></form>
          <p class="hint">Téléphone perdu ? Tapez un de vos <b>codes de secours</b> (format ABCD-1234) : chacun ne sert qu'une fois.</p>`,
        footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><span class="spacer"></span><button class="btn" id="tfaOk">Valider</button>',
        onOpen: m => {
          const f = m.querySelector('#tfaForm'); const inp = f.querySelector('input');
          const ok = e => { if (e) e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; } fin(v); UI.close(); };
          f.addEventListener('submit', ok); m.querySelector('#tfaOk').addEventListener('click', ok);
          setTimeout(() => inp.focus(), 50);
          const t = setInterval(() => { if (!document.body.contains(m)) { clearInterval(t); fin(null); } }, 300);
        },
      });
    });
  },

  garderSession(s) { Sync.jeton = s.jeton; Sync.user = s.utilisateur; localStorage.setItem(SESSION_KEY, JSON.stringify({ jeton: s.jeton, utilisateur: s.utilisateur })); },
  oublierSession() { Sync.jeton = null; Sync.user = null; localStorage.removeItem(SESSION_KEY); Sync.etat = 'off'; if (typeof Banque !== 'undefined') { Banque.etat = null; Banque.liste = null; localStorage.removeItem(BANQUE_CACHE); } },

  /* Relit la session gardée sur l'appareil (avant le premier affichage) */
  lireSession() {
    let s = null; try { s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { /* rien */ }
    if (s && s.jeton) { Sync.jeton = s.jeton; Sync.user = s.utilisateur; return true; }
    return false;
  },
  async init() {
    if (!Sync._ecoute) {
      Sync._ecoute = true;
      Store.listeners.push(() => { if (!Sync.applying && Sync.user) { Sync.meta.dirty = true; Sync.planifier(); } });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Sync.user) Sync.tirer(false); });
      window.addEventListener('online', () => { if (Sync.user) Sync.tirer(false); });
    }
    if (Sync.lireSession()) await Sync.tirer(true);
    else { Sync.etat = 'off'; Sync.maj(); }
  },

  maj() { if (Store.c) { UI.renderNav(); if (['compte', 'donnees'].includes(UI.route.page) && !document.querySelector('.view form input:focus')) UI.refresh(); } },
  planifier(ms = 2500) { clearTimeout(Sync.timer); Sync.timer = setTimeout(() => Sync.pousser(), ms); },

  donnees() { const d = Object.assign({}, Store.data); delete d.sync; if (typeof Rappels !== 'undefined') d.rappels = Rappels.calculer(); return JSON.parse(JSON.stringify(d, (k, v) => v === Infinity ? null : v)); },

  /* Les justificatifs déjà enregistrés en ligne ne sont pas renvoyés à chaque fois */
  async empreinte(s) {
    if (Sync.hashes.has(s)) return Sync.hashes.get(s);
    if (!(window.crypto && crypto.subtle)) return null;
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    const h = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    Sync.hashes.set(s, h); return h;
  },
  async alleger(data) {
    const connus = new Set(Sync.meta.justifs || []);
    for (const c of Object.values(data.companies || {})) for (const o of (c.operations || [])) {
      if (o.justif && typeof o.justif.data === 'string' && o.justif.data.startsWith('data:')) {
        const h = o.justif.h || await Sync.empreinte(o.justif.data);
        if (h && connus.has(h)) o.justif.data = 'ref:' + h;
      } else if (o.justif && !o.justif.data && o.justif.h && connus.has(o.justif.h)) {
        o.justif.data = 'ref:' + o.justif.h; // fichier absent de cet appareil mais déjà en ligne
      }
    }
    return data;
  },

  appliquer(data, version) {
    Sync.applying = true;
    const meta = Object.assign({}, Sync.meta, { version, dirty: false, last: new Date().toISOString(), userId: Sync.user.id });
    Store.utiliser(Object.assign({}, data, { sync: meta }));
    Store.save();
    Sync.applying = false;
    UI.render();
  },

  /* Récupère la version en ligne si elle est plus récente */
  async tirer(premier) {
    if (!Sync.user) return;
    if (!navigator.onLine) { Sync.etat = 'err'; Sync.message = 'Hors connexion : envoi dès le retour du réseau.'; Sync.maj(); return; }
    Sync.etat = 'busy'; Sync.maj();
    try {
      const m = Sync.meta;
      const v = await Sync.appel('version');
      const autreCompte = m.userId && m.userId !== Sync.user.id;
      if (!v.version) {
        // premier envoi : les données de cet appareil deviennent celles du compte
        if (autreCompte) { localStorage.removeItem(DB_KEY); Coffre.vider(); Store.load(); UI.render(); }
        Object.assign(Sync.meta, { version: 0, userId: Sync.user.id, dirty: true, justifs: [] });
        await Sync.pousser();
        return;
      }
      if (premier && (autreCompte || (!m.userId && Store.companies().length))) {
        const { espace } = await Sync.appel('donnees');
        Sync.etat = 'ok'; Sync.maj();
        if (autreCompte) { Sync.appliquer(espace.data, espace.version); UI.toast('Données de votre compte chargées.'); return; }
        return Sync.choisir(espace, 'Cet appareil contient déjà des données qui ne sont pas encore liées à votre compte.');
      }
      if (v.version > m.version) {
        const { espace } = await Sync.appel('donnees');
        if (m.dirty) { Sync.etat = 'ok'; Sync.maj(); return Sync.choisir(espace, 'Vos données ont été modifiées sur cet appareil ET sur un autre appareil.'); }
        Sync.appliquer(espace.data, espace.version);
        if (!premier) UI.toast('Données mises à jour depuis votre compte.');
      } else if (m.dirty) { await Sync.pousser(); return; }
      Sync.etat = 'ok'; Sync.message = ''; Sync.maj();
    } catch (e) { Sync.etat = Sync.user ? 'err' : 'off'; Sync.message = e.message || String(e); Sync.maj(); }
  },

  /* Envoie les modifications locales */
  async pousser() {
    if (!Sync.user || !Sync.meta.dirty) return;
    if (Sync.enCours) { Sync.planifier(1500); return; }
    if (!navigator.onLine) { Sync.etat = 'err'; Sync.message = 'Hors connexion : envoi dès le retour du réseau.'; Sync.maj(); return; }
    Sync.etat = 'busy'; Sync.maj();
    let conflit = false;
    Sync._envoye = Sync.donnees();
    Sync.enCours = (async () => {
      const m = Sync.meta;
      for (let essai = 0; essai < 2; essai++) {
        const data = await Sync.alleger(Sync.donnees());
        const r = await Sync.appel('enregistrer', { data, version: m.version || 0, appareil: Sync.appareil() });
        if (r.justificatifs_manquants) { m.justifs = []; continue; } // on renvoie les justificatifs en entier
        if (r.conflit) { conflit = true; return; }
        Sync.applying = true;
        Object.assign(m, { version: r.version, last: new Date().toISOString(), userId: Sync.user.id, justifs: r.justificatifs || [] });
        // si rien n'a changé pendant l'envoi, tout est enregistré
        if (JSON.stringify(Sync.donnees()) === JSON.stringify(Sync._envoye)) m.dirty = false;
        Store.save();
        Sync.applying = false;
        Sync.etat = 'ok'; Sync.message = '';
        return;
      }
      throw new Error('Justificatifs non enregistrés : réessayez.');
    })();
    try { await Sync.enCours; }
    catch (e) {
      Sync.applying = false;
      Sync.etat = Sync.user ? 'err' : 'off';
      Sync.message = e.status === 413 ? 'Données trop volumineuses : retirez des justificatifs anciens (après les avoir téléchargés).' : (e.message || String(e));
    }
    Sync.enCours = null;
    if (conflit) return Sync.tirer(false);
    if (Sync.meta.dirty && Sync.etat === 'ok') Sync.planifier(500);
    Sync.maj();
  },

  choisir(distant, raison) {
    const nbLocal = Store.companies().reduce((a, c) => a + c.operations.length, 0);
    const nbDist = Object.values((distant.data && distant.data.companies) || {}).reduce((a, c) => a + (c.operations || []).length, 0);
    UI.modal({
      titre: 'Quelles données garder ?',
      body: `<p>${U.esc(raison)}</p>
        <div class="cards-choice">
          <label class="choice"><input type="radio" name="garder" value="fusion" checked><span><b>Fusionner les deux (conseillé)</b><small>Garde toutes les opérations, factures et entreprises des deux côtés</small></span></label>
          <label class="choice"><input type="radio" name="garder" value="distant"><span><b>Celles de mon compte en ligne</b><small>Modifiées le ${new Date(distant.modifie_le).toLocaleString('fr-FR')}${distant.appareil ? ' (' + U.esc(distant.appareil) + ')' : ''} · ${nbDist} opération(s)</small></span></label>
          <label class="choice"><input type="radio" name="garder" value="local"><span><b>Celles de cet appareil</b><small>${nbLocal} opération(s) · elles deviendront la nouvelle version du compte</small></span></label>
        </div><p class="hint">Quel que soit votre choix, l'ancienne version reste dans l'historique en ligne (page « Base de données ») : rien n'est perdu.</p>`,
      footer: '<button class="btn ghost" data-act="backup">Sauvegarder cet appareil</button><span class="spacer"></span><button class="btn" id="syncOk">Valider</button>',
      onOpen: m => m.querySelector('#syncOk').onclick = async () => {
        const g = m.querySelector('[name=garder]:checked').value; UI.close();
        if (g === 'fusion') { const fus = Sync.fusion(Sync.donnees(), distant.data); Sync.appliquer(fus, distant.version); Object.assign(Sync.meta, { dirty: true }); await Sync.pousser(); UI.toast('Données fusionnées et enregistrées.'); return; }
        if (g === 'distant') { Sync.appliquer(distant.data, distant.version); UI.toast('Données du compte chargées.'); }
        else { Object.assign(Sync.meta, { version: distant.version, dirty: true, userId: Sync.user.id }); await Sync.pousser(); UI.toast('Données de cet appareil enregistrées sur votre compte.'); }
      },
    });
  },

  /* Fusion : union par identifiant (en cas de doublon, la version de cet appareil l'emporte) */
  fusion(local, distant) {
    const out = JSON.parse(JSON.stringify(distant || {}));
    out.companies = out.companies || {};
    const union = (a = [], b = [], key = x => x.id) => { const m = new Map(); a.forEach(x => m.set(key(x), x)); b.forEach(x => m.set(key(x), x)); return [...m.values()]; };
    Object.values(local.companies || {}).forEach(lc => {
      const dc = out.companies[lc.id];
      if (!dc) { out.companies[lc.id] = lc; return; }
      dc.info = lc.info; dc.ouverture = lc.ouverture;
      dc.operations = union(dc.operations, lc.operations);
      dc.factures = union(dc.factures, lc.factures);
      dc.immos = union(dc.immos, lc.immos);
      dc.declarations = union(dc.declarations, lc.declarations, d => d.type + d.debut + d.fin);
      dc.rules = union(dc.rules, lc.rules, r => r.type + r.mots);
      dc.checklist = Object.assign({}, dc.checklist, lc.checklist);
    });
    out.currentId = local.currentId || out.currentId;
    return out;
  },

  badge() {
    if (!Sync.user) return '<a class="sync-badge" href="#/compte"><i></i>Se connecter pour tout sauvegarder en ligne</a>';
    const t = { ok: 'Enregistré en ligne', busy: 'Enregistrement…', err: 'À enregistrer', off: 'Hors ligne' }[Sync.etat] || '';
    return `<a class="sync-badge ${Sync.etat === 'ok' ? 'on' : Sync.etat}" href="#/donnees" title="${U.esc(Sync.message)}"><i></i>${t} · ${U.esc(Sync.user.email)}</a>`;
  },

  async connecte(s, message) {
    Sync.garderSession(s);
    UI.toast(message || 'Connecté.');
    await Sync.tirer(true);
    setTimeout(() => UI.go('#/accueil'), 200);
    if (typeof Banque !== 'undefined') Banque.auto();
  },
};

const octets = n => n > 1073741824 ? U.nb(n / 1073741824, 1) + ' Go' : n > 1048576 ? U.nb(n / 1048576, 1) + ' Mo' : n > 1024 ? U.nb(n / 1024, 0) + ' Ko' : n + ' o';

/* ---------- Page « Mon compte » ---------- */
Pages.compte = {
  titre: 'Mon compte', menu: 'Mon compte',
  aide: `<p>Avec un compte, <b>toutes vos données sont enregistrées dans votre base de données en ligne</b> et vous les retrouvez sur tous vos appareils (ordinateur, téléphone, application).</p>
    <ul><li>Chaque modification est enregistrée automatiquement quelques secondes après.</li>
    <li><b>Chaque version est gardée</b> : vous pouvez revenir en arrière à tout moment (page « Base de données »).</li>
    <li>Le site continue de fonctionner <b>hors connexion</b> : les modifications sont envoyées au retour du réseau.</li>
    <li>Votre mot de passe est chiffré : personne ne peut le lire, et chaque compte ne voit que ses propres données.</li></ul>`,
  render(params) {
    if (params.reset && params.reset.length === 64) {
      return `<div class="card auth-box"><h3>Choisir un nouveau mot de passe</h3><form id="resetForm" class="form"><label>Nouveau mot de passe (8 caractères minimum)<input type="password" name="pwd" minlength="8" autocomplete="new-password" required></label><label>Confirmer<input type="password" name="pwd2" minlength="8" autocomplete="new-password" required></label><div class="actions"><button class="btn">Enregistrer et me connecter</button></div></form></div>`;
    }
    if (!Sync.user && params.mode === 'code') {
      return `<div class="card auth-box"><h3>Se connecter avec un code</h3>
        <p>Sur l'appareil déjà connecté, ouvrez <b>Mon compte</b> › <b>Connecter un autre appareil</b> : un code de 8 caractères s'affiche.</p>
        <form id="codeForm" class="form"><label>Code de connexion<input name="code" class="code-input" placeholder="ABCD-EFGH" maxlength="9" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required></label>
        <div class="actions"><button class="btn">Se connecter</button><a href="#/compte" class="link">Retour</a></div></form></div>`;
    }
    if (!Sync.user) {
      const mode = params.mode || 'login';
      return `<div class="card auth-box"><div class="tabs"><a href="#/compte" class="${mode === 'login' ? 'on' : ''}">Se connecter</a><a href="#/compte?mode=signup" class="${mode === 'signup' ? 'on' : ''}">Créer un compte</a></div>
        <form id="authForm" class="form" data-mode="${mode}">
          <label>Adresse e-mail<input type="email" name="email" autocomplete="email" required></label>
          ${mode !== 'forgot' ? `<label>Mot de passe${mode === 'signup' ? ' (8 caractères minimum)' : ''}<input type="password" name="pwd" minlength="${mode === 'signup' ? 8 : 1}" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" required></label>` : ''}
          ${mode === 'signup' ? '<label>Confirmer le mot de passe<input type="password" name="pwd2" minlength="8" autocomplete="new-password" required></label>' : ''}
          <div class="actions"><button class="btn">${mode === 'signup' ? 'Créer mon compte' : mode === 'forgot' ? 'Recevoir un lien par e-mail' : 'Se connecter'}</button>${mode === 'login' ? '<a href="#/compte?mode=forgot" class="link">Mot de passe oublié ?</a><a href="#/compte?mode=code" class="link">J\'ai un code de connexion</a>' : mode === 'forgot' ? '<a href="#/compte" class="link">Retour</a>' : ''}</div>
          ${mode === 'signup' && Store.companies().length ? '<p class="hint">Les données déjà présentes sur cet appareil seront enregistrées sur votre nouveau compte.</p>' : ''}
          ${mode === 'signup' ? '<p class="hint">Notez bien votre mot de passe : il est chiffré, personne ne peut le retrouver (seulement le remplacer par e-mail).</p>' : ''}
        </form></div>
        <div class="card"><h3>Pourquoi créer un compte ?</h3><ul class="checks"><li>Toutes vos données dans une vraie base de données en ligne</li><li>Chaque version gardée : rien n'est jamais perdu</li><li>Les mêmes données sur l'ordinateur, le téléphone et l'application</li><li>Vos justificatifs (photos, PDF) sauvegardés aussi</li></ul></div>`;
    }
    const m = Sync.meta;
    return `<div class="card"><h3>Connecté : ${U.esc(Sync.user.email)}</h3>
      <p>État : <b>${{ ok: '✓ Tout est enregistré en ligne', busy: 'Enregistrement en cours…', err: 'Problème : ' + U.esc(Sync.message), off: 'Hors ligne' }[Sync.etat] || ''}</b></p>
      <p class="muted">Dernier enregistrement : ${m.last ? new Date(m.last).toLocaleString('fr-FR') : 'jamais'} · version ${m.version}${m.dirty ? ' · modifications en attente d\'envoi' : ''}</p>
      <div class="actions"><button class="btn" data-act="syncNow">Enregistrer maintenant</button><a class="btn ghost" href="#/donnees">Voir ma base de données</a><button class="btn ghost" data-act="logout">Se déconnecter</button></div></div>
      <div class="grid2">
        <div class="card"><h3>Changer de mot de passe</h3><form id="pwdForm" class="form"><label>Mot de passe actuel<input type="password" name="actuel" autocomplete="current-password" required></label><label>Nouveau mot de passe<input type="password" name="nouveau" minlength="8" autocomplete="new-password" required></label><div class="actions"><button class="btn ghost">Modifier</button></div></form><p class="hint">Les autres appareils seront déconnectés.</p></div>
        <div class="card"><h3>Appareils connectés</h3><div id="sessList" class="muted">Chargement…</div><div class="actions"><button class="btn ghost small" data-act="logoutOthers">Déconnecter les autres appareils</button></div></div>
      </div>
      <div class="card device-card"><div class="dc-ico">📱</div><div><h3>Connecter un autre appareil</h3><p>Téléphone, tablette, autre ordinateur : affichez un code ici, puis tapez-le sur l'autre appareil (Mon compte › « J'ai un code de connexion »). Pas besoin de retaper l'e-mail ni le mot de passe.</p>
        <div class="actions"><button class="btn" data-act="codeAppareil">Afficher un code</button></div></div></div>
      <div class="card device-card"><div class="dc-ico">🔐</div><div><h3>Double authentification</h3>
        <p>En plus du mot de passe, un code à 6 chiffres donné par une application sur votre téléphone (Google Authenticator, Microsoft Authenticator, 1Password…). Même si quelqu'un vole votre mot de passe, il ne peut pas ouvrir votre compta ni votre banque.</p>
        <div id="tfaEtat" class="muted">Chargement…</div></div></div>
      <div class="card device-card"><div class="dc-ico mail">📧</div><div><h3>Rappels par e-mail</h3>
        <p>Chaque matin, le site vérifie vos échéances et vous écrit à <b>${U.esc(Sync.user.email)}</b> : <b>7 jours avant</b> chaque déclaration, <b>la veille</b>, puis <b>en cas de retard</b>. Aussi : clients en retard de paiement et accord bancaire à renouveler. Un seul e-mail récapitulatif, jamais deux fois le même rappel.</p>
        <label class="check big-check"><input type="checkbox" data-change="rappelsActifs" ${Rappels.actifs() ? 'checked' : ''}> Recevoir les rappels par e-mail</label>
        <div class="actions"><button class="btn ghost small" data-act="rappelsTest">M'envoyer un e-mail de test</button></div></div></div>
      <div class="card danger-zone"><h3>Supprimer mon compte</h3><p>Efface définitivement votre compte et toutes les données enregistrées en ligne (historique et justificatifs compris). Téléchargez d'abord une sauvegarde.</p><button class="btn ghost small danger" data-act="deleteAccount">Supprimer mon compte…</button></div>`;
  },
  after(params) {
    const sl = document.getElementById('sessList');
    if (sl) Sync.appel('sessions').then(r => { sl.classList.remove('muted'); sl.innerHTML = `<ul class="plain">${r.sessions.map(s => `<li><b>${U.esc(s.appareil || 'Appareil')}</b>${s.celle_ci ? ' <span class="tag ok">cet appareil</span>' : ''}<br><small class="muted">dernière activité ${new Date(s.vu_le).toLocaleString('fr-FR')}</small></li>`).join('')}</ul>`; }).catch(e => { sl.textContent = e.message; });
    const te = document.getElementById('tfaEtat');
    if (te) Sync.appel('securite_etat').then(r => {
      te.classList.remove('muted');
      te.innerHTML = r.actif
        ? `<p><span class="tag ok">✓ Activée</span> depuis le ${new Date(r.depuis).toLocaleDateString('fr-FR')} · ${r.codes_restants} code${r.codes_restants > 1 ? 's' : ''} de secours restant${r.codes_restants > 1 ? 's' : ''}</p>${r.codes_restants < 3 ? '<p class="hint">Il vous reste peu de codes de secours : régénérez-les (bouton « Changer de téléphone »).</p>' : ''}<div class="actions"><button class="btn ghost small" data-act="tfaActiver">Changer de téléphone / nouveaux codes</button><button class="btn ghost small danger" data-act="tfaDesactiver">Désactiver</button></div>`
        : `<p><span class="tag">Non activée</span> — recommandé, surtout si la banque est connectée.</p><div class="actions"><button class="btn" data-act="tfaActiver">Activer (2 minutes)</button></div>`;
    }).catch(e => { te.textContent = e.message; });
    const pf = document.getElementById('pwdForm');
    if (pf) pf.addEventListener('submit', async e => { e.preventDefault(); const d = UI.formData(pf); try { await Sync.appel('mot_de_passe', { actuel: d.actuel, nouveau: d.nouveau }); UI.toast('Mot de passe modifié.'); pf.reset(); UI.refresh(); } catch (err) { UI.toast(err.message, 'error', 6000); } });
    const cf = document.getElementById('codeForm');
    if (cf) {
      const inp = cf.querySelector('[name=code]');
      inp.addEventListener('input', () => { const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); inp.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v; });
      setTimeout(() => inp.focus(), 50);
      cf.addEventListener('submit', async e => {
        e.preventDefault(); const b = cf.querySelector('button'); b.disabled = true;
        try { const s = await Sync.appel('connexion_code', { code: inp.value, appareil: Sync.appareil() }); await Sync.connecte(s, 'Connecté : vos données arrivent sur cet appareil.'); }
        catch (err) { UI.toast(err.message, 'error', 7000); b.disabled = false; }
      });
    }
    const rf = document.getElementById('resetForm');
    if (rf) rf.addEventListener('submit', async e => {
      e.preventDefault(); const d = UI.formData(rf);
      if (d.pwd !== d.pwd2) { UI.toast('Les deux mots de passe ne sont pas identiques.', 'error'); return; }
      try { const s = await Sync.appelAvecCode('reinitialiser', { jeton: params.reset, mot_de_passe: d.pwd, appareil: Sync.appareil() }); await Sync.connecte(s, 'Mot de passe enregistré, vous êtes connecté.'); }
      catch (err) { UI.toast(err.message, 'error', 7000); }
    });
    const f = document.getElementById('authForm');
    if (!f) return;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = UI.formData(f); const mode = f.dataset.mode; const btn = f.querySelector('button');
      if (mode === 'signup' && d.pwd !== d.pwd2) { UI.toast('Les deux mots de passe ne sont pas identiques.', 'error'); return; }
      btn.disabled = true;
      try {
        if (mode === 'forgot') { await Sync.appel('oubli', { email: d.email }); UI.toast('Si un compte existe avec cette adresse, un e-mail avec un lien vous a été envoyé (pensez à regarder dans les indésirables).', 'ok', 9000); }
        else {
          const s = await Sync.appelAvecCode(mode === 'signup' ? 'inscription' : 'connexion', { email: d.email, mot_de_passe: d.pwd, appareil: Sync.appareil() });
          await Sync.connecte(s, mode === 'signup' ? 'Compte créé : vos données sont enregistrées en ligne.' : 'Connecté.');
        }
      } catch (err) { UI.toast(err.message, 'error', 6000); }
      btn.disabled = false;
    });
  },
};

/* ---------- Page « Base de données » ---------- */
Pages.donnees = {
  titre: 'Ma base de données', menu: 'Base de données',
  aide: `<p>Cette page montre <b>tout ce qui est enregistré dans votre base de données en ligne</b>.</p>
    <ul><li><b>Contenu</b> : nombre d'entreprises, d'opérations, de factures, de déclarations, de justificatifs.</li>
    <li><b>Historique</b> : chaque enregistrement crée une version. Les 60 dernières sont toutes gardées, puis une par jour pendant 2 ans.</li>
    <li><b>Restaurer</b> une ancienne version la remet en place sans effacer la version actuelle (elle reste dans l'historique).</li>
    <li><b>Télécharger</b> une version donne un fichier de sauvegarde à garder sur votre ordinateur ou une clé USB (il se recharge dans la page Export).</li></ul>
    <p>Le propriétaire du site peut aussi voir les tables directement dans hPanel → Bases de données → phpMyAdmin.</p>`,
  render() {
    if (!Sync.user) return `<div class="card"><h3>Pas encore de base de données en ligne</h3><p>Pour l'instant, vos données sont enregistrées uniquement dans cet appareil. Créez un compte (gratuit) pour qu'elles soient enregistrées en ligne, avec un historique de toutes les versions.</p><div class="actions"><a class="btn" href="#/compte?mode=signup">Créer un compte</a><a class="btn ghost" href="#/compte">J'ai déjà un compte</a><a class="btn ghost" href="#/export">Faire une sauvegarde sur cet appareil</a></div></div>`;
    return `<div class="card"><div class="row-between"><h3>Contenu enregistré en ligne</h3><span class="muted">${U.esc(Sync.user.email)}</span></div><div id="dbStats" class="muted">Chargement…</div></div>
      <div class="card"><div class="row-between"><h3>Historique des versions</h3><button class="btn ghost small" data-act="syncNow">Enregistrer maintenant</button></div><div id="dbHisto" class="muted">Chargement…</div></div>`;
  },
  async after() {
    const st = document.getElementById('dbStats'); if (!st) return;
    try {
      const s = await Sync.appel('statistiques');
      const t = s.tables;
      const tuile = (n, l) => `<div class="stat"><b>${U.nb(n, 0)}</b><span>${l}</span></div>`;
      st.classList.remove('muted');
      st.innerHTML = `<div class="stats-grid">${tuile(t.entreprises, 'entreprise(s)')}${tuile(t.operations, 'opérations')}${tuile(t.factures, 'factures / devis')}${tuile(t.immobilisations, 'immobilisations')}${tuile(t.declarations, 'déclarations faites')}${tuile(s.justificatifs.nombre, 'justificatifs (' + octets(s.justificatifs.taille) + ')')}${tuile(s.historique.versions, 'versions gardées')}</div>
        <p class="muted">Version actuelle : <b>${s.version}</b> · ${octets(s.taille)} · enregistrée le ${s.modifie_le ? new Date(s.modifie_le.replace(' ', 'T')).toLocaleString('fr-FR') : '—'}${s.appareil ? ' depuis ' + U.esc(s.appareil) : ''}${s.historique.depuis ? ' · historique depuis le ' + new Date(s.historique.depuis.replace(' ', 'T')).toLocaleDateString('fr-FR') : ''}</p>
        ${s.entreprises.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Entreprise</th><th>Forme</th><th class="num">Opérations</th><th class="num">Factures</th><th class="num">Immos</th><th class="num">Déclarations</th><th class="num">Justificatifs</th></tr></thead><tbody>${s.entreprises.map(e => `<tr><td><b>${U.esc(e.nom || 'Sans nom')}</b></td><td>${U.esc((FORMES[e.forme] && FORMES[e.forme].label) || e.forme || '')}</td><td class="num">${e.nb_operations}</td><td class="num">${e.nb_factures}</td><td class="num">${e.nb_immos}</td><td class="num">${e.nb_declarations}</td><td class="num">${e.nb_justifs}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${Sync.meta.dirty ? '<p class="hint">Des modifications de cet appareil sont en attente d\'envoi.</p>' : '<p class="ok-line">✓ Les données de cet appareil sont identiques à celles enregistrées en ligne.</p>'}`;
    } catch (e) { st.textContent = e.message; }
    const hi = document.getElementById('dbHisto');
    try {
      const { versions } = await Sync.appel('historique');
      hi.classList.remove('muted');
      if (!versions.length) { hi.innerHTML = '<p class="muted">Aucune version pour l\'instant.</p>'; return; }
      const dte = s => new Date(s.replace(' ', 'T'));
      const jour = d => dte(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      let dernierJour = '';
      hi.innerHTML = `<div class="table-wrap"><table class="tbl histo"><tbody>${versions.map((v, k) => {
        const j = jour(v.le); const sep = j !== dernierJour ? `<tr class="group"><td colspan="4">${U.esc(j)}</td></tr>` : ''; dernierJour = j;
        return `${sep}<tr><td class="nowrap">${dte(v.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</td><td><b>Version ${v.version}</b>${k === 0 ? ' <span class="tag ok">actuelle</span>' : ''}<br><small class="muted">${U.esc(v.resume || '')}</small></td><td class="muted"><small>${U.esc(v.appareil || '')}</small></td>
          <td class="actions-cell"><button class="btn ghost small" data-act="histoDl" data-id="${v.id}">Télécharger</button>${k ? `<button class="btn small" data-act="histoRestore" data-id="${v.id}" data-v="${v.version}">Restaurer</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    } catch (e) { hi.textContent = e.message; }
  },
};

Actions.histoDl = async el => {
  try { const r = await Sync.appel('historique_version', undefined, { qs: '&id=' + el.dataset.id }); U.download(`compta-facile-version-${r.version}-${r.le.slice(0, 10)}.json`, new Blob([JSON.stringify(r.data, null, 1)], { type: 'application/json' })); }
  catch (e) { UI.toast(e.message, 'error'); }
};
Actions.histoRestore = el => UI.confirm(`Remettre en place la version ${el.dataset.v} ? La version actuelle reste dans l'historique : vous pourrez y revenir.`, async () => {
  try {
    const r = await Sync.appel('historique_version', undefined, { qs: '&id=' + el.dataset.id });
    const v = await Sync.appel('version');
    Sync.appliquer(r.data, v.version);
    Object.assign(Sync.meta, { dirty: true }); await Sync.pousser();
    UI.toast(`Version ${el.dataset.v} restaurée.`); UI.go('#/donnees');
  } catch (e) { UI.toast(e.message, 'error', 6000); }
}, { oui: 'Restaurer', danger: false });
Actions.syncNow = async () => { if (!Sync.user) { UI.go('#/compte'); return; } Sync.meta.dirty = true; await Sync.pousser(); await Sync.tirer(false); UI.toast(Sync.etat === 'ok' ? 'Tout est enregistré en ligne.' : Sync.message, Sync.etat === 'ok' ? 'ok' : 'error'); };
Changes.rappelsActifs = el => { Store.data.prefs = Object.assign({}, Store.data.prefs, { rappels: el.checked }); Store.save(); UI.toast(el.checked ? 'Rappels par e-mail activés.' : 'Rappels par e-mail désactivés.'); };
Actions.rappelsTest = async el => {
  el.disabled = true;
  try {
    if (Sync.meta.dirty) await Sync.pousser();
    const r = await Sync.appel('rappels_test', {});
    UI.toast(`E-mail envoyé à ${r.email} (${r.rappels} rappel${r.rappels > 1 ? 's' : ''} à venir). Regardez aussi dans les indésirables.`, 'ok', 8000);
  } catch (e) { UI.toast(e.message, 'error', 7000); }
  el.disabled = false;
};
Actions.codeAppareil = async () => {
  let r; try { r = await Sync.appel('code_appareil', {}); } catch (e) { UI.toast(e.message, 'error', 6000); return; }
  const fin = new Date(r.expire_le).getTime();
  const lien = location.origin + location.pathname + '#/compte?mode=code';
  UI.modal({
    titre: 'Code de connexion',
    body: `<p>Sur l'autre appareil, ouvrez <b>${U.esc(lien.replace(/^https?:\/\//, '').replace(/#.*$/, ''))}</b> (ou l'application) › <b>Mon compte</b> › <b>J'ai un code de connexion</b>, puis tapez :</p>
      <div class="big-code" aria-live="polite">${U.esc(r.code)}</div>
      <p class="muted center">Valable <span id="codeReste">10:00</span> · une seule utilisation</p>
      <p class="hint">Ne donnez ce code à personne : il ouvre votre compte.</p>`,
    footer: '<button class="btn ghost" data-act="codeAppareil">Nouveau code</button><span class="spacer"></span><button class="btn" data-act="closeModal">Terminé</button>',
    onOpen: m => {
      const z = m.querySelector('#codeReste');
      const tic = () => {
        if (!document.body.contains(z)) { clearInterval(t); return; }
        const s = Math.max(0, Math.round((fin - Date.now()) / 1000));
        z.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'expiré';
        if (!s) { clearInterval(t); m.querySelector('.big-code').classList.add('expire'); }
      };
      const t = setInterval(tic, 1000); tic();
    },
  });
};
Sync.chargerQr = () => window.qrcode ? Promise.resolve() : new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'js/vendor/qrcode.js'; sc.onload = ok; sc.onerror = () => ko(new Error('QR code indisponible')); document.head.appendChild(sc); });
Actions.tfaActiver = async () => {
  let r; try { r = await Sync.appel('securite_preparer', {}); } catch (e) { UI.toast(e.message, 'error', 6000); return; }
  let qr = '';
  try { await Sync.chargerQr(); const q = qrcode(0, 'M'); q.addData(r.uri); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) { qr = ''; }
  UI.modal({
    titre: 'Activer la double authentification',
    body: `<ol class="steps">
        <li>Installez sur votre téléphone une application d'authentification : <b>Google Authenticator</b>, <b>Microsoft Authenticator</b> ou celle de votre gestionnaire de mots de passe.</li>
        <li>Dans l'application, touchez <b>+</b> puis <b>Scanner un QR code</b> :</li></ol>
      ${qr ? `<div class="tfa-qr">${qr}</div>` : ''}
      <p class="muted center">Pas d'appareil photo ? Choisissez « Saisir une clé » et tapez :<br><code class="tfa-cle">${U.esc(r.cle)}</code></p>
      <ol class="steps" start="3"><li>Tapez le code à 6 chiffres que l'application affiche :</li></ol>
      <form id="tfaAct" class="form"><label>Code<input name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" placeholder="123 456" maxlength="7" required></label></form>`,
    footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><span class="spacer"></span><button class="btn" id="tfaGo">Activer</button>',
    onOpen: m => {
      const f = m.querySelector('#tfaAct'); const b = m.querySelector('#tfaGo');
      const go = async e => {
        if (e) e.preventDefault(); b.disabled = true;
        try { const x = await Sync.appel('securite_activer', { code: f.code.value }); Actions.tfaCodes(x.codes_secours); }
        catch (err) { UI.toast(err.message, 'error', 7000); b.disabled = false; f.code.select(); }
      };
      f.addEventListener('submit', go); b.addEventListener('click', go);
    },
  });
};
Actions.tfaCodes = codes => {
  const texte = 'Compta Facile — codes de secours (chacun ne sert qu\'une fois)\n\n' + codes.join('\n');
  UI.modal({
    titre: '✓ Double authentification activée',
    body: `<p>À chaque nouvelle connexion, le site vous demandera le code de l'application. Les autres appareils ont été déconnectés.</p>
      <p><b>Gardez ces codes de secours</b> en lieu sûr (imprimés, ou dans votre gestionnaire de mots de passe). Si vous perdez votre téléphone, chacun permet de vous connecter <b>une fois</b>. Ils ne seront plus jamais affichés.</p>
      <div class="tfa-codes">${codes.map(c => `<code>${U.esc(c)}</code>`).join('')}</div>`,
    footer: `<button class="btn ghost" id="tfaCopy">Copier</button><button class="btn ghost" id="tfaDl">Télécharger</button><span class="spacer"></span><button class="btn" data-act="closeModal">J'ai noté mes codes</button>`,
    onOpen: m => {
      m.querySelector('#tfaCopy').onclick = () => navigator.clipboard.writeText(texte).then(() => UI.toast('Codes copiés.'), () => UI.toast('Copie impossible : notez-les.', 'error'));
      m.querySelector('#tfaDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texte], { type: 'text/plain' })); a.download = 'compta-facile-codes-de-secours.txt'; a.click(); };
    },
  });
  const after = () => { if (!document.getElementById('modal')) { UI.refresh(); } else setTimeout(after, 400); };
  setTimeout(after, 400);
};
Actions.tfaDesactiver = () => UI.modal({
  titre: 'Désactiver la double authentification',
  body: '<p>Votre compte ne sera plus protégé que par le mot de passe. Confirmez avec votre mot de passe :</p><form id="tfaOff" class="form"><label>Mot de passe<input type="password" name="pwd" autocomplete="current-password" required></label></form>',
  footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><span class="spacer"></span><button class="btn danger" id="tfaOffGo">Désactiver</button>',
  onOpen: m => {
    const f = m.querySelector('#tfaOff');
    const go = async e => { if (e) e.preventDefault(); try { await Sync.appel('securite_desactiver', { mot_de_passe: f.pwd.value }); UI.close(); UI.toast('Double authentification désactivée.'); UI.refresh(); } catch (err) { UI.toast(err.message, 'error', 6000); } };
    f.addEventListener('submit', go); m.querySelector('#tfaOffGo').addEventListener('click', go);
  },
});
Actions.logoutOthers = async () => { try { await Sync.appel('deconnecter_tout', {}); UI.toast('Les autres appareils sont déconnectés.'); UI.refresh(); } catch (e) { UI.toast(e.message, 'error'); } };
Actions.deleteAccount = () => UI.modal({
  titre: 'Supprimer mon compte', body: '<p><b>Attention :</b> toutes les données enregistrées en ligne seront effacées définitivement (historique et justificatifs compris).</p><label>Votre mot de passe pour confirmer<input type="password" id="delPwd" autocomplete="current-password"></label>',
  footer: '<button class="btn ghost" data-act="backup">Télécharger une sauvegarde</button><span class="spacer"></span><button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn danger" id="delOk">Supprimer définitivement</button>',
  onOpen: m => m.querySelector('#delOk').onclick = async () => {
    try { await Sync.appel('supprimer_compte', { mot_de_passe: m.querySelector('#delPwd').value }); UI.close(); Sync.oublierSession(); Sync.meta.userId = null; Store.save(); UI.toast('Compte supprimé. Les données de cet appareil sont conservées.'); UI.go('#/accueil'); UI.render(); }
    catch (e) { UI.toast(e.message, 'error', 6000); }
  },
});
Actions.logout = () => UI.modal({
  titre: 'Se déconnecter', body: '<p>Vos données restent enregistrées sur votre compte en ligne.</p><label class="check"><input type="checkbox" id="wipe" checked> Effacer aussi les données de cet appareil (conseillé sur un ordinateur partagé)</label>',
  footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="loOk">Se déconnecter</button>',
  onOpen: m => m.querySelector('#loOk').onclick = async () => {
    const wipe = m.querySelector('#wipe').checked; UI.close();
    if (Sync.meta.dirty) await Sync.pousser();
    if (wipe && Sync.meta.dirty) { UI.toast('Des modifications n\'ont pas pu être envoyées : données de l\'appareil conservées.', 'error', 8000); return; }
    try { await Sync.appel('deconnexion', {}, { sansDeconnexion: true }); } catch (e) { /* déjà déconnecté */ }
    Sync.oublierSession();
    if (wipe) { localStorage.removeItem(DB_KEY); Coffre.vider(); Store.load(); }
    else { Sync.meta.userId = null; Store.save(); }
    UI.go('#/accueil'); UI.render();
  },
});
