/* =====================================================================
   Compta Facile — « Ma banque » : connexion directe au compte bancaire
   (Enable Banking, norme européenne DSP2). Les opérations arrivent toutes
   seules, sans doublon, déjà classées et rapprochées des factures.
   ===================================================================== */
'use strict';

const BANQUE_CACHE = 'compta-facile-banque';
const BANQUE_AUTO_MS = 4 * 3600 * 1000; // synchronisation automatique toutes les 4 heures au plus

const Banque = {
  etat: null,        // dernière réponse de banque_etat (gardée sur l'appareil pour un affichage immédiat)
  enCours: false,
  liste: null,       // banques disponibles (chargées une fois)

  /* Données partagées entre appareils (enregistrées avec le reste) */
  get d() {
    Store.data.banque = Store.data.banque || {};
    const b = Store.data.banque;
    b.comptes = b.comptes || {}; // clé du compte (IBAN) → { cid, depuis }
    b.soldes = b.soldes || {};   // clé du compte → { solde, date, banque, iban, nom }
    return b;
  },
  chargerCache() { try { const c = JSON.parse(localStorage.getItem(BANQUE_CACHE) || 'null'); if (c && c.user === (Sync.user && Sync.user.id)) Banque.etat = c.etat; } catch (e) { /* rien */ } },
  garderCache() { try { localStorage.setItem(BANQUE_CACHE, JSON.stringify({ user: Sync.user && Sync.user.id, etat: Banque.etat })); } catch (e) { /* rien */ } },

  async lireEtat() {
    Banque.etat = await Sync.appel('banque_etat');
    Banque.garderCache();
    return Banque.etat;
  },
  liens: () => (Banque.etat && Banque.etat.liens) || [],
  comptesListe: () => Banque.liens().flatMap(l => l.comptes.map(c => Object.assign({ lien: l }, c))),
  ibanMasque: i => i ? String(i).replace(/\s/g, '').replace(/^(.{4}).*(.{4})$/, '$1 •••• •••• $2') : '',
  jours: iso => iso ? Math.floor((new Date(iso) - Date.now()) / 86400000) : null,

  /* Comptes affectés à l'entreprise ouverte */
  comptesEntreprise(cid = Store.data.currentId) { return Object.entries(Banque.d.comptes).filter(([, v]) => v.cid === cid).map(([uid]) => uid); },

  /* Affecte les nouveaux comptes d'une banque à l'entreprise ouverte */
  affecter(lien) {
    let n = 0;
    (lien ? lien.comptes : Banque.comptesListe()).forEach(c => {
      if (!Banque.d.comptes[c.cle] || !Store.data.companies[Banque.d.comptes[c.cle].cid]) { Banque.d.comptes[c.cle] = { cid: Store.data.currentId, depuis: Store.exo().debut }; n++; }
    });
    if (n) Store.save();
    return n;
  },

  /* Mode de paiement deviné d'après le libellé de la banque */
  paiement(t) {
    const s = ' ' + U.norm(t.libelle + ' ' + (t.code || '')).toUpperCase() + ' ';
    if (/ (CB|CARTE|CARD|PAIEMENT PAR CARTE|FACTURE CARTE) /.test(s) || /\bCB\b/.test(s)) return 'cb';
    if (/PRLV|PRELEVEMENT|DIRECT DEBIT|SDD/.test(s)) return 'prelevement';
    if (/CHQ|CHEQUE|REMISE CHEQ/.test(s)) return 'cheque';
    if (/RETRAIT|DAB|ESPECES|CASH/.test(s)) return 'especes';
    if (/PAYPAL|STRIPE|SUMUP/.test(s)) return 'paypal';
    return 'virement';
  },

  /* Range les transactions reçues dans les bonnes entreprises, sans doublon */
  importer(transactions, soldes) {
    const res = { nouvelles: 0, rapprochees: 0, factures: 0, aClasser: 0, parCid: {} };
    const courant = Store.data.currentId;
    const parCid = {};
    transactions.forEach(t => {
      const m = Banque.d.comptes[t.compte];
      if (!m || !Store.data.companies[m.cid]) return;
      if (m.depuis && t.date < m.depuis) return;
      (parCid[m.cid] = parCid[m.cid] || []).push(t);
    });
    try {
      for (const [cid, liste] of Object.entries(parCid)) {
        Store.data.currentId = cid; // les règles de classement dépendent de l'entreprise
        const c = Store.c;
        const deBanque = c.operations.filter(o => o.bankId);
        const connus = new Set(deBanque.map(o => o.bankId));
        // empreinte de secours : certaines banques changent la référence d'une opération quand l'accord est renouvelé
        const empreinte = (date, type, ttc, lib) => [date, type, U.r2(ttc).toFixed(2), U.norm(lib)].join('|');
        const reste = {}; // empreintes d'opérations déjà importées, pas encore retrouvées par leur référence
        deBanque.forEach(o => { const e = empreinte(o.date, o.type, U.num(o.ttc), o.note && o.note.startsWith('Banque : ') ? o.note.slice(9) : o.libelle); reste[e] = (reste[e] || 0) + 1; });
        const empT = t => empreinte(t.date, t.montant > 0 ? 'recette' : 'depense', Math.abs(t.montant), t.libelle);
        liste.forEach(t => { if (connus.has(t.id)) { const e = empT(t); if (reste[e]) reste[e]--; } });
        liste.sort((a, b) => a.date.localeCompare(b.date)).forEach(t => {
          if (connus.has(t.id)) return;
          connus.add(t.id);
          const type = t.montant > 0 ? 'recette' : 'depense';
          const ttc = U.r2(Math.abs(t.montant));
          const emp = empT(t);
          if (reste[emp] > 0) { reste[emp]--; return; }
          // 1) opération déjà saisie à la main ou importée d'un relevé : on la relie
          const proche = c.operations.filter(o => !o.bankId && o.type === type && Math.abs(U.num(o.ttc) - ttc) < 0.01 && Math.abs((new Date(o.date) - new Date(t.date)) / 86400000) <= 4)
            .sort((a, b) => Math.abs(new Date(a.date) - new Date(t.date)) - Math.abs(new Date(b.date) - new Date(t.date)))[0];
          if (proche) { proche.bankId = t.id; proche.pointe = true; if (proche.aPayer) { proche.date = t.date; delete proche.aPayer; proche.paiement = Banque.paiement(t); } res.rapprochees++; return; }
          // 1 bis) paiement d'une facture fournisseur reçue, enregistrée « à payer »
          const due = c.operations.find(o => o.aPayer && !o.bankId && o.type === type && Math.abs(U.num(o.ttc) - ttc) < 0.01 && t.date >= U.addDays(o.date, -5) && t.date <= U.addDays(typeof o.aPayer === 'string' ? o.aPayer : o.date, 45));
          if (due) { due.bankId = t.id; due.pointe = true; due.date = t.date; due.paiement = Banque.paiement(t); delete due.aPayer; res.rapprochees++; return; }
          // 2) paiement d'une facture client : montant identique au reste à payer d'une seule facture
          if (type === 'recette') {
            const ouvertes = c.factures.filter(f => (f.doc || 'facture') === 'facture' && !f.avoir && f.statut === 'emise' && f.date <= t.date && Math.abs(U.r2(Engine.factureTotaux(f).ttc - Engine.facturePaye(f)) - ttc) < 0.01);
            const nom = U.norm(t.libelle + ' ' + t.tiers);
            const f = ouvertes.length === 1 ? ouvertes[0] : ouvertes.find(x => (x.numero && nom.includes(U.norm(x.numero))) || (x.client && x.client.nom && nom.includes(U.norm(x.client.nom))));
            if (f) {
              c.operations.push({ id: U.uid(), date: t.date, type, libelle: `Paiement facture ${f.numero}`, tiers: (f.client && f.client.nom) || t.tiers, ttc, cat: 'encaissement_client', tauxTva: 0, paiement: Banque.paiement(t), ref: f.numero, factureId: f.id, note: 'Banque : ' + t.libelle, pointe: true, bankId: t.id });
              f.statut = 'payee'; res.factures++; res.nouvelles++; return;
            }
          }
          // 3) nouvelle opération, classée automatiquement si possible
          const cat = Engine.guessCat(t.libelle + ' ' + (t.tiers || ''), type);
          if (!CAT[cat]) res.aClasser++;
          c.operations.push({ id: U.uid(), date: t.date, type, libelle: t.libelle, tiers: t.tiers || '', ttc, cat, tauxTva: CAT[cat] ? CAT[cat].tva : (P.hasTva() ? 20 : 0), paiement: Banque.paiement(t), ref: '', note: 'Banque', pointe: true, bankId: t.id });
          res.nouvelles++;
          res.parCid[cid] = (res.parCid[cid] || 0) + 1;
        });
      }
    } finally { Store.data.currentId = courant; }
    (soldes || []).forEach(s => { Banque.d.soldes[s.compte] = { solde: s.solde, date: s.date, banque: s.banque, iban: s.iban, nom: s.nom }; });
    Banque.d.derniere = Date.now();
    Store.save();
    return res;
  },

  message(r) {
    const p = [];
    p.push(r.nouvelles ? `${r.nouvelles} nouvelle${r.nouvelles > 1 ? 's' : ''} opération${r.nouvelles > 1 ? 's' : ''}` : 'Aucune nouvelle opération');
    if (r.factures) p.push(`${r.factures} facture${r.factures > 1 ? 's' : ''} marquée${r.factures > 1 ? 's' : ''} payée${r.factures > 1 ? 's' : ''}`);
    if (r.rapprochees) p.push(`${r.rapprochees} déjà saisie${r.rapprochees > 1 ? 's' : ''} reliée${r.rapprochees > 1 ? 's' : ''}`);
    if (r.aClasser) p.push(`${r.aClasser} à trier`);
    return 'Banque : ' + p.join(' · ') + '.';
  },

  /* Récupère les nouvelles opérations de toutes les banques */
  async synchroniser({ silencieux = false, depuis = null, lien = null } = {}) {
    if (Banque.enCours || !Sync.user) return null;
    Banque.enCours = true;
    try {
      if (!Banque.etat) await Banque.lireEtat();
      Banque.affecter();
      const corps = {}; if (depuis) corps.depuis = depuis; if (lien) corps.lien = lien;
      const r = await Sync.appel('banque_synchro', corps);
      const res = Banque.importer(r.transactions || [], r.soldes || []);
      await Banque.lireEtat().catch(() => null);
      const exp = (r.erreurs || []).filter(e => e.expire);
      const autres = (r.erreurs || []).filter(e => !e.expire);
      if (!silencieux || res.nouvelles || res.factures) UI.toast(Banque.message(res), 'ok', 6000);
      if (exp.length) UI.toast(`${[...new Set(exp.map(e => e.banque))].join(', ')} : l'autorisation a expiré. Reconnectez la banque (page Ma banque).`, 'error', 9000);
      else if (autres.length && !silencieux) UI.toast(autres[0].message, 'error', 8000);
      return res;
    } catch (e) {
      if (!silencieux) UI.toast(e.message, 'error', 7000);
      return null;
    } finally {
      Banque.enCours = false;
      if (UI.route.page === 'banque' || UI.route.page === 'accueil' || UI.route.page === 'operations') UI.refresh(); else UI.renderNav();
    }
  },

  /* Au démarrage : synchronisation discrète si la dernière date de plus de 4 heures */
  async auto() {
    if (!Sync.user || !Store.c) return;
    Banque.chargerCache();
    try { await Banque.lireEtat(); } catch (e) { return; }
    if (!Banque.liens().some(l => !l.expire)) { if (UI.route.page === 'accueil') UI.refresh(); return; }
    if (Date.now() - (Banque.d.derniere || 0) > BANQUE_AUTO_MS) await Banque.synchroniser({ silencieux: true });
  },

  /* Tâches pour « Ma prochaine action » */
  taches() {
    if (typeof Sync === 'undefined' || !Sync.user || !Banque.etat) return [];
    const t = [];
    Banque.liens().forEach(l => {
      const j = Banque.jours(l.valide_jusqua);
      if (l.expire) t.push({ niv: 'warn', ico: '🏦', titre: `Reconnecter ${l.banque}`, texte: 'Par sécurité, les banques demandent de renouveler l\'accord régulièrement. Deux minutes suffisent, puis les opérations reviennent toutes seules.', bouton: 'Reconnecter', lien: '#/banque' });
      else if (j !== null && j <= 7) t.push({ niv: 'info', ico: '🏦', titre: `Renouveler l'accès à ${l.banque}`, texte: `L'accord donné à votre banque se termine dans ${Math.max(j, 0)} jour${j > 1 ? 's' : ''}. Renouvelez-le pour ne pas interrompre l'import automatique.`, bouton: 'Renouveler', lien: '#/banque' });
    });
    return t;
  },
  tacheConnexion() {
    if (typeof Sync === 'undefined' || !Sync.user || !Banque.etat || Banque.liens().length) return null;
    return { niv: 'info', ico: '🏦', titre: 'Connecter votre banque', texte: 'Vos opérations bancaires arriveront toutes seules chaque jour, déjà classées : plus rien à recopier ni à importer.', bouton: 'Connecter ma banque', lien: '#/banque' };
  },
};

