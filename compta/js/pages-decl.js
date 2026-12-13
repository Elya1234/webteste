/* =====================================================================
   Compta Facile — déclarations : TVA, URSSAF (micro), impôts.
   ===================================================================== */
'use strict';

const Decl = {
  find(type, debut, fin) { return (Store.c.declarations || []).find(d => d.type === type && d.debut === debut && d.fin === fin); },
  marquer(type, debut, fin, data) {
    const c = Store.c; c.declarations = c.declarations || [];
    c.declarations = c.declarations.filter(d => !(d.type === type && d.debut === debut && d.fin === fin));
    c.declarations.push(Object.assign({ type, debut, fin, le: U.today() }, data));
    Store.save();
  },
  annuler(type, debut, fin) { Store.c.declarations = Store.c.declarations.filter(d => !(d.type === type && d.debut === debut && d.fin === fin)); Store.save(); },
  ligne: (code, lib, val, cls = '') => `<tr class="${cls}"><td class="code">${code}</td><td>${lib}</td><td class="num"><b>${val}</b>${val && val !== '—' ? `<button class="icon-btn copy" data-act="copier" data-v="${U.esc(String(val).replace(/[^\d,-]/g, ''))}" title="Copier" aria-label="Copier">⧉</button>` : ''}</td></tr>`,
};
Actions.copier = el => { navigator.clipboard && navigator.clipboard.writeText(el.dataset.v.split(',')[0]); UI.toast('Montant copié (arrondi à l\'euro) : ' + el.dataset.v.split(',')[0]); };

