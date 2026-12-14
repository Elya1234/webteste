/* =====================================================================
   Compta Facile — factures fournisseurs reçues (réforme de la facture
   électronique : depuis le 1er septembre 2026, toute entreprise reçoit
   ses factures en Factur-X, CII ou UBL via sa plateforme agréée).
   On dépose le fichier : la dépense est remplie toute seule (fournisseur,
   date, montants, TVA exacte), le fichier devient le justificatif, et elle
   est reliée au paiement de la banque quand il existe.
   ===================================================================== */
'use strict';

const Recues = {
  /* ---------- Lecture des formats ---------- */
  async lireFichier(file) {
    const buf = await file.arrayBuffer();
    const tete = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(8, buf.byteLength)));
    let xml = null;
    if (tete.startsWith('%PDF')) {
      xml = await Recues.xmlDepuisPdf(buf);
      if (!xml) throw new Error('Ce PDF ne contient pas de facture électronique (Factur-X). Ajoutez-le comme justificatif d\'une dépense.');
    } else xml = new TextDecoder('utf-8').decode(buf);
    const f = Recues.analyser(xml);
    f.fichier = file; f.nomFichier = file.name;
    return f;
  },

  /* Factur-X : le XML est un fichier joint à l'intérieur du PDF */
  async xmlDepuisPdf(buf) {
    const b = new Uint8Array(buf);
    const txt = new TextDecoder('latin1').decode(b);
    const re = /stream\r?\n/g; let m;
    while ((m = re.exec(txt))) {
      const debutObj = txt.lastIndexOf(' obj', m.index);
      const dict = txt.slice(debutObj < 0 ? Math.max(0, m.index - 800) : debutObj, m.index);
      if (!/\/EmbeddedFile|text#2Fxml|text\/xml/.test(dict)) continue;
      const deb = m.index + m[0].length;
      let fin = txt.indexOf('endstream', deb); if (fin < 0) continue;
      const lg = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
      if (lg && deb + Number(lg[1]) <= fin) fin = deb + Number(lg[1]);
      let data = b.slice(deb, fin);
      try {
        if (/FlateDecode/.test(dict)) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      } catch (e) { continue; }
      const x = new TextDecoder('utf-8').decode(data);
      if (/CrossIndustryInvoice|<(\w+:)?Invoice[\s>]|<(\w+:)?CreditNote[\s>]/.test(x)) return x;
    }
    return null;
  },

  analyser(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Fichier XML illisible.');
    const tous = (el, nom) => [...(el || doc).getElementsByTagNameNS('*', nom)];
    const un = (el, nom) => tous(el, nom)[0] || null;
    const t = (el, ...chemin) => { let e = el; for (const n of chemin) { e = un(e, n); if (!e) return ''; } return (e.textContent || '').trim(); };
    const n = s => { const v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? 0 : v; };
    const d8 = s => /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : (s || '').slice(0, 10);
    const racine = doc.documentElement.localName;
    const f = { taux: [] };
    if (racine === 'CrossIndustryInvoice') {
      f.format = 'CII / Factur-X';
      const exch = un(null, 'ExchangedDocument');
      f.numero = t(exch, 'ID'); f.avoir = t(exch, 'TypeCode') === '381';
      f.date = d8(t(exch, 'IssueDateTime', 'DateTimeString'));
      const vendeur = un(null, 'SellerTradeParty');
      f.fournisseur = t(vendeur, 'Name');
      f.siren = t(vendeur, 'SpecifiedLegalOrganization', 'ID');
      f.tvaIntra = tous(vendeur, 'SpecifiedTaxRegistration').map(e => t(e, 'ID')).find(Boolean) || '';
      const acheteur = un(null, 'BuyerTradeParty'); f.client = t(acheteur, 'Name');
      const regl = un(null, 'ApplicableHeaderTradeSettlement');
      const tot = un(regl, 'SpecifiedTradeSettlementHeaderMonetarySummation');
      f.ht = n(t(tot, 'TaxBasisTotalAmount')); f.tva = n(t(tot, 'TaxTotalAmount')); f.ttc = n(t(tot, 'GrandTotalAmount')); f.aPayer = n(t(tot, 'DuePayableAmount')) || f.ttc;
      tous(regl, 'ApplicableTradeTax').filter(e => e.parentNode === regl).forEach(e => f.taux.push({ taux: n(t(e, 'RateApplicablePercent')), base: n(t(e, 'BasisAmount')), tva: n(t(e, 'CalculatedAmount')) }));
      f.echeance = d8(t(regl, 'SpecifiedTradePaymentTerms', 'DueDateDateTime', 'DateTimeString'));
      f.lignes = tous(null, 'IncludedSupplyChainTradeLineItem').map(l => t(l, 'SpecifiedTradeProduct', 'Name')).filter(Boolean);
      f.iban = t(regl, 'PayeePartyCreditorFinancialAccount', 'IBANID');
    } else if (racine === 'Invoice' || racine === 'CreditNote') {
      f.format = 'UBL';
      f.avoir = racine === 'CreditNote';
      const enfant = nom => [...doc.documentElement.children].find(e => e.localName === nom);
      f.numero = (enfant('ID') || {}).textContent || ''; f.date = ((enfant('IssueDate') || {}).textContent || '').trim();
      f.echeance = ((enfant('DueDate') || {}).textContent || t(un(null, 'PaymentMeans'), 'PaymentDueDate') || t(un(null, 'PaymentTerms'), 'PaymentDueDate') || '').trim();
      const vendeur = un(un(null, 'AccountingSupplierParty'), 'Party');
      f.fournisseur = t(vendeur, 'PartyLegalEntity', 'RegistrationName') || t(vendeur, 'PartyName', 'Name');
      f.siren = t(vendeur, 'PartyLegalEntity', 'CompanyID'); f.tvaIntra = t(vendeur, 'PartyTaxScheme', 'CompanyID');
      f.client = t(un(un(null, 'AccountingCustomerParty'), 'Party'), 'PartyLegalEntity', 'RegistrationName');
      const tot = un(null, 'LegalMonetaryTotal');
      f.ht = n(t(tot, 'TaxExclusiveAmount')); f.ttc = n(t(tot, 'TaxInclusiveAmount')); f.aPayer = n(t(tot, 'PayableAmount')) || f.ttc;
      const tt = tous(null, 'TaxTotal').find(e => e.parentNode === doc.documentElement);
      f.tva = n(t(tt, 'TaxAmount')) || (f.ttc - f.ht);
      tous(tt, 'TaxSubtotal').forEach(e => f.taux.push({ taux: n(t(e, 'Percent')), base: n(t(e, 'TaxableAmount')), tva: n(t(e, 'TaxAmount')) }));
      f.lignes = tous(null, racine === 'Invoice' ? 'InvoiceLine' : 'CreditNoteLine').map(l => t(l, 'Item', 'Name')).filter(Boolean);
      f.iban = t(un(null, 'PayeeFinancialAccount'), 'ID');
    } else throw new Error('Format non reconnu : il faut une facture électronique CII, UBL ou Factur-X.');
    if (!f.ttc) f.ttc = U.r2(f.ht + f.tva);
    if (!f.ht) f.ht = U.r2(f.ttc - f.tva);
    ['ht', 'tva', 'ttc', 'aPayer'].forEach(k => { f[k] = U.r2(Math.abs(f[k])); });
    if (!f.fournisseur || !f.ttc || !f.date) throw new Error('Facture incomplète (fournisseur, date ou montant manquant).');
    f.cle = U.norm((f.siren || f.tvaIntra || f.fournisseur) + '|' + f.numero);
    return f;
  },

  /* ---------- Rapprochement ---------- */
  dejaImportee: f => Store.c.operations.some(o => o.factureRecue === f.cle),
  /* Paiement déjà présent (banque ou saisie) : même montant, entre la date de facture et l'échéance + 30 jours */
  /* Le nom du fournisseur doit se retrouver dans le libellé ; sinon seulement si ce paiement est le seul possible
     et qu'aucune autre facture du lot n'a le même montant. Un paiement ne sert qu'une fois. */
  paiement(f, pris = new Set(), lot = []) {
    const fin = U.addDays(f.echeance || f.date, 30); const deb = U.addDays(f.date, -5);
    const c = Store.c.operations.filter(o => !pris.has(o.id) && o.type === (f.avoir ? 'recette' : 'depense') && !o.factureRecue && !o.aPayer && Math.abs(U.num(o.ttc) - f.aPayer) < 0.01 && o.date >= deb && o.date <= fin);
    const mots = U.norm(f.fournisseur).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(sas|sarl|eurl|sasu|the|les|des|and|france)$/.test(w));
    const nomOk = o => { const t = U.norm(o.libelle + ' ' + (o.tiers || '')); return mots.some(w => t.includes(w)) || (f.numero && t.includes(U.norm(f.numero))); };
    const proche = (a, b) => Math.abs(U.daysBetween(f.date, a.date)) - Math.abs(U.daysBetween(f.date, b.date));
    const parNom = c.filter(nomOk).sort(proche);
    if (parNom.length) return parNom[0];
    const memeMontant = lot.filter(x => x !== f && Math.abs(x.aPayer - f.aPayer) < 0.01).length;
    return c.length === 1 && !memeMontant ? c[0] : null;
  },
  tauxPrincipal(f) {
    if (!f.taux.length) return f.ht ? U.r2(f.tva / f.ht * 100) : 0;
    const p = f.taux.slice().sort((a, b) => b.base - a.base)[0].taux;
    return [0, 2.1, 5.5, 10, 20].includes(p) ? p : U.r2(p);
  },
  multiTaux: f => new Set(f.taux.filter(x => x.base).map(x => x.taux)).size > 1,

  async versJustif(f) {
    const file = f.fichier;
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) return Ops.lireJustif(file);
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(new Blob([file], { type: 'application/xml' })); });
    return { name: file.name, type: 'application/xml', data };
  },

  /* Enregistre la facture : complète le paiement trouvé ou crée la dépense */
  async enregistrer(f, cat, pris = new Set(), lot = []) {
    const justif = await Recues.versJustif(f).catch(() => null);
    const lib = `${f.avoir ? 'Avoir' : 'Facture'} ${f.numero} ${f.fournisseur}`.trim();
    const extra = { factureRecue: f.cle, tiers: f.fournisseur, ref: f.numero, tauxTva: Recues.tauxPrincipal(f), tvaMontant: Recues.multiTaux(f) || Math.abs(Engine.split({ type: 'depense', ttc: f.ttc, cat, tauxTva: Recues.tauxPrincipal(f) }).tva - f.tva) > 0.01 ? f.tva : null, cat };
    if (extra.tvaMontant == null) delete extra.tvaMontant;
    if (f.avoir) extra.avoirFournisseur = true;
    const op = Recues.paiement(f, pris, lot);
    if (op) {
      pris.add(op.id);
      Object.assign(op, extra, { libelle: op.bankId ? op.libelle : lib, note: [op.note, lib].filter(Boolean).join(' · ') });
      if (justif && !op.justif) op.justif = justif;
      return { op, lie: true };
    }
    const nouv = Object.assign({ id: U.uid(), date: f.date, type: f.avoir ? 'recette' : 'depense', libelle: lib, ttc: f.aPayer, paiement: 'virement', note: f.echeance ? `Facture reçue, à payer avant le ${U.dfr(f.echeance)}` : 'Facture reçue', justif }, extra);
    if (!f.avoir) nouv.aPayer = f.echeance || true;
    else nouv.note = 'Avoir reçu : remboursement ou déduction à venir';
    if (nouv.ttc !== f.ttc) delete nouv.tvaMontant;
    Store.c.operations.push(nouv);
    return { op: nouv, lie: false };
  },
};