/* ---------- Page « Ma banque » ---------- */
Pages.banque = {
  titre: 'Ma banque', menu: 'Ma banque',
  badge() { return Banque.liens().some(l => l.expire) ? '<em class="badge">!</em>' : ''; },
  aide: `<p>Reliez votre compte bancaire : <b>les opérations arrivent toutes seules</b>, sans rien recopier ni importer.</p>
    <ul><li>La connexion passe par <b>Enable Banking</b>, prestataire agréé (norme européenne DSP2). Vous vous identifiez <b>sur le site de votre banque</b> : Compta Facile ne voit jamais vos identifiants bancaires.</li>
    <li>L'accès est en <b>lecture seule</b> : aucun virement ni paiement n'est possible.</li>
    <li>Les opérations sont <b>classées automatiquement</b>, <b>reliées</b> à celles déjà saisies (pas de doublon) et les <b>paiements de vos clients marquent les factures payées</b>.</li>
    <li>Le site vérifie les nouvelles opérations à chaque ouverture (au plus toutes les 4 heures). Bouton « Mettre à jour » pour le faire tout de suite.</li>
    <li>Votre banque demande de <b>renouveler l'accord</b> régulièrement (souvent tous les 90 à 180 jours) : le site vous prévient.</li></ul>`,

  render(params) {
    if (!Sync.user) {
      return `<div class="card hero-bank"><div class="hb-ico">🏦</div><div><h3>Vos opérations bancaires, automatiquement</h3>
        <p>Pour relier votre banque, connectez-vous d'abord à votre compte Compta Facile : la connexion bancaire y est enregistrée de façon sécurisée et fonctionne sur tous vos appareils.</p>
        <div class="actions"><a class="btn" href="#/compte?mode=signup">Créer mon compte (gratuit)</a><a class="btn ghost" href="#/compte">J'ai déjà un compte</a></div></div></div>
        <div class="card"><h3>En attendant</h3><p>Vous pouvez importer le relevé téléchargé sur le site de votre banque (fichier CSV).</p><a class="btn ghost" href="#/import">Importer un relevé</a></div>`;
    }
    if (params.lien === 'erreur') return `<div class="card warn-card"><h3>La connexion n'a pas abouti</h3><p>${U.esc(params.msg || 'Erreur inconnue.')}</p><div class="actions"><a class="btn" href="#/banque">Réessayer</a></div></div>`;
    if (!Banque.etat) { Banque.chargerCache(); if (!Banque.etat) return '<div class="card"><p class="muted" id="bqCharge">Chargement de votre connexion bancaire…</p></div>'; }
    return Banque.etat.configure ? Pages.banque.vueComptes() : Pages.banque.vueInstallation();
  },

  /* Première fois : activer la connexion bancaire (une seule fois) */
  vueInstallation() {
    const url = Banque.etat.url_retour;
    return `<div class="card hero-bank"><div class="hb-ico">🏦</div><div><h3>Reliez votre banque en 5 étapes (une seule fois, 10 minutes)</h3>
      <p>Ensuite, vos opérations arrivent toutes seules, déjà classées. Accès en <b>lecture seule</b> : aucun paiement possible. Vous vous identifiez sur le site de votre banque, vos codes ne passent jamais par Compta Facile.</p></div></div>
      <div class="card"><ol class="bank-steps">
        <li><b>Créez votre accès gratuit Enable Banking</b> (le prestataire agréé qui relie les banques européennes).<div class="actions"><a class="btn small" href="https://enablebanking.com/sign-in/" target="_blank" rel="noopener">Ouvrir enablebanking.com ↗</a></div><small class="muted">Indiquez votre adresse e-mail : vous recevez un lien de connexion (pas de mot de passe à retenir).</small></li>
        <li><b>Créez une « application »</b> : menu <i>API applications</i> → <i>Add a new application</i>. Choisissez <b>Environment : Production</b>, un nom (ex. « Ma compta »), et collez cette adresse dans <b>Allowed redirect URLs</b> :
          <div class="copy-line"><code id="bqUrl">${U.esc(url)}</code><button class="btn ghost small" data-act="bqCopier">Copier</button></div>
          <small class="muted">Pour les autres champs : votre e-mail, l'adresse du site ${U.esc(location.origin)} et « Comptabilité de mon entreprise » comme description. Cochez « Generate private key in the browser ».</small></li>
        <li><b>Enregistrez</b> : votre navigateur télécharge un fichier qui se termine par <b>.pem</b> (par ex. <code>aaaaaaaa-bbbb-….pem</code>). Gardez-le précieusement.</li>
        <li><b>Activez l'application avec votre compte</b> : sur la fiche de l'application, cliquez <b>« Activate by linking accounts »</b>, choisissez votre banque et identifiez-vous. C'est gratuit pour vos propres comptes.</li>
        <li><b>Donnez le fichier .pem à Compta Facile</b> :
          <form id="bqCfg" class="form"><label class="file-drop"><input type="file" id="bqPem" accept=".pem,application/x-pem-file,text/plain"><span id="bqPemTxt">📄 Choisir le fichier .pem</span></label>
          <label>Identifiant de l'application <small class="muted">(rempli tout seul d'après le nom du fichier)</small><input name="app_id" id="bqApp" placeholder="aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" autocomplete="off" spellcheck="false"></label>
          <div class="actions"><button class="btn" id="bqCfgOk">Activer la connexion bancaire</button></div>
          <p class="hint">La clé est chiffrée et enregistrée sur votre serveur (Hostinger) ; elle ne repart jamais vers l'appareil.</p></form></li>
      </ol></div>
      <div class="card"><h3>Vous préférez ne pas relier votre banque ?</h3><p>Aucun problème : importez simplement le relevé téléchargé sur le site de votre banque.</p><a class="btn ghost" href="#/import">Importer un relevé</a></div>`;
  },

  /* Banques reliées, comptes, soldes */
  vueComptes() {
    const liens = Banque.liens();
    const multi = Store.companies().length > 1;
    const calc = Engine.soldeTresorerie(U.today());
    const mesComptes = Banque.comptesEntreprise();
    const soldes = mesComptes.map(u => Banque.d.soldes[u]).filter(Boolean);
    const total = U.r2(U.sum(soldes, s => s.solde));
    const ecart = U.r2(total - calc);
    const der = Banque.d.derniere;
    let html = `<div class="toolbar"><button class="btn" data-act="bqSync" ${Banque.enCours ? 'disabled' : ''}>${Banque.enCours ? 'Mise à jour…' : '↻ Mettre à jour maintenant'}</button><button class="btn ghost" data-act="bqAjouter">+ Ajouter une banque</button><span class="spacer"></span><span class="muted">${der ? 'Dernière mise à jour : ' + new Date(der).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'Pas encore mis à jour'}</span></div>`;
    if (!liens.length) {
      html += `<div class="card hero-bank"><div class="hb-ico">✅</div><div><h3>Connexion bancaire activée</h3><p>Il ne reste qu'à choisir votre banque et à vous identifier sur son site.</p><div class="actions"><button class="btn big" data-act="bqAjouter">Choisir ma banque →</button></div></div></div>`;
    }
    if (soldes.length) {
      html += `<div class="kpis">${UI.kpi('Solde à la banque', U.eur(total), soldes.length > 1 ? soldes.length + ' comptes' : 'au ' + U.dfr(soldes[0].date))}${UI.kpi('Solde dans la comptabilité', U.eur(calc), 'aujourd\'hui')}${UI.kpi('Écart', Math.abs(ecart) < 0.01 ? '✓ 0 €' : U.eur(ecart), Math.abs(ecart) < 0.01 ? 'tout correspond' : 'à expliquer', Math.abs(ecart) < 0.01 ? 'accent' : 'neg')}</div>
        ${Math.abs(ecart) >= 0.01 ? Pages.banque.conseilEcart(ecart, mesComptes) : ''}`;
    }
    liens.forEach(l => {
      const j = Banque.jours(l.valide_jusqua);
      html += `<div class="card bank-card ${l.expire ? 'expire' : ''}"><div class="row-between"><h3>🏦 ${U.esc(l.banque)} <small class="muted">${l.type === 'business' ? 'professionnel' : 'particulier'}</small></h3>
        <span class="tag ${l.expire ? 'neg' : j !== null && j <= 7 ? 'warn' : 'ok'}">${l.expire ? 'Accord expiré' : 'Accord valable ' + (j > 1 ? j + ' jours' : 'moins de 2 jours')}</span></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Compte</th>${multi ? '<th>Entreprise</th>' : ''}<th>Importer depuis le</th><th class="num">Solde</th></tr></thead><tbody>
        ${l.comptes.map(c => { const m = Banque.d.comptes[c.cle] || {}; const s = Banque.d.soldes[c.cle]; return `<tr><td><b>${U.esc(c.nom || 'Compte')}</b><br><small class="muted">${U.esc(Banque.ibanMasque(c.iban))}</small></td>
          ${multi ? `<td><select data-change="bqCompteCid" data-uid="${U.esc(c.cle)}">${Store.companies().map(x => `<option value="${x.id}" ${x.id === m.cid ? 'selected' : ''}>${U.esc(x.info.nom || 'Sans nom')}</option>`).join('')}<option value="" ${!m.cid ? 'selected' : ''}>Ne pas importer</option></select></td>` : ''}
          <td><input type="date" value="${U.esc(m.depuis || '')}" data-change="bqCompteDepuis" data-uid="${U.esc(c.cle)}"></td>
          <td class="num">${s ? `<b>${U.eur(s.solde)}</b><br><small class="muted">au ${U.dfr(s.date)}</small>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>
        <p class="muted small">Reliée le ${U.dfr((l.cree_le || '').slice(0, 10))}${l.derniere_synchro ? ' · lue le ' + new Date(l.derniere_synchro).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</p>
        <div class="actions">${l.expire || (j !== null && j <= 14) ? `<button class="btn" data-act="bqRenouveler" data-banque="${U.esc(l.banque)}" data-pays="${U.esc(l.pays)}" data-type="${U.esc(l.type)}" data-id="${l.id}">${l.expire ? 'Reconnecter' : 'Renouveler l\'accord'}</button>` : ''}
          <button class="btn ghost small" data-act="bqDelier" data-id="${l.id}" data-banque="${U.esc(l.banque)}">Déconnecter</button></div></div>`;
    });
    html += `<details class="card"><summary><b>Réglages de la connexion</b></summary><p class="muted">Application Enable Banking : ${U.esc((Banque.etat.application && (Banque.etat.application.nom || Banque.etat.application.id)) || '')}</p>
      <div class="actions"><button class="btn ghost small" data-act="bqReimporter">Relire tout depuis les dates choisies</button><button class="btn ghost small danger" data-act="bqOublier">Désactiver la connexion bancaire…</button></div></details>`;
    return html;
  },

  /* Explication de l'écart, avec correction en un clic quand l'import couvre tout l'exercice */
  conseilEcart(ecart, comptes) {
    const c = Store.c; const ouv = c.ouverture || {};
    const debut = ouv.date || Store.exo().debut;
    const complet = comptes.length && comptes.every(u => { const m = Banque.d.comptes[u]; return m && m.depuis && m.depuis <= debut; });
    const nouveau = U.r2(U.num(ouv.banque) + ecart);
    return `<div class="hint">L'écart vient le plus souvent du <b>solde d'ouverture</b> (solde de la banque au ${U.dfr(debut)}), d'opérations antérieures à la date d'import ou d'un compte non relié.
      ${complet ? `<div class="actions"><button class="btn small" data-act="bqCaler" data-v="${nouveau}">Ajuster le solde d'ouverture : ${U.eur(U.num(ouv.banque))} → ${U.eur(nouveau)}</button></div>` : ` <a href="#/entreprise">Vérifier le solde d'ouverture</a>`}</div>`;
  },

  after(params) {
    if (!Sync.user || params.lien === 'erreur') { if (params.lien === 'erreur') history.replaceState(null, '', '#/banque?lien=erreur&msg=' + encodeURIComponent(params.msg || '')); return; }
    if (params.lien === 'ok') {
      history.replaceState(null, '', '#/banque');
      Banque.lireEtat().then(() => {
        const l = Banque.liens().find(x => String(x.id) === String(params.id));
        const n = Banque.affecter(l);
        const ancien = sessionStorage.getItem('compta-bq-remplace'); sessionStorage.removeItem('compta-bq-remplace');
        if (ancien && l && ancien !== String(l.id) && Banque.liens().some(x => String(x.id) === ancien)) Sync.appel('banque_delier', { id: Number(ancien) }).then(() => Banque.lireEtat()).then(() => UI.route.page === 'banque' && UI.refresh()).catch(() => null);
        UI.toast(`${l ? l.banque : 'Banque'} reliée${n ? ` : ${n} compte${n > 1 ? 's' : ''}` : ''}. Lecture des opérations…`, 'ok', 5000);
        return Banque.synchroniser({ lien: l ? l.id : null });
      }).catch(e => UI.toast(e.message, 'error', 7000));
      return;
    }
    // état à jour en arrière-plan
    const avant = JSON.stringify(Banque.etat);
    Banque.lireEtat().then(() => { if (JSON.stringify(Banque.etat) !== avant && UI.route.page === 'banque') UI.refresh(); })
      .catch(e => { const z = document.getElementById('bqCharge'); if (z) z.textContent = e.message; });
    const f = document.getElementById('bqCfg');
    if (f) {
      let pem = '';
      document.getElementById('bqPem').addEventListener('change', async e => {
        const fi = e.target.files[0]; if (!fi) return;
        pem = await fi.text();
        const m = /([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i.exec(fi.name);
        if (m) document.getElementById('bqApp').value = m[1].toLowerCase();
        document.getElementById('bqPemTxt').textContent = (/PRIVATE KEY/.test(pem) ? '✓ ' : '⚠ ') + fi.name;
        if (!/PRIVATE KEY/.test(pem)) UI.toast('Ce fichier ne ressemble pas à une clé privée (.pem).', 'error', 6000);
      });
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const app = document.getElementById('bqApp').value.trim();
        if (!pem) { UI.toast('Choisissez d\'abord le fichier .pem téléchargé.', 'error'); return; }
        if (!app) { UI.toast('Indiquez l\'identifiant de l\'application (le nom du fichier .pem).', 'error'); return; }
        const b = document.getElementById('bqCfgOk'); b.disabled = true; b.textContent = 'Vérification auprès d\'Enable Banking…';
        try {
          const r = await Sync.appel('banque_config', { app_id: app, cle: pem });
          pem = '';
          await Banque.lireEtat();
          if (r.url_retour_ok === false) UI.toast('Clé acceptée. Attention : l\'adresse de retour n\'est pas dans les « Allowed redirect URLs » de l\'application. Ajoutez-la, sinon la banque ne pourra pas revenir sur le site.', 'error', 12000);
          else UI.toast('Connexion bancaire activée ! Choisissez maintenant votre banque.', 'ok', 6000);
          UI.refresh();
          if (r.url_retour_ok !== false) setTimeout(() => Actions.bqAjouter(), 400);
        } catch (err) { UI.toast(err.message, 'error', 9000); b.disabled = false; b.textContent = 'Activer la connexion bancaire'; }
      });
    }
  },
};

Actions.bqCopier = () => { const t = document.getElementById('bqUrl').textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => UI.toast('Adresse copiée.')).catch(() => UI.toast('Sélectionnez l\'adresse et copiez-la.', 'error')); };
Actions.bqCaler = el => UI.confirm(`Toutes les opérations de la banque depuis le début de l'exercice sont importées : le solde d'ouverture devient ${U.eur(U.num(el.dataset.v))} pour que la comptabilité corresponde exactement à la banque. Vérifiez que ce montant est bien celui de votre relevé au début de l'exercice.`, () => {
  const c = Store.c; c.ouverture = Object.assign({ caisse: 0, date: Store.exo().debut }, c.ouverture, { banque: U.num(el.dataset.v) }); Store.save(); UI.toast('Solde d\'ouverture ajusté.'); UI.refresh();
}, { oui: 'Ajuster', danger: false });
Actions.bqSync = () => Banque.synchroniser();
Actions.bqReimporter = () => Banque.synchroniser({ depuis: Object.values(Banque.d.comptes).map(m => m.depuis).filter(Boolean).sort()[0] || Store.exo().debut });
Changes.bqCompteCid = el => { const m = Banque.d.comptes[el.dataset.uid] = Banque.d.comptes[el.dataset.uid] || { depuis: Store.exo().debut }; m.cid = el.value || null; Store.save(); UI.toast(el.value ? 'Les prochaines opérations de ce compte iront dans cette entreprise.' : 'Ce compte ne sera plus importé.'); };
Changes.bqCompteDepuis = el => { const m = Banque.d.comptes[el.dataset.uid] = Banque.d.comptes[el.dataset.uid] || { cid: Store.data.currentId }; const avant = m.depuis; m.depuis = el.value; Store.save(); if (el.value && (!avant || el.value < avant)) Banque.synchroniser({ depuis: el.value }); };

