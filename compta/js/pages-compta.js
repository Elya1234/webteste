/* =====================================================================
   Compta Facile — livres, journal, grand livre, balance, états financiers,
   calendrier, clôture, export, paramètres, aide.
   ===================================================================== */
'use strict';

const libJournal = { AN: 'À-nouveaux', VE: 'Ventes', BQ: 'Banque', CA: 'Caisse', OD: 'Opérations diverses' };
const printBtn = '<button class="btn ghost small" data-act="printView">Imprimer / PDF</button>';
Actions.printView = () => UI.printHtml(document.title, `<h1>${U.esc(Store.info.nom)}</h1><h2>${U.esc(document.querySelector('#topbar h1').textContent)} — exercice ${Store.exo().label}</h2>${document.getElementById('view').innerHTML}`);

/* =================== LIVRES (micro) =================== */
Pages.livres = {
  titre: 'Livre des recettes et registre des achats', menu: 'Livre des recettes',
  visible: () => P.isMicro(),
  aide: `<p>En micro-entreprise, la loi impose de tenir :</p><ul><li>un <b>livre des recettes</b> chronologique (date, client, montant, mode de paiement, référence de la pièce) ;</li><li>un <b>registre des achats</b> si vous vendez des marchandises.</li></ul><p>Ils sont générés automatiquement depuis vos opérations. Imprimez-les ou exportez-les chaque année et conservez-les 10 ans.</p>`,
  render() {
    const exo = Store.exo(); const ops = Store.c.operations.filter(o => o.date >= exo.debut && o.date <= exo.fin).sort((a, b) => a.date.localeCompare(b.date));
    const rec = ops.filter(o => o.type === 'recette' && CAT[o.cat] && (CAT[o.cat].micro || o.cat === 'encaissement_client'));
    const ach = ops.filter(o => o.type === 'depense' && CAT[o.cat] && CAT[o.cat].registre);
    const tab = (list, tiers) => `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>${tiers}</th><th>Nature</th><th>Mode de paiement</th><th>Pièce</th><th class="num">Montant</th></tr></thead><tbody>${list.map(o => `<tr><td>${U.dfr(o.date)}</td><td>${U.esc(o.tiers || o.libelle)}</td><td>${U.esc(o.cat === 'encaissement_client' ? 'Paiement facture' : CAT[o.cat].label)}</td><td>${MODES_PAIEMENT[o.paiement] || ''}</td><td>${U.esc(o.ref || '')}</td><td class="num">${U.eur(o.ttc)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="5">Total</td><td class="num"><b>${U.eur(U.sum(list, o => o.ttc))}</b></td></tr></tfoot></table></div>`;
    return `<div class="toolbar">${printBtn}<button class="btn ghost small" data-act="exportOps">Export CSV</button></div>
      <div class="card"><h3>Livre des recettes ${exo.label}</h3>${rec.length ? tab(rec, 'Client') : '<p class="muted">Aucune recette.</p>'}</div>
      ${Store.info.activite === 'vente' || Store.info.activite === 'mixte' || ach.length ? `<div class="card"><h3>Registre des achats ${exo.label}</h3>${ach.length ? tab(ach, 'Fournisseur') : '<p class="muted">Aucun achat de marchandises.</p>'}</div>` : ''}`;
  },
};

/* =================== JOURNAL =================== */
Pages.journal = {
  titre: 'Journal comptable', menu: 'Journal',
  visible: () => !P.isMicro(),
  aide: `<p>Toutes les écritures en <b>partie double</b>, générées automatiquement depuis vos opérations, factures et immobilisations. Vous n'avez rien à saisir ici.</p><p>Journaux : <b>VE</b> ventes (factures), <b>BQ</b> banque, <b>CA</b> caisse, <b>OD</b> opérations diverses (amortissements, IS), <b>AN</b> à-nouveaux.</p><p>Le compte <b>471</b> regroupe les opérations encore « à classer ».</p>`,
  render(params) {
    const all = Engine.entries(); const j = params.j || '';
    const en = j ? all.filter(e => e.journal === j) : all;
    const D = U.sum(en, e => e.debit), C = U.sum(en, e => e.credit);
    return `<div class="toolbar"><div class="tabs inline"><a href="#/journal" class="${!j ? 'on' : ''}">Tous</a>${Object.entries(libJournal).map(([k, v]) => `<a href="#/journal?j=${k}" class="${j === k ? 'on' : ''}">${v}</a>`).join('')}</div><span class="spacer"></span>${printBtn}</div>
      <div class="card flush"><div class="table-wrap tall"><table class="tbl small"><thead><tr><th>N°</th><th>Date</th><th>Jnl</th><th>Compte</th><th>Libellé</th><th>Pièce</th><th class="num">Débit</th><th class="num">Crédit</th></tr></thead><tbody>
      ${en.map(e => `<tr><td>${e.num}</td><td class="nowrap">${U.dfr(e.date)}</td><td>${e.journal}</td><td><a href="#/grandlivre?c=${e.compte}">${e.compte}</a> <small>${U.esc(Engine.compteLib(e.compte))}</small></td><td>${U.esc(e.lib)}</td><td>${U.esc(e.piece)}</td><td class="num">${e.debit ? U.nb(e.debit) : ''}</td><td class="num">${e.credit ? U.nb(e.credit) : ''}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="6">Totaux ${Math.abs(D - C) < 0.01 ? '<span class="ok-msg">✓ équilibré</span>' : '<span class="warn-txt">déséquilibre</span>'}</td><td class="num">${U.nb(D)}</td><td class="num">${U.nb(C)}</td></tr></tfoot></table></div></div>`;
  },
};

/* =================== GRAND LIVRE =================== */
Pages.grandlivre = {
  titre: 'Grand livre', menu: 'Grand livre',
  visible: () => !P.isMicro(),
  aide: '<p>Les écritures regroupées <b>compte par compte</b>, avec le solde progressif. Cliquez sur un compte pour ne voir que lui.</p>',
  render(params) {
    const en = Engine.entries(); const bal = Engine.balance(en);
    const comptes = params.c ? bal.filter(b => b.compte === params.c) : bal;
    return `<div class="toolbar"><select data-change="glCompte" aria-label="Compte"><option value="">Tous les comptes</option>${bal.map(b => `<option value="${b.compte}" ${params.c === b.compte ? 'selected' : ''}>${b.compte} — ${U.esc(b.lib)}</option>`).join('')}</select><span class="spacer"></span>${printBtn}</div>
      ${comptes.map(b => { let s = 0; const lignes = en.filter(e => e.compte === b.compte);
        return `<div class="card flush gl"><h3>${b.compte} — ${U.esc(b.lib)}</h3><div class="table-wrap"><table class="tbl small"><thead><tr><th>Date</th><th>Jnl</th><th>Libellé</th><th class="num">Débit</th><th class="num">Crédit</th><th class="num">Solde</th></tr></thead><tbody>
        ${lignes.map(e => { s = U.r2(s + e.debit - e.credit); return `<tr><td class="nowrap">${U.dfr(e.date)}</td><td>${e.journal}</td><td>${U.esc(e.lib)}</td><td class="num">${e.debit ? U.nb(e.debit) : ''}</td><td class="num">${e.credit ? U.nb(e.credit) : ''}</td><td class="num">${U.nb(Math.abs(s))} ${s >= 0 ? 'D' : 'C'}</td></tr>`; }).join('')}
        </tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${U.nb(b.debit)}</td><td class="num">${U.nb(b.credit)}</td><td class="num">${U.nb(Math.abs(b.solde))} ${b.solde >= 0 ? 'D' : 'C'}</td></tr></tfoot></table></div></div>`; }).join('') || UI.empty('Aucune écriture', 'Saisissez des opérations pour voir le grand livre.')}`;
  },
};
Changes.glCompte = el => UI.go('#/grandlivre' + (el.value ? '?c=' + el.value : ''));

/* =================== BALANCE =================== */
Pages.balance = {
  titre: 'Balance des comptes', menu: 'Balance',
  visible: () => !P.isMicro(),
  aide: '<p>Totaux des débits et crédits de chaque compte. La balance est toujours <b>équilibrée</b> (total débits = total crédits) : c\'est le contrôle de base de toute comptabilité.</p>',
  render() {
    const bal = Engine.balance(Engine.entries());
    const D = U.sum(bal, b => b.debit), C = U.sum(bal, b => b.credit);
    const classes = { 1: 'Capitaux', 2: 'Immobilisations', 4: 'Tiers', 5: 'Financier', 6: 'Charges', 7: 'Produits' };
    let last = '';
    return `<div class="toolbar"><span class="spacer"></span><button class="btn ghost small" data-act="exportBal">Export CSV</button>${printBtn}</div>
      <div class="card flush"><div class="table-wrap"><table class="tbl small"><thead><tr><th>Compte</th><th>Libellé</th><th class="num">Débit</th><th class="num">Crédit</th><th class="num">Solde débiteur</th><th class="num">Solde créditeur</th></tr></thead><tbody>
      ${bal.map(b => { const cl = b.compte[0]; const h = cl !== last ? `<tr class="sec"><td colspan="6">Classe ${cl} — ${classes[cl] || ''}</td></tr>` : ''; last = cl;
        return h + `<tr><td><a href="#/grandlivre?c=${b.compte}">${b.compte}</a></td><td>${U.esc(b.lib)}</td><td class="num">${U.nb(b.debit)}</td><td class="num">${U.nb(b.credit)}</td><td class="num">${b.solde > 0 ? U.nb(b.solde) : ''}</td><td class="num">${b.solde < 0 ? U.nb(-b.solde) : ''}</td></tr>`; }).join('')}
      </tbody><tfoot><tr><td colspan="2">Totaux ${Math.abs(D - C) < 0.01 ? '<span class="ok-msg">✓ équilibrée</span>' : '<span class="warn-txt">déséquilibre</span>'}</td><td class="num">${U.nb(D)}</td><td class="num">${U.nb(C)}</td><td class="num">${U.nb(U.sum(bal.filter(b => b.solde > 0), b => b.solde))}</td><td class="num">${U.nb(-U.sum(bal.filter(b => b.solde < 0), b => b.solde))}</td></tr></tfoot></table></div></div>`;
  },
};
Actions.exportBal = () => { const bal = Engine.balance(Engine.entries()); U.download(`balance-${Store.exo().label}.csv`, UI.csv([['Compte', 'Libellé', 'Débit', 'Crédit', 'Solde']].concat(bal.map(b => [b.compte, b.lib, U.nb(b.debit), U.nb(b.credit), U.nb(b.solde)]))), 'text/csv'); };

/* =================== ÉTATS FINANCIERS =================== */
Pages.etats = {
  titre: 'Bilan, compte de résultat et liasse', menu: 'Bilan et résultat',
  visible: () => !P.isMicro(),
  aide: `<p>Vos <b>comptes annuels</b>, calculés automatiquement :</p><ul><li><b>Compte de résultat</b> : produits − charges = bénéfice.</li><li><b>Bilan</b> : ce que possède l'entreprise (actif) et ce qu'elle doit (passif). Les deux totaux doivent être égaux.</li></ul>
    <p>La colonne <b>« Case 2033 »</b> indique où reporter chaque montant dans la liasse fiscale simplifiée (formulaires 2033-A et 2033-B) sur impots.gouv.fr (mode EDI-TDFC ou saisie en ligne « EFI » selon votre cas). Vérifiez les numéros sur le formulaire officiel de l'année.</p>
    <p>Avant de déposer : passez par la page <a href="#/cloture">Clôture</a> (stock, factures non payées, justificatifs).</p>`,
  render() {
    const exo = Store.exo(); const B = Engine.bilan(exo); const R = B.R; const A = B.A; const Pa = B.P;
    const l = (code, lib, v, cls = '') => `<tr class="${cls}"><td class="code">${code}</td><td>${lib}</td><td class="num">${U.eur(v)}</td></tr>`;
    const bnc = P.isBNC() ? Pages.etats.bloc2035(exo) : '';
    return `<div class="toolbar">${printBtn}</div>${bnc}
      <div class="kpis">${UI.kpi('Chiffre d\'affaires', U.eur(R.ca, 0))}${UI.kpi('Résultat d\'exploitation', U.eur(R.resExpl, 0))}${UI.kpi(R.resultat >= 0 ? 'Bénéfice net' : 'Perte nette', U.eur(R.resultat, 0), '', R.resultat >= 0 ? 'accent' : 'neg')}${UI.kpi('Total du bilan', U.eur(A.total, 0), Math.abs(B.ecart) < 0.01 ? '✓ actif = passif' : 'écart ' + U.eur(B.ecart))}</div>
      <div class="grid2 cols">
      <div class="card"><h3>Compte de résultat ${exo.label}</h3><table class="tbl decl"><thead><tr><th title="Case du formulaire 2033-B">Case</th><th>Poste (formulaire 2033-B)</th><th class="num">Montant</th></tr></thead><tbody>
        <tr class="sec"><td colspan="3">Produits d'exploitation</td></tr>
        ${l('210', 'Ventes de marchandises', R.ventesMarch)}${l('218', 'Production vendue (services)', U.r2(R.prodServices + R.prodAnnexes))}${l('226', 'Subventions d\'exploitation', R.subventions)}
        ${l('232', 'Total produits d\'exploitation', R.produitsExpl, 'tot')}
        <tr class="sec"><td colspan="3">Charges d'exploitation</td></tr>
        ${l('234', 'Achats de marchandises', R.achatsMarch)}${l('238', 'Achats de matières premières', R.achatsMat)}${l('242', 'Autres achats et charges externes', R.chargesExt)}${l('244', 'Impôts, taxes et versements assimilés', R.impots)}
        ${l('250', 'Rémunérations', R.salaires)}${l('252', 'Charges sociales', R.chargesSoc)}${l('254', 'Dotations aux amortissements', R.dotations)}${l('262', 'Autres charges', R.autresCharges)}
        ${l('264', 'Total charges d\'exploitation', R.chargesExpl, 'tot')}
        ${l('270', 'Résultat d\'exploitation', R.resExpl, 'tot')}
        ${l('280', 'Produits financiers', R.prodFin)}${l('294', 'Charges financières', R.chFin)}${l('290', 'Produits exceptionnels', R.prodExc)}${l('300', 'Charges exceptionnelles', R.chExc)}
        ${P.isIS() ? l('306', 'Impôt sur les bénéfices (estimé)', R.is) : ''}
        ${l('310', R.resultat >= 0 ? 'Bénéfice' : 'Perte', R.resultat, 'grand')}
      </tbody></table></div>
      <div class="card"><h3>Bilan au ${U.dfr(exo.fin)}</h3>
        <table class="tbl decl"><thead><tr><th></th><th>Actif</th><th class="num">Net</th></tr></thead><tbody>
          ${l('', `Immobilisations (brut ${U.eur(A.immosBrut, 0)} − amort. ${U.eur(A.amort, 0)})`, A.immosNet)}
          ${l('', 'Créances clients', A.clients)}${l('', 'Créance de TVA', A.tvaCreance)}${A.autresCreances ? l('', 'Autres créances / attente', A.autresCreances) : ''}
          ${l('', 'Disponibilités (banque, caisse)', A.tresorerie)}${l('', 'Total actif', A.total, 'grand')}
        </tbody></table>
        <table class="tbl decl"><thead><tr><th></th><th>Passif</th><th class="num">Montant</th></tr></thead><tbody>
          ${P.isSociete() ? l('', 'Capital social', Pa.capital) : l('', 'Compte de l\'exploitant', Pa.exploitant)}
          ${Pa.report ? l('', 'Report à nouveau / ouverture', Pa.report) : ''}${P.isSociete() && Pa.exploitant ? l('', 'Autres capitaux', Pa.exploitant) : ''}
          ${l('', 'Résultat de l\'exercice', Pa.resultat)}${l('', 'Capitaux propres', Pa.capitauxPropres, 'tot')}
          ${Pa.emprunts ? l('', 'Emprunts', Pa.emprunts) : ''}${Pa.cca ? l('', 'Comptes courants d\'associés', Pa.cca) : ''}
          ${l('', 'Dettes fiscales (TVA, IS)', U.r2(Pa.tvaDette + Pa.isDette))}${Pa.dividendes ? l('', 'Dividendes à payer', Pa.dividendes) : ''}${Pa.attente || Pa.clientsCrediteurs ? l('', 'Autres dettes / attente', U.r2(Pa.attente + Pa.clientsCrediteurs)) : ''}
          ${l('', 'Total passif', Pa.total, 'grand')}
        </tbody></table>
        ${Math.abs(B.ecart) >= 0.01 ? `<p class="warn-txt">Écart de ${U.eur(B.ecart)} entre actif et passif : vérifiez les opérations « à classer ».</p>` : ''}
        ${!P.isSociete() && Pa.exploitant < 0 ? '<p class="hint">Compte de l\'exploitant négatif : vos prélèvements personnels dépassent vos apports (normal si compensé par le bénéfice).</p>' : ''}
      </div></div>
      ${P.isBNC() ? '' : `<div class="card"><h3>Préparer la liasse fiscale</h3><ol class="steps">
        <li>Vérifiez la page <a href="#/cloture">Clôture</a> : tout doit être coché.</li>
        <li>Formulaires : <b>${P.isIS() ? '2065-SD + 2033-A à 2033-G' : '2031-SD + 2033-A à 2033-G'}</b> (régime simplifié) — ou 2050 à 2059 au régime réel normal (CA &gt; 840 000 € en services / 4 M€ en ventes, hors taxes, ordres de grandeur).</li>
        <li>Reportez les montants du compte de résultat (cases indiquées) et du bilan (2033-A).</li>
        <li>Joignez le <b>FEC</b> (page Export) en cas de demande de l'administration.</li>
        <li>Dépôt en ligne obligatoire : votre espace professionnel impots.gouv.fr (ou via un partenaire EDI).</li></ol></div>`}`;
  },
  /* Profession libérale : déclaration 2035 */
  bloc2035(exo) {
    const d = Engine.d2035(exo);
    const l = (lib, v, cls = '') => `<tr class="${cls}"><td>${lib}</td><td class="num">${U.eur(v)}</td></tr>`;
    return `<div class="card"><h3>Déclaration 2035 — revenus non commerciaux ${exo.label}</h3>
      <p class="muted">Profession libérale au réel : vous déposez la <b>2035</b> (avec les annexes 2035-A et 2035-B) au lieu de la liasse 2031/2033. Montants calculés hors TVA, en recettes encaissées et dépenses payées. Reportez chaque montant sur la ligne <b>du même nom</b> de l'annexe 2035-A.</p>
      <div class="grid2 cols">
      <div><table class="tbl d2035"><thead><tr><th>Recettes (2035-A, partie I)</th><th class="num">Montant</th></tr></thead><tbody>
        ${l('Recettes encaissées', d.recettes)}
        ${l('Produits financiers', d.prodFin)}${l('Gains divers (subventions, indemnités…)', d.gains)}
        ${l('Total des recettes', d.totalRecettes, 'tot')}
      </tbody></table>${d.ajust ? `<p class="hint">Chiffre d'affaires facturé ${U.eur(d.ca)}, ${d.ajust < 0 ? `moins ${U.eur(-d.ajust)} de factures pas encore payées au ${U.dfr(exo.fin)}` : `plus ${U.eur(d.ajust)} de factures de l'an dernier encaissées cette année`} (montants hors TVA).</p>` : ''}</div>
      <table class="tbl d2035"><thead><tr><th>Dépenses professionnelles</th><th class="num">Montant</th></tr></thead><tbody>
        ${d.POSTES.filter(([k]) => d.D[k]).map(([k, lib]) => l(lib, d.D[k])).join('') || '<tr><td colspan="2" class="muted">Aucune dépense sur l\'exercice.</td></tr>'}
        ${l('Total des dépenses', d.totalDepenses, 'tot')}
        ${l('Dotations aux amortissements (détail : page Immobilisations)', d.dotations)}
        ${l(d.resultat >= 0 ? 'Bénéfice' : 'Déficit', d.resultat, 'grand')}
      </tbody></table></div>
      <ol class="steps"><li>Vérifiez la page <a href="#/cloture">Clôture</a>.</li><li>Sur impots.gouv.fr (espace professionnel) : « Déclarer le résultat » → formulaire <b>2035</b>, avant le 2e jour ouvré après le 1er mai (+15 jours en ligne).</li><li>Puis reportez le bénéfice dans votre déclaration de revenus (<b>2042-C-PRO</b>, revenus non commerciaux professionnels).</li><li>Adhérent d'une association agréée (AGA) ? Elle peut transmettre la 2035 pour vous.</li></ol>
    </div>`;
  },
};

/* =================== CALENDRIER =================== */
Pages.calendrier = {
  titre: 'Calendrier fiscal et social', menu: 'Calendrier',
  aide: '<p>Toutes vos échéances, calculées selon votre forme juridique, votre régime de TVA et votre date de clôture. Les dates exactes peuvent varier légèrement (jour férié, département) : vérifiez dans votre espace professionnel.</p><p>Vous pouvez <b>ajouter le calendrier à votre agenda</b> (Google, Outlook, iPhone) avec le bouton d\'export.</p>',
  render(params) {
    const y = Number(params.y || new Date().getFullYear());
    const ev = Engine.calendrier(y);
    const typeLib = { tva: 'TVA', impot: 'Impôts', social: 'URSSAF', juridique: 'Juridique', compta: 'Comptabilité' };
    const parMois = {}; ev.forEach(e => { const m = e.date.slice(0, 7); (parMois[m] = parMois[m] || []).push(e); });
    return `<div class="toolbar"><a class="btn ghost small" href="#/calendrier?y=${y - 1}">← ${y - 1}</a><h2 class="ytitle">${y}</h2><a class="btn ghost small" href="#/calendrier?y=${y + 1}">${y + 1} →</a><span class="spacer"></span><button class="btn ghost small" data-act="icsExport" data-y="${y}">Ajouter à mon agenda (.ics)</button></div>
      <div class="cal">${Object.entries(parMois).map(([m, list]) => `<div class="card cal-m"><h3>${U.mois(Number(m.slice(5)) - 1)} ${m.slice(0, 4)}</h3><ul>${list.map(e => `<li class="${e.date < U.today() ? 'past' : ''}"><b class="day">${e.date.slice(8)}</b><div><span class="tag t-${e.type}">${typeLib[e.type]}</span> <a href="${e.lien}">${U.esc(e.titre)}</a><small>${U.esc(e.detail)}</small></div></li>`).join('')}</ul></div>`).join('')}</div>`;
  },
};
Actions.icsExport = el => {
  const ev = Engine.calendrier(Number(el.dataset.y));
  const d8 = d => d.replace(/-/g, ''); const esc = s => s.replace(/[,;\\]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Compta Facile//FR'].concat(...ev.map((e, k) => ['BEGIN:VEVENT', `UID:${d8(e.date)}-${k}@compta-facile`, `DTSTAMP:${d8(U.today())}T000000Z`, `DTSTART;VALUE=DATE:${d8(e.date)}`, `SUMMARY:${esc(e.titre)}`, `DESCRIPTION:${esc(e.detail)}`, 'BEGIN:VALARM', 'TRIGGER:-P5D', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.titre)}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR').join('\r\n');
  U.download(`echeances-${el.dataset.y}.ics`, ics, 'text/calendar');
};

/* =================== CLÔTURE =================== */
const CHECK = [
  ['ops', 'Toutes les opérations bancaires de l\'exercice sont saisies ou importées', () => Store.c.operations.some(o => o.date >= Store.exo().debut), '#/import'],
  ['classe', 'Aucune opération « à classer »', () => !Store.c.operations.some(o => o.date >= Store.exo().debut && o.date <= Store.exo().fin && !CAT[o.cat]), '#/operations?filtre=a_classer'],
  ['rappro', 'Rapprochement bancaire au dernier jour de l\'exercice : le solde calculé correspond au relevé', () => { const r = Store.c.rapprochement; return r && r.date === Store.exo().fin && Math.abs(U.num(r.solde) - Engine.soldeTresorerie(r.date)) < 0.01; }, '#/operations'],
  ['justif', 'Chaque dépense a son justificatif (facture, ticket)', () => !Store.c.operations.some(o => o.type === 'depense' && !o.justif && o.date >= Store.exo().debut && o.date <= Store.exo().fin && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind)), '#/operations?filtre=sans_justif'],
  ['factures', 'Factures clients impayées vérifiées (créances douteuses ?)', null, '#/factures'],
  ['fourn', 'Factures fournisseurs reçues mais non payées au 31/12 : saisies en dépense à leur date si significatives', null, '#/operations'],
  ['stock', 'Inventaire du stock réalisé (si vous vendez des marchandises)', null, null],
  ['immos', 'Investissements de plus de 500 € HT classés en immobilisations', null, '#/immos'],
  ['tva', 'Toutes les déclarations de TVA de l\'exercice sont faites', () => !P.hasTva() || Engine.periodesTva().every(p => p.fin > U.today() || Decl.find('tva', p.debut, p.fin)), '#/tva'],
  ['perso', 'Dépenses personnelles retirées ou classées en « prélèvement personnel »', null, '#/operations'],
  ['bilan', 'Bilan équilibré et résultat vérifié', () => Math.abs(Engine.bilan().ecart) < 0.01, '#/etats'],
  ['fec', 'FEC exporté et sauvegarde réalisée', null, '#/export'],
  ['liasse', 'Liasse fiscale déposée', null, '#/etats'],
  ['ag', 'Comptes approuvés en assemblée et déposés au greffe (sociétés)', null, null],
];
Pages.cloture = {
  titre: 'Clôture de l\'exercice', menu: 'Clôture',
  visible: () => !P.isMicro(),
  aide: '<p>La liste de contrôle à suivre <b>à la fin de chaque exercice</b>, avant de préparer la liasse fiscale. Les points vérifiables automatiquement sont cochés par le site ; cochez les autres vous-même.</p>',
  render() {
    const exo = Store.exo(); const st = (Store.c.checklist[exo.label] = Store.c.checklist[exo.label] || {});
    const items = CHECK.filter(c => c[0] !== 'ag' || P.isSociete()).map(([k, lib, auto, lien]) => ({ k, lib, lien, auto: !!auto, ok: auto ? auto() : !!st[k] }));
    const n = items.filter(x => x.ok).length;
    return `<div class="card"><div class="progress"><i style="width:${n / items.length * 100}%"></i></div><p><b>${n} / ${items.length}</b> points validés pour l'exercice ${exo.label}.</p>
      <ul class="checklist">${items.map(x => `<li class="${x.ok ? 'ok' : ''}"><label><input type="checkbox" ${x.ok ? 'checked' : ''} ${x.auto ? 'disabled title="Vérifié automatiquement"' : `data-change="chk" data-k="${x.k}"`}> ${U.esc(x.lib)} ${x.auto ? '<small class="tag">auto</small>' : ''}</label>${x.lien && !x.ok ? `<a href="${x.lien}" class="btn small ghost">Ouvrir</a>` : ''}</li>`).join('')}</ul></div>`;
  },
};
Changes.chk = el => { const exo = Store.exo(); Store.c.checklist[exo.label][el.dataset.k] = el.checked; Store.save(); UI.refresh(); };

/* =================== EXPORT & SAUVEGARDE =================== */
Pages.export = {
  titre: 'Export et sauvegarde', menu: 'Export / sauvegarde',
  aide: `<p>Vos données sont gardées <b>sur cet appareil</b> et, si vous êtes connecté à votre compte, <b>dans la base de données en ligne</b> (avec l'historique des versions). En plus, vous pouvez :</p><ul><li>télécharger une <b>sauvegarde</b> (fichier .json) et la garder en lieu sûr ;</li><li>la <b>restaurer</b> pour revenir à cet état, même sans compte.</li></ul><p>Le <b>FEC</b> est le fichier officiel exigé par l'administration fiscale en cas de contrôle (entreprises au réel).</p>`,
  render() {
    const exo = Store.exo();
    return `<div class="grid2 cols">
      <div class="card"><h3>💾 Sauvegarde complète</h3><p>Toutes vos entreprises, opérations, factures et justificatifs dans un seul fichier.</p><p class="muted small" id="espaceAppareil">Calcul de l'espace utilisé…</p>
        <div class="actions"><button class="btn" data-act="backup">Télécharger la sauvegarde</button><label class="btn ghost">Restaurer une sauvegarde<input type="file" id="restoreFile" accept=".json,application/json" hidden></label></div></div>
      ${!P.isMicro() ? `<div class="card"><h3>📄 FEC — Fichier des écritures comptables</h3><p>Format officiel (article A.47 A-1 du Livre des procédures fiscales), exercice ${exo.label}.</p><div class="actions"><button class="btn" data-act="fec">Télécharger le FEC</button></div><p class="muted small">Nom du fichier : SIREN + FEC + date de clôture. Renseignez votre SIREN dans « Mon entreprise ».</p></div>` : ''}
      <div class="card"><h3>📊 Exports tableur</h3><div class="actions col"><button class="btn ghost" data-act="exportOpsAll">Opérations de l'exercice (CSV)</button>${!P.isMicro() ? '<button class="btn ghost" data-act="exportJournal">Journal comptable (CSV)</button><button class="btn ghost" data-act="exportBal">Balance (CSV)</button>' : ''}<button class="btn ghost" data-act="exportFact">Factures (CSV)</button></div></div>
      <div class="card"><h3>📎 Justificatifs</h3><p>Téléchargez tous les justificatifs de l'exercice (un fichier par pièce, nommé par date et montant).</p><button class="btn ghost" data-act="dlAllJustif">Tout télécharger</button></div>
      <div class="card"><h3>Pour votre expert-comptable</h3><p>Si vous faites réviser vos comptes : envoyez le FEC, la balance et le dossier de justificatifs. La plupart des logiciels comptables importent le FEC directement.</p></div>
    </div>`;
  },
  after() {
    Coffre.usage().then(u => {
      const el = document.getElementById('espaceAppareil'); if (!el) return;
      const reste = u.quota && u.utilise != null ? u.quota - u.utilise : null;
      el.innerHTML = `Sur cet appareil : données ${octets(u.donnees)}, ${u.nbFichiers} justificatif(s) ${octets(u.fichiers)}${reste != null ? ` · espace encore libre : ${octets(reste)}` : ''}${u.persistant ? ' · stockage protégé ✓' : ''}.`;
    });
    const f = document.getElementById('restoreFile');
    f.addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!d.companies) throw new Error('format');
          UI.confirm('Remplacer toutes les données actuelles par cette sauvegarde ?', () => { Store.utiliser(d); Store.save(); UI.toast('Sauvegarde restaurée.'); UI.go('#/accueil'); });
        } catch (err) { UI.toast('Fichier de sauvegarde invalide.', 'error'); }
      };
      r.readAsText(file);
    });
  },
};
Actions.backup = () => { U.download(`compta-facile-sauvegarde-${U.today()}.json`, JSON.stringify(Store.data, (k, v) => v === Infinity ? null : v), 'application/json'); Store.data.lastBackup = U.today(); Store.save(); };
Actions.fec = () => { const f = Engine.fec(); U.download(f.name, f.content); UI.toast('FEC téléchargé : ' + f.name); };
Actions.exportOpsAll = () => { UI.route.params = {}; Actions.exportOps(); };
Actions.exportJournal = () => U.download(`journal-${Store.exo().label}.csv`, UI.csv([['N°', 'Date', 'Journal', 'Compte', 'Libellé compte', 'Libellé', 'Pièce', 'Débit', 'Crédit']].concat(Engine.entries().map(e => [e.num, U.dfr(e.date), e.journal, e.compte, Engine.compteLib(e.compte), e.lib, e.piece, U.nb(e.debit), U.nb(e.credit)]))), 'text/csv');
Actions.exportFact = () => U.download('factures.csv', UI.csv([['Type', 'N°', 'Date', 'Échéance', 'Client', 'HT', 'TVA', 'TTC', 'Payé', 'Statut']].concat(Store.c.factures.map(f => { const t = Engine.factureTotaux(f); return [DOCS[f.doc || 'facture'], f.numero || '', U.dfr(f.date), U.dfr(f.echeance), f.client.nom, U.nb(t.ht), U.nb(t.tva), U.nb(t.ttc), U.nb(Engine.facturePaye(f)), Fact.statutLabel(f)[0]]; }))), 'text/csv');
Actions.dlAllJustif = () => {
  const exo = Store.exo(); const ops = Store.c.operations.filter(o => o.justif && o.justif.data && o.justif.data.startsWith('data:') && o.date >= exo.debut && o.date <= exo.fin);
  if (!ops.length) { UI.toast('Aucun justificatif sur cet exercice.', 'error'); return; }
  ops.forEach((o, k) => setTimeout(() => fetch(o.justif.data).then(r => r.blob()).then(b => U.download(`${o.date}_${U.nb(o.ttc).replace(/\s/g, '')}EUR_${(o.libelle || '').replace(/[^\w-]+/g, '_').slice(0, 30)}.${o.justif.type === 'application/pdf' ? 'pdf' : 'jpg'}`, b)), k * 400));
  UI.toast(`${ops.length} fichier(s) en cours de téléchargement.`);
};

/* =================== PARAMÈTRES =================== */
Pages.parametres = {
  titre: 'Paramètres', menu: 'Paramètres',
  aide: '<p>Les <b>taux et seuils</b> légaux sont pré-remplis pour ' + DEFAULT_RATES.annee + '. Ils changent souvent (loi de finances, loi de financement de la sécurité sociale) : mettez-les à jour ici si besoin, tous les calculs suivront.</p><p>Les <b>règles de tri</b> permettent au site de classer automatiquement vos opérations selon des mots du libellé.</p>',
  render() {
    const R = Store.rates; const c = Store.c;
    const inp = (path, v, lib) => `<label>${lib}<input data-rate="${path}" inputmode="decimal" value="${U.esc(String(v).replace('.', ','))}"></label>`;
    return `<div class="card"><h3>Taux et seuils (${R.annee})</h3>
      <h4>Micro-entreprise — cotisations sociales (% du CA)</h4><div class="grid4">${inp('micro.cotis.vente', R.micro.cotis.vente, 'Ventes BIC')}${inp('micro.cotis.services', R.micro.cotis.services, 'Services BIC')}${inp('micro.cotis.bnc', R.micro.cotis.bnc, 'Libéral BNC (SSI)')}${inp('micro.cotis.bnc_cipav', R.micro.cotis.bnc_cipav, 'Libéral CIPAV')}</div>
      <div class="grid4">${inp('micro.vl.vente', R.micro.vl.vente, 'Vers. libératoire ventes')}${inp('micro.vl.services', R.micro.vl.services, 'VL services')}${inp('micro.vl.bnc', R.micro.vl.bnc, 'VL BNC')}${inp('micro.acreReduction', R.micro.acreReduction, 'Réduction ACRE (%)')}</div>
      <div class="grid4">${inp('micro.cfp.commercant', R.micro.cfp.commercant, 'CFP commerçant')}${inp('micro.cfp.artisan', R.micro.cfp.artisan, 'CFP artisan')}${inp('micro.cfp.liberal', R.micro.cfp.liberal, 'CFP libéral')}${inp('micro.plafond.vente', R.micro.plafond.vente, 'Plafond CA ventes (€)')}</div>
      <div class="grid4">${inp('micro.plafond.services', R.micro.plafond.services, 'Plafond CA services (€)')}${inp('micro.abattement.vente', R.micro.abattement.vente, 'Abattement ventes (%)')}${inp('micro.abattement.services', R.micro.abattement.services, 'Abattement services')}${inp('micro.abattement.bnc', R.micro.abattement.bnc, 'Abattement BNC')}</div>
      <h4>Franchise de TVA (€)</h4><div class="grid4">${inp('franchiseTva.vente', R.franchiseTva.vente, 'Seuil ventes')}${inp('franchiseTva.venteMajore', R.franchiseTva.venteMajore, 'Majoré ventes')}${inp('franchiseTva.services', R.franchiseTva.services, 'Seuil services')}${inp('franchiseTva.servicesMajore', R.franchiseTva.servicesMajore, 'Majoré services')}</div>
      <h4>Impôt sur les sociétés</h4><div class="grid4">${inp('is.tauxReduit', R.is.tauxReduit, 'Taux réduit (%)')}${inp('is.plafondReduit', R.is.plafondReduit, 'Plafond taux réduit (€)')}${inp('is.tauxNormal', R.is.tauxNormal, 'Taux normal (%)')}${inp('tnsTauxGlobal', R.tnsTauxGlobal, 'Cotisations TNS estimées (%)')}</div>
      <h4>Barème de l'impôt sur le revenu (par part)</h4><div class="grid4">${R.ir.slice(0, -1).map((t, k) => inp(`ir.${k}.jusqua`, t.jusqua, `Tranche à ${R.ir[k].taux} % jusqu'à (€)`)).join('')}</div>
      <div class="actions"><button class="btn" data-act="saveRates">Enregistrer les taux</button><button class="btn ghost" data-act="resetRates">Rétablir les valeurs par défaut</button></div></div>
      <div class="card"><h3>Mes règles de tri automatique</h3><p class="muted">Si le libellé contient le mot, l'opération est classée dans la catégorie. Vos règles passent avant les règles intégrées (${DEFAULT_RULES.length}).</p>
      <table class="tbl"><thead><tr><th>Mot(s) dans le libellé</th><th>Type</th><th>Catégorie</th><th></th></tr></thead><tbody>
        ${c.rules.map((r, k) => `<tr><td><code>${U.esc(r.mots)}</code></td><td>${r.type === 'recette' ? 'Recette' : 'Dépense'}</td><td>${U.esc(CAT[r.cat] ? CAT[r.cat].label : r.cat)}</td><td><button class="icon-btn" data-act="delRule" data-k="${k}" aria-label="Supprimer">🗑</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucune règle personnelle.</td></tr>'}
      </tbody></table>
      <form id="ruleForm" class="inline-form"><input name="mots" placeholder="ex. boulangerie martin" required><select name="type"><option value="depense">Dépense</option><option value="recette">Recette</option></select><select name="cat">${UI.catOptions('depense', null, { aClasser: false })}</select><button class="btn small">Ajouter la règle</button></form>
      <div class="actions"><button class="btn ghost small" data-act="reclasser">Appliquer les règles aux opérations « à classer »</button></div></div>`;
  },
  after() {
    const f = document.getElementById('ruleForm');
    f.type.addEventListener('change', () => { f.cat.innerHTML = UI.catOptions(f.type.value, null, { aClasser: false }); });
    f.addEventListener('submit', e => { e.preventDefault(); const d = UI.formData(f); Store.c.rules.unshift({ mots: U.norm(d.mots).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), type: d.type, cat: d.cat }); Store.save(); UI.refresh(); });
  },
};
Actions.saveRates = () => {
  const R = Store.rates;
  document.querySelectorAll('[data-rate]').forEach(el => { const path = el.dataset.rate.split('.'); let o = R; path.slice(0, -1).forEach(k => { o = o[k]; }); o[path[path.length - 1]] = U.num(el.value); });
  Store.save(); UI.toast('Taux enregistrés : tous les calculs sont à jour.');
};
Actions.resetRates = () => UI.confirm('Rétablir les taux par défaut ?', () => { Store.data.rates = U.clone(DEFAULT_RATES); Store.data.rates.ir = DEFAULT_RATES.ir.map(t => ({ ...t })); Store.save(); UI.refresh(); });
Actions.delRule = el => { Store.c.rules.splice(Number(el.dataset.k), 1); Store.save(); UI.refresh(); };
Actions.reclasser = () => { let n = 0; Store.c.operations.forEach(o => { if (!CAT[o.cat]) { const g = Engine.guessCat(o.libelle + ' ' + (o.tiers || ''), o.type); if (CAT[g]) { o.cat = g; o.tauxTva = CAT[g].tva; n++; } } }); Store.save(); UI.toast(`${n} opération(s) classée(s).`); };

/* =================== AIDE =================== */
Pages.aide = {
  titre: 'Aide et guide', menu: 'Aide',
  aide: '<p>Le guide complet, le glossaire et les réponses aux questions fréquentes.</p>',
  render() {
    const micro = P.isMicro();
    const faq = [
      ['Quel montant saisir : HT ou TTC ?', 'Toujours le montant <b>TTC</b>, celui réellement payé ou reçu. Le site calcule le HT et la TVA à partir du taux choisi.'],
      ['J\'ai payé une dépense pro avec ma carte perso.', micro ? 'En micro, les dépenses ne sont pas déductibles : c\'est sans incidence fiscale.' : 'Saisissez-la normalement en dépense (mode « Autre ») puis, quand vous vous remboursez depuis le compte pro, ne la saisissez pas une 2e fois. Pour une saisie exacte : enregistrez aussi une recette « Apport personnel » du même montant.'],
      ['Comment gérer une dépense mixte pro/perso (téléphone, voiture) ?', 'Saisissez seulement la part professionnelle en dépense ; la part personnelle va en « Prélèvement personnel » (EI) ou ne doit pas être payée par la société.'],
      ['Un client m\'a payé une facture : je saisis quoi ?', 'Dans « Factures », cliquez « Encaisser » : la recette est créée. Si vous importez votre relevé, supprimez la ligne importée correspondante pour éviter un doublon (ou classez-la en « Paiement d\'une facture client »).'],
      ['Mon solde calculé ne correspond pas à ma banque.', 'Vérifiez le solde d\'ouverture (Mon entreprise), les doublons et les opérations oubliées. Utilisez le rapprochement bancaire en bas de la page Opérations.'],
      ['Le site déclare-t-il à ma place ?', 'Non : la loi exige que vous (ou un professionnel mandaté) déposiez les déclarations sur impots.gouv.fr et urssaf.fr. Le site prépare tous les montants, case par case : il ne reste qu\'à les recopier.'],
      ['Mes données sont-elles en sécurité ?', 'Avec un compte (menu « Mon compte »), tout est enregistré dans votre base de données en ligne : chaque modification quelques secondes après, avec l\'historique de chaque version (page « Base de données »), justificatifs compris. Votre mot de passe est chiffré et chaque compte ne voit que ses propres données. Sans compte, les données restent seulement dans cet appareil : pensez alors aux sauvegardes (page Export).'],
      ['Comment vérifier que ma comptabilité est juste ?', 'La page « Vérifications » contrôle tout automatiquement : numéros SIREN, TVA et IBAN, opérations à classer ou en double, numérotation des factures, équilibre du bilan, déclarations oubliées, sauvegarde en ligne. Corrigez d\'abord les points en rouge.'],
      ['Comment savoir ce que je dois déclarer ?', 'La page « Mes déclarations » liste toutes vos obligations de l\'année avec leur date limite. « Préparer » calcule les montants, « Où déclarer » ouvre le site officiel, « C\'est fait » enregistre la date, le montant et le numéro de dépôt.'],
      ['Combien de temps conserver mes justificatifs ?', '10 ans pour les pièces comptables (Code de commerce), 6 ans minimum pour le contrôle fiscal.'],
      ['Que se passe-t-il si je dépasse les seuils de la micro ?', 'Le tableau de bord vous alerte. Seuil de TVA dépassé : vous devez facturer la TVA. Plafond de CA dépassé deux années de suite : passage au réel. Changez votre profil dans « Mon entreprise ».'],
    ];
    const etapes = micro ? [
      ['Chaque fois que vous êtes payé', 'Saisissez la recette (ou importez votre relevé). Créez vos factures dans « Factures ».'],
      ['Chaque mois ou trimestre', 'Page URSSAF : recopiez le chiffre d\'affaires sur autoentrepreneur.urssaf.fr et payez.'],
      ['Chaque année (mai)', 'Reportez votre CA dans la déclaration de revenus (2042-C-PRO). Payez la CFE en décembre.'],
      ['En continu', 'Surveillez les seuils (TVA, plafond) sur le tableau de bord. Conservez vos factures.'],
    ] : [
      ['Chaque semaine', 'Importez votre relevé bancaire ou saisissez vos opérations, joignez les justificatifs, classez ce qui est « à classer ».'],
      ['À chaque vente', 'Créez la facture, puis « Encaisser » quand elle est payée.'],
      [P.hasTva() ? 'Chaque mois/trimestre/année' : 'TVA', P.hasTva() ? 'Page TVA : recopiez les montants case par case sur impots.gouv.fr.' : 'Vous êtes en franchise : pas de déclaration.'],
      ['À la clôture', 'Suivez la page « Clôture », puis « Bilan et liasse » pour la déclaration de résultat. Exportez le FEC.'],
      [P.isIS() ? 'IS' : 'Impôt sur le revenu', P.isIS() ? 'Acomptes trimestriels et solde en mai : montants dans la page Impôts.' : 'Reportez le bénéfice dans votre déclaration de revenus en mai.'],
    ];
    const limites = [
      ['Déposer les déclarations', 'vous', 'La loi exige votre identifiant impots.gouv / URSSAF (ou un expert-comptable mandaté). Le site prépare chaque case : vous recopiez et validez.'],
      ['Factures électroniques : réception obligatoire depuis le 01/09/2026, émission au 01/09/2027 (PME, micro)', 'vous', 'Choisissez une plateforme agréée (PA) gratuite ou payante. Le site crée les factures Factur-X et lit celles reçues : il suffit de les déposer / récupérer sur la PA.'],
      ['Photo d\'un ticket → lecture automatique (OCR)', 'bientot', 'Aujourd\'hui : photo jointe + montant tapé (10 secondes). Les factures électroniques reçues, elles, sont lues automatiquement.'],
      ['Salariés : fiches de paie et DSN', 'non', 'Hors du site : utilisez net-entreprises / le TESE (URSSAF) ou un logiciel de paie. Le site enregistre les salaires et charges payés.'],
      ['Signature d\'un expert-comptable / commissaire aux comptes', 'non', 'Non obligatoire pour une micro, une EI ou une petite SARL/SAS. Obligatoire seulement au-delà des seuils légaux ou si une banque l\'exige.'],
      ['Déclaration de revenus personnelle (2042)', 'vous', 'Le site donne les montants pro à reporter (2042-C-PRO, rémunération du gérant).'],
      ['Assemblée générale, dépôt des comptes au greffe (sociétés)', 'vous', 'Le site produit bilan et compte de résultat ; le dépôt se fait sur formalites.entreprises.gouv.fr.'],
      ['Situations rares (holding, intégration fiscale, TVA sur marge, international complexe)', 'non', 'Calculs courants seulement : faites-vous conseiller pour ces cas.'],
    ];
    const tagL = { vous: '<span class="tag warn">À faire par vous</span>', bientot: '<span class="tag info">Partiel</span>', non: '<span class="tag">Hors du site</span>' };
    return `<div class="card"><h3>Votre routine comptable</h3><ol class="steps big">${etapes.map(([t, d]) => `<li><b>${t}</b><br>${d}</li>`).join('')}</ol></div>
      <div class="card"><h3>Ce que le site ne fait pas (encore) à votre place</h3><p class="muted">Tout le reste est automatique : saisie depuis la banque, TVA, URSSAF, impôts, bilan, rappels, trésorerie…</p>
        <table class="tbl"><thead><tr><th>Sujet</th><th>Statut</th><th>Comment faire</th></tr></thead><tbody>${limites.map(([a, t, c]) => `<tr><td><b>${a}</b></td><td>${tagL[t]}</td><td>${c}</td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h3>Questions fréquentes</h3>${faq.map(([q, r]) => `<details><summary>${q}</summary><p>${r}</p></details>`).join('')}</div>
      <div class="card"><h3>Glossaire</h3><dl class="gloss">${GLOSSAIRE.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></div>
      <div class="card"><h3>Liens officiels</h3><ul>
        <li><a href="https://www.impots.gouv.fr/professionnel" target="_blank" rel="noopener">impots.gouv.fr — espace professionnel</a> (TVA, liasse, IS, CFE)</li>
        <li><a href="https://www.autoentrepreneur.urssaf.fr" target="_blank" rel="noopener">autoentrepreneur.urssaf.fr</a> (déclarations micro)</li>
        <li><a href="https://www.urssaf.fr" target="_blank" rel="noopener">urssaf.fr</a> (indépendants, employeurs)</li>
        <li><a href="https://annuaire-entreprises.data.gouv.fr" target="_blank" rel="noopener">annuaire-entreprises.data.gouv.fr</a> (SIREN, TVA intracommunautaire)</li>
        <li><a href="https://entreprendre.service-public.fr" target="_blank" rel="noopener">entreprendre.service-public.fr</a> (démarches et obligations)</li></ul>
      <p class="muted small">${APP_NAME} ${APP_VERSION} — outil d'aide à la tenue de comptabilité. Les calculs reposent sur les règles et taux ${DEFAULT_RATES.annee} les plus courants ; ils ne remplacent pas un conseil personnalisé pour les situations particulières.</p></div>`;
  },
};
