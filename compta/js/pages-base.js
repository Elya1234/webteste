/* =====================================================================
   Compta Facile — assistant de démarrage, fiche entreprise, accueil.
   ===================================================================== */
'use strict';

/* ---------- Champs de la fiche entreprise (partagés assistant / fiche) ---------- */
function champsEntreprise(i, { etapes = false } = {}) {
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${U.esc(typeof v === 'string' ? v : v.label)}</option>`).join('');
  const radioCards = (name, obj, sel, desc) => `<div class="cards-choice">${Object.entries(obj).map(([k, v]) => `
      <label class="choice"><input type="radio" name="${name}" value="${k}" ${k === sel ? 'checked' : ''}><span><b>${U.esc(typeof v === 'string' ? v : v.label)}</b>${desc && desc[k] ? `<small>${desc[k]}</small>` : ''}</span></label>`).join('')}</div>`;
  const descFormes = {
    micro: 'Le plus simple : cotisations et impôt calculés sur le chiffre d\'affaires. Pas de bilan.',
    ei: 'Entreprise individuelle avec comptabilité complète. Bénéfice imposé à l\'impôt sur le revenu.',
    eurl: 'Société avec un seul associé, gérant non salarié (TNS).', sarl: 'Société à plusieurs associés.',
    sasu: 'Société avec un seul associé, président assimilé salarié.', sas: 'Société par actions simplifiée.',
    sci: 'Société civile immobilière à l\'impôt sur le revenu.',
  };
  const descTva = {
    franchise: 'Vous ne facturez pas de TVA. Mention « TVA non applicable, art. 293 B du CGI » sur vos factures.',
    rs: 'Une déclaration par an (CA12) et deux acomptes (juillet, décembre).',
    rn: 'Déclaration chaque mois (ou trimestre si moins de 4 000 € de TVA par an).',
  };
  const s1 = `<fieldset data-step="1"><legend>1. Votre entreprise</legend>
    <div class="grid2">
      <label>Nom de l'entreprise *<input name="nom" required value="${U.esc(i.nom)}" placeholder="ex. Atelier Dupont"></label>
      <label>Date de création<input type="date" name="dateCreation" value="${U.esc(i.dateCreation)}"></label>
      <label>SIREN ${UI.tip('9 chiffres, visible sur votre avis de situation INSEE ou sur annuaire-entreprises.data.gouv.fr')}<input name="siren" inputmode="numeric" maxlength="11" value="${U.esc(i.siren)}" placeholder="123 456 789"></label>
      <label>N° TVA intracommunautaire<input name="tvaIntra" value="${U.esc(i.tvaIntra)}" placeholder="FR12 123456789"></label>
    </div>
    <h4>Forme juridique</h4>${radioCards('forme', Object.fromEntries(Object.entries(FORMES).map(([k, v]) => [k, v.label])), i.forme, descFormes)}
  </fieldset>`;
  const s2 = `<fieldset data-step="2"><legend>2. Votre activité</legend>
    ${radioCards('activite', Object.fromEntries(Object.entries(ACTIVITES).map(([k, v]) => [k, v.label])), i.activite)}
    <div class="only-micro grid2">
      <label>Déclaration URSSAF<select name="microPeriodicite">${opt({ mensuelle: 'Mensuelle', trimestrielle: 'Trimestrielle' }, i.microPeriodicite)}</select></label>
      <label class="only-bnc">Caisse de retraite (libéral)<select name="caisse">${opt({ ssi: 'Sécurité sociale des indépendants (SSI)', cipav: 'CIPAV (professions réglementées)' }, i.caisse)}</select></label>
      <label class="check"><input type="checkbox" name="versementLiberatoire" ${i.versementLiberatoire ? 'checked' : ''}> J'ai opté pour le versement libératoire de l'impôt ${UI.tip('Option possible si votre revenu fiscal de référence n\'est pas trop élevé : l\'impôt est payé avec les cotisations, en % du chiffre d\'affaires.')}</label>
      <label class="check"><input type="checkbox" name="acre" ${i.acre ? 'checked' : ''}> Je bénéficie de l'ACRE (réduction de cotisations la 1re année)</label>
    </div>
    <div class="only-reel grid2">
      <label>Imposition des bénéfices ${UI.tip('EI et EURL d\'une personne physique : impôt sur le revenu par défaut (option IS possible). SARL, SAS, SASU : impôt sur les sociétés.')}<select name="impot">${opt({ ir: 'Impôt sur le revenu (IR)', is: 'Impôt sur les sociétés (IS)' }, i.impot || (FORMES[i.forme] || {}).regime)}</select></label>
      <label class="check only-is"><input type="checkbox" name="isTauxReduit" ${i.isTauxReduit !== false ? 'checked' : ''}> Taux réduit d'IS de 15 % ${UI.tip('PME avec CA < 10 M€, capital entièrement libéré et détenu à 75 % au moins par des personnes physiques.')}</label>
    </div>
  </fieldset>`;
  const s3 = `<fieldset data-step="3"><legend>3. TVA</legend>
    ${radioCards('regimeTva', REGIMES_TVA, i.regimeTva, descTva)}
    <div class="grid2 only-tva">
      <label class="only-rn">Fréquence des déclarations CA3<select name="periodiciteTva">${opt({ mensuelle: 'Mensuelle', trimestrielle: 'Trimestrielle' }, i.periodiciteTva)}</select></label>
      <label class="check"><input type="checkbox" name="tvaSurDebits" ${i.tvaSurDebits ? 'checked' : ''}> Option « TVA sur les débits » ${UI.tip('Par défaut, la TVA sur les services est due à l\'encaissement. Avec cette option, elle est due dès la facture.')}</label>
    </div>
  </fieldset>`;
  const s4 = `<fieldset data-step="4"><legend>4. Exercice et coordonnées</legend>
    <div class="grid2">
      <label>Début de l'exercice<input type="date" name="exerciceDebut" value="${U.esc(i.exerciceDebut)}"></label>
      <label>Fin de l'exercice (clôture)<input type="date" name="exerciceFin" value="${U.esc(i.exerciceFin)}"></label>
      <label>Solde du compte bancaire au début ${UI.tip('Le montant sur votre compte pro au début de l\'exercice (0 si vous démarrez).')}<input name="soldeBanque" inputmode="decimal" value="${U.esc(i.soldeBanque ?? '')}" placeholder="0,00"></label>
      <label class="only-societe">Capital social (€)<input name="capital" inputmode="decimal" value="${U.esc(i.capital || '')}"></label>
      <label>Adresse<input name="adresse" value="${U.esc(i.adresse)}"></label>
      <div class="grid2 tight"><label>Code postal<input name="cp" value="${U.esc(i.cp)}"></label><label>Ville<input name="ville" value="${U.esc(i.ville)}"></label></div>
      <label>E-mail<input type="email" name="email" value="${U.esc(i.email)}"></label>
      <label>Téléphone<input name="tel" value="${U.esc(i.tel)}"></label>
      <label>IBAN (affiché sur les factures)<input name="iban" value="${U.esc(i.iban)}"></label>
      <label>BIC<input name="bic" value="${U.esc(i.bic)}"></label>
      <label class="only-irperso">Nombre de parts fiscales du foyer ${UI.tip('1 pour une personne seule, 2 pour un couple marié/pacsé, +0,5 par enfant (1 à partir du 3e).')}<input name="partsFiscales" inputmode="decimal" value="${U.esc(i.partsFiscales)}"></label>
      <label class="only-irperso">Autres revenus imposables du foyer (€/an)<input name="autresRevenus" inputmode="decimal" value="${U.esc(i.autresRevenus || '')}"></label>
    </div>
  </fieldset>`;
  return s1 + s2 + s3 + s4;
}

function majVisibilite(form, ev) {
  const v = n => { const el = form.querySelector(`[name=${n}]:checked`) || form.querySelector(`[name=${n}]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : ''; };
  const forme = v('forme');
  if (ev && ev.target && ev.target.name === 'forme' && form.querySelector('[name=impot]')) form.querySelector('[name=impot]').value = FORMES[forme].regime === 'micro' ? 'ir' : FORMES[forme].regime;
  const act = v('activite'), tva = v('regimeTva');
  const micro = forme === 'micro';
  const soc = FORMES[forme] && FORMES[forme].societe;
  const is = !micro && v('impot') === 'is';
  const show = (sel, on) => form.querySelectorAll(sel).forEach(el => el.classList.toggle('hidden', !on));
  show('.only-micro', micro); show('.only-reel', !micro); show('.only-bnc', act === 'bnc');
  show('.only-tva', tva !== 'franchise'); show('.only-rn', tva === 'rn');
  show('.only-societe', soc); show('.only-is', is); show('.only-irperso', !is && !soc);
}