/* Démarre l'identification sur le site de la banque */
Banque.lier = async (banque, pays, type, duree) => {
  try {
    UI.toast('Ouverture du site de votre banque…', 'ok', 8000);
    const r = await Sync.appel('banque_lier', { banque, pays: pays || 'FR', type, duree });
    location.href = r.url;
  } catch (e) { UI.toast(e.message, 'error', 9000); }
};
Actions.bqRenouveler = el => UI.confirm(`Vous allez vous identifier sur le site de ${el.dataset.banque} pour renouveler l'accord (lecture seule). Continuer ?`, async () => {
  const ancien = el.dataset.id;
  sessionStorage.setItem('compta-bq-remplace', ancien);
  const b = (Banque.liste || []).find(x => x.nom === el.dataset.banque);
  await Banque.lier(el.dataset.banque, el.dataset.pays, el.dataset.type, b && b.duree);
}, { oui: 'Continuer', danger: false });
Actions.bqDelier = el => UI.confirm(`Déconnecter ${el.dataset.banque} ? Les opérations déjà importées restent dans votre comptabilité.`, async () => {
  try {
    const l = Banque.liens().find(x => String(x.id) === el.dataset.id);
    await Sync.appel('banque_delier', { id: Number(el.dataset.id) });
    if (l) l.comptes.forEach(c => { if (!Banque.liens().some(x => x !== l && x.comptes.some(y => y.cle === c.cle))) delete Banque.d.comptes[c.cle]; delete Banque.d.soldes[c.cle]; });
    Store.save(); await Banque.lireEtat(); UI.toast('Banque déconnectée.'); UI.refresh();
  } catch (e) { UI.toast(e.message, 'error', 7000); }
}, { oui: 'Déconnecter' });
Actions.bqOublier = () => UI.confirm('Désactiver la connexion bancaire ? Toutes les banques seront déconnectées et la clé effacée du serveur. Les opérations déjà importées restent.', async () => {
  try { await Sync.appel('banque_oublier_config', {}); Banque.d.comptes = {}; Banque.d.soldes = {}; Store.save(); await Banque.lireEtat(); UI.toast('Connexion bancaire désactivée.'); UI.refresh(); }
  catch (e) { UI.toast(e.message, 'error', 7000); }
}, { oui: 'Désactiver' });

