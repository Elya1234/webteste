/* =====================================================================
   Compta Facile — moteur de calcul.
   Tout est recalculé à partir des opérations, factures et immobilisations :
   rien n'est saisi deux fois.
   ===================================================================== */
'use strict';

const Engine = {

  /* ---------- Montants d'une opération ---------- */
  split(op) {
    const ttc = U.r2(op.ttc);
    const cat = CAT[op.cat] || {};
    const tvaActive = P.hasTva() && ['produit', 'charge', 'immo'].includes(cat.kind);
    let rate = tvaActive ? Number(op.tauxTva ?? cat.tva ?? 0) : 0;
    let tva = U.r2(ttc - ttc / (1 + rate / 100));
    // facture fournisseur à plusieurs taux : montant de TVA exact repris de la facture électronique
    // avoir d'un fournisseur : remboursement d'une dépense, la TVA déductible diminue
    const achat = op.type === 'depense' || (op.avoirFournisseur && ['charge', 'immo'].includes(cat.kind));
    if (tvaActive && achat && op.tvaMontant != null && op.tvaMontant !== '') { tva = Math.min(ttc, U.r2(Math.abs(Number(op.tvaMontant)))); rate = ttc - tva > 0 ? U.r2(tva / (ttc - tva) * 100) : 0; }
    const ht = U.r2(ttc - tva);
    let ded = op.ded != null && op.ded !== '' ? Number(op.ded) : (cat.ded != null ? cat.ded : 1);
    if (!achat) ded = 0;
    const tvaRec = achat ? U.r2(tva * ded) : 0;
    const cout = achat ? U.r2(ttc - tvaRec) : ht; // coût réel pour l'entreprise
    return { ttc, rate, tva, ht, tvaRec, cout };
  },

  /* ---------- Factures : totaux ---------- */
  factureTotaux(f) {
    const parTaux = {};
    let ht = 0;
    (f.lignes || []).forEach(l => {
      const base = U.r2(U.num(l.qte) * U.num(l.pu) * (1 - U.num(l.remise || 0) / 100));
      const t = P.hasTva() ? Number(l.tva || 0) : 0;
      parTaux[t] = parTaux[t] || { base: 0, tva: 0 };
      parTaux[t].base = U.r2(parTaux[t].base + base);
      ht = U.r2(ht + base);
    });
    let tva = 0;
    Object.keys(parTaux).forEach(t => { parTaux[t].tva = U.r2(parTaux[t].base * Number(t) / 100); tva = U.r2(tva + parTaux[t].tva); });
    const sign = f.avoir ? -1 : 1;
    return { ht: ht * sign, tva: tva * sign, ttc: U.r2(ht + tva) * sign, parTaux, sign };
  },
  facturePaye(f) {
    const c = Store.c;
    return U.sum(c.operations.filter(o => o.factureId === f.id), o => o.type === 'recette' ? o.ttc : -o.ttc);
  },
  factureActive: f => f && (f.statut === 'emise' || f.statut === 'payee'),

  /* ---------- Immobilisations (issues des dépenses + saisies à la main) ---------- */
  immobilisations() {
    const c = Store.c; if (!c) return [];
    const fromOps = c.operations.filter(o => o.type === 'depense' && CAT[o.cat] && CAT[o.cat].kind === 'immo').map(o => {
      const cat = CAT[o.cat]; const s = Engine.split(o);
      return { id: 'op-' + o.id, opId: o.id, libelle: o.libelle, date: o.dateService || o.date, base: s.cout, duree: Number(o.duree || cat.duree || 3), compte: cat.compte, amort: cat.amort, cat: o.cat, cede: o.cede };
    });
    const manuels = c.immos.map(i => {
      const cat = CAT[i.cat] || CAT.immo_materiel;
      return { id: i.id, manuel: true, libelle: i.libelle, date: i.date, base: U.r2(i.base), duree: Number(i.duree || cat.duree), compte: cat.compte, amort: cat.amort, cat: i.cat };
    });
    return fromOps.concat(manuels).sort((a, b) => a.date.localeCompare(b.date));
  },
  /* Amortissement linéaire au jour près (prorata temporis) */
  amortCumul(im, date) {
    if (date < im.date) return 0;
    const jours = U.daysBetween(im.date, date) + 1;
    return U.r2(Math.min(im.base, im.base * jours / (im.duree * 365)));
  },
  dotation(im, debut, fin) {
    return U.r2(Engine.amortCumul(im, fin) - Engine.amortCumul(im, U.addDays(debut, -1)));
  },
  planAmort(im) {
    const rows = []; const ex0 = Store.exo(0);
    // exercices à partir de celui contenant la mise en service
    let k = Math.floor(U.daysBetween(ex0.debut, im.date) / 365.25);
    if (Store.exo(k).debut > im.date) k--;
    for (let n = 0; n < im.duree + 2; n++) {
      const ex = Store.exo(k + n);
      const dot = Engine.dotation(im, ex.debut, ex.fin);
      if (dot <= 0 && n > 0) break;
      rows.push({ exo: ex, dotation: dot, cumul: Engine.amortCumul(im, ex.fin), vnc: U.r2(im.base - Engine.amortCumul(im, ex.fin)) });
    }
    return rows;
  },

  /* ---------- Écritures comptables en partie double ---------- */
  _raw(c) {
    const out = [];
    const soc = P.isSociete();
    const push = (e, lines) => lines.filter(l => Math.abs(l[1]) >= 0.005).forEach(([compte, montant, lib2]) => {
      out.push({ journal: e.journal, date: e.date, piece: e.piece || '', lib: (lib2 || e.lib || '').slice(0, 100), compte,
        debit: montant > 0 ? U.r2(montant) : 0, credit: montant < 0 ? U.r2(-montant) : 0, src: e.src, ordre: e.ordre || 0 });
    });
    // Ouverture saisie par l'utilisateur
    const ex0 = Store.exo(0);
    if (c.ouverture && (U.num(c.ouverture.banque) || U.num(c.ouverture.caisse))) {
      const contre = soc ? '110' : '108';
      const b = U.num(c.ouverture.banque), ca = U.num(c.ouverture.caisse);
      push({ journal: 'AN', date: c.ouverture.date || ex0.debut, lib: 'Soldes d\'ouverture', piece: 'OUV', src: 'ouverture' },
        [['512', b], ['530', ca], [contre, -U.r2(b + ca)]]);
    }
    // Opérations bancaires / caisse
    c.operations.forEach(o => {
      if (!o.cat || o.cat === 'a_classer' || !CAT[o.cat]) {
        // non classée : compte d'attente 471 pour garder la trésorerie juste
        const tr = o.paiement === 'especes' ? '530' : '512';
        const m = o.type === 'recette' ? U.r2(o.ttc) : -U.r2(o.ttc);
        push({ journal: tr === '530' ? 'CA' : 'BQ', date: o.date, lib: o.libelle, piece: o.ref, src: o.id }, [[tr, m], ['471', -m]]);
        return;
      }
      const cat = CAT[o.cat]; const s = Engine.split(o);
      const tr = o.paiement === 'especes' ? '530' : '512';
      const e = { journal: tr === '530' ? 'CA' : 'BQ', date: o.date, lib: (o.tiers ? o.tiers + ' - ' : '') + o.libelle, piece: o.ref, src: o.id };
      if (o.type === 'recette') {
        if (cat.kind === 'produit') push(e, [[tr, s.ttc], [cat.compte, -s.ht], ['44571', -s.tva]]);
        else if (o.avoirFournisseur && ['charge', 'immo'].includes(cat.kind)) push(e, [[tr, s.ttc], [cat.compte, -s.cout], [cat.kind === 'immo' ? '44562' : '44566', -s.tvaRec]]);
        else push(e, [[tr, s.ttc], [cat.compte, -s.ttc]]);
      } else {
        if (cat.kind === 'charge') push(e, [[cat.compte, s.cout], ['44566', s.tvaRec], [tr, -s.ttc]]);
        else if (cat.kind === 'immo') push(e, [[cat.compte, s.cout], ['44562', s.tvaRec], [tr, -s.ttc]]);
        else push(e, [[cat.compte, s.ttc], [tr, -s.ttc]]);
      }
    });
    // Factures émises (journal des ventes)
    c.factures.filter(Engine.factureActive).forEach(f => {
      const t = Engine.factureTotaux(f);
      const lines = [['411', t.ttc, `Facture ${f.numero} - ${f.client && f.client.nom || ''}`]];
      const parCompte = {};
      (f.lignes || []).forEach(l => {
        const cat = CAT[l.cat] || CAT.prest_serv;
        const base = U.r2(U.num(l.qte) * U.num(l.pu) * (1 - U.num(l.remise || 0) / 100)) * t.sign;
        parCompte[cat.compte] = U.r2((parCompte[cat.compte] || 0) + base);
      });
      Object.entries(parCompte).forEach(([cpt, m]) => lines.push([cpt, -m]));
      lines.push(['44571', -t.tva]);
      // ajustement d'arrondi éventuel
      const diff = U.r2(lines.reduce((a, l) => a + l[1], 0));
      if (diff) lines[1][1] = U.r2(lines[1][1] - diff);
      push({ journal: 'VE', date: f.date, lib: `Facture ${f.numero} - ${(f.client && f.client.nom) || ''}`, piece: f.numero, src: 'f-' + f.id }, lines);
    });
    // Immobilisations saisies à la main (apport ou acquises hors banque)
    c.immos.forEach(i => {
      const cat = CAT[i.cat] || CAT.immo_materiel;
      push({ journal: 'OD', date: i.date, lib: 'Immobilisation : ' + i.libelle, piece: 'IMMO', src: i.id }, [[cat.compte, U.r2(i.base)], [soc ? '455' : '108', -U.r2(i.base)]]);
    });
    return out;
  },

  /* Dotations aux amortissements + IS estimé, pour un exercice */
  _cloture(c, exo, entriesExo) {
    const out = [];
    let totalDot = 0;
    Engine.immobilisations().forEach(im => {
      const dot = Engine.dotation(im, exo.debut, exo.fin);
      if (dot > 0) {
        totalDot = U.r2(totalDot + dot);
        out.push({ journal: 'OD', date: exo.fin, piece: 'AMORT', lib: 'Dotation amortissement ' + im.libelle, compte: '6811', debit: dot, credit: 0, src: 'amort' });
        out.push({ journal: 'OD', date: exo.fin, piece: 'AMORT', lib: 'Dotation amortissement ' + im.libelle, compte: im.amort, debit: 0, credit: dot, src: 'amort' });
      }
    });
    if (P.isIS()) {
      const all = entriesExo.concat(out);
      const res = U.r2(all.filter(e => /^7/.test(e.compte)).reduce((a, e) => a + e.credit - e.debit, 0) - all.filter(e => /^6/.test(e.compte)).reduce((a, e) => a + e.debit - e.credit, 0));
      const is = Engine.calcIS(res).total;
      if (is > 0) {
        out.push({ journal: 'OD', date: exo.fin, piece: 'IS', lib: 'Impôt sur les sociétés (estimé)', compte: '695', debit: is, credit: 0, src: 'is' });
        out.push({ journal: 'OD', date: exo.fin, piece: 'IS', lib: 'Impôt sur les sociétés (estimé)', compte: '444', debit: 0, credit: is, src: 'is' });
      }
    }
    return out;
  },

  /* Écritures de l'exercice, avec à-nouveaux calculés depuis les exercices précédents */
  entries(exo = Store.exo()) {
    const c = Store.c; if (!c) return [];
    const raw = Engine._raw(c);
    const out = [];
    // à-nouveaux : cumul des exercices antérieurs (classes 1 à 5)
    const ex0 = Store.exo(0);
    const prior = raw.filter(e => e.date < exo.debut);
    if (prior.length) {
      // clôtures (amortissements, IS) des exercices antérieurs
      const earliest = prior.reduce((m, e) => e.date < m ? e.date : m, exo.debut);
      let k = Math.floor(U.daysBetween(ex0.debut, earliest) / 365.25) - 1;
      const priorAll = prior.slice();
      for (; k < exo.offset; k++) {
        const ex = Store.exo(k);
        if (ex.fin < earliest) continue;
        const inEx = raw.filter(e => e.date >= ex.debut && e.date <= ex.fin);
        priorAll.push(...Engine._cloture(c, ex, inEx));
      }
      const sold = {};
      let resultat = 0;
      priorAll.forEach(e => {
        if (/^[67]/.test(e.compte)) resultat += e.credit - e.debit;
        else sold[e.compte] = U.r2((sold[e.compte] || 0) + e.debit - e.credit);
      });
      const cptRes = P.isSociete() ? '110' : '108';
      sold[cptRes] = U.r2((sold[cptRes] || 0) - resultat);
      Object.entries(sold).filter(([, v]) => Math.abs(v) >= 0.005).sort().forEach(([cpt, v]) => {
        out.push({ journal: 'AN', date: exo.debut, piece: 'AN', lib: 'À-nouveaux', compte: cpt, debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0, src: 'an' });
      });
    }
    const inExo = raw.filter(e => e.date >= exo.debut && e.date <= exo.fin);
    out.push(...inExo);
    out.push(...Engine._cloture(c, exo, inExo));
    // numérotation
    const ordreJ = { AN: 0, VE: 1, BQ: 2, CA: 3, OD: 4 };
    out.sort((a, b) => a.date.localeCompare(b.date) || (ordreJ[a.journal] - ordreJ[b.journal]) || String(a.src).localeCompare(String(b.src)));
    let num = 0, last = null;
    out.forEach(e => { const key = e.journal + e.date + e.src + e.piece; if (key !== last) { num++; last = key; } e.num = num; });
    return out;
  },

  compteLib(cpt) {
    if (PCG[cpt]) return PCG[cpt];
    if (cpt === '471') return 'Opérations à classer (attente)';
    const k = Object.keys(PCG).filter(p => cpt.startsWith(p)).sort((a, b) => b.length - a.length)[0];
    return k ? PCG[k] : 'Compte ' + cpt;
  },

  balance(entries) {
    const b = {};
    entries.forEach(e => {
      const x = b[e.compte] = b[e.compte] || { compte: e.compte, lib: Engine.compteLib(e.compte), debit: 0, credit: 0 };
      x.debit = U.r2(x.debit + e.debit); x.credit = U.r2(x.credit + e.credit);
    });
    return Object.values(b).map(x => Object.assign(x, { solde: U.r2(x.debit - x.credit) })).sort((a, b) => a.compte.localeCompare(b.compte));
  },

  /* ---------- Compte de résultat ---------- */
  resultat(exo = Store.exo()) {
    const bal = Engine.balance(Engine.entries(exo));
    const s = pref => U.r2(bal.filter(x => pref.some(p => x.compte.startsWith(p))).reduce((a, x) => a + x.credit - x.debit, 0));
    const ch = pref => -s(pref);
    const L = {
      ventesMarch: s(['707']), prodServices: s(['706']), prodAnnexes: s(['708']), subventions: s(['74']),
      achatsMarch: ch(['607']), achatsMat: ch(['601', '602']),
      chargesExt: ch(['604', '605', '6061', '6062', '6063', '6064', '6068', '61', '62']),
      impots: ch(['63']), salaires: ch(['641', '644']), chargesSoc: ch(['645', '646', '647']),
      dotations: ch(['681']), autresCharges: ch(['65']),
      prodFin: s(['76']), chFin: ch(['66']), prodExc: s(['77']), chExc: ch(['67']), is: ch(['695']),
    };
    L.produitsExpl = U.r2(L.ventesMarch + L.prodServices + L.prodAnnexes + L.subventions);
    L.chargesExpl = U.r2(L.achatsMarch + L.achatsMat + L.chargesExt + L.impots + L.salaires + L.chargesSoc + L.dotations + L.autresCharges);
    L.resExpl = U.r2(L.produitsExpl - L.chargesExpl);
    L.resFin = U.r2(L.prodFin - L.chFin);
    L.resExc = U.r2(L.prodExc - L.chExc);
    L.resAvantIS = U.r2(L.resExpl + L.resFin + L.resExc);
    L.resultat = U.r2(L.resAvantIS - L.is);
    L.ca = U.r2(L.ventesMarch + L.prodServices + L.prodAnnexes);
    L.bal = bal;
    return L;
  },

  /* ---------- Déclaration 2035 (BNC, comptabilité de trésorerie) ----------
     Montants hors TVA (option « comptabilité hors taxes »). Les recettes sont les sommes
     réellement encaissées : on retire les factures pas encore payées en fin d'année et on
     ajoute celles de l'année précédente encaissées cette année. */
  d2035(exo = Store.exo()) {
    const R = Engine.resultat(exo); const bal = R.bal;
    const POSTES = [
      ['achats', 'Achats', ['601', '602', '607', '6068']],
      ['salaires', 'Salaires nets et avantages en nature', ['641', '644']],
      ['chSalaires', 'Charges sociales sur salaires (parts patronale et salariale)', ['645', '647']],
      ['impots', 'Impôts et taxes (CFE, autres impôts)', ['63']],
      ['loyers', 'Loyers et charges locatives', ['6132', '614']],
      ['location', 'Location de matériel et de mobilier', ['6135']],
      ['entretien', 'Entretien et réparations', ['615']],
      ['outillage', 'Petit outillage', ['6063']],
      ['energie', 'Chauffage, eau, gaz, électricité', ['6061']],
      ['honoraires', 'Honoraires ne constituant pas des rétrocessions', ['604', '622']],
      ['assurances', 'Primes d\'assurance', ['616']],
      ['vehicules', 'Frais de véhicules (dont indemnités kilométriques)', ['6062', '62511']],
      ['deplacements', 'Autres frais de déplacement (voyages…)', ['6251']],
      ['chPerso', 'Charges sociales personnelles (cotisations de l\'exploitant)', ['646']],
      ['reception', 'Frais de réception, de représentation et de congrès', ['6257']],
      ['bureau', 'Fournitures de bureau, frais de documentation, de correspondance et de téléphone', ['6064', '618', '626']],
      ['syndicats', 'Cotisations syndicales et professionnelles', ['6281']],
      ['divers', 'Autres frais divers de gestion', ['6']],
      ['financiers', 'Frais financiers', ['66']],
      ['pertes', 'Pertes diverses', ['67']],
    ];
    const prefixes = POSTES.flatMap(([k, , pref]) => pref.map(p => [p, k])).sort((a, b) => b[0].length - a[0].length);
    const D = Object.fromEntries(POSTES.map(([k]) => [k, 0]));
    bal.forEach(x => {
      if (!/^6/.test(x.compte) || /^(681|695|603)/.test(x.compte)) return; // amortissements, IS et stocks : à part
      const m = prefixes.find(([p]) => x.compte.startsWith(p));
      D[m[1]] = U.r2(D[m[1]] + x.debit - x.credit);
    });
    // recettes encaissées = chiffre d'affaires facturé corrigé des factures non payées
    const clientsFin = Engine.bilan(exo).A.clients;
    const clientsDebut = Engine.bilan(Store.exo(exo.offset - 1)).A.clients;
    const facts = Store.c.factures.filter(f => (f.doc || 'facture') === 'facture' && f.date >= U.addMonths(exo.debut, -12) && f.date <= exo.fin);
    const tt = facts.reduce((a, f) => { const t = Engine.factureTotaux(f); return [a[0] + t.ht, a[1] + t.ttc]; }, [0, 0]);
    const ratio = tt[1] > 0 ? tt[0] / tt[1] : 1; // part hors TVA des factures
    const ajust = U.r2((clientsDebut - clientsFin) * ratio);
    const recettes = U.r2(R.ca + ajust);
    const gains = U.r2(R.subventions + R.prodExc);
    const totalRecettes = U.r2(recettes + R.prodFin + gains);
    const totalDepenses = U.r2(POSTES.reduce((a, [k]) => a + D[k], 0));
    const resultat = U.r2(totalRecettes - totalDepenses - R.dotations);
    return { POSTES, D, ca: R.ca, recettes, ajust, prodFin: R.prodFin, gains, totalRecettes, totalDepenses, dotations: R.dotations, resultat };
  },

  /* ---------- Bilan ---------- */
  bilan(exo = Store.exo()) {
    const R = Engine.resultat(exo);
    const bal = R.bal;
    const solde = pref => U.r2(bal.filter(x => pref.some(p => x.compte.startsWith(p))).reduce((a, x) => a + x.solde, 0));
    const immosBrut = solde(['20', '21']);
    const amort = -solde(['28']);
    const tvaNet = solde(['445']);
    const A = {
      immosBrut, amort, immosNet: U.r2(immosBrut - amort),
      clients: Math.max(0, solde(['411'])),
      tvaCreance: tvaNet > 0 ? tvaNet : 0,
      autresCreances: Math.max(0, solde(['444'])) + Math.max(0, solde(['455'])) + Math.max(0, solde(['471'])),
      banque: solde(['512']), caisse: solde(['530']), virements: solde(['580']),
    };
    A.tresorerie = U.r2(A.banque + A.caisse + A.virements);
    A.total = U.r2(A.immosNet + A.clients + A.tvaCreance + A.autresCreances + A.tresorerie);
    const Pa = {
      capital: -solde(['101']), exploitant: -solde(['108']), report: -solde(['110', '12']),
      resultat: R.resultat,
      emprunts: -solde(['164']),
      tvaDette: tvaNet < 0 ? -tvaNet : 0,
      isDette: Math.max(0, -solde(['444'])),
      cca: Math.max(0, -solde(['455'])),
      dividendes: -solde(['457']),
      fournisseurs: -solde(['401']), clientsCrediteurs: Math.max(0, -solde(['411'])), attente: Math.max(0, -solde(['471'])),
    };
    Pa.capitauxPropres = U.r2(Pa.capital + Pa.exploitant + Pa.report + Pa.resultat);
    Pa.dettes = U.r2(Pa.emprunts + Pa.tvaDette + Pa.isDette + Pa.cca + Pa.dividendes + Pa.fournisseurs + Pa.clientsCrediteurs + Pa.attente);
    Pa.total = U.r2(Pa.capitauxPropres + Pa.dettes);
    return { A, P: Pa, R, ecart: U.r2(A.total - Pa.total) };
  },

  /* ---------- TVA ---------- */
  tva(debut, fin, creditAnterieur = 0) {
    const c = Store.c;
    const coll = {}; const addC = (rate, base, tva) => { const k = String(rate); coll[k] = coll[k] || { base: 0, tva: 0 }; coll[k].base = U.r2(coll[k].base + base); coll[k].tva = U.r2(coll[k].tva + tva); };
    let dedBS = 0, dedImmo = 0, horsChamp = 0;
    const detail = [];
    c.operations.filter(o => o.date >= debut && o.date <= fin).forEach(o => {
      const cat = CAT[o.cat]; if (!cat) return;
      const s = Engine.split(o);
      if (o.type === 'recette' && cat.kind === 'produit') {
        if (s.rate > 0) addC(s.rate, s.ht, s.tva); else horsChamp = U.r2(horsChamp + s.ht);
        detail.push({ sens: 'collectée', date: o.date, lib: o.libelle, base: s.ht, tva: s.tva, rate: s.rate });
      }
      if (o.type === 'recette' && o.avoirFournisseur && s.tvaRec > 0) {
        if (cat.kind === 'immo') dedImmo = U.r2(dedImmo - s.tvaRec); else dedBS = U.r2(dedBS - s.tvaRec);
        detail.push({ sens: 'déductible (avoir)', date: o.date, lib: o.libelle, base: -s.ht, tva: -s.tvaRec, rate: s.rate });
      }
      if (o.type === 'depense' && s.tvaRec > 0) {
        if (cat.kind === 'immo') dedImmo = U.r2(dedImmo + s.tvaRec); else dedBS = U.r2(dedBS + s.tvaRec);
        detail.push({ sens: cat.kind === 'immo' ? 'déductible immo' : 'déductible', date: o.date, lib: o.libelle, base: s.ht, tva: s.tvaRec, rate: s.rate });
      }
    });
    // Factures : ventes de biens à la date de facture (débits), services à l'encaissement (sauf option débits)
    c.factures.filter(Engine.factureActive).forEach(f => {
      const t = Engine.factureTotaux(f);
      const paiements = c.operations.filter(o => o.factureId === f.id);
      (f.lignes || []).forEach(l => {
        const cat = CAT[l.cat] || CAT.prest_serv;
        const rate = P.hasTva() ? Number(l.tva || 0) : 0;
        const base = U.r2(U.num(l.qte) * U.num(l.pu) * (1 - U.num(l.remise || 0) / 100)) * t.sign;
        const taxe = U.r2(base * rate / 100);
        const debits = cat.micro === 'vente' || Store.info.tvaSurDebits;
        if (debits) {
          if (f.date >= debut && f.date <= fin) { if (rate > 0) addC(rate, base, taxe); else horsChamp = U.r2(horsChamp + base); }
        } else if (t.ttc) {
          paiements.filter(o => o.date >= debut && o.date <= fin).forEach(o => {
            const ratio = (o.type === 'recette' ? o.ttc : -o.ttc) / t.ttc;
            if (rate > 0) addC(rate, U.r2(base * ratio), U.r2(taxe * ratio)); else horsChamp = U.r2(horsChamp + U.r2(base * ratio));
          });
        }
      });
    });
    const brute = U.r2(Object.values(coll).reduce((a, x) => a + x.tva, 0));
    const base = U.r2(Object.values(coll).reduce((a, x) => a + x.base, 0));
    const totalDed = U.r2(dedBS + dedImmo + U.num(creditAnterieur));
    const net = U.r2(brute - totalDed);
    return {
      debut, fin, coll, base, brute, horsChamp, dedBS, dedImmo, creditAnterieur: U.num(creditAnterieur), totalDed,
      aPayer: net > 0 ? net : 0, credit: net < 0 ? -net : 0, detail,
    };
  },
  periodesTva(exo = Store.exo()) {
    const i = Store.info; const out = [];
    if (i.regimeTva === 'franchise') return out;
    if (i.regimeTva === 'rs') return [{ debut: exo.debut, fin: exo.fin, label: 'Exercice ' + exo.label + ' (CA12 annuelle)' }];
    const step = i.periodiciteTva === 'trimestrielle' ? 3 : 1;
    let d = exo.debut;
    while (d <= exo.fin) {
      const f0 = U.addDays(U.addMonths(d, step), -1);
      const fin = f0 > exo.fin ? exo.fin : f0;
      const m = Number(d.slice(5, 7)) - 1;
      out.push({ debut: d, fin, label: step === 3 ? `${Math.floor(m / 3) + 1}${m < 3 ? 'er' : 'e'} trimestre ${d.slice(0, 4)} (${U.mois(m)} → ${U.mois((m + 2) % 12)})` : `${U.mois(m)} ${d.slice(0, 4)}` });
      d = U.addDays(fin, 1);
    }
    return out;
  },
  creditTvaAnterieur(debut) {
    const decls = (Store.c.declarations || []).filter(d => d.type === 'tva' && d.fin < debut).sort((a, b) => b.fin.localeCompare(a.fin));
    return decls.length ? U.num(decls[0].credit) : 0;
  },

  /* ---------- Micro-entreprise ---------- */
  microCA(debut, fin) {
    const c = Store.c; const ca = { vente: 0, services: 0, bnc: 0 };
    const detail = [];
    const add = (k, m, o) => { ca[k] = U.r2(ca[k] + m); };
    c.operations.filter(o => o.date >= debut && o.date <= fin).forEach(o => {
      const cat = CAT[o.cat]; if (!cat) return;
      const s = Engine.split(o); const sign = o.type === 'recette' ? 1 : -1;
      if (cat.micro && cat.kind === 'produit') { add(cat.micro, sign * s.ht); detail.push(o); }
      if (o.cat === 'encaissement_client' && o.factureId) {
        const f = c.factures.find(x => x.id === o.factureId); if (!f) return;
        const t = Engine.factureTotaux(f); if (!t.ttc) return;
        const ratio = (sign * o.ttc) / t.ttc;
        (f.lignes || []).forEach(l => {
          const k = (CAT[l.cat] || CAT.prest_serv).micro || 'services';
          add(k, U.r2(U.num(l.qte) * U.num(l.pu) * (1 - U.num(l.remise || 0) / 100) * t.sign * ratio));
        });
        detail.push(o);
      }
    });
    ca.total = U.r2(ca.vente + ca.services + ca.bnc);
    ca.detail = detail;
    return ca;
  },
  microCotisations(ca) {
    const R = Store.rates.micro; const i = Store.info;
    const txBnc = i.caisse === 'cipav' ? R.cotis.bnc_cipav : R.cotis.bnc;
    const red = i.acre ? (1 - R.acreReduction / 100) : 1;
    const l = [
      { k: 'vente', lib: 'Ventes de marchandises (BIC)', ca: ca.vente, taux: R.cotis.vente * red },
      { k: 'services', lib: 'Prestations de services (BIC)', ca: ca.services, taux: R.cotis.services * red },
      { k: 'bnc', lib: 'Activité libérale (BNC' + (i.caisse === 'cipav' ? ', CIPAV' : ', SSI') + ')', ca: ca.bnc, taux: txBnc * red },
    ].map(x => Object.assign(x, { montant: U.r2(x.ca * x.taux / 100) }));
    const cfpTaux = R.cfp[(ACTIVITES[i.activite] || {}).cfp || 'commercant'];
    const cfp = U.r2(ca.total * cfpTaux / 100);
    const vl = i.versementLiberatoire ? [
      { lib: 'Versement libératoire - ventes', ca: ca.vente, taux: R.vl.vente },
      { lib: 'Versement libératoire - services BIC', ca: ca.services, taux: R.vl.services },
      { lib: 'Versement libératoire - BNC', ca: ca.bnc, taux: R.vl.bnc },
    ].map(x => Object.assign(x, { montant: U.r2(x.ca * x.taux / 100) })) : [];
    const totalCotis = U.sum(l, x => x.montant);
    const totalVL = U.sum(vl, x => x.montant);
    return { lignes: l, cfp, cfpTaux, vl, totalCotis, totalVL, total: U.r2(totalCotis + cfp + totalVL) };
  },
  periodesMicro(annee) {
    const i = Store.info; const out = [];
    if (i.microPeriodicite === 'mensuelle') {
      for (let m = 0; m < 12; m++) { const fin = U.lastDay(annee, m); out.push({ debut: U.ymd(annee, m, 1), fin, label: `${U.mois(m)} ${annee}`, echeance: U.lastDay(m === 11 ? annee + 1 : annee, (m + 1) % 12) }); }
    } else {
      const ech = [U.ymd(annee, 3, 30), U.ymd(annee, 6, 31), U.ymd(annee, 9, 31), U.ymd(annee + 1, 0, 31)];
      for (let q = 0; q < 4; q++) out.push({ debut: U.ymd(annee, q * 3, 1), fin: U.lastDay(annee, q * 3 + 2), label: `${q + 1}${q ? 'e' : 'er'} trimestre ${annee}`, echeance: ech[q] });
    }
    // pas de déclaration avant la création
    return out.filter(p => !i.dateCreation || p.fin >= i.dateCreation);
  },

  /* ---------- Impôts ---------- */
  calcIS(benefice) {
    const R = Store.rates.is; const b = Math.max(0, benefice);
    const reduit = Store.info.isTauxReduit === false ? 0 : Math.min(b, R.plafondReduit);
    const t1 = U.r2(reduit * R.tauxReduit / 100), t2 = U.r2((b - reduit) * R.tauxNormal / 100);
    return { base: b, tranche1: reduit, impot1: t1, tranche2: U.r2(b - reduit), impot2: t2, total: U.r2(t1 + t2), acomptes: U.r2(t1 + t2) > R.seuilAcomptes };
  },
  calcIR(revenu, parts = 1) {
    const q = Math.max(0, revenu) / (parts || 1);
    let prev = 0, imp = 0; const detail = [];
    for (const t of Store.rates.ir) {
      const haut = t.jusqua == null ? Infinity : t.jusqua;
      if (q > prev) { const part = Math.min(q, haut) - prev; const m = part * t.taux / 100; imp += m; detail.push({ de: prev, a: haut, taux: t.taux, base: U.r2(part * parts), impot: U.r2(m * parts) }); }
      prev = haut;
    }
    const total = U.r2(imp * (parts || 1));
    return { total, detail, tmi: detail.length ? detail[detail.length - 1].taux : 0, tauxMoyen: revenu > 0 ? U.r2(total / revenu * 100) : 0 };
  },

  /* ---------- Trésorerie ---------- */
  soldeTresorerie(date = U.today(), compte = '512') {
    const c = Store.c; if (!c) return 0;
    return U.r2(Engine._raw(c).filter(e => e.compte === compte && e.date <= date).reduce((a, e) => a + e.debit - e.credit, 0));
  },
  mensuel(exo = Store.exo()) {
    const c = Store.c; const out = [];
    let d = exo.debut.slice(0, 7) + '-01';
    for (let n = 0; n < 12; n++) {
      const m = U.addMonths(d, n); const fin = U.addDays(U.addMonths(m, 1), -1);
      const ops = c.operations.filter(o => o.date >= m && o.date <= fin);
      const rec = U.sum(ops.filter(o => o.type === 'recette' && CAT[o.cat] && ['produit', 'tiers'].includes(CAT[o.cat].kind)), o => Engine.split(o).ht);
      const dep = U.sum(ops.filter(o => o.type === 'depense' && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind)), o => Engine.split(o).cout);
      out.push({ mois: m, label: U.mois(Number(m.slice(5, 7)) - 1).slice(0, 4) + '.', recettes: rec, depenses: dep });
    }
    return out;
  },

  /* ---------- Tri automatique ---------- */
  guessCat(libelle, type) {
    const txt = ' ' + U.norm(libelle) + ' ';
    const rules = (Store.c.rules || []).concat(DEFAULT_RULES);
    for (const r of rules) {
      if (r.type && r.type !== type) continue;
      try { if (new RegExp(r.mots, 'i').test(txt)) { if (CAT[r.cat] && (!CAT[r.cat].pour || (CAT[r.cat].pour === 'societe') === P.isSociete())) return r.cat; } } catch (e) { /* règle invalide */ }
    }
    if (type === 'recette') {
      const a = Store.info.activite;
      return a === 'vente' ? 'vente_march' : a === 'bnc' ? 'prest_bnc' : 'prest_serv';
    }
    return 'a_classer';
  },

  /* ---------- FEC (art. A47 A-1 du LPF) ---------- */
  fec(exo = Store.exo()) {
    const libJ = { AN: 'A-nouveaux', VE: 'Ventes', BQ: 'Banque', CA: 'Caisse', OD: 'Operations diverses' };
    const d8 = d => d.replace(/-/g, '');
    const m = n => U.r2(n).toFixed(2).replace('.', ',');
    const cl = s => String(s || '').replace(/[\t\r\n|]/g, ' ');
    const head = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'];
    const rows = Engine.entries(exo).map(e => [e.journal, libJ[e.journal], String(e.num), d8(e.date), e.compte.padEnd(6, '0'), cl(Engine.compteLib(e.compte)), '', '', cl(e.piece || String(e.num)), d8(e.date), cl(e.lib), m(e.debit), m(e.credit), '', '', d8(exo.fin), '', ''].join('\t'));
    const siren = (Store.info.siren || '000000000').replace(/\D/g, '').slice(0, 9).padStart(9, '0');
    return { name: `${siren}FEC${d8(exo.fin)}.txt`, content: [head.join('\t')].concat(rows).join('\r\n') };
  },

  /* ---------- Calendrier fiscal et social ---------- */
  calendrier(annee) {
    const i = Store.info; const ev = [];
    const slug = t => U.norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
    const add = (date, titre, detail, type, lien, cle) => ev.push({ date, titre, detail, type, lien, cle: cle || { type: 'ech-' + slug(titre), debut: date, fin: date } });
    const jourOuvre = (d) => { let x = d; for (;;) { const w = new Date(x + 'T12:00:00').getDay(); if (w !== 0 && w !== 6) return x; x = U.addDays(x, 1); } };
    const existaitAvant = !i.dateCreation || i.dateCreation < U.ymd(annee, 0, 1); // une année précédente à déclarer
    if (P.isMicro()) {
      Engine.periodesMicro(annee).concat(Engine.periodesMicro(annee - 1)).filter(p => p.echeance.startsWith(String(annee))).forEach(p =>
        add(p.echeance, 'Déclaration URSSAF du chiffre d\'affaires', `Période : ${p.label}. Déclarez et payez sur autoentrepreneur.urssaf.fr (même si le CA est nul).`, 'social', '#/urssaf', { type: 'urssaf', debut: p.debut, fin: p.fin }));
      if (existaitAvant) add(U.ymd(annee, 4, 31), 'Déclaration de revenus (2042-C-PRO)', 'Reportez votre chiffre d\'affaires de l\'année précédente dans la déclaration de revenus (case selon activité). Date limite variable selon département (fin mai / début juin).', 'impot', '#/impots');
    } else {
      // Liasse fiscale et IS
      const fin = Store.exo(0).fin; const moisClot = Number(fin.slice(5, 7)) - 1;
      const finPrec = U.ymd(annee - 1, moisClot, Number(fin.slice(8, 10)));
      const dLiasse = U.addDays(jourOuvre(U.addDays(U.ymd(annee, 4, 1), 1)), 15);
      if (!existaitAvant && finPrec < i.dateCreation) { /* premier exercice : pas encore de liasse */ } else if (P.isBNC()) {
        // BNC : exercice = année civile, déclaration 2035 (même date limite que la liasse)
        add(dLiasse, 'Déclaration 2035 (BNC) ' + (annee - 1), 'Déclaration de résultat de votre activité libérale pour ' + (annee - 1) + ' (2035 + 2035-A et B), en ligne (délai supplémentaire de 15 jours inclus). Préparez-la dans « Bilan et résultat ».', 'impot', '#/etats',
          { type: 'ech-' + slug('Liasse fiscale ' + (annee - 1) + ' (2031 + 2033)'), debut: dLiasse, fin: dLiasse });
      } else if (moisClot === 11) {
        add(U.addDays(jourOuvre(U.addDays(U.ymd(annee, 4, 1), 1)), 15), 'Liasse fiscale ' + (annee - 1) + (P.isIS() ? ' (2065 + 2033)' : ' (2031 + 2033)'), 'Déclaration de résultat de l\'exercice clos le 31/12/' + (annee - 1) + ', en ligne (délai supplémentaire de 15 jours inclus). Préparez-la dans « Bilan et liasse ».', 'impot', '#/etats');
      } else {
        add(U.addDays(U.addMonths(finPrec, 3), 15), 'Liasse fiscale (exercice clos le ' + U.dfr(finPrec) + ')', 'Dans les 3 mois suivant la clôture (+15 jours en ligne).', 'impot', '#/etats');
      }
      if (P.isIS()) {
        const base = moisClot === 11 ? annee : annee; // échéances classiques pour clôture au 31/12
        if (existaitAvant) add(U.ymd(base, 4, 15), 'Solde de l\'impôt sur les sociétés (2572)', 'Relevé de solde de l\'IS de l\'exercice précédent.', 'impot', '#/impots');
        if (existaitAvant) [[2, 15], [5, 15], [8, 15], [11, 15]].forEach(([m, d], k) => add(U.ymd(annee, m, d), `Acompte d\'IS n°${k + 1} (2571)`, 'Dû si l\'IS de l\'exercice précédent dépasse 3 000 €. Chaque acompte = 25 % de l\'IS de référence.', 'impot', '#/impots'));
        if (finPrec >= (i.dateCreation || '')) add(U.addMonths(finPrec, 6), 'Approbation des comptes (assemblée générale)', 'Dans les 6 mois suivant la clôture. Puis dépôt au greffe dans le mois (2 mois en ligne).', 'juridique', '#/etats');
      } else {
        if (existaitAvant) add(U.ymd(annee, 4, 31), 'Déclaration de revenus (2042 + 2042-C-PRO)', (P.isBNC() ? 'Reportez le bénéfice de votre 2035 (revenus non commerciaux professionnels) dans la 2042-C-PRO.' : 'Reportez le bénéfice de votre liasse 2031 dans votre déclaration personnelle.'), 'impot', '#/impots');
      }
    }
    // TVA
    if (i.regimeTva === 'rn') {
      if (i.periodiciteTva === 'trimestrielle') [[0, 'T4 ' + (annee - 1)], [3, 'T1'], [6, 'T2'], [9, 'T3']].forEach(([m, l]) => { const d = U.addMonths(U.ymd(annee, m, 1), -3); add(U.ymd(annee, m, 19), 'Déclaration de TVA CA3 - ' + l, 'À déposer et payer en ligne (date exacte entre le 15 et le 24 selon votre entreprise, voir votre espace professionnel).', 'tva', '#/tva?p=' + d, { type: 'tva', debut: d, fin: U.addDays(U.ymd(annee, m, 1), -1) }); });
      else for (let m = 0; m < 12; m++) { const d = U.addMonths(U.ymd(annee, m, 1), -1); add(U.ymd(annee, m, 19), 'Déclaration de TVA CA3 - ' + U.mois((m + 11) % 12) + ' ' + d.slice(0, 4), 'TVA du mois précédent (date exacte entre le 15 et le 24 selon votre entreprise).', 'tva', '#/tva?p=' + d, { type: 'tva', debut: d, fin: U.addDays(U.ymd(annee, m, 1), -1) }); }
    }
    if (i.regimeTva === 'rs') {
      if (existaitAvant) add(jourOuvre(U.addDays(U.ymd(annee, 4, 1), 1)), 'Déclaration annuelle de TVA CA12 (' + (annee - 1) + ')', 'Déclaration et paiement du solde de TVA de l\'année précédente.', 'tva', '#/tva', { type: 'tva', debut: U.ymd(annee - 1, 0, 1), fin: U.ymd(annee - 1, 11, 31) });
      add(U.ymd(annee, 6, 24), 'Acompte de TVA de juillet (55 %)', '55 % de la TVA due l\'année précédente (si elle dépasse 1 000 €).', 'tva', '#/tva');
      add(U.ymd(annee, 11, 24), 'Acompte de TVA de décembre (40 %)', '40 % de la TVA due l\'année précédente.', 'tva', '#/tva');
    }
    if (i.dateCreation) for (let k = ev.length - 1; k >= 0; k--) if (ev[k].cle.type === 'tva' && ev[k].cle.fin < i.dateCreation) ev.splice(k, 1);
    // CFE et autres
    add(U.ymd(annee, 10, 15), 'Avis de CFE disponible', 'Consultez votre avis de cotisation foncière des entreprises dans votre espace professionnel impots.gouv.fr.', 'impot', '#/calendrier');
    if (existaitAvant) add(U.ymd(annee, 11, 15), 'Paiement de la CFE', 'Cotisation foncière des entreprises (exonérée l\'année de création).', 'impot', '#/calendrier');
    if (i.dateCreation && i.dateCreation.startsWith(String(annee))) add(U.ymd(annee, 11, 31), 'Déclaration initiale de CFE (1447-C-SD)', 'À déposer l\'année de création, avant le 31 décembre.', 'impot', '#/calendrier');
    if (!P.isMicro()) add(U.ymd(annee, 11, 31), 'Préparer la clôture', 'Inventaire du stock, factures non payées, justificatifs manquants, rapprochement bancaire.', 'compta', '#/cloture');
    return ev.sort((a, b) => a.date.localeCompare(b.date));
  },

  /* ---------- Alertes et tâches ---------- */
  alertes() {
    const c = Store.c; const i = c.info; const out = []; const exo = Store.exo();
    const ops = c.operations.filter(o => o.date >= exo.debut && o.date <= exo.fin);
    const aClasser = ops.filter(o => !o.cat || o.cat === 'a_classer').length;
    if (aClasser) out.push({ niv: 'warn', txt: `${aClasser} opération(s) à classer`, lien: '#/classer', btn: 'Trier' });
    const sansJustif = ops.filter(o => o.type === 'depense' && !o.justif && !o.pasDeJustif && o.cat !== 'ik' && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind) && U.r2(o.ttc) >= 0).length;
    if (sansJustif) out.push({ niv: 'info', txt: `${sansJustif} dépense(s) sans justificatif (conservez vos factures 10 ans)`, lien: '#/operations?filtre=sans_justif', btn: 'Voir' });
    const retard = c.factures.filter(f => f.statut === 'emise' && f.echeance && f.echeance < U.today());
    if (retard.length) out.push({ niv: 'warn', txt: `${retard.length} facture(s) client en retard de paiement (${U.eur(U.sum(retard, f => Engine.factureTotaux(f).ttc - Engine.facturePaye(f)))})`, lien: '#/factures', btn: 'Relancer' });
    if (P.isMicro()) {
      const y = new Date().getFullYear();
      const ca = Engine.microCA(`${y}-01-01`, `${y}-12-31`);
      const R = Store.rates;
      const caV = ca.vente, caS = U.r2(ca.services + ca.bnc);
      if (caV > R.micro.plafond.vente * 0.8 || caS > R.micro.plafond.services * 0.8) out.push({ niv: 'warn', txt: `Votre chiffre d'affaires approche du plafond de la micro-entreprise (${U.eur(R.micro.plafond.vente, 0)} ventes / ${U.eur(R.micro.plafond.services, 0)} services).`, lien: '#/urssaf', btn: 'Détails' });
      if (i.regimeTva === 'franchise') {
        if (caV > R.franchiseTva.venteMajore || caS > R.franchiseTva.servicesMajore) out.push({ niv: 'danger', txt: 'Seuil majoré de franchise de TVA dépassé : vous devez facturer la TVA dès le 1er jour de dépassement. Passez votre régime TVA à « réel ».', lien: '#/entreprise', btn: 'Changer' });
        else if (caV > R.franchiseTva.vente || caS > R.franchiseTva.services) out.push({ niv: 'warn', txt: 'Seuil de franchise de TVA dépassé : vous devrez facturer la TVA à partir du 1er janvier prochain (ou dès le seuil majoré).', lien: '#/urssaf', btn: 'Détails' });
        else if (caV > R.franchiseTva.vente * 0.8 || caS > R.franchiseTva.services * 0.8) out.push({ niv: 'info', txt: 'Vous approchez du seuil de franchise de TVA.', lien: '#/urssaf', btn: 'Détails' });
      }
    }
    if (!P.isMicro() && Engine.soldeTresorerie() < 0) out.push({ niv: 'danger', txt: 'Le solde bancaire calculé est négatif : vérifiez vos opérations ou le solde d\'ouverture.', lien: '#/operations', btn: 'Vérifier' });
    if (!i.siren) out.push({ niv: 'info', txt: 'Renseignez votre numéro SIREN (obligatoire sur les factures et le FEC).', lien: '#/entreprise', btn: 'Compléter' });
    const prochaines = Engine.calendrier(new Date().getFullYear()).concat(Engine.calendrier(new Date().getFullYear() + 1)).filter(e => e.date >= U.today() && U.daysBetween(U.today(), e.date) <= 21 && !(c.declarations || []).some(d => d.type === e.cle.type && d.debut === e.cle.debut && d.fin === e.cle.fin));
    prochaines.forEach(e => out.push({ niv: U.daysBetween(U.today(), e.date) <= 7 ? 'danger' : 'warn', txt: `Échéance le ${U.dfr(e.date)} : ${e.titre}`, lien: e.lien, btn: 'Préparer' }));
    return out;
  },
};