function lireEntreprise(form, base = {}) {
  const d = UI.formData(form);
  const i = Object.assign({}, base, d);
  i.siren = (i.siren || '').replace(/\D/g, '');
  i.capital = U.num(i.capital); i.partsFiscales = U.num(i.partsFiscales) || 1; i.autresRevenus = U.num(i.autresRevenus);
  if (i.forme === 'micro' && !base.regimeTvaChoisi && !d.regimeTva) i.regimeTva = 'franchise';
  return i;
}

/* ---------- Assistant de démarrage ---------- */
const Onboarding = {
  step: 1,
  show(ajout = false) {
    document.body.classList.add('onboarding');
    const y = new Date().getFullYear();
    const base = newCompany().info;
    Onboarding.step = 1;
    document.getElementById('view').innerHTML = '';
    document.getElementById('sidebar').innerHTML = '';
    document.getElementById('topbar').innerHTML = '';
    UI.modal({
      titre: ajout ? 'Ajouter une entreprise' : `Bienvenue dans ${APP_NAME}`, large: true,
      body: `${ajout ? '' : `<div class="welcome"><p><b>Je m'occupe de toute votre comptabilité :</b> vous saisissez ou importez vos opérations, le site trie, calcule et prépare vos déclarations (TVA, URSSAF, impôts, bilan, FEC). Vous n'avez plus qu'à recopier les montants sur impots.gouv.fr ou urssaf.fr.</p>
        <p class="muted">4 petites étapes. Vous pourrez tout modifier plus tard.</p></div>`}
        <div class="stepper">${[1, 2, 3, 4].map(n => `<span data-s="${n}">${n}</span>`).join('')}</div>
        <form id="obForm" class="form" novalidate>${champsEntreprise(Object.assign(base, { exerciceDebut: `${y}-01-01`, exerciceFin: `${y}-12-31` }), { etapes: true })}</form>`,
      footer: `${ajout ? '<button class="btn ghost" data-act="obCancel">Annuler</button>' : '<button class="btn ghost" data-act="obDemo">Essayer avec un exemple</button>' + (typeof Sync !== 'undefined' && Sync.configure ? '<a class="btn ghost" href="#/compte">J\'ai déjà un compte</a>' : '')}
        <span class="spacer"></span><button class="btn ghost" data-act="obPrev">Précédent</button><button class="btn" data-act="obNext">Suivant</button>`,
      onOpen: m => {
        const f = m.querySelector('#obForm');
        f.addEventListener('change', e => { if (e.target.name === 'regimeTva') Onboarding._tvaTouched = true; majVisibilite(f, e); });
        majVisibilite(f); Onboarding.showStep();
        m.querySelector('.modal-head .icon-btn').style.display = ajout ? '' : 'none';
      },
    });
  },
  showStep() {
    const m = document.getElementById('modal'); if (!m) return;
    m.querySelectorAll('fieldset[data-step]').forEach(fs => fs.classList.toggle('hidden', Number(fs.dataset.step) !== Onboarding.step));
    m.querySelectorAll('.stepper span').forEach(s => s.classList.toggle('on', Number(s.dataset.s) <= Onboarding.step));
    m.querySelector('[data-act=obPrev]').style.visibility = Onboarding.step > 1 ? 'visible' : 'hidden';
    m.querySelector('[data-act=obNext]').textContent = Onboarding.step === 4 ? 'Créer mon espace' : 'Suivant';
    // micro → franchise conseillée
    const f = m.querySelector('#obForm');
    if (Onboarding.step === 3 && f.querySelector('[name=forme]:checked').value === 'micro' && !Onboarding._tvaTouched) {
      f.querySelector('[name=regimeTva][value=franchise]').checked = true; majVisibilite(f);
    }
  },
  finish() {
    const f = document.getElementById('obForm');
    const i = lireEntreprise(f);
    if (!i.nom.trim()) { Onboarding.step = 1; Onboarding.showStep(); UI.toast('Indiquez le nom de l\'entreprise.', 'error'); return; }
    const solde = U.num(i.soldeBanque); delete i.soldeBanque;
    const c = Store.addCompany(i);
    c.ouverture = { banque: solde, caisse: 0, date: i.exerciceDebut };
    Store.save(); UI.close();
    UI.toast('Votre espace est prêt !');
    UI.go('#/accueil');
    if (typeof Sync !== 'undefined' && !Sync.user) setTimeout(Onboarding.proposerCompte, 400);
  },
  /* Dernière étape : enregistrer tout en ligne dès le départ */
  proposerCompte() {
    UI.modal({
      titre: 'Dernière étape : tout enregistrer en ligne',
      body: `<p>Créez votre compte pour que <b>toutes vos données soient enregistrées dans votre base de données en ligne</b>, avec un historique de chaque version. Vous les retrouvez sur tous vos appareils, et rien n'est perdu si ce téléphone ou cet ordinateur est perdu.</p>
        <form id="obCompte" class="form"><label>Adresse e-mail<input type="email" name="email" autocomplete="email" required></label>
        <div class="grid2"><label>Mot de passe (8 caractères minimum)<input type="password" name="pwd" minlength="8" autocomplete="new-password" required></label><label>Confirmer<input type="password" name="pwd2" minlength="8" autocomplete="new-password" required></label></div>
        <p class="hint">Déjà un compte ? <a href="#/compte" data-act="closeModal">Connectez-vous</a> : les données seront réunies.</p></form>`,
      footer: '<button class="btn ghost" data-act="closeModal">Plus tard</button><span class="spacer"></span><button class="btn" id="obCompteOk">Créer mon compte</button>',
      onOpen: m => {
        const f = m.querySelector('#obCompte'); const btn = m.querySelector('#obCompteOk');
        const go = async e => {
          if (e) e.preventDefault();
          const d = UI.formData(f);
          if (Valid.email(d.email) !== '') { UI.toast('Indiquez une adresse e-mail correcte.', 'error'); return; }
          if ((d.pwd || '').length < 8) { UI.toast('Mot de passe trop court (8 caractères minimum).', 'error'); return; }
          if (d.pwd !== d.pwd2) { UI.toast('Les deux mots de passe ne sont pas identiques.', 'error'); return; }
          btn.disabled = true;
          try { const s = await Sync.appel('inscription', { email: d.email, mot_de_passe: d.pwd, appareil: Sync.appareil() }); UI.close(); await Sync.connecte(s, 'Compte créé : tout est enregistré en ligne.'); }
          catch (err) { UI.toast(err.message, 'error', 6000); btn.disabled = false; }
        };
        f.addEventListener('submit', go); btn.onclick = go;
      },
    });
  },
};
Actions.obNext = () => { if (Onboarding.step < 4) { if (Onboarding.step === 1 && !document.querySelector('#obForm [name=nom]').value.trim()) { UI.toast('Indiquez le nom de l\'entreprise.', 'error'); return; } Onboarding.step++; Onboarding.showStep(); } else Onboarding.finish(); };
Actions.proposerCompte = () => Onboarding.proposerCompte();
Actions.obPrev = () => { if (Onboarding.step > 1) { Onboarding.step--; Onboarding.showStep(); } };
Actions.obCancel = () => { UI.close(); UI.render(); };
Actions.obDemo = () => { Demo.creer(); UI.close(); UI.toast('Exemple chargé : explorez librement, vous pourrez le supprimer.'); UI.go('#/accueil'); };