/* Choix de la banque */
Actions.bqAjouter = async () => {
  const typeDefaut = P.isSociete() ? 'business' : 'personal';
  UI.modal({
    titre: 'Choisir ma banque', large: true,
    body: `<div class="bank-pick-head"><input type="search" id="bqQ" placeholder="Rechercher : Crédit Agricole, Qonto, Shine, BNP…" autocomplete="off">
      <div class="bq-seg"><label><input type="radio" name="bqType" value="business" ${typeDefaut === 'business' ? 'checked' : ''}><span>Compte professionnel</span></label><label><input type="radio" name="bqType" value="personal" ${typeDefaut === 'personal' ? 'checked' : ''}><span>Compte particulier</span></label></div></div>
      <div id="bqListe" class="bank-list"><p class="muted">Chargement de la liste des banques…</p></div>
      <p class="hint">Vous allez être redirigé vers le site de votre banque pour vous identifier, puis revenir ici automatiquement. Accès en lecture seule.</p>`,
    footer: '<button class="btn ghost" data-act="closeModal">Annuler</button>',
    onOpen: async m => {
      const zone = m.querySelector('#bqListe');
      const dessiner = () => {
        if (!Banque.liste) return;
        const q = U.norm(m.querySelector('#bqQ').value);
        const type = m.querySelector('[name=bqType]:checked').value;
        const l = Banque.liste.filter(b => (!b.types || !b.types.length || b.types.includes(type)) && (!q || U.norm(b.nom).includes(q)));
        zone.innerHTML = l.length ? l.slice(0, 120).map(b => `<button type="button" class="bank-item" data-nom="${U.esc(b.nom)}">${b.logo ? `<img src="${U.esc(b.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="bank-ph">🏦</span>'}<span>${U.esc(b.nom)}${b.beta ? ' <small class="muted">(bêta)</small>' : ''}</span></button>`).join('')
          : `<p class="muted">Aucune banque trouvée${q ? ' pour « ' + U.esc(m.querySelector('#bqQ').value) + ' »' : ''}${type === 'business' ? ' en compte professionnel : essayez « Compte particulier »' : ''}.</p>`;
      };
      m.querySelector('#bqQ').addEventListener('input', dessiner);
      m.querySelectorAll('[name=bqType]').forEach(r => r.addEventListener('change', dessiner));
      zone.addEventListener('click', e => {
        const b = e.target.closest('.bank-item'); if (!b) return;
        const info = Banque.liste.find(x => x.nom === b.dataset.nom);
        zone.querySelectorAll('.bank-item').forEach(x => { x.disabled = true; });
        b.classList.add('on');
        Banque.lier(info.nom, info.pays, m.querySelector('[name=bqType]:checked').value, info.duree);
      });
      try { if (!Banque.liste) Banque.liste = (await Sync.appel('banque_liste', undefined, { qs: '&pays=FR' })).banques; dessiner(); setTimeout(() => m.querySelector('#bqQ').focus(), 50); }
      catch (e) { zone.innerHTML = `<p class="warn-txt">${U.esc(e.message)}</p>`; }
    },
  });
};
