/* =====================================================================
   Compta Facile — comptes utilisateurs et synchronisation (Supabase).
   - Les données restent d'abord dans l'appareil (fonctionne hors connexion).
   - Connecté, chaque modification est envoyée en ligne quelques secondes après.
   - Ouvert sur un autre appareil, le site récupère la dernière version.
   - Si deux appareils ont modifié en même temps, l'utilisateur choisit.
   ===================================================================== */
'use strict';

const Sync = {
  client: null, user: null, etat: 'off', // off | ok | busy | err | local
  message: '', timer: null, applying: false,

  cfg() {
    const c = window.COMPTA_CLOUD || {};
    let local = {}; try { local = JSON.parse(localStorage.getItem('compta-cloud') || '{}'); } catch (e) { /* rien */ }
    return { url: local.url || c.url || '', anonKey: local.anonKey || c.anonKey || '' };
  },
  get configure() { const c = Sync.cfg(); return !!(c.url && c.anonKey); },
  get meta() { Store.data.sync = Store.data.sync || { version: 0, dirty: false, last: null, userId: null }; return Store.data.sync; },
  appareil() { return (navigator.userAgentData && navigator.userAgentData.platform) || (/iphone|ipad/i.test(navigator.userAgent) ? 'iPhone/iPad' : /android/i.test(navigator.userAgent) ? 'Android' : /mac/i.test(navigator.userAgent) ? 'Mac' : /win/i.test(navigator.userAgent) ? 'Windows' : 'Navigateur'); },

  async lib() {
    if (window.supabase && window.supabase.createClient) return window.supabase;
    await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/supabase-2.120.0.js'; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque de connexion introuvable')); document.head.appendChild(s); });
    return window.supabase;
  },

  async init() {
    Store.listeners.push(() => { if (!Sync.applying && Sync.user) { Sync.meta.dirty = true; Sync.planifier(); } });
    if (!Sync.configure) { Sync.etat = 'local'; return; }
    try {
      const sb = await Sync.lib();
      const c = Sync.cfg();
      Sync.client = sb.createClient(c.url, c.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'compta-facile-auth' } });
      const { data } = await Sync.client.auth.getSession();
      Sync.user = data.session ? data.session.user : null;
      Sync.client.auth.onAuthStateChange((ev, session) => {
        const avant = Sync.user && Sync.user.id;
        Sync.user = session ? session.user : null;
        if (ev === 'PASSWORD_RECOVERY') UI.go('#/compte?reset=1');
        if (Sync.user && Sync.user.id !== avant) Sync.tirer(true);
        Sync.maj();
      });
      if (Sync.user) await Sync.tirer(true); else { Sync.etat = 'off'; Sync.maj(); }
    } catch (e) { Sync.etat = 'err'; Sync.message = e.message; Sync.maj(); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Sync.user) Sync.tirer(false); });
  },

  maj() { if (Store.c) { UI.renderNav(); if (UI.route.page === 'compte') UI.refresh(); } },
  planifier(ms = 2500) { clearTimeout(Sync.timer); Sync.timer = setTimeout(() => Sync.pousser(), ms); },

  donnees() { const d = Object.assign({}, Store.data); delete d.sync; return JSON.parse(JSON.stringify(d, (k, v) => v === Infinity ? null : v)); },
  appliquer(data, version) {
    Sync.applying = true;
    const meta = Object.assign({}, Sync.meta, { version, dirty: false, last: new Date().toISOString(), userId: Sync.user.id });
    localStorage.setItem(DB_KEY, JSON.stringify(Object.assign({}, data, { sync: meta })));
    Store.load();
    Store.save();
    Sync.applying = false;
    UI.render();
  },

  /* Récupère la version en ligne si elle est plus récente */
  async tirer(premier) {
    if (!Sync.client || !Sync.user || !navigator.onLine) return;
    Sync.etat = 'busy'; Sync.maj();
    try {
      const { data, error } = await Sync.client.from('compta_espaces').select('data, version, updated_at, appareil').eq('user_id', Sync.user.id).maybeSingle();
      if (error) throw error;
      const m = Sync.meta;
      const autreCompte = m.userId && m.userId !== Sync.user.id;
      if (!data) {
        // premier envoi : les données de cet appareil deviennent celles du compte
        m.version = 0; m.userId = Sync.user.id; m.dirty = true;
        await Sync.pousser();
        return;
      }
      if (premier && (autreCompte || (!m.userId && Store.companies().length))) {
        // appareil déjà utilisé sans compte (ou avec un autre compte) : demander
        Sync.etat = 'ok'; Sync.maj();
        return Sync.choisir(data, autreCompte ? 'Ces données appartiennent à un autre compte.' : 'Cet appareil contient déjà des données qui ne sont pas encore liées à votre compte.');
      }
      if (data.version > m.version) {
        if (m.dirty) return Sync.choisir(data, 'Vos données ont été modifiées sur cet appareil ET sur un autre appareil.');
        Sync.appliquer(data.data, data.version);
        UI.toast('Données mises à jour depuis votre compte.');
      } else if (m.dirty) await Sync.pousser();
      Sync.etat = 'ok'; Sync.message = ''; Sync.maj();
    } catch (e) { Sync.etat = 'err'; Sync.message = e.message || String(e); Sync.maj(); }
  },

  /* Envoie les modifications locales */
  async pousser() {
    if (!Sync.client || !Sync.user || !Sync.meta.dirty) return;
    if (!navigator.onLine) { Sync.etat = 'err'; Sync.message = 'Hors connexion : envoi dès le retour du réseau.'; Sync.maj(); return; }
    Sync.etat = 'busy'; Sync.maj();
    try {
      const m = Sync.meta;
      const { data: v, error } = await Sync.client.rpc('compta_enregistrer', { p_data: Sync.donnees(), p_version: m.version || 0, p_appareil: Sync.appareil() });
      if (error) throw error;
      if (v === -1) { Sync.etat = 'ok'; Sync.maj(); return Sync.tirer(false); } // conflit : on récupère et on demande
      Sync.applying = true;
      Object.assign(m, { version: v, dirty: false, last: new Date().toISOString(), userId: Sync.user.id });
      Store.save();
      Sync.applying = false;
      Sync.etat = 'ok'; Sync.message = ''; Sync.maj();
    } catch (e) {
      Sync.applying = false;
      Sync.etat = 'err';
      Sync.message = /payload|too large|413/i.test(e.message || '') ? 'Données trop volumineuses : retirez des justificatifs anciens (après les avoir archivés).' : (e.message || String(e));
      Sync.maj();
    }
  },

  choisir(distant, raison) {
    const nbLocal = Store.companies().reduce((a, c) => a + c.operations.length, 0);
    const nbDist = Object.values((distant.data && distant.data.companies) || {}).reduce((a, c) => a + (c.operations || []).length, 0);
    UI.modal({
      titre: 'Quelles données garder ?',
      body: `<p>${U.esc(raison)}</p>
        <div class="cards-choice">
          <label class="choice"><input type="radio" name="garder" value="fusion" checked><span><b>Fusionner les deux (conseillé)</b><small>Garde toutes les opérations, factures et entreprises des deux côtés</small></span></label>
          <label class="choice"><input type="radio" name="garder" value="distant"><span><b>Celles de mon compte en ligne</b><small>Modifiées le ${new Date(distant.updated_at).toLocaleString('fr-FR')}${distant.appareil ? ' (' + U.esc(distant.appareil) + ')' : ''} · ${nbDist} opération(s)</small></span></label>
          <label class="choice"><input type="radio" name="garder" value="local"><span><b>Celles de cet appareil</b><small>${nbLocal} opération(s) · elles remplaceront celles du compte</small></span></label>
        </div><p class="hint">Conseil : faites d'abord une sauvegarde (page Export) si vous avez un doute.</p>`,
      footer: '<button class="btn ghost" data-act="backup">Sauvegarder cet appareil</button><span class="spacer"></span><button class="btn" id="syncOk">Valider</button>',
      onOpen: m => m.querySelector('#syncOk').onclick = async () => {
        const g = m.querySelector('[name=garder]:checked').value; UI.close();
        if (g === 'fusion') { const fus = Sync.fusion(Sync.donnees(), distant.data); Sync.appliquer(fus, distant.version); Object.assign(Sync.meta, { dirty: true }); await Sync.pousser(); UI.toast('Données fusionnées et synchronisées.'); return; }
        if (g === 'distant') { Sync.appliquer(distant.data, distant.version); UI.toast('Données du compte chargées.'); }
        else { Object.assign(Sync.meta, { version: distant.version, dirty: true, userId: Sync.user.id }); await Sync.pousser(); UI.toast('Données de cet appareil envoyées sur votre compte.'); }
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
    if (!Sync.configure) return '<small>Données enregistrées dans cet appareil.<br><a href="#/export">Faire une sauvegarde</a></small>';
    if (!Sync.user) return '<a class="sync-badge" href="#/compte"><i></i>Se connecter pour synchroniser</a>';
    const t = { ok: 'Synchronisé', busy: 'Synchronisation…', err: 'À synchroniser', off: 'Hors ligne' }[Sync.etat] || '';
    return `<a class="sync-badge ${Sync.etat === 'ok' ? 'on' : Sync.etat}" href="#/compte" title="${U.esc(Sync.message)}"><i></i>${t} · ${U.esc(Sync.user.email)}</a>`;
  },
};

/* ---------- Page « Mon compte » ---------- */
Pages.compte = {
  titre: 'Compte et synchronisation', menu: 'Compte en ligne',
  aide: `<p>Avec un compte, vos données sont <b>sauvegardées en ligne automatiquement</b> et vous les retrouvez sur tous vos appareils (ordinateur, téléphone, application).</p>
    <ul><li>Le site continue de fonctionner <b>hors connexion</b> : les modifications sont envoyées au retour du réseau.</li>
    <li>Chaque compte ne voit que ses propres données.</li>
    <li>Si deux appareils modifient en même temps, le site vous demande lesquelles garder.</li></ul>`,
  render(params) {
    if (!Sync.configure) {
      return `<div class="card"><h3>Comptes en ligne non activés</h3>
        <p>Pour l'instant, vos données sont enregistrées uniquement dans cet appareil. Le propriétaire du site peut activer les comptes en ligne en quelques minutes :</p>
        <ol class="steps"><li>Créer un projet gratuit sur <a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a>.</li>
        <li>Dans <b>SQL Editor</b>, exécuter le fichier <code>compta/supabase/schema.sql</code>.</li>
        <li>Dans <b>Authentication → URL Configuration</b>, mettre l'adresse du site en « Site URL ».</li>
        <li>Coller l'URL du projet et la clé publique (<b>Project Settings → API</b>) dans <code>compta/js/cloud-config.js</code>, ou ci-dessous pour cet appareil.</li></ol>
        <form id="cloudForm" class="form"><div class="grid2"><label>URL du projet<input name="url" placeholder="https://xxxx.supabase.co"></label><label>Clé publique (anon / publishable)<input name="anonKey"></label></div><div class="actions"><button class="btn">Activer sur cet appareil</button></div></form></div>`;
    }
    if (!Sync.user || params.reset) {
      if (params.reset && Sync.user) return `<div class="card auth-box"><h3>Nouveau mot de passe</h3><form id="pwdForm" class="form"><label>Nouveau mot de passe<input type="password" name="pwd" minlength="8" autocomplete="new-password" required></label><div class="actions"><button class="btn">Enregistrer</button></div></form></div>`;
      const mode = params.mode || 'login';
      return `<div class="card auth-box"><div class="tabs"><a href="#/compte" class="${mode === 'login' ? 'on' : ''}">Se connecter</a><a href="#/compte?mode=signup" class="${mode === 'signup' ? 'on' : ''}">Créer un compte</a></div>
        <form id="authForm" class="form" data-mode="${mode}">
          <label>Adresse e-mail<input type="email" name="email" autocomplete="email" required></label>
          ${mode !== 'forgot' ? `<label>Mot de passe${mode === 'signup' ? ' (8 caractères minimum)' : ''}<input type="password" name="pwd" minlength="${mode === 'signup' ? 8 : 1}" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" required></label>` : ''}
          <div class="actions"><button class="btn">${mode === 'signup' ? 'Créer mon compte' : mode === 'forgot' ? 'Recevoir un lien' : 'Se connecter'}</button>${mode === 'login' ? '<a href="#/compte?mode=forgot" class="link">Mot de passe oublié ?</a>' : ''}</div>
          ${mode === 'signup' && Store.companies().length ? '<p class="hint">Les données déjà présentes sur cet appareil seront envoyées sur votre nouveau compte.</p>' : ''}
        </form></div>`;
    }
    const m = Sync.meta;
    return `<div class="card"><h3>Connecté : ${U.esc(Sync.user.email)}</h3>
      <p>État : <b>${{ ok: '✓ Synchronisé', busy: 'Synchronisation en cours…', err: 'Problème : ' + U.esc(Sync.message), off: 'Hors ligne' }[Sync.etat] || ''}</b></p>
      <p class="muted">Dernière synchronisation : ${m.last ? new Date(m.last).toLocaleString('fr-FR') : 'jamais'} · version ${m.version}${m.dirty ? ' · modifications en attente d\'envoi' : ''}</p>
      <div class="actions"><button class="btn" data-act="syncNow">Synchroniser maintenant</button><button class="btn ghost" data-act="logout">Se déconnecter</button></div></div>
      <div class="card"><h3>Sécurité</h3><p>Vos données sont protégées par votre mot de passe : personne d'autre ne peut les lire (règles de sécurité au niveau de la base de données).</p><a href="#/compte?reset=1" class="btn ghost small">Changer de mot de passe</a></div>`;
  },
  after() {
    const cf = document.getElementById('cloudForm');
    if (cf) cf.addEventListener('submit', e => { e.preventDefault(); const d = UI.formData(cf); if (!/^https:\/\//.test(d.url) || !d.anonKey) { UI.toast('URL (https://…) et clé obligatoires.', 'error'); return; } localStorage.setItem('compta-cloud', JSON.stringify({ url: d.url.trim(), anonKey: d.anonKey.trim() })); UI.toast('Comptes activés.'); Sync.init().then(() => UI.refresh()); });
    const pf = document.getElementById('pwdForm');
    if (pf) pf.addEventListener('submit', async e => { e.preventDefault(); const { error } = await Sync.client.auth.updateUser({ password: pf.pwd.value }); if (error) UI.toast(Pages.compte.err(error), 'error', 6000); else { UI.toast('Mot de passe modifié.'); UI.go('#/compte'); } });
    const f = document.getElementById('authForm');
    if (!f) return;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const d = UI.formData(f); const mode = f.dataset.mode; const btn = f.querySelector('button'); btn.disabled = true;
      try {
        const base = location.href.replace(/#.*$/, '');
        let r;
        if (mode === 'signup') r = await Sync.client.auth.signUp({ email: d.email, password: d.pwd, options: { emailRedirectTo: base } });
        else if (mode === 'forgot') r = await Sync.client.auth.resetPasswordForEmail(d.email, { redirectTo: base + '#/compte?reset=1' });
        else r = await Sync.client.auth.signInWithPassword({ email: d.email, password: d.pwd });
        if (r.error) throw r.error;
        if (mode === 'forgot') UI.toast('Si un compte existe, un e-mail avec un lien vous a été envoyé.', 'ok', 7000);
        else if (mode === 'signup' && !r.data.session) UI.toast('Compte créé : confirmez votre adresse en cliquant sur le lien reçu par e-mail.', 'ok', 8000);
        else { UI.toast('Connecté.'); setTimeout(() => UI.go('#/accueil'), 300); }
      } catch (err) { UI.toast(Pages.compte.err(err), 'error', 6000); }
      btn.disabled = false;
    });
  },
  err(e) {
    const m = (e && e.message) || String(e);
    if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
    if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail : connectez-vous.';
    if (/email not confirmed/i.test(m)) return 'Confirmez d\'abord votre adresse (lien reçu par e-mail).';
    if (/password/i.test(m)) return 'Mot de passe trop faible (8 caractères minimum).';
    if (/fetch|network/i.test(m)) return 'Connexion impossible : vérifiez votre réseau.';
    return m;
  },
};
Actions.syncNow = async () => { Sync.meta.dirty = true; await Sync.pousser(); await Sync.tirer(false); UI.toast(Sync.etat === 'ok' ? 'Synchronisé.' : Sync.message, Sync.etat === 'ok' ? 'ok' : 'error'); };
Actions.logout = () => UI.modal({
  titre: 'Se déconnecter', body: '<p>Vos données restent sauvegardées sur votre compte.</p><label class="check"><input type="checkbox" id="wipe" checked> Effacer aussi les données de cet appareil (conseillé sur un ordinateur partagé)</label>',
  footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="loOk">Se déconnecter</button>',
  onOpen: m => m.querySelector('#loOk').onclick = async () => {
    const wipe = m.querySelector('#wipe').checked; UI.close();
    if (Sync.meta.dirty) await Sync.pousser();
    await Sync.client.auth.signOut();
    if (wipe) { localStorage.removeItem(DB_KEY); Store.load(); }
    else { Sync.meta.userId = null; Store.save(); }
    Sync.user = null; UI.go('#/accueil'); UI.render();
  },
});