/* ---------- Données de démonstration ---------- */
const Demo = {
  creer() {
    const y = new Date().getFullYear();
    const c = Store.addCompany({ nom: 'Studio Exemple (démo)', forme: 'eurl', activite: 'services_bic', regimeTva: 'rn', periodiciteTva: 'mensuelle', siren: '123456782', tvaIntra: 'FR11123456782', adresse: '12 rue de la Paix', cp: '75002', ville: 'Paris', email: 'contact@exemple.fr', iban: 'FR76 3000 1007 9412 3456 7890 185', capital: 1000, exerciceDebut: `${y}-01-01`, exerciceFin: `${y}-12-31`, dateCreation: `${y - 1}-06-01` });
    c.ouverture = { banque: 8500, caisse: 0, date: `${y}-01-01` };
    const ops = [];
    const add = (m, d, type, libelle, ttc, cat, extra = {}) => ops.push(Object.assign({ id: U.uid(), date: U.ymd(y, m, d), type, libelle, tiers: '', ttc, cat, tauxTva: CAT[cat] ? CAT[cat].tva : 20, paiement: 'virement' }, extra));
    const moisMax = Math.min(11, new Date().getMonth());
    for (let m = 0; m <= moisMax; m++) {
      add(m, 3, 'depense', 'Loyer bureau', 960, 'loyer', { tiers: 'SCI Les Tilleuls', paiement: 'prelevement' });
      add(m, 5, 'depense', 'Abonnement Orange Pro', 47.99, 'telecom', { paiement: 'prelevement' });
      add(m, 8, 'depense', 'Adobe Creative Cloud', 71.99, 'logiciels', { paiement: 'cb' });
      add(m, 10, 'recette', 'Virement client - site vitrine', 2400 + (m % 3) * 600, 'prest_serv', { tiers: ['Boulangerie Martin', 'Cabinet Lefèvre', 'Garage du Centre'][m % 3] });
      add(m, 15, 'depense', 'Cotisations URSSAF gérant', 780, 'cotis_exploitant', { paiement: 'prelevement' });
      add(m, 20, 'recette', 'Maintenance mensuelle', 360, 'prest_serv', { tiers: 'Hôtel Bellevue' });
      add(m, 24, 'depense', 'Frais tenue de compte', 12.5, 'banque', { paiement: 'prelevement' });
      if (m % 2 === 0) add(m, 18, 'depense', 'SNCF Paris-Lyon', 98, 'deplacements', { tauxTva: 10, paiement: 'cb' });
      if (m % 3 === 1) add(m, 22, 'depense', 'Restaurant client', 64.5, 'repas', { tauxTva: 10, paiement: 'cb' });
      if (m === 1) add(m, 12, 'depense', 'MacBook Pro', 2399, 'immo_info', { paiement: 'cb', duree: 3 });
      if (m === 2) add(m, 6, 'depense', 'Assurance RC Pro', 420, 'assurance', { tauxTva: 0 });
      if (m === 3) add(m, 14, 'depense', 'Honoraires avocat statuts', 600, 'honoraires');
      if (m > 0) add(m, 19, 'depense', 'Paiement TVA ' + U.mois(m - 1), 0, 'paiement_tva', { paiement: 'prelevement', _tva: true });
    }
    add(Math.min(4, moisMax), 2, 'depense', 'CARTE AMAZON MARKETPLACE', 89.9, 'a_classer', { paiement: 'cb' });
    c.operations = ops;
    // montants TVA payés = TVA nette du mois précédent
    ops.filter(o => o._tva).forEach(o => {
      const m = Number(o.date.slice(5, 7)) - 2;
      const t = Engine.tva(U.ymd(y, m, 1), U.lastDay(y, m));
      o.ttc = t.aPayer; delete o._tva;
    });
    c.operations = ops.filter(o => (o.cat !== 'paiement_tva' || o.ttc > 0) && o.date <= U.today());
    c.factures = [{ id: U.uid(), doc: 'facture', numero: `F${y}-001`, date: U.ymd(y, moisMax, 2), echeance: U.addDays(U.ymd(y, moisMax, 2), 30), statut: 'emise',
      client: { nom: 'Fleuriste Rose & Lys', adresse: '4 avenue Foch\n69006 Lyon', siren: '', email: '' },
      lignes: [{ desc: 'Création boutique en ligne', qte: 1, pu: 3200, tva: 20, cat: 'prest_serv' }, { desc: 'Formation à l\'outil (demi-journée)', qte: 1, pu: 350, tva: 20, cat: 'prest_serv' }], notes: '' }];
    // exemple réaliste : les déclarations passées (sauf la dernière) sont déjà faites
    if (typeof Echeances !== 'undefined') {
      const passees = Echeances.liste(y - 1).concat(Echeances.liste(y)).filter(e => e.date < U.today());
      passees.slice(0, -1).forEach(e => c.declarations.push({ type: e.cle.type, debut: e.cle.debut, fin: e.cle.fin, titre: e.titre, le: e.date }));
    }
    Store.save();
  },
};

