/* =====================================================================
   Compta Facile — contrôles automatiques.
   1) Vérification des numéros saisis (SIREN, TVA, IBAN) pendant la frappe.
   2) Page « Vérifications » : toute la comptabilité passée au crible.
   ===================================================================== */
'use strict';

const Valid = {
  /* Renvoie '' si correct, un message si incorrect, null si vide */
  siren(v) {
    const s = String(v || '').replace(/\s/g, '');
    if (!s) return null;
    if (!/^\d{9}$/.test(s)) return 'Le SIREN comporte 9 chiffres.';
    if (s === '356000000') return ''; // La Poste (exception connue)
    let t = 0; for (let i = 0; i < 9; i++) { let n = Number(s[8 - i]) * (i % 2 ? 2 : 1); if (n > 9) n -= 9; t += n; }
    return t % 10 === 0 ? '' : 'Ce SIREN n\'existe pas : vérifiez les chiffres (erreur de frappe ?).';
  },
  tvaFR(siren) { const s = String(siren || '').replace(/\s/g, ''); if (Valid.siren(s) !== '') return ''; const k = (12 + 3 * (Number(s) % 97)) % 97; return 'FR' + String(k).padStart(2, '0') + s; },
  tva(v, siren) {
    const s = String(v || '').replace(/[\s.-]/g, '').toUpperCase();
    if (!s) return null;
    if (!/^[A-Z]{2}[0-9A-Z]{2,13}$/.test(s)) return 'Format attendu : 2 lettres du pays puis des chiffres (ex. FR12345678901).';
    if (s.startsWith('FR')) {
      if (!/^FR[0-9A-Z]{2}\d{9}$/.test(s)) return 'Un n° de TVA français fait 13 caractères : FR + 2 caractères + SIREN.';
      if (/^\d{2}$/.test(s.slice(2, 4)) && Valid.tvaFR(s.slice(4)) !== s) return 'La clé du n° de TVA ne correspond pas au SIREN (n° correct : ' + (Valid.tvaFR(s.slice(4)) || '?') + ').';
      const sir = String(siren || '').replace(/\s/g, '');
      if (sir && s.slice(4) !== sir) return 'Le n° de TVA ne contient pas votre SIREN (' + sir + ').';
    }
    return '';
  },
  iban(v) {
    const s = String(v || '').replace(/\s/g, '').toUpperCase();
    if (!s) return null;
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return 'Format d\'IBAN incorrect (ex. FR76 3000 …).';
    if (s.startsWith('FR') && s.length !== 27) return 'Un IBAN français comporte 27 caractères.';
    const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
    let m = 0; for (const c of r) m = (m * 10 + Number(c)) % 97;
    return m === 1 ? '' : 'Cet IBAN n\'est pas valide : vérifiez les caractères (erreur de frappe ?).';
  },
  email(v) { const s = String(v || '').trim(); if (!s) return null; return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? '' : 'Adresse e-mail incorrecte.'; },
};

/* Vérification pendant la saisie : message sous le champ, n° de TVA proposé à partir du SIREN */
(function () {
  const champs = { siren: f => Valid.siren(f.value), tvaIntra: f => Valid.tva(f.value, f.form && f.form.siren ? f.form.siren.value : ''), iban: f => Valid.iban(f.value), email: f => f.type === 'email' || f.closest('.form') ? Valid.email(f.value) : null };
  const montrer = (f, msg) => {
    let el = f.parentElement.querySelector(':scope > .field-msg');
    if (!msg) { f.removeAttribute('aria-invalid'); if (el) el.remove(); return; }
    if (!el) { el = document.createElement('small'); el.className = 'field-msg'; f.insertAdjacentElement('afterend', el); }
    f.setAttribute('aria-invalid', 'true'); el.textContent = msg;
  };
  const verifier = f => { const v = champs[f.name]; if (!v || f.closest('#authForm')) return; montrer(f, v(f)); };
  document.addEventListener('focusout', e => {
    const f = e.target; if (!f.name || !champs[f.name]) return;
    verifier(f);
    if (f.name === 'siren' && Valid.siren(f.value) === '' && f.form && f.form.tvaIntra && !f.form.tvaIntra.value.trim()) {
      const reg = f.form.regimeTva ? (f.form.regimeTva.value || '') : '';
      if (reg !== 'franchise') { f.form.tvaIntra.value = Valid.tvaFR(f.value); montrer(f.form.tvaIntra, ''); UI.toast('N° de TVA intracommunautaire calculé à partir du SIREN.'); }
    }
  });
  document.addEventListener('input', e => { const f = e.target; if (f.getAttribute && f.getAttribute('aria-invalid') && champs[f.name]) verifier(f); });
})();

