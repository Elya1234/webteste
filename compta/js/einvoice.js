/* =====================================================================
   Compta Facile — facture électronique au format CII (UN/CEFACT
   Cross Industry Invoice D16B), profil EN 16931 (= Factur-X « EN 16931 »).
   C'est l'un des trois formats de la réforme française (UBL, CII, Factur-X) :
   le fichier XML se dépose tel quel sur votre plateforme agréée (PA).
   ===================================================================== */
'use strict';

const EInvoice = {
  x: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])),
  d: d => (d || U.today()).replace(/-/g, ''),
  a: n => (Math.round(Math.abs(Number(n) || 0) * 100) / 100).toFixed(2),
  unite(u) { const k = U.norm(u || '').trim(); return /^(h|heure)/.test(k) ? 'HUR' : /^(j|jour)/.test(k) ? 'DAY' : /^(m|mois)$/.test(k) ? 'MON' : /^kg/.test(k) ? 'KGM' : 'C62'; },
  adresse(txt) {
    const lignes = String(txt || '').split(/\n/).map(s => s.trim()).filter(Boolean);
    const m = lignes.map(l => /^(\d{5})\s+(.+)$/.exec(l)).findIndex(Boolean);
    if (m >= 0) { const [, cp, ville] = /^(\d{5})\s+(.+)$/.exec(lignes[m]); return { rue: lignes.filter((_, k) => k !== m).join(', '), cp, ville }; }
    return { rue: lignes.join(', '), cp: '', ville: '' };
  },
  partie(nom, siren, tva, adr, email) {
    const x = EInvoice.x;
    return `<ram:Name>${x(nom)}</ram:Name>
        ${siren ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${x(siren.replace(/\D/g, ''))}</ram:ID></ram:SpecifiedLegalOrganization>` : ''}
        <ram:PostalTradeAddress>${adr.cp ? `<ram:PostcodeCode>${x(adr.cp)}</ram:PostcodeCode>` : ''}${adr.rue ? `<ram:LineOne>${x(adr.rue)}</ram:LineOne>` : ''}${adr.ville ? `<ram:CityName>${x(adr.ville)}</ram:CityName>` : ''}<ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>
        ${email ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(email)}</ram:URIID></ram:URIUniversalCommunication>` : ''}
        ${tva ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(tva.replace(/\s/g, ''))}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}`;
  },

  /* Contrôles avant génération : renvoie la liste des problèmes bloquants */
  verifier(f) {
    const i = Store.info; const pb = [];
    if (!f.numero) pb.push('La facture doit être validée (numérotée).');
    if (!i.siren) pb.push('Votre SIREN manque (Mon entreprise).');
    if (!i.adresse || !i.cp || !i.ville) pb.push('Votre adresse complète manque (Mon entreprise).');
    if (P.hasTva() && !i.tvaIntra) pb.push('Votre numéro de TVA intracommunautaire manque (Mon entreprise).');
    if (!f.client || !f.client.nom) pb.push('Le nom du client manque.');
    const t = Engine.factureTotaux(f);
    if (!t.ttc) pb.push('La facture est à 0 €.');
    return pb;
  },
  avertissements(f) {
    const w = [];
    if (!f.client.siren) w.push('SIREN du client absent : obligatoire entre entreprises françaises pour la facturation électronique.');
    if (!EInvoice.adresse(f.client.adresse).cp) w.push('Adresse du client sans code postal reconnu (format attendu : « 75002 Paris » sur une ligne).');
    return w;
  },

  cii(f) {
    const i = Store.info; const t = Engine.factureTotaux(f); const x = EInvoice.x, a = EInvoice.a, d = EInvoice.d;
    const avoir = f.doc === 'avoir';
    const franchise = !P.hasTva();
    const hasBiens = f.lignes.some(l => l.cat === 'vente_march');
    const debits = hasBiens || i.tvaSurDebits;
    const cat = rate => franchise ? 'E' : Number(rate) > 0 ? 'S' : 'Z';
    const lignes = f.lignes.map((l, k) => {
      const net = U.r2(U.num(l.pu) * (1 - U.num(l.remise || 0) / 100));
      const total = U.r2(U.num(l.qte) * net);
      const rate = franchise ? 0 : Number(l.tva || 0);
      return `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${k + 1}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${x((l.desc || 'Article').split('\n')[0].slice(0, 200))}</ram:Name>${(l.desc || '').includes('\n') ? `<ram:Description>${x(l.desc)}</ram:Description>` : ''}</ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${a(net)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${EInvoice.unite(l.unite)}">${Math.abs(U.num(l.qte))}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${cat(rate)}</ram:CategoryCode><ram:RateApplicablePercent>${rate}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${a(total)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`;
    }).join('');
    const taxes = Object.entries(t.parTaux).map(([rate, v]) => `
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${a(v.tva)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${franchise ? '<ram:ExemptionReason>TVA non applicable, art. 293 B du CGI</ram:ExemptionReason>' : ''}
        <ram:BasisAmount>${a(v.base)}</ram:BasisAmount><ram:CategoryCode>${cat(rate)}</ram:CategoryCode>${franchise ? '<ram:ExemptionReasonCode>VATEX-FR-FRANCHISE</ram:ExemptionReasonCode>' : ''}
        ${!franchise && Number(rate) > 0 ? `<ram:DueDateTypeCode>${debits ? '5' : '72'}</ram:DueDateTypeCode>` : ''}<ram:RateApplicablePercent>${franchise ? 0 : rate}</ram:RateApplicablePercent>
      </ram:ApplicableTradeTax>`).join('');
    const vend = EInvoice.partie(i.nom, i.siren, i.tvaIntra, { rue: i.adresse, cp: i.cp, ville: i.ville }, i.email);
    const ach = EInvoice.partie(f.client.nom, f.client.siren, f.client.tvaIntra, EInvoice.adresse(f.client.adresse), f.client.email);
    const origine = f.factureOrigine ? Store.c.factures.find(z => z.id === f.factureOrigine) : null;
    const paye = f.doc === 'facture' ? Math.min(Math.abs(t.ttc), Math.abs(Engine.facturePaye(f))) : 0;
    const notes = [
      f.notes ? ['AAI', f.notes] : null,
      ['PMT', 'Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 €.'],
      ['PMD', i.penalites || 'Pénalités de retard : 3 fois le taux d\'intérêt légal.'],
      ['AAB', 'Pas d\'escompte pour paiement anticipé.'],
      i.mentionsFacture ? ['ABL', i.mentionsFacture] : null,
    ].filter(Boolean).map(([c, txt]) => `<ram:IncludedNote><ram:Content>${x(txt)}</ram:Content><ram:SubjectCode>${c}</ram:SubjectCode></ram:IncludedNote>`).join('\n    ');
    return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${x(f.numero)}</ram:ID>
    <ram:TypeCode>${avoir ? '381' : '380'}</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">${d(f.date)}</udt:DateTimeString></ram:IssueDateTime>
    ${notes}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${lignes}
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        ${vend}
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>
        ${ach}
      </ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>${f.dateLivraison ? `
      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${d(f.dateLivraison)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>` : ''}
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:PaymentReference>${x(f.numero)}</ram:PaymentReference>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${i.iban && !avoir ? `
      <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${x(i.iban.replace(/\s/g, ''))}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}${taxes}
      <ram:SpecifiedTradePaymentTerms><ram:Description>${x(i.conditionsPaiement || 'Paiement à réception')}</ram:Description>${f.echeance ? `<ram:DueDateDateTime><udt:DateTimeString format="102">${d(f.echeance)}</udt:DateTimeString></ram:DueDateDateTime>` : ''}</ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${a(t.ht)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${a(t.ht)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${a(t.tva)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${a(t.ttc)}</ram:GrandTotalAmount>
        ${paye ? `<ram:TotalPrepaidAmount>${a(paye)}</ram:TotalPrepaidAmount>` : ''}
        <ram:DuePayableAmount>${a(Math.abs(t.ttc) - paye)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>${origine ? `
      <ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${x(origine.numero)}</ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${d(origine.date)}</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>` : ''}
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`.replace(/\n\s*\n/g, '\n');
  },
};