/* ---------- Fiche entreprise ---------- */
Pages.entreprise = {
  titre: 'Mon entreprise', menu: 'Mon entreprise',
  aide: `<p>Ces informations déterminent <b>tous les calculs</b> : régime de TVA, cotisations, impôt, échéances, mentions sur les factures.</p>
    <ul><li><b>Micro-entreprise</b> : pas de TVA tant que vous restez sous les seuils de franchise, cotisations en % du CA.</li>
    <li><b>Réel</b> (EI, EURL, SARL, SAS…) : comptabilité complète, bilan, liasse fiscale, FEC.</li></ul>
    <p>Si votre situation change (dépassement de seuil, option pour l'IS, nouvelle adresse…), modifiez-la ici : tout est recalculé.</p>`,
  render() {
    const c = Store.c; const i = Object.assign({}, c.info, { soldeBanque: c.ouverture.banque || '' });
    return `<form id="entForm" class="form card">${champsEntreprise(i)}
      <fieldset><legend>Factures</legend><div class="grid2">
        <label>Préfixe des numéros de facture<input name="prefixeFacture" value="${U.esc(i.prefixeFacture)}"></label>
        <label>Conditions de paiement<input name="conditionsPaiement" value="${U.esc(i.conditionsPaiement)}"></label>
        <label class="span2">Mention de pénalités de retard<textarea name="penalites" rows="2">${U.esc(i.penalites)}</textarea></label>
        <label class="span2">Mentions complémentaires (assurance, RCS / RM, etc.)<textarea name="mentionsFacture" rows="2" placeholder="ex. RCS Paris 123 456 789 - Assurance RC Pro : AXA, contrat n°…">${U.esc(i.mentionsFacture)}</textarea></label>
        <label>Logo (image)<input type="file" accept="image/*" id="logoFile"></label>
        <div>${i.logo ? `<img src="${i.logo}" alt="Logo" class="logo-prev"> <button type="button" class="btn ghost small" data-act="delLogo">Retirer</button>` : '<span class="muted">Aucun logo</span>'}</div>
      </div></fieldset>
      <div class="actions"><button class="btn" type="submit">Enregistrer</button><span class="spacer"></span><button type="button" class="btn danger ghost" data-act="delCompany">Supprimer cette entreprise</button></div>
    </form>`;
  },
  after() {
    const f = document.getElementById('entForm');
    f.addEventListener('change', e => majVisibilite(f, e)); majVisibilite(f);
    f.querySelector('#logoFile').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      if (file.size > 400000) { UI.toast('Logo trop lourd (max 400 Ko).', 'error'); return; }
      const r = new FileReader(); r.onload = () => { Store.c.info.logo = r.result; Store.save(); UI.refresh(); }; r.readAsDataURL(file);
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const c = Store.c;
      const i = lireEntreprise(f, c.info);
      c.ouverture.banque = U.num(i.soldeBanque); c.ouverture.date = c.ouverture.date || i.exerciceDebut; delete i.soldeBanque;
      i.logo = c.info.logo;
      c.info = i; Store.save(); UI.toast('Informations enregistrées. Tous les calculs sont à jour.'); UI.refresh();
    });
  },
};
Actions.delLogo = () => { Store.c.info.logo = ''; Store.save(); UI.refresh(); };
Actions.delCompany = () => UI.confirm(`Supprimer définitivement <b>${U.esc(Store.info.nom)}</b> et toutes ses données ? Pensez à faire une sauvegarde avant.`, () => { Store.deleteCompany(Store.c.id); UI.go('#/accueil'); });