/* =================== Page « Vérifications » =================== */
Store.listeners.push(() => { Controles._v++; });
const Controles = {
  doublons(ops) {
    const vus = new Map(); const out = [];
    ops.forEach(o => { const k = o.type + '|' + o.date + '|' + U.r2(o.ttc) + '|' + U.norm(o.libelle).slice(0, 12); if (vus.has(k)) out.push([vus.get(k), o]); else vus.set(k, o); });
    return out;
  },
  trousNumeros(facts) {
    const parSerie = {};
    facts.filter(f => f.numero && Engine.factureActive(f)).forEach(f => { const m = String(f.numero).match(/^(.*?)(\d+)$/); if (!m) return; (parSerie[m[1]] = parSerie[m[1]] || []).push({ n: Number(m[2]), f }); });
    const trous = []; const ordre = [];
    Object.entries(parSerie).forEach(([serie, l]) => {
      l.sort((a, b) => a.n - b.n);
      for (let k = 1; k < l.length; k++) {
        if (l[k].n - l[k - 1].n > 1) trous.push(`${serie}${String(l[k - 1].n + 1).padStart(String(l[k].n).length, '0')}${l[k].n - l[k - 1].n > 2 ? ' à ' + serie + (l[k].n - 1) : ''}`);
        if (l[k].f.date < l[k - 1].f.date) ordre.push(l[k].f.numero);
      }
    });
    return { trous, ordre };
  },
  /* Liste des contrôles : [niveau, titre, détail, lien, bouton] ; niveau ok | warn | danger | info */
  _v: 0,
  liste() {
    const cle = [Store.data.currentId, Store.data.exoOffset, Controles._v, U.today(), typeof Sync !== 'undefined' ? [Sync.etat, Sync.meta.dirty, !!Sync.user].join() : ''].join('|');
    if (Controles._cle !== cle) { Controles._cle = cle; Controles._res = Controles.calculer(); }
    return Controles._res.slice();
  },
  calculer() {
    const c = Store.c; const i = c.info; const exo = Store.exo(); const out = [];
    const add = (ok, titre, siOk, siKo, lien, btn = 'Corriger', niv = 'warn') => out.push({ niv: ok ? 'ok' : niv, titre, detail: ok ? siOk : siKo, lien, btn });
    const ops = c.operations.filter(o => o.date >= exo.debut && o.date <= exo.fin);

    // Sauvegarde
    const enLigne = typeof Sync !== 'undefined' && Sync.user;
    add(enLigne && !Sync.meta.dirty && Sync.etat === 'ok', 'Sauvegarde en ligne',
      'Toutes vos données sont enregistrées dans votre base de données en ligne.',
      enLigne ? 'Des modifications ne sont pas encore enregistrées en ligne : ' + (Sync.message || 'en attente de connexion.') : 'Vos données ne sont que sur cet appareil : créez un compte pour tout enregistrer en ligne.',
      enLigne ? '#/donnees' : '#/compte?mode=signup', enLigne ? 'Voir' : 'Créer un compte', enLigne ? 'warn' : 'danger');

    // Identité de l'entreprise
    const eSiren = Valid.siren(i.siren), eTva = Valid.tva(i.tvaIntra, i.siren), eIban = Valid.iban(i.iban);
    add(eSiren === '', 'Numéro SIREN', 'Le SIREN ' + U.esc(i.siren) + ' est valide.', eSiren === null ? 'SIREN non renseigné : obligatoire sur les factures et le FEC.' : eSiren, '#/entreprise', 'Compléter', eSiren === null ? 'warn' : 'danger');
    if (P.hasTva()) add(eTva === '', 'N° de TVA intracommunautaire', 'Le n° de TVA est valide.', eTva === null ? 'N° de TVA non renseigné : obligatoire sur vos factures.' + (eSiren === '' ? ' Le vôtre est probablement ' + Valid.tvaFR(i.siren) + '.' : '') : eTva, '#/entreprise', 'Compléter');
    if (eIban !== null) add(eIban === '', 'IBAN', 'L\'IBAN indiqué sur vos factures est valide.', eIban, '#/entreprise', 'Corriger', 'danger');
    add(!!(i.adresse && i.cp && i.ville), 'Adresse de l\'entreprise', 'L\'adresse est complète (mention obligatoire des factures).', 'Adresse incomplète : elle doit figurer sur vos factures.', '#/entreprise', 'Compléter');

    // Opérations
    const aClasser = ops.filter(o => !o.cat || o.cat === 'a_classer').length;
    add(!aClasser, 'Opérations classées', 'Toutes les opérations de l\'exercice ont une catégorie.', `${aClasser} opération(s) « à classer » : elles faussent la TVA et le résultat.`, '#/operations?filtre=a_classer', 'Classer');
    const sansJ = ops.filter(o => o.type === 'depense' && !o.justif && o.cat !== 'ik' && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind)).length;
    add(!sansJ, 'Justificatifs', 'Chaque dépense a son justificatif.', `${sansJ} dépense(s) sans justificatif. Sans facture, la TVA n'est pas récupérable en cas de contrôle.`, '#/operations?filtre=sans_justif', 'Voir', 'info');
    const dbl = Controles.doublons(ops);
    add(!dbl.length, 'Doublons', 'Aucune opération en double.', `${dbl.length} opération(s) probablement en double (même date, même montant, même libellé) : ${dbl.slice(0, 3).map(([a]) => U.esc(a.libelle) + ' du ' + U.dfr(a.date)).join(', ')}${dbl.length > 3 ? '…' : ''}`, '#/operations', 'Vérifier');
    const futur = c.operations.filter(o => o.date > U.today()).length;
    add(!futur, 'Dates', 'Aucune opération datée dans le futur.', `${futur} opération(s) datée(s) après aujourd'hui : vérifiez la date.`, '#/operations', 'Vérifier');
    const nulles = ops.filter(o => !(Number(o.ttc) > 0)).length;
    add(!nulles, 'Montants', 'Tous les montants sont positifs.', `${nulles} opération(s) avec un montant nul ou négatif.`, '#/operations', 'Vérifier');

    // Banque
    if (!P.isMicro()) {
      const solde = Engine.soldeTresorerie();
      add(solde >= 0, 'Solde bancaire', 'Le solde bancaire calculé est positif (' + U.eur(solde) + ').', 'Le solde calculé est négatif (' + U.eur(solde) + ') : une recette manque ou le solde d\'ouverture est faux.', '#/operations', 'Vérifier', 'danger');
      const pointees = ops.filter(o => o.pointe).length;
      add(!ops.length || pointees === ops.length, 'Rapprochement bancaire', 'Toutes les opérations sont pointées sur le relevé.', `${ops.length - pointees} opération(s) sur ${ops.length} non pointées : cochez ✓ celles qui figurent sur votre relevé.`, '#/operations', 'Pointer', 'info');
    }

    // Factures
    const { trous, ordre } = Controles.trousNumeros(c.factures);
    add(!trous.length, 'Numérotation des factures', 'Les numéros de facture se suivent sans trou.', 'Numéros manquants : ' + trous.slice(0, 5).join(', ') + '. La loi impose une numérotation continue (une facture annulée se corrige par un avoir).', '#/factures', 'Voir', 'danger');
    add(!ordre.length, 'Chronologie des factures', 'Les dates suivent l\'ordre des numéros.', 'Facture(s) datée(s) avant la précédente : ' + ordre.slice(0, 5).join(', ') + '.', '#/factures', 'Voir');
    const retard = c.factures.filter(f => f.statut === 'emise' && (f.doc || 'facture') === 'facture' && f.echeance && f.echeance < U.today());
    add(!retard.length, 'Factures impayées', 'Aucune facture client en retard.', `${retard.length} facture(s) en retard de paiement : relancez ou encaissez-les.`, '#/factures', 'Voir', 'info');

    // Comptabilité
    if (!P.isMicro()) {
      const bal = Engine.balance(Engine.entries(exo));
      const D = U.sum(bal, x => x.debit), C = U.sum(bal, x => x.credit);
      add(Math.abs(D - C) < 0.01, 'Écritures équilibrées', `Débit = crédit (${U.eur(D)}).`, `Écart de ${U.eur(D - C)} entre débit et crédit.`, '#/balance', 'Voir', 'danger');
      const B = Engine.bilan(exo);
      if (P.isBNC()) {
        const civil = Store.info.exerciceDebut.slice(5) === '01-01' && Store.info.exerciceFin.slice(5) === '12-31';
        add(civil, 'Exercice civil (BNC)', 'Votre exercice suit l\'année civile, comme l\'exige la déclaration 2035.', 'Pour une profession libérale (2035), l\'exercice doit aller du 1er janvier au 31 décembre. Corrigez les dates dans « Mon entreprise ».', '#/entreprise', 'Corriger', 'warn');
      }
      add(Math.abs(B.ecart) < 0.01, 'Bilan équilibré', 'Actif = passif (' + U.eur(B.A.total) + ').', 'Écart de ' + U.eur(B.ecart) + ' entre l\'actif et le passif.', '#/etats', 'Voir', 'danger');
    }

    // Déclarations
    if (typeof Echeances !== 'undefined') {
      const y = new Date().getFullYear();
      const enRetard = Echeances.liste(y).concat(Echeances.liste(y - 1)).filter(e => e.etat === 'retard');
      add(!enRetard.length, 'Déclarations', 'Toutes les déclarations passées sont marquées comme faites.', `${enRetard.length} déclaration(s) passée(s) non marquée(s) comme faite(s) : ${enRetard.slice(0, 3).map(e => U.esc(e.titre)).join(', ')}${enRetard.length > 3 ? '…' : ''}.`, '#/declarations?f=afaire', 'Voir', 'danger');
    }

    // Seuils micro / franchise
    if (P.isMicro()) {
      const y = new Date().getFullYear(); const ca = Engine.microCA(`${y}-01-01`, `${y}-12-31`); const R = Store.rates;
      const depasse = ca.vente > R.micro.plafond.vente || U.r2(ca.services + ca.bnc) > R.micro.plafond.services;
      add(!depasse, 'Plafonds de la micro-entreprise', 'Votre chiffre d\'affaires reste sous les plafonds.', 'Plafond dépassé : vous sortirez du régime micro si cela se répète 2 années de suite.', '#/urssaf', 'Détails', 'danger');
    }
    return out;
  },
  problemes() { return Controles.liste().filter(x => x.niv === 'warn' || x.niv === 'danger').length; },
};