/* =================== TVA =================== */
Pages.tva = {
  titre: 'Déclaration de TVA', menu: 'TVA',
  aide: `<p>Le site calcule automatiquement :</p><ul><li>la <b>TVA collectée</b> sur vos ventes (par taux) ;</li><li>la <b>TVA déductible</b> sur vos achats et investissements ;</li><li>le <b>montant à payer</b> ou le <b>crédit</b> à reporter.</li></ul>
    <ol><li>Choisissez la période à déclarer.</li><li>Connectez-vous à <b>impots.gouv.fr → Espace professionnel → Déclarer la TVA</b>.</li><li>Recopiez chaque montant dans la case portant le <b>même numéro</b> (bouton ⧉ pour copier). Les montants se déclarent en euros, sans centimes.</li><li>Revenez ici et cliquez « Marquer comme déclarée » : le paiement est enregistré et le crédit éventuel reporté sur la période suivante.</li></ol>
    <p><b>Règles appliquées :</b> TVA sur les ventes de biens due à la facture ; sur les services, due à l'encaissement (sauf option débits). TVA déductible au paiement de la dépense.</p>
    <p class="muted">Vérifiez toujours les cas particuliers (opérations intracommunautaires, autoliquidation, export) : ils doivent être ajoutés à la main sur le formulaire.</p>`,
  render(params) {
    const i = Store.info; const exo = Store.exo();
    if (i.regimeTva === 'franchise') return Pages.tva.franchise();
    const pers = Engine.periodesTva(exo);
    const cur = pers.find(p => p.debut === params.p) || pers.find(p => !Decl.find('tva', p.debut, p.fin) && p.fin < U.today()) || pers.find(p => p.debut <= U.today() && p.fin >= U.today()) || pers[0];
    const credit = params.credit != null ? U.num(params.credit) : Engine.creditTvaAnterieur(cur.debut);
    const t = Engine.tva(cur.debut, cur.fin, credit);
    const d = Decl.find('tva', cur.debut, cur.fin);
    const liste = `<div class="periods">${pers.map(p => { const x = Decl.find('tva', p.debut, p.fin); const fut = p.debut > U.today();
      return `<a href="#/tva?p=${p.debut}" class="period ${p.debut === cur.debut ? 'on' : ''} ${x ? 'done' : fut ? 'future' : 'todo'}"><span>${U.esc(p.label)}</span><small>${x ? '✓ déclarée' + (x.aPayer ? ' · ' + U.eur(x.aPayer, 0) : x.credit ? ' · crédit ' + U.eur(x.credit, 0) : '') : fut ? 'à venir' : p.fin < U.today() ? 'à déclarer' : 'en cours'}</small></a>`; }).join('')}</div>`;
    const e = n => U.nb(Math.round(n), 0);
    const rs = i.regimeTva === 'rs';
    const coll = r => t.coll[String(r)] || { base: 0, tva: 0 };
    let form;
    if (!rs) {
      form = `<table class="tbl decl"><thead><tr><th>Case</th><th>Libellé (formulaire 3310-CA3)</th><th class="num">Montant (€)</th></tr></thead><tbody>
        <tr class="sec"><td colspan="3">A. Montant des opérations réalisées</td></tr>
        ${Decl.ligne('A1', 'Ventes, prestations de services (HT)', e(t.base))}
        ${t.horsChamp ? Decl.ligne('E2', 'Autres opérations non imposables', e(t.horsChamp)) : ''}
        <tr class="sec"><td colspan="3">B. Décompte de la TVA à payer — TVA brute</td></tr>
        ${Decl.ligne('08', `Taux normal 20 % — base HT ${e(coll(20).base)}`, e(coll(20).tva))}
        ${Decl.ligne('9B', `Taux réduit 10 % — base HT ${e(coll(10).base)}`, e(coll(10).tva))}
        ${Decl.ligne('09', `Taux réduit 5,5 % — base HT ${e(coll(5.5).base)}`, e(coll(5.5).tva))}
        ${coll(2.1).base ? Decl.ligne('T?', `Taux particulier 2,1 % (ligne dédiée, voir notice) — base ${e(coll(2.1).base)}`, e(coll(2.1).tva)) : ''}
        ${Decl.ligne('16', 'Total de la TVA brute due', e(t.brute), 'tot')}
        <tr class="sec"><td colspan="3">TVA déductible</td></tr>
        ${Decl.ligne('19', 'Biens constituant des immobilisations', e(t.dedImmo))}
        ${Decl.ligne('20', 'Autres biens et services', e(t.dedBS))}
        ${Decl.ligne('22', 'Report du crédit apparaissant ligne 27 de la précédente déclaration', e(t.creditAnterieur))}
        ${Decl.ligne('23', 'Total TVA déductible', e(t.totalDed), 'tot')}
        <tr class="sec"><td colspan="3">Résultat</td></tr>
        ${t.credit ? Decl.ligne('25', 'Crédit de TVA (ligne 23 − ligne 16)', e(t.credit), 'tot') + Decl.ligne('27', 'Crédit à reporter (si pas de remboursement demandé)', e(t.credit)) : ''}
        ${t.aPayer ? Decl.ligne('28', 'TVA nette due (ligne 16 − ligne 23)', e(t.aPayer), 'tot') + Decl.ligne('32', 'Total à payer', e(t.aPayer), 'grand') : ''}
        ${!t.credit && !t.aPayer ? '<tr><td></td><td>Déclaration « néant » : à déposer quand même.</td><td></td></tr>' : ''}
      </tbody></table>`;
    } else {
      const acptes = U.sum(Store.c.operations.filter(o => o.cat === 'paiement_tva' && o.date >= exo.debut && o.date <= exo.fin), o => o.ttc);
      const solde = U.r2(t.brute - t.dedBS - t.dedImmo - t.creditAnterieur - acptes);
      const baseAcompte = U.r2(t.brute - t.dedBS);
      form = `<table class="tbl decl"><thead><tr><th>Réf.</th><th>Libellé (formulaire 3517-S-SD CA12)</th><th class="num">Montant (€)</th></tr></thead><tbody>
        <tr class="sec"><td colspan="3">Opérations imposables (HT)</td></tr>
        ${Decl.ligne('', 'Ventes et prestations au taux de 20 % — base / taxe', e(coll(20).base) + ' / ' + e(coll(20).tva))}
        ${Decl.ligne('', 'Taux de 10 % — base / taxe', e(coll(10).base) + ' / ' + e(coll(10).tva))}
        ${Decl.ligne('', 'Taux de 5,5 % — base / taxe', e(coll(5.5).base) + ' / ' + e(coll(5.5).tva))}
        ${Decl.ligne('', 'Total TVA brute', e(t.brute), 'tot')}
        <tr class="sec"><td colspan="3">TVA déductible</td></tr>
        ${Decl.ligne('', 'Sur immobilisations', e(t.dedImmo))}${Decl.ligne('', 'Sur autres biens et services', e(t.dedBS))}${Decl.ligne('', 'Crédit antérieur non imputé', e(t.creditAnterieur))}
        ${Decl.ligne('', 'Acomptes déjà versés (paiements de TVA enregistrés sur l\'exercice)', e(acptes))}
        ${solde >= 0 ? Decl.ligne('', 'Solde à payer', e(solde), 'grand') : Decl.ligne('', 'Crédit de TVA (remboursable ou à reporter)', e(-solde), 'grand')}
      </tbody></table>
      <div class="note">Acomptes de l'année suivante (si la TVA due dépasse 1 000 €) : <b>juillet : ${U.eur(Math.max(0, baseAcompte) * 0.55, 0)}</b> (55 %) et <b>décembre : ${U.eur(Math.max(0, baseAcompte) * 0.40, 0)}</b> (40 %), calculés sur la TVA due avant déduction de la TVA sur immobilisations (${U.eur(baseAcompte, 0)}).</div>`;
      t.aPayer = Math.max(0, solde); t.credit = Math.max(0, -solde);
    }
    const det = t.detail.slice().sort((a, b) => a.date.localeCompare(b.date));
    return `${liste}
      <div class="grid-decl">
        <div class="card"><div class="card-head"><h3>${U.esc(cur.label)}</h3>${d ? `<span class="tag ok">Déclarée le ${U.dfr(d.le)}</span>` : ''}</div>
          <p class="muted">Du ${U.dfr(cur.debut)} au ${U.dfr(cur.fin)}${!rs ? ` · à déposer ${i.periodiciteTva === 'trimestrielle' ? 'le mois suivant le trimestre' : 'le mois suivant'} (entre le 15 et le 24)` : ' · à déposer début mai de l\'année suivante'}</p>
          <form class="inline-form" id="credForm"><label>Crédit de TVA reporté de la période précédente ${UI.tip('Rempli automatiquement si vous avez marqué la période précédente comme déclarée.')}<input name="credit" inputmode="decimal" value="${U.nb(credit).replace(/\s/g, '')}"></label><button class="btn small ghost">Recalculer</button></form>
          ${form}
          <div class="actions">${d ? `<button class="btn ghost" data-act="tvaAnnuler" data-d="${cur.debut}" data-f="${cur.fin}">Annuler « déclarée »</button>` : `<button class="btn" data-act="tvaDeclarer" data-d="${cur.debut}" data-f="${cur.fin}" data-pay="${t.aPayer}" data-cred="${t.credit}">Marquer comme déclarée</button>`}
            <button class="btn ghost" data-act="printDecl">Imprimer</button><a class="btn ghost" href="https://cfspro.impots.gouv.fr" target="_blank" rel="noopener">Ouvrir impots.gouv.fr ↗</a></div>
        </div>
        <div class="card"><h3>Détail du calcul (${det.length} ligne(s))</h3>${det.length ? `<div class="table-wrap tall"><table class="tbl small"><thead><tr><th>Date</th><th>Libellé</th><th>Type</th><th class="num">Taux</th><th class="num">TVA</th></tr></thead><tbody>${det.map(x => `<tr><td>${U.dfr(x.date)}</td><td>${U.esc(x.lib)}</td><td>${x.sens}</td><td class="num">${U.nb(x.rate, 1)} %</td><td class="num">${U.eur(x.tva)}</td></tr>`).join('')}</tbody></table></div><p class="muted small">Les factures émises sont comptées selon leur règle d'exigibilité (date de facture ou d'encaissement).</p>` : '<p class="muted">Aucune opération avec TVA sur cette période.</p>'}</div>
      </div>`;
  },
  franchise() {
    const y = new Date().getFullYear(); const R = Store.rates.franchiseTva;
    const ca = Engine.microCA(`${y}-01-01`, `${y}-12-31`);
    const r = P.isMicro() ? ca : (() => { const res = Engine.resultat(Store.exo()); return { vente: res.ventesMarch, services: U.r2(res.prodServices + res.prodAnnexes) }; })();
    const caS = U.r2((r.services || 0) + (r.bnc || 0));
    const jauge = (v, s, sm, lib) => `<div class="gauge"><div class="g-head"><span>${lib}</span><b>${U.eur(v, 0)} / ${U.eur(s, 0)}</b></div><div class="g-bar"><i style="width:${Math.min(100, v / sm * 100)}%" class="${v > sm ? 'neg' : v > s ? 'warn' : ''}"></i><em style="left:${s / sm * 100}%"></em></div><small>Seuil majoré : ${U.eur(sm, 0)}</small></div>`;
    return `<div class="card"><h3>Vous êtes en franchise en base de TVA</h3>
      <p>Vous ne facturez pas de TVA et n'avez <b>aucune déclaration de TVA</b> à faire. Vos factures portent automatiquement la mention <b>« TVA non applicable, art. 293 B du CGI »</b>.</p>
      <p>En contrepartie, vous ne récupérez pas la TVA sur vos achats.</p>
      <h4>Suivi des seuils ${y}</h4>
      ${jauge(r.vente || 0, R.vente, R.venteMajore, 'Ventes de marchandises')}
      ${jauge(caS, R.services, R.servicesMajore, 'Prestations de services')}
      <p class="hint">Si vous dépassez le seuil, la TVA s'applique au 1er janvier suivant ; si vous dépassez le seuil majoré, elle s'applique <b>immédiatement</b>, dès l'opération qui fait dépasser. Changez alors votre régime dans « Mon entreprise ». Seuils ${Store.rates.annee} à vérifier sur impots.gouv.fr.</p></div>`;
  },
  after() {
    const f = document.getElementById('credForm');
    if (f) f.addEventListener('submit', e => { e.preventDefault(); const p = UI.route.params.p || ''; UI.go(`#/tva?p=${p}&credit=${U.num(f.credit.value)}`); });
  },
};
Actions.tvaDeclarer = el => {
  const pay = U.num(el.dataset.pay), cred = U.num(el.dataset.cred);
  UI.modal({ titre: 'TVA déclarée', body: `<p>Montant ${pay ? 'payé' : 'du crédit'} : <b>${U.eur(pay || cred)}</b></p>${pay ? `<label class="check"><input type="checkbox" id="addPay" checked> Enregistrer le paiement de ${U.eur(pay)} comme dépense « Paiement de TVA »</label><label>Date du prélèvement<input type="date" id="payDate" value="${U.today()}"></label>` : '<p>Le crédit sera reporté automatiquement sur la prochaine déclaration (ligne 22).</p>'}`,
    footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="tvaOk">Confirmer</button>',
    onOpen: m => m.querySelector('#tvaOk').onclick = () => {
      Decl.marquer('tva', el.dataset.d, el.dataset.f, { aPayer: pay, credit: cred });
      if (pay && m.querySelector('#addPay').checked) Store.upsertOp({ id: U.uid(), date: m.querySelector('#payDate').value, type: 'depense', libelle: `Paiement TVA ${U.dfr(el.dataset.d)} - ${U.dfr(el.dataset.f)}`, tiers: 'DGFIP', ttc: pay, cat: 'paiement_tva', tauxTva: 0, paiement: 'prelevement', ref: '' });
      UI.close(); UI.toast('Déclaration enregistrée.'); UI.refresh();
    } });
};
Actions.tvaAnnuler = el => { Decl.annuler('tva', el.dataset.d, el.dataset.f); UI.refresh(); };
Actions.printDecl = () => { const card = document.querySelector('.grid-decl .card, .print-zone'); UI.printHtml('Déclaration', `<h1>${U.esc(Store.info.nom)}</h1>${card.innerHTML}`); };