/* ---------- Tableau de bord ---------- */
Pages.accueil = {
  titre: 'Tableau de bord', menu: 'Tableau de bord',
  aide: `<p>Votre situation en un coup d'œil, mise à jour à chaque saisie.</p>
    <ol><li><b>Saisissez</b> vos recettes et dépenses (ou importez votre relevé bancaire).</li>
    <li><b>Classez</b> les opérations signalées « à classer ».</li>
    <li><b>Joignez</b> vos justificatifs (photo ou PDF).</li>
    <li>À chaque échéance, ouvrez la page de déclaration : <b>les montants sont déjà calculés</b>.</li></ol>`,
  render() {
    const c = Store.c; const exo = Store.exo(); const i = c.info;
    const alertes = Engine.alertes();
    const tre = Engine.soldeTresorerie(exo.fin < U.today() ? exo.fin : U.today());
    let kpis = '';
    if (P.isMicro()) {
      const ca = Engine.microCA(exo.debut, exo.fin);
      const co = Engine.microCotisations(ca);
      const dep = U.sum(c.operations.filter(o => o.type === 'depense' && o.date >= exo.debut && o.date <= exo.fin && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind)), o => o.ttc);
      const R = Store.rates.micro;
      const plaf = i.activite === 'vente' ? R.plafond.vente : R.plafond.services;
      kpis = UI.kpi('Chiffre d\'affaires encaissé', U.eur(ca.total, 0), `${U.pct(ca.total / plaf * 100)} du plafond micro`) +
        UI.kpi('Cotisations URSSAF estimées', U.eur(co.total, 0), i.versementLiberatoire ? 'dont impôt (versement libératoire)' : 'cotisations + formation pro') +
        UI.kpi('Dépenses', U.eur(dep, 0), 'non déductibles en micro, mais à suivre') +
        UI.kpi('Revenu net estimé', U.eur(ca.total - co.total - dep, 0), 'CA − cotisations − dépenses', 'accent');
    } else {
      const R = Engine.resultat(exo);
      const per = Engine.periodesTva(exo).find(p => p.debut <= U.today() && p.fin >= U.today()) || Engine.periodesTva(exo).slice(-1)[0];
      const t = per ? Engine.tva(per.debut, per.fin, Engine.creditTvaAnterieur(per.debut)) : null;
      kpis = UI.kpi('Chiffre d\'affaires HT', U.eur(R.ca, 0), 'exercice ' + exo.label) +
        UI.kpi('Charges', U.eur(R.chargesExpl + R.chFin + R.chExc, 0), 'dont amortissements ' + U.eur(R.dotations, 0)) +
        UI.kpi(R.resultat >= 0 ? 'Bénéfice' : 'Perte', U.eur(R.resultat, 0), P.isIS() ? 'après IS estimé ' + U.eur(R.is, 0) : 'avant impôt sur le revenu', R.resultat >= 0 ? 'accent' : 'neg') +
        (t ? UI.kpi('TVA ' + (t.aPayer ? 'à payer' : 'crédit'), U.eur(t.aPayer || t.credit, 0), per.label) : UI.kpi('TVA', 'Non', 'franchise en base'));
    }
    if (typeof Tresor !== 'undefined' && exo.fin >= U.today()) { const d = Tresor.disponible(); kpis += `<a class="kpi-link" href="#/tresorerie">${UI.kpi('Vraiment disponible', U.eur(d.dispo, 0), `sur le compte ${U.eur(d.solde, 0)} − à mettre de côté ${U.eur(d.aCote, 0)}`, d.dispo < 0 ? 'neg' : '')}</a>`; }
    else kpis += UI.kpi('Trésorerie (banque)', U.eur(tre, 0), 'au ' + U.dfr(exo.fin < U.today() ? exo.fin : U.today()), tre < 0 ? 'neg' : '');
    const mens = Engine.mensuel(exo);
    const max = Math.max(1, ...mens.map(m => Math.max(m.recettes, m.depenses)));
    const chart = `<div class="chart" role="img" aria-label="Recettes et dépenses par mois">
      ${mens.map(m => `<div class="col" title="${U.esc(m.label)} : recettes ${U.eur(m.recettes, 0)}, dépenses ${U.eur(m.depenses, 0)}">
        <div class="bars"><i class="r" style="height:${m.recettes / max * 100}%"></i><i class="d" style="height:${m.depenses / max * 100}%"></i></div><span>${m.label}</span></div>`).join('')}
      </div><div class="legend"><span><i class="r"></i>Recettes ${P.hasTva() ? 'HT' : ''}</span><span><i class="d"></i>Dépenses</span></div>`;
    const cal = Engine.calendrier(new Date().getFullYear()).concat(Engine.calendrier(new Date().getFullYear() + 1)).filter(e => e.date >= U.today()).slice(0, 5);
    const derniers = c.operations.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    return `
      ${typeof Sync !== 'undefined' && !Sync.user ? `<div class="banner-cloud"><span>☁️</span><div><b>Vos données ne sont enregistrées que sur cet appareil.</b><small>Créez votre compte gratuit : tout sera enregistré dans votre base de données en ligne, avec l'historique de chaque version.</small></div><button class="btn small" data-act="proposerCompte">Créer mon compte</button><a class="link" href="#/compte">J'ai un compte</a></div>` : ''}
      <div class="hello"><div><h2>Bonjour 👋</h2><p class="muted">${U.esc(i.nom)} · ${U.esc(FORMES[i.forme].label)} · ${U.esc(REGIMES_TVA[i.regimeTva].split(' (')[0])}</p></div>
        <div class="quick">
          <button class="btn" data-act="newOp" data-type="recette">+ Recette</button>
          <button class="btn alt" data-act="newOp" data-type="depense">+ Dépense</button>
          <a class="btn ghost" href="#/import">${icon('import')} Importer un relevé</a>
          <a class="btn ghost" href="#/factures?new=1">${icon('factures')} Facture</a>
        </div></div>
      ${typeof Assistant !== 'undefined' ? Assistant.carte() : ''}
      <div class="kpis">${kpis}</div>
      <div class="grid-dash">
        <div class="card"><h3>À faire</h3>${typeof Controles !== 'undefined' ? (() => { const l = Controles.liste(); const ok = l.filter(x => x.niv === 'ok').length; const ko = l.filter(x => x.niv === 'danger').length; const w = l.filter(x => x.niv === 'warn').length; const sc = Math.round(100 * ok / Math.max(1, l.length)); return `<a class="health" href="#/verifications"><span class="verif-score ${ko ? 'neg' : w ? 'warn' : 'ok'}"><b>${sc} %</b></span><span><b>Santé de votre comptabilité</b><small class="muted" style="display:block">${ok}/${l.length} contrôles bons${ko ? ` · <b style="color:var(--neg)">${ko} à corriger</b>` : ''}${w ? ` · ${w} à vérifier` : ''} — voir le détail →</small></span></a><hr class="sep">`; })() : ''}${alertes.length ? `<ul class="alerts">${alertes.map(a => `<li class="${a.niv}"><span>${U.esc(a.txt)}</span>${a.lien ? `<a class="btn small ghost" href="${a.lien}">${a.btn}</a>` : ''}</li>`).join('')}</ul>` : '<p class="ok-msg">✓ Tout est à jour. Bravo !</p>'}</div>
        <div class="card"><h3>Prochaines échéances</h3>${cal.length ? `<ul class="timeline">${cal.map(e => `<li><b>${U.dfr(e.date)}</b><span>${U.esc(e.titre)}</span><small>${U.daysBetween(U.today(), e.date)} j</small></li>`).join('')}</ul>` : '<p class="muted">Aucune.</p>'}<a href="#/calendrier" class="link">Tout le calendrier →</a></div>
        <div class="card span2"><h3>Recettes et dépenses par mois</h3>${chart}</div>
        <div class="card span2"><h3>Dernières opérations</h3>${derniers.length ? Ops.table(derniers, { compact: true }) : UI.empty('Aucune opération', 'Commencez par ajouter une recette ou importer votre relevé bancaire.')}<a href="#/operations" class="link">Toutes les opérations →</a></div>
      </div>`;
  },
};