Pages.verifications = {
  titre: 'Vérifications', menu: 'Vérifications',
  badge: () => { if (!Store.c) return ''; const n = Controles.liste().filter(x => x.niv === 'danger').length; return n ? `<em class="badge">${n}</em>` : ''; },
  aide: `<p>Le site <b>contrôle automatiquement toute votre comptabilité</b>, comme le ferait un expert-comptable avant de valider vos comptes :</p>
    <ul><li>numéros SIREN, TVA et IBAN (calcul de la clé de contrôle) ;</li><li>opérations à classer, en double, sans justificatif, datées dans le futur ;</li><li>numérotation continue des factures (obligation légale) ;</li><li>équilibre des écritures et du bilan ;</li><li>déclarations oubliées, seuils dépassés ;</li><li>sauvegarde en ligne.</li></ul>
    <p>Corrigez les points en <b style="color:var(--neg)">rouge</b> en priorité. Les points en bleu sont des conseils.</p>`,
  render() {
    const l = Controles.liste();
    const n = k => l.filter(x => x.niv === k).length;
    const score = Math.round(100 * n('ok') / Math.max(1, l.length));
    const ordre = { danger: 0, warn: 1, info: 2, ok: 3 };
    const ico = { ok: '✓', warn: '!', danger: '✕', info: 'i' };
    return `<div class="card verif-head"><div class="verif-score ${n('danger') ? 'neg' : n('warn') ? 'warn' : 'ok'}"><b>${score} %</b><small>des contrôles<br>sont bons</small></div>
        <div><h3>${n('danger') ? 'À corriger en priorité' : n('warn') ? 'Presque parfait' : 'Tout est en ordre ✓'}</h3>
        <p>${n('ok')} contrôle(s) bon(s) · <b>${n('danger')}</b> à corriger · ${n('warn')} à vérifier · ${n('info')} conseil(s)</p>
        <div class="progress"><i style="width:${score}%"></i></div></div></div>
      <div class="card flush">${l.sort((a, b) => ordre[a.niv] - ordre[b.niv]).map(x => `<div class="verif ${x.niv}"><span class="verif-ico">${ico[x.niv]}</span><div><b>${x.titre}</b><small>${x.detail}</small></div>${x.niv !== 'ok' && x.lien ? `<a class="btn small ${x.niv === 'danger' ? '' : 'ghost'}" href="${x.lien}">${x.btn}</a>` : '<span></span>'}</div>`).join('')}</div>`;
  },
};