/* =================== URSSAF (micro-entreprise) =================== */
Pages.urssaf = {
  titre: 'Déclaration URSSAF (micro-entreprise)', menu: 'URSSAF',
  visible: () => P.isMicro(),
  aide: `<p>En micro-entreprise, vous déclarez votre <b>chiffre d'affaires encaissé</b> ${'chaque mois ou chaque trimestre'}, et vous payez les cotisations au même moment.</p>
    <ol><li>Choisissez la période.</li><li>Allez sur <b>autoentrepreneur.urssaf.fr</b> → « Déclarer et payer ».</li><li>Recopiez le chiffre d'affaires de chaque ligne (en euros, sans centimes). Le montant à payer doit correspondre à l'estimation.</li><li>Marquez la période comme déclarée.</li></ol>
    <p><b>Important :</b> déclarez même si votre CA est de 0 €, sinon vous recevrez une pénalité.</p>
    <p>Seul l'argent <b>réellement encaissé</b> pendant la période compte (pas les factures non payées). Les apports et emprunts ne sont pas du chiffre d'affaires.</p>`,
  render(params) {
    const exo = Store.exo(); const annee = Number(exo.fin.slice(0, 4)); const i = Store.info; const R = Store.rates;
    const pers = Engine.periodesMicro(annee);
    if (!pers.length) return UI.empty('Aucune période', 'Votre entreprise n\'existait pas encore sur cette période.');
    const cur = pers.find(p => p.debut === params.p) || pers.find(p => !Decl.find('urssaf', p.debut, p.fin) && p.fin < U.today()) || pers.find(p => p.debut <= U.today() && p.fin >= U.today()) || pers[0];
    const ca = Engine.microCA(cur.debut, cur.fin); const co = Engine.microCotisations(ca);
    const d = Decl.find('urssaf', cur.debut, cur.fin);
    const e = n => U.nb(Math.round(n), 0);
    const an = Engine.microCA(`${annee}-01-01`, `${annee}-12-31`); const coAn = Engine.microCotisations(an);
    const caS = U.r2(an.services + an.bnc);
    const plafV = R.micro.plafond.vente, plafS = R.micro.plafond.services;
    // impôt
    const abat = U.r2(an.vente * R.micro.abattement.vente / 100 + an.services * R.micro.abattement.services / 100 + an.bnc * R.micro.abattement.bnc / 100);
    const revImposable = Math.max(an.total ? 305 : 0, U.r2(an.total - abat));
    const irSans = U.r2(Engine.calcIR(revImposable + U.num(i.autresRevenus), i.partsFiscales).total - Engine.calcIR(U.num(i.autresRevenus), i.partsFiscales).total);
    const vlAn = U.r2(an.vente * R.micro.vl.vente / 100 + an.services * R.micro.vl.services / 100 + an.bnc * R.micro.vl.bnc / 100);
    return `<div class="periods">${pers.map(p => { const x = Decl.find('urssaf', p.debut, p.fin); const fut = p.debut > U.today();
        return `<a href="#/urssaf?p=${p.debut}" class="period ${p.debut === cur.debut ? 'on' : ''} ${x ? 'done' : fut ? 'future' : 'todo'}"><span>${U.esc(p.label)}</span><small>${x ? '✓ déclarée' : fut ? 'à venir' : 'avant le ' + U.dfr(p.echeance)}</small></a>`; }).join('')}</div>
      <div class="grid-decl">
        <div class="card print-zone"><div class="card-head"><h3>${U.esc(cur.label)}</h3>${d ? `<span class="tag ok">Déclarée le ${U.dfr(d.le)}</span>` : `<span class="tag ${cur.echeance < U.today() ? 'neg' : 'info'}">À déclarer avant le ${U.dfr(cur.echeance)}</span>`}</div>
          <table class="tbl decl"><thead><tr><th></th><th>Ligne à remplir sur autoentrepreneur.urssaf.fr</th><th class="num">Chiffre d'affaires (€)</th></tr></thead><tbody>
            ${(i.activite === 'vente' || i.activite === 'mixte' || ca.vente) ? Decl.ligne('', 'Vente de marchandises (BIC)', e(ca.vente)) : ''}
            ${(i.activite === 'services_bic' || i.activite === 'mixte' || ca.services) ? Decl.ligne('', 'Prestations de services commerciales ou artisanales (BIC)', e(ca.services)) : ''}
            ${(i.activite === 'bnc' || ca.bnc) ? Decl.ligne('', 'Autres prestations de services (BNC)', e(ca.bnc)) : ''}
            ${Decl.ligne('', 'Total du chiffre d\'affaires', e(ca.total), 'tot')}
          </tbody></table>
          <table class="tbl small"><thead><tr><th>Détail des cotisations</th><th class="num">Taux</th><th class="num">Montant</th></tr></thead><tbody>
            ${co.lignes.filter(l => l.ca).map(l => `<tr><td>${l.lib}</td><td class="num">${U.pct(l.taux)}</td><td class="num">${U.eur(l.montant)}</td></tr>`).join('')}
            <tr><td>Contribution à la formation professionnelle</td><td class="num">${U.pct(co.cfpTaux)}</td><td class="num">${U.eur(co.cfp)}</td></tr>
            ${co.vl.filter(l => l.ca).map(l => `<tr><td>${l.lib}</td><td class="num">${U.pct(l.taux)}</td><td class="num">${U.eur(l.montant)}</td></tr>`).join('')}
            <tr class="grand"><td>Total estimé à payer</td><td></td><td class="num">${U.eur(co.total)}</td></tr></tbody></table>
          ${i.acre ? '<p class="hint">Réduction ACRE appliquée. Elle dure jusqu\'à la fin du 3e trimestre civil suivant la création : décochez-la ensuite dans « Mon entreprise ».</p>' : ''}
          <div class="actions">${d ? `<button class="btn ghost" data-act="urAnnuler" data-d="${cur.debut}" data-f="${cur.fin}">Annuler « déclarée »</button>` : `<button class="btn" data-act="urDeclarer" data-d="${cur.debut}" data-f="${cur.fin}" data-m="${co.total}">Marquer comme déclarée</button>`}
            <button class="btn ghost" data-act="printDecl">Imprimer</button><a class="btn ghost" href="https://www.autoentrepreneur.urssaf.fr" target="_blank" rel="noopener">Ouvrir urssaf.fr ↗</a></div>
          <p class="muted small">Taux ${R.annee} modifiables dans Paramètres. Le montant officiel est celui calculé par l'URSSAF.</p></div>
        <div class="card"><h3>Bilan de l'année ${annee}</h3>
          <div class="kpis small">${UI.kpi('CA encaissé', U.eur(an.total, 0))}${UI.kpi('Cotisations', U.eur(coAn.total, 0))}</div>
          <div class="gauge"><div class="g-head"><span>Plafond micro ${an.vente ? 'ventes' : 'services'}</span><b>${U.eur(an.vente || caS, 0)} / ${U.eur(an.vente ? plafV : plafS, 0)}</b></div><div class="g-bar"><i style="width:${Math.min(100, (an.vente ? an.vente / plafV : caS / plafS) * 100)}%"></i></div><small>Au-delà 2 années de suite : passage au régime réel.</small></div>
          <h4>Impôt sur le revenu</h4>
          ${i.versementLiberatoire ? `<p>Versement libératoire : <b>${U.eur(vlAn, 0)}</b> déjà inclus dans vos paiements URSSAF. Rien de plus à payer sur ce revenu (déclarez quand même votre CA dans la 2042-C-PRO).</p>`
            : `<p>Revenu imposable après abattement forfaitaire : <b>${U.eur(revImposable, 0)}</b> (CA ${U.eur(an.total, 0)} − abattement ${U.eur(abat, 0)}).</p><p>Impôt supplémentaire estimé pour votre foyer : <b>${U.eur(irSans, 0)}</b>.</p>`}
          <div class="note">Comparaison : avec le versement libératoire, l'impôt serait de ${U.eur(vlAn, 0)} ; sans, environ ${U.eur(irSans, 0)}. ${vlAn < irSans ? '👉 Le versement libératoire semble plus avantageux (si votre revenu fiscal de référence le permet).' : '👉 Le régime classique semble plus avantageux.'}</div>
          <a href="#/impots" class="link">Simulation détaillée →</a>
        </div></div>`;
  },
};
Actions.urDeclarer = el => { Decl.marquer('urssaf', el.dataset.d, el.dataset.f, { montant: U.num(el.dataset.m) });
  UI.confirm(`Enregistrer aussi le paiement de ${U.eur(el.dataset.m)} à l'URSSAF dans vos dépenses ?`, () => { Store.upsertOp({ id: U.uid(), date: U.today(), type: 'depense', libelle: `Cotisations URSSAF ${U.dfr(el.dataset.d)} - ${U.dfr(el.dataset.f)}`, tiers: 'URSSAF', ttc: U.num(el.dataset.m), cat: 'cotis_exploitant', tauxTva: 0, paiement: 'prelevement' }); UI.refresh(); }, { oui: 'Oui, enregistrer', danger: false });
  UI.refresh(); };