Actions.einvoice = el => {
  const f = Store.c.factures.find(z => z.id === el.dataset.id);
  const pb = EInvoice.verifier(f);
  if (pb.length) {
    UI.modal({ titre: 'Facture électronique : informations manquantes', body: `<ul class="alerts">${pb.map(p => `<li class="warn">${U.esc(p)}</li>`).join('')}</ul>`, footer: '<a class="btn ghost" href="#/entreprise" data-act="closeModal">Mon entreprise</a><button class="btn" data-act="closeModal">OK</button>' });
    return;
  }
  const xml = EInvoice.cii(f);
  const w = EInvoice.avertissements(f);
  UI.modal({
    titre: `Facture électronique ${f.numero}`, large: true,
    body: `<p>Fichier au format <b>CII — norme EN 16931</b>, accepté par les plateformes agréées de la réforme de la facturation électronique. Déposez-le sur votre plateforme (ou envoyez-le au client qui le demande).</p>
      ${w.length ? `<ul class="alerts">${w.map(p => `<li class="info">${U.esc(p)}</li>`).join('')}</ul>` : ''}
      <pre class="xml-view">${U.esc(xml)}</pre>`,
    footer: `<button class="btn ghost" id="xmlCopy">Copier</button><span class="spacer"></span><button class="btn" id="xmlDl">Télécharger le fichier XML</button>`,
    onOpen: m => {
      m.querySelector('#xmlDl').onclick = () => U.download(`${f.numero}_factur-x.xml`, xml, 'application/xml');
      m.querySelector('#xmlCopy').onclick = () => navigator.clipboard.writeText(xml).then(() => UI.toast('XML copié.'), () => UI.toast('Copie impossible ici.', 'error'));
    },
  });
};