/* ---------- Fenêtre d'import ---------- */
Actions.facturesRecues = () => UI.modal({
  titre: 'Ajouter des factures fournisseurs reçues', large: true,
  body: `<p>Déposez les <b>factures électroniques</b> reçues de vos fournisseurs (fichiers <b>Factur-X .pdf</b>, <b>.xml</b> CII ou UBL, tels que votre plateforme agréée ou vos fournisseurs vous les envoient). Le site lit tout seul le fournisseur, la date, les montants et la TVA exacte.</p>
    <label class="file-drop" id="frDrop"><input type="file" id="frFiles" multiple accept=".xml,.pdf,application/xml,text/xml,application/pdf"><span>📥 Choisir ou glisser les fichiers ici</span></label>
    <div id="frListe"></div>`,
  footer: '<button class="btn ghost" data-act="closeModal">Fermer</button><button class="btn" id="frOk" disabled>Enregistrer</button>',
  onOpen: m => {
    let lues = [];
    const zone = m.querySelector('#frListe'); const ok = m.querySelector('#frOk');
    const dessiner = () => {
      const valides = lues.filter(x => x.f && !x.doublon);
      ok.disabled = !valides.length; ok.textContent = valides.length ? `Enregistrer ${valides.length} facture${valides.length > 1 ? 's' : ''}` : 'Enregistrer';
      zone.innerHTML = lues.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Fournisseur</th><th>Facture</th><th class="num">HT</th><th class="num">TVA</th><th class="num">TTC</th><th>Catégorie</th><th>Paiement</th></tr></thead><tbody>${lues.map((x, k) => x.erreur
        ? `<tr><td colspan="7"><span class="neg">✗ ${U.esc(x.nom)} : ${U.esc(x.erreur)}</span></td></tr>`
        : `<tr class="${x.doublon ? 'muted' : ''}"><td><b>${U.esc(x.f.fournisseur)}</b><br><small class="muted">${U.esc(x.f.format)}${x.f.siren ? ' · ' + U.esc(x.f.siren) : ''}</small></td>
          <td>${x.f.avoir ? 'Avoir ' : ''}${U.esc(x.f.numero)}<br><small class="muted">du ${U.dfr(x.f.date)}${x.f.echeance ? ' · échéance ' + U.dfr(x.f.echeance) : ''}</small></td>
          <td class="num">${U.eur(x.f.ht)}</td><td class="num">${U.eur(x.f.tva)}${Recues.multiTaux(x.f) ? '<br><small class="muted">plusieurs taux</small>' : ''}</td><td class="num"><b>${U.eur(x.f.ttc)}</b></td>
          <td>${x.doublon ? '<span class="tag">déjà enregistrée</span>' : `<select data-k="${k}" class="frCat">${UI.catOptions('depense', x.cat)}</select>`}</td>
          <td>${x.doublon ? '' : x.paiement ? `<span class="tag ok">✓ payée le ${U.dfr(x.paiement.date)}</span><br><small class="muted">reliée à « ${U.esc(x.paiement.libelle.slice(0, 40))} »</small>` : x.f.avoir ? '<span class="tag">avoir</span>' : `<span class="tag warn">à payer</span>${x.f.echeance ? `<br><small class="muted">avant le ${U.dfr(x.f.echeance)}</small>` : ''}`}</td></tr>`).join('')}</tbody></table></div>` : '';
      zone.querySelectorAll('.frCat').forEach(s => s.addEventListener('change', () => { lues[s.dataset.k].cat = s.value; }));
    };
    const charger = async files => {
      for (const file of files) {
        try {
          const f = await Recues.lireFichier(file);
          const cat = Engine.guessCat(f.fournisseur + ' ' + (f.lignes || []).join(' '), 'depense');
          lues.push({ f, nom: file.name, cat: CAT[cat] ? cat : 'a_classer', doublon: Recues.dejaImportee(f) || lues.some(x => x.f && x.f.cle === f.cle) });
        } catch (e) { lues.push({ nom: file.name, erreur: e.message }); }
      }
      // rapprochement de tout le lot, sans utiliser deux fois le même paiement
      const pris = new Set(); const lot = lues.filter(x => x.f && !x.doublon).map(x => x.f);
      lues.forEach(x => { if (x.f && !x.doublon) { x.paiement = Recues.paiement(x.f, pris, lot); if (x.paiement) pris.add(x.paiement.id); } });
      dessiner();
    };
    m.querySelector('#frFiles').addEventListener('change', e => charger([...e.target.files]));
    const drop = m.querySelector('#frDrop');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); charger([...e.dataTransfer.files]); });
    ok.onclick = async () => {
      ok.disabled = true; let lies = 0, crees = 0, avoirs = 0;
      const pris = new Set(); const lot = lues.filter(y => y.f && !y.doublon).map(y => y.f);
      for (const x of lues.filter(y => y.f && !y.doublon)) { const r = await Recues.enregistrer(x.f, x.cat, pris, lot); if (r.lie) lies++; else if (x.f.avoir) avoirs++; else crees++; }
      Store.save(); UI.close();
      const n = lies + crees + avoirs;
      UI.toast(`${n} facture${n > 1 ? 's' : ''} enregistrée${n > 1 ? 's' : ''}${avoirs ? ` (dont ${avoirs} avoir${avoirs > 1 ? 's' : ''})` : ''}${lies ? ` · ${lies} reliée${lies > 1 ? 's' : ''} à leur paiement` : ''}${crees ? ` · ${crees} à payer` : ''}. Justificatifs joints.`, 'ok', 7000);
      UI.refresh();
    };
  },
});