Actions.urAnnuler = el => { Decl.annuler('urssaf', el.dataset.d, el.dataset.f); UI.refresh(); };

/* =================== IMPÔTS =================== */
Pages.impots = {
  titre: 'Impôts sur les bénéfices', menu: 'Impôts',
  aide: `<p>Estimation de l'impôt dû sur votre activité, recalculée en continu.</p>
    <ul><li><b>Société à l'IS</b> : 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà. Acomptes trimestriels si l'IS dépasse 3 000 €. Formulaires : liasse 2065 + 2033, relevés d'acompte 2571, solde 2572.</li>
    <li><b>Entreprise à l'IR</b> : le bénéfice s'ajoute aux revenus de votre foyer (déclaration 2031 + 2042-C-PRO, ou <b>2035</b> + 2042-C-PRO pour une profession libérale), imposé au barème progressif.</li>
    <li><b>Micro</b> : impôt sur le CA après abattement, ou versement libératoire.</li></ul>
    <p>Les <b>réintégrations</b> sont des charges comptables non déductibles fiscalement (amendes, part personnelle d'une dépense, etc.) : ajoutez-les pour affiner.</p>`,
  render(params) {
    const exo = Store.exo(); const i = Store.info;
    if (P.isMicro()) return `<div class="card"><p>En micro-entreprise, l'impôt est calculé sur le chiffre d'affaires : voir la page <a href="#/urssaf">URSSAF</a> (bloc « Impôt sur le revenu »).</p>${Pages.impots.simuIR(U.num(params.rev || 0))}</div>`;
    const R = Engine.resultat(exo);
    const reint = U.num(params.reint ?? i.reintegrations ?? 0);
    const amendes = U.sum(Store.c.operations.filter(o => o.cat === 'charges_exc' && o.date >= exo.debut && o.date <= exo.fin), o => o.ttc);
    const bnc = P.isBNC() ? Engine.d2035(exo) : null; // libéral : résultat de la 2035 (recettes encaissées)
    const avant = bnc ? bnc.resultat : R.resAvantIS;
    const base = U.r2(avant + reint);
    let html = `<div class="card"><h3>Résultat fiscal ${exo.label}</h3>
      <table class="tbl decl"><tbody>
        ${Decl.ligne('', bnc ? 'Résultat de la déclaration 2035' : 'Résultat comptable avant impôt', U.eur(avant))}
        <tr><td></td><td>Réintégrations / (déductions) ${UI.tip('Montants à ajouter (+) ou retirer (−) au résultat : amendes, quote-part personnelle, etc.')}${amendes ? ` <small class="warn-txt">Vous avez ${U.eur(amendes)} en « amendes/charges exceptionnelles » : les amendes sont à réintégrer.</small>` : ''}</td><td class="num"><form id="reintForm" class="inline-form"><input name="reint" inputmode="decimal" value="${U.nb(reint).replace(/\s/g, '')}" class="small-in"><button class="btn small ghost">OK</button></form></td></tr>
        ${Decl.ligne('', 'Résultat fiscal', U.eur(base), 'tot')}</tbody></table></div>`;
    if (P.isIS()) {
      const is = Engine.calcIS(base);
      html += `<div class="card"><h3>Impôt sur les sociétés estimé</h3><table class="tbl decl"><tbody>
        ${Decl.ligne('', `Taux réduit ${Store.rates.is.tauxReduit} % sur ${U.eur(is.tranche1, 0)}`, U.eur(is.impot1))}
        ${Decl.ligne('', `Taux normal ${Store.rates.is.tauxNormal} % sur ${U.eur(is.tranche2, 0)}`, U.eur(is.impot2))}
        ${Decl.ligne('', 'IS total', U.eur(is.total), 'grand')}</tbody></table>
        ${is.acomptes ? `<div class="note">L'IS dépasse 3 000 € : l'année prochaine, 4 acomptes de <b>${U.eur(is.total / 4)}</b> (15 mars, 15 juin, 15 septembre, 15 décembre). Le solde se paie le 15 mai (formulaire 2572).</div>` : '<div class="note">IS inférieur à 3 000 € : pas d\'acomptes, paiement en une fois au solde (15 mai pour une clôture au 31/12).</div>'}
        <p>Bénéfice après IS : <b>${U.eur(base - is.total)}</b> — distribuable en dividendes (flat tax de 31,4 % en 2026 pour l'associé : 12,8 % d'impôt + 18,6 % de prélèvements sociaux, sauf option barème).</p></div>`;
    } else {
      const parts = U.num(i.partsFiscales) || 1; const autres = U.num(i.autresRevenus);
      const cotis = U.r2(Math.max(0, base) * Store.rates.tnsTauxGlobal / 100);
      const avec = Engine.calcIR(Math.max(0, base) + autres, parts), sans = Engine.calcIR(autres, parts);
      html += `<div class="card"><h3>Impôt sur le revenu (bénéfice imposé au nom de l'exploitant)</h3>
        <p>Le bénéfice de ${U.eur(base, 0)} s'ajoute aux autres revenus du foyer (${U.eur(autres, 0)}, ${parts} part(s)).</p>
        <table class="tbl decl"><tbody>${Decl.ligne('', 'Impôt du foyer avec l\'activité', U.eur(avec.total, 0))}${Decl.ligne('', 'Impôt du foyer sans l\'activité', U.eur(sans.total, 0))}${Decl.ligne('', 'Impôt dû au titre de l\'activité', U.eur(avec.total - sans.total, 0), 'grand')}</tbody></table>
        <p>Tranche marginale : <b>${avec.tmi} %</b> · taux moyen du foyer : ${U.pct(avec.tauxMoyen)}</p>
        <div class="note">Cotisations sociales TNS : de l'ordre de <b>${U.eur(cotis, 0)}</b> (≈ ${Store.rates.tnsTauxGlobal} % du bénéfice, estimation indicative). Elles sont appelées par l'URSSAF puis régularisées après votre déclaration de revenus.</div>
        <p class="muted small">Estimation hors décote, plafonnement du quotient familial, crédits et réductions d'impôt. Barème modifiable dans Paramètres.</p></div>`;
    }
    return html;
  },
  simuIR(rev) {
    const i = Store.info;
    const r = Engine.calcIR(rev + U.num(i.autresRevenus), U.num(i.partsFiscales) || 1);
    return `<h3>Simulateur d'impôt sur le revenu</h3><form id="irForm" class="inline-form"><label>Revenu professionnel imposable (€)<input name="rev" inputmode="decimal" value="${rev || ''}"></label><button class="btn small">Calculer</button></form>
      <p>Avec ${U.eur(U.num(i.autresRevenus), 0)} d'autres revenus et ${i.partsFiscales} part(s) : impôt du foyer ≈ <b>${U.eur(r.total, 0)}</b> (TMI ${r.tmi} %).</p>`;
  },
  after() {
    const f = document.getElementById('reintForm');
    if (f) f.addEventListener('submit', e => { e.preventDefault(); Store.c.info.reintegrations = U.num(f.reint.value); Store.save(); UI.refresh(); });
    const g = document.getElementById('irForm');
    if (g) g.addEventListener('submit', e => { e.preventDefault(); UI.go('#/impots?rev=' + U.num(g.rev.value)); });
  },
};

/* =================== MES DÉCLARATIONS (menu de toutes les obligations) =================== */
const OU_DECLARER = {
  tva: ['impots.gouv.fr → Espace professionnel → Déclarer la TVA', 'https://cfspro.impots.gouv.fr/'],
  urssaf: ['autoentrepreneur.urssaf.fr → Déclarer et payer', 'https://www.autoentrepreneur.urssaf.fr/'],
  impot: ['impots.gouv.fr → Espace professionnel', 'https://cfspro.impots.gouv.fr/'],
  ir: ['impots.gouv.fr → Espace particulier → Déclarer mes revenus', 'https://cfspart.impots.gouv.fr/'],
  juridique: ['Guichet unique des formalités d\'entreprises', 'https://formalites.entreprises.gouv.fr/'],
  compta: ['Dans ce site : page Clôture', '#/cloture'],
};
const Echeances = {
  /* Toutes les obligations d'une année, avec leur état */
  liste(annee) {
    const decl = Store.c.declarations || [];
    return Engine.calendrier(annee).filter(e => !/^Avis de CFE/.test(e.titre)).map(e => {
      const fait = decl.find(d => d.type === e.cle.type && d.debut === e.cle.debut && d.fin === e.cle.fin);
      const j = U.daysBetween(U.today(), e.date);
      const etat = fait ? 'fait' : j < 0 ? 'retard' : j <= 21 ? 'bientot' : 'avenir';
      const ou = e.type === 'social' ? OU_DECLARER.urssaf : /2042/.test(e.titre) ? OU_DECLARER.ir : OU_DECLARER[e.type] || OU_DECLARER.impot;
      return Object.assign({}, e, { fait, etat, jours: j, ou });
    });
  },
  categorie(e) {
    if (e.type === 'tva' || e.cle.type === 'tva') return ['paiement_tva', 'DGFIP'];
    if (e.type === 'social') return ['cotis_exploitant', 'URSSAF'];
    if (/impôt sur les sociétés|Acompte d'IS|2571|2572/i.test(e.titre)) return ['paiement_is', 'DGFIP'];
    if (/CFE/.test(e.titre)) return ['impots_taxes', 'DGFIP'];
    return null;
  },
};

/* Rappels envoyés par e-mail : le serveur les lit chaque matin (tâche planifiée) */
const Rappels = {
  actifs: () => !(Store.data.prefs && Store.data.prefs.rappels === false),
  /* Échéances à surveiller, pour toutes les entreprises */
  calculer() {
    const out = [];
    const courant = Store.data.currentId;
    const y = new Date().getFullYear();
    try {
      for (const id of Object.keys(Store.data.companies)) {
        Store.data.currentId = id;
        const c = Store.c; const nom = c.info.nom || 'Mon entreprise';
        Echeances.liste(y - 1).concat(Echeances.liste(y), Echeances.liste(y + 1))
          .filter(e => e.etat !== 'fait' && e.jours >= -45) // tout l'avenir : le serveur choisit le bon jour même si l'application n'est pas ouverte
          .forEach(e => out.push({ id: [id, e.cle.type, e.cle.debut, e.cle.fin].join('|'), entreprise: nom, date: e.date, titre: e.titre, detail: e.detail || '', ou: e.ou ? e.ou[0] : '', lien: e.lien || '#/declarations' }));
        const retard = c.factures.filter(f => (f.doc || 'facture') === 'facture' && f.statut === 'emise' && f.echeance && f.echeance < U.today() && Engine.factureTotaux(f).ttc - Engine.facturePaye(f) > 0.01);
        if (retard.length) out.push({ id: [id, 'factures', retard.map(f => f.numero).sort().join(',')].join('|'), type: 'factures', entreprise: nom, date: U.today(), titre: `${retard.length} facture${retard.length > 1 ? 's' : ''} client en retard de paiement`, detail: `${U.eur(U.sum(retard, f => Engine.factureTotaux(f).ttc - Engine.facturePaye(f)))} à encaisser : ${retard.slice(0, 5).map(f => `${f.numero} (${(f.client && f.client.nom) || 'client'})`).join(', ')}${retard.length > 5 ? '…' : ''}. Le message de relance est prêt.`, lien: '#/factures' });
      }
    } catch (e) { console.warn('Rappels', e); }
    finally { Store.data.currentId = courant; }
    return out;
  },
};

Pages.declarations = {
  titre: 'Mes déclarations', menu: 'Mes déclarations',
  badge: () => { if (!Store.c) return ''; const n = Echeances.liste(new Date().getFullYear()).filter(e => e.etat === 'retard' || (e.etat === 'bientot' && e.jours <= 7)).length; return n ? `<em class="badge">${n}</em>` : ''; },
  aide: `<p>Cette page est le <b>menu de toutes vos déclarations</b> de l'année, adapté à votre entreprise (forme, régime de TVA, impôt).</p>
    <ol><li>Cliquez sur <b>Préparer</b> : le site calcule les montants et vous montre quoi recopier, case par case.</li>
    <li>Déclarez sur le site officiel indiqué (le lien « Où déclarer ») : <b>vous seul pouvez déposer</b> la déclaration.</li>
    <li>Revenez et cliquez sur <b>C'est fait</b> : indiquez la date, le montant payé et le numéro de dépôt. Tout est enregistré (et en ligne si vous êtes connecté).</li></ol>
    <p>Couleurs : <span class="tag neg">en retard</span> <span class="tag warn">bientôt</span> <span class="tag">à venir</span> <span class="tag ok">fait</span>.</p>
    <p>📧 Connecté à votre compte, vous recevez aussi un <b>rappel par e-mail</b> 7 jours avant, la veille et en cas de retard (réglage dans Mon compte).</p>
    <p class="muted">Les dates indiquées sont les dates habituelles : vérifiez la date exacte dans votre espace professionnel.</p>`,
  render(params) {
    const annee = Number(params.annee) || new Date().getFullYear();
    const filtre = params.f || 'tout';
    const tout = Echeances.liste(annee);
    const n = k => tout.filter(e => e.etat === k).length;
    const lst = tout.filter(e => filtre === 'tout' || (filtre === 'afaire' ? e.etat !== 'fait' : e.etat === 'fait'));
    const etiq = { fait: ['Fait', 'ok'], retard: ['En retard', 'neg'], bientot: ['Bientôt', 'warn'], avenir: ['À venir', ''] };
    const typeLib = { tva: 'TVA', social: 'URSSAF', impot: 'Impôts', juridique: 'Juridique', compta: 'Comptabilité' };
    let mois = '';
    const lignes = lst.map(e => {
      const m = U.mois(Number(e.date.slice(5, 7)) - 1) + ' ' + e.date.slice(0, 4);
      const sep = m !== mois ? `<h4 class="decl-mois">${m.charAt(0).toUpperCase() + m.slice(1)}</h4>` : ''; mois = m;
      const [lib, cls] = etiq[e.etat];
      const f = e.fait;
      return `${sep}<div class="decl-item ${e.etat}">
        <div class="decl-date"><b>${e.date.slice(8, 10)}</b><small>${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][Number(e.date.slice(5, 7)) - 1]}</small></div>
        <div class="decl-main"><div><b>${U.esc(e.titre)}</b> <span class="tag ${cls}">${lib}</span> <span class="tag">${typeLib[e.type] || ''}</span></div>
          <small class="muted">${U.esc(e.detail)}</small>
          ${f ? `<div class="decl-fait">✓ Déclarée le ${U.dfr(f.le)}${f.montant || f.aPayer ? ' · payé ' + U.eur(f.montant || f.aPayer) : f.credit ? ' · crédit ' + U.eur(f.credit) : ''}${f.reference ? ' · n° ' + U.esc(f.reference) : ''}${f.note ? ' · ' + U.esc(f.note) : ''}</div>`
            : `<small>Où déclarer : ${/^#/.test(e.ou[1]) ? `<a href="${e.ou[1]}">${U.esc(e.ou[0])}</a>` : `<a href="${e.ou[1]}" target="_blank" rel="noopener">${U.esc(e.ou[0])} ↗</a>`}${e.etat !== 'fait' && e.jours >= 0 && e.jours <= 21 ? ` · <b>dans ${e.jours} jour(s)</b>` : e.etat === 'retard' ? ` · <b>${-e.jours} jour(s) de retard</b>` : ''}</small>`}
        </div>
        <div class="decl-act"><a class="btn ghost small" href="${e.lien}">Préparer</a>${f ? `<button class="btn ghost small" data-act="echAnnuler" data-t="${U.esc(e.cle.type)}" data-d="${e.cle.debut}" data-f="${e.cle.fin}">Annuler</button>` : `<button class="btn small" data-act="echFait" data-annee="${annee}" data-t="${U.esc(e.cle.type)}" data-d="${e.cle.debut}" data-f="${e.cle.fin}">C'est fait</button>`}</div>
      </div>`;
    }).join('');
    const lien = (a, f) => `#/declarations?annee=${a}&f=${f}`;
    return `<div class="toolbar"><div class="seg">${[annee - 1, annee, annee + 1].map(a => `<a href="${lien(a, filtre)}" class="${a === annee ? 'on' : ''}">${a}</a>`).join('')}</div>
        <div class="seg">${[['tout', 'Toutes'], ['afaire', 'À faire'], ['fait', 'Faites']].map(([k, l]) => `<a href="${lien(annee, k)}" class="${k === filtre ? 'on' : ''}">${l}</a>`).join('')}</div>
        <span class="spacer"></span><button class="btn ghost small" data-act="icsExport" data-y="${annee}">Ajouter à mon agenda (.ics)</button></div>
      <div class="kpis">
        <div class="kpi ${n('retard') ? 'neg' : ''}"><small>En retard</small><b>${n('retard')}</b></div>
        <div class="kpi"><small>Dans les 3 semaines</small><b>${n('bientot')}</b></div>
        <div class="kpi"><small>À venir</small><b>${n('avenir')}</b></div>
        <div class="kpi accent"><small>Faites</small><b>${n('fait')} / ${tout.length}</b></div>
      </div>
      <div class="card decl-list">${lignes || '<p class="empty">Rien dans cette liste.</p>'}</div>
      <p class="hint">Liste établie à partir de votre fiche <a href="#/entreprise">Entreprise</a> (forme, régime de TVA, impôt, périodicité). Modifiez-la si une obligation manque ou ne vous concerne pas.</p>`;
  },
};
Actions.echFait = el => {
  const e = Echeances.liste(Number(el.dataset.annee)).find(x => x.cle.type === el.dataset.t && x.cle.debut === el.dataset.d && x.cle.fin === el.dataset.f);
  if (!e) return;
  const cat = Echeances.categorie(e);
  UI.modal({
    titre: 'Déclaration faite', body: `<p><b>${U.esc(e.titre)}</b></p>
      <div class="form"><div class="grid2"><label>Date de la déclaration<input type="date" id="efDate" value="${U.today()}"></label><label>Montant payé (€) <small class="muted">facultatif</small><input type="number" step="0.01" min="0" id="efMontant" placeholder="0,00"></label></div>
      <label>Numéro de dépôt / référence <small class="muted">facultatif, indiqué sur l'accusé de réception</small><input id="efRef" maxlength="100"></label>
      <label>Note <small class="muted">facultatif</small><input id="efNote" maxlength="300"></label>
      ${cat ? `<label class="check"><input type="checkbox" id="efPay" checked> Enregistrer aussi le paiement dans mes dépenses (si un montant est indiqué)</label>` : ''}</div>
      <p class="hint">Gardez l'accusé de réception (PDF) : vous pouvez l'ajouter comme justificatif de la dépense.</p>`,
    footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="efOk">Enregistrer</button>',
    onOpen: m => m.querySelector('#efOk').onclick = () => {
      const montant = U.num(m.querySelector('#efMontant').value);
      const data = { titre: e.titre, le: m.querySelector('#efDate').value || U.today(), reference: m.querySelector('#efRef').value.trim(), note: m.querySelector('#efNote').value.trim() };
      if (montant) { data.montant = montant; if (e.cle.type === 'tva') data.aPayer = montant; }
      Decl.marquer(e.cle.type, e.cle.debut, e.cle.fin, data);
      if (cat && montant && m.querySelector('#efPay') && m.querySelector('#efPay').checked) Store.upsertOp({ id: U.uid(), date: data.le, type: 'depense', libelle: e.titre, tiers: cat[1], ttc: montant, cat: cat[0], tauxTva: 0, paiement: 'prelevement', ref: data.reference });
      UI.close(); UI.toast('Déclaration enregistrée.'); UI.refresh();
    },
  });
};
Actions.echAnnuler = el => UI.confirm('Annuler l\'enregistrement de cette déclaration ? (le paiement éventuel reste dans vos dépenses)', () => { Decl.annuler(el.dataset.t, el.dataset.d, el.dataset.f); UI.refresh(); }, { oui: 'Oui, annuler' });
