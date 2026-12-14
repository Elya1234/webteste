/* =====================================================================
   Compta Facile — trésorerie : l'argent vraiment disponible (après ce
   qu'il faudra payer en TVA, URSSAF, impôt) et la prévision du solde
   sur 90 jours (factures à encaisser, échéances, dépenses régulières).
   ===================================================================== */
'use strict';

const Tresor = {
  JOURS: 90,

  /* Solde de départ : celui de la banque s'il est récent, sinon celui de la comptabilité */
  soldeDepart() {
    const calc = Engine.soldeTresorerie(U.today()) + Engine.soldeTresorerie(U.today(), '530');
    if (typeof Banque !== 'undefined' && Store.data.banque) {
      const s = Banque.comptesEntreprise().map(u => Banque.d.soldes[u]).filter(Boolean);
      if (s.length && s.every(x => U.daysBetween(x.date, U.today()) <= 3)) return { montant: U.r2(U.sum(s, x => x.solde) + Engine.soldeTresorerie(U.today(), '530')), source: 'banque' };
    }
    return { montant: U.r2(calc), source: 'compta' };
  },

  declaree(type, debut, fin) { return (Store.c.declarations || []).some(d => d.type === type && d.debut === debut && d.fin === fin); },

  /* Ce qu'il faudra payer : TVA, cotisations, impôt sur les sociétés */
  provisions() {
    const out = []; const auj = U.today(); const y = Number(auj.slice(0, 4));
    const i = Store.info;
    // TVA (réel normal) : chaque période commencée et pas encore déclarée
    if (i.regimeTva === 'rn') {
      Engine.calendrier(y - 1).concat(Engine.calendrier(y), Engine.calendrier(y + 1))
        .filter(e => e.cle.type === 'tva' && e.cle.debut <= auj && !Tresor.declaree('tva', e.cle.debut, e.cle.fin))
        .forEach(e => {
          const fin = e.cle.fin < auj ? e.cle.fin : auj;
          const t = Engine.tva(e.cle.debut, fin, Engine.creditTvaAnterieur(e.cle.debut));
          if (t.aPayer > 0) out.push({ type: 'tva', lib: `TVA ${U.dfr(e.cle.debut)} → ${U.dfr(e.cle.fin)}${e.cle.fin > auj ? ' (en cours)' : ''}`, montant: U.r2(t.aPayer), date: e.date, lien: e.lien });
        });
    }
    // TVA (réel simplifié) : TVA de l'année moins les acomptes déjà versés
    if (i.regimeTva === 'rs') {
      const deb = U.ymd(y, 0, 1);
      const t = Engine.tva(deb, auj, 0);
      const verse = U.sum(Store.c.operations.filter(o => o.cat === 'paiement_tva' && o.date >= deb && o.date <= auj), o => o.ttc);
      const reste = U.r2(t.aPayer - verse);
      if (reste > 0) out.push({ type: 'tva', lib: `TVA ${y} (régime simplifié)`, montant: reste, date: U.ymd(y + 1, 4, 3), lien: '#/tva' });
    }
    // Micro-entreprise : cotisations sur le chiffre d'affaires encaissé
    if (P.isMicro()) {
      Engine.periodesMicro(y - 1).concat(Engine.periodesMicro(y))
        .filter(p => p.debut <= auj && !Tresor.declaree('urssaf', p.debut, p.fin))
        .forEach(p => {
          const ca = Engine.microCA(p.debut, p.fin < auj ? p.fin : auj);
          const m = Engine.microCotisations(ca).total;
          if (m > 0) out.push({ type: 'urssaf', lib: `URSSAF ${p.label}${p.fin > auj ? ' (en cours)' : ''}`, montant: U.r2(m), date: p.echeance, lien: '#/urssaf' });
        });
    }
    // Impôt sur les sociétés de l'exercice, moins les acomptes déjà payés
    if (P.isIS()) {
      const exo = Store.exo();
      const R = Engine.resultat(exo);
      const is = Engine.calcIS(R.resAvantIS).total;
      const verse = U.sum(Store.c.operations.filter(o => o.cat === 'paiement_is' && o.date >= exo.debut && o.date <= exo.fin), o => o.ttc);
      const reste = U.r2(is - verse);
      if (reste > 0) out.push({ type: 'is', lib: `Impôt sur les sociétés ${exo.label} (estimé, acomptes déduits)`, montant: reste, date: U.addDays(U.addMonths(exo.fin, 4), 15), lien: '#/impots' });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  },

  /* Dépenses et recettes qui reviennent chaque mois (loyer, abonnements, prélèvements…) */
  recurrentes() {
    const auj = U.today(); const debut = U.addMonths(auj.slice(0, 7) + '-01', -4);
    const exclus = new Set(['paiement_tva', 'paiement_is', 'encaissement_client', 'virement_in', 'virement_out', 'apport_exploitant', 'apport_capital', 'remb_tva']);
    if (P.isMicro()) exclus.add('cotis_exploitant'); // déjà comptées dans « à mettre de côté »
    const groupes = {};
    Store.c.operations.filter(o => o.date >= debut && o.date <= auj && !exclus.has(o.cat)).forEach(o => {
      const k = o.type + '|' + (typeof Assistant !== 'undefined' ? Assistant.motCle(o) : U.norm(o.tiers || o.libelle).split(' ')[0]);
      if (k.endsWith('|')) return;
      (groupes[k] = groupes[k] || []).push(o);
    });
    const out = [];
    Object.values(groupes).forEach(l => {
      const mois = new Set(l.map(o => o.date.slice(0, 7)));
      if (mois.size < 3 || l.length > mois.size + 1) return; // au moins 3 mois, une fois par mois
      const m = l.map(o => U.num(o.ttc)).sort((a, b) => a - b);
      if (m[m.length - 1] > m[0] * 1.3) return; // montants trop différents : pas un abonnement
      const med = m[Math.floor(m.length / 2)];
      const jours = l.map(o => Number(o.date.slice(8, 10))).sort((a, b) => a - b);
      const dernier = l.map(o => o.date).sort().pop();
      out.push({ type: l[0].type, lib: l[0].tiers || l[0].libelle, cat: l[0].cat, montant: U.r2(med), jour: Math.min(28, jours[Math.floor(jours.length / 2)]), dernier });
    });
    return out.sort((a, b) => b.montant - a.montant);
  },

  /* Toutes les entrées et sorties prévues sur 90 jours */
  prevision() {
    const auj = U.today(); const fin = U.addDays(auj, Tresor.JOURS);
    const ev = [];
    Store.c.factures.filter(f => (f.doc || 'facture') === 'facture' && f.statut === 'emise').forEach(f => {
      const reste = U.r2(Engine.factureTotaux(f).ttc - Engine.facturePaye(f));
      if (Math.abs(reste) < 0.01) return;
      const retard = f.echeance && f.echeance < auj;
      const d = retard ? U.addDays(auj, 14) : (f.echeance || U.addDays(f.date, 30));
      if (d <= fin) ev.push({ date: d, lib: `Facture ${f.numero} · ${(f.client && f.client.nom) || 'client'}${retard ? ' (en retard : prévue sous 15 jours)' : ''}`, montant: f.avoir ? -Math.abs(reste) : reste, sorte: 'facture', lien: '#/factures' });
    });
    const depart0 = Tresor.soldeDepart();
    if (depart0.source === 'banque') Store.c.operations.filter(o => o.aPayer && !o.bankId).forEach(o => {
      const d = typeof o.aPayer === 'string' && o.aPayer > auj ? o.aPayer : auj;
      if (d <= fin) ev.push({ date: d, lib: `${o.libelle} (à payer)`, montant: o.type === 'depense' ? -U.num(o.ttc) : U.num(o.ttc), sorte: 'fournisseur', lien: '#/operations' });
    });
    Tresor.provisions().forEach(p => { if (p.date <= fin) ev.push({ date: p.date < auj ? auj : p.date, lib: p.lib, montant: -p.montant, sorte: p.type, lien: p.lien }); });
    Tresor.recurrentes().forEach(r => {
      for (let k = 0; k <= 3; k++) {
        const m = U.addMonths(auj.slice(0, 7) + '-01', k);
        const d = m.slice(0, 8) + String(r.jour).padStart(2, '0');
        if (d <= auj || d > fin || d.slice(0, 7) === r.dernier.slice(0, 7)) continue;
        ev.push({ date: d, lib: r.lib + ' (chaque mois)', montant: r.type === 'recette' ? r.montant : -r.montant, sorte: 'regulier', lien: '#/operations' });
      }
    });
    ev.sort((a, b) => a.date.localeCompare(b.date));
    const depart = Tresor.soldeDepart();
    let s = depart.montant; const points = [{ date: auj, solde: s }];
    ev.forEach(e => { s = U.r2(s + e.montant); e.solde = s; points.push({ date: e.date, solde: s }); });
    points.push({ date: fin, solde: s });
    const min = points.reduce((a, p) => p.solde < a.solde ? p : a, points[0]);
    return { depart, ev, points, min, fin: s };
  },

  disponible() {
    const d = Tresor.soldeDepart(); const p = Tresor.provisions();
    const aCote = U.r2(U.sum(p, x => x.montant));
    return { solde: d.montant, source: d.source, aCote, dispo: U.r2(d.montant - aCote), provisions: p };
  },

  /* Courbe du solde prévu (SVG, sans bibliothèque) */
  courbe(prev) {
    const W = 760, H = 220, pad = { g: 64, d: 14, h: 14, b: 28 };
    const t0 = new Date(prev.points[0].date).getTime(), t1 = new Date(prev.points[prev.points.length - 1].date).getTime();
    const vals = prev.points.map(p => p.solde).concat([0]);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1) { hi += 1; lo -= 1; }
    const m = (hi - lo) * 0.08; lo -= m; hi += m;
    const x = d => pad.g + (new Date(d).getTime() - t0) / Math.max(1, t1 - t0) * (W - pad.g - pad.d);
    const yv = v => pad.h + (hi - v) / (hi - lo) * (H - pad.h - pad.b);
    let path = ''; let prevY = null;
    prev.points.forEach((p, k) => { const X = x(p.date).toFixed(1), Y = yv(p.solde).toFixed(1); path += k ? ` H${X} V${Y}` : `M${X} ${Y}`; prevY = Y; });
    const aire = path + ` V${yv(lo).toFixed(1)} H${pad.g} Z`;
    const ticks = []; for (let k = 0; k <= 3; k++) { const d = U.addDays(prev.points[0].date, k * 30); ticks.push(`<text x="${x(d).toFixed(1)}" y="${H - 8}" text-anchor="middle">${U.dfr(d).slice(0, 5)}</text><line x1="${x(d).toFixed(1)}" x2="${x(d).toFixed(1)}" y1="${pad.h}" y2="${H - pad.b}" class="grid"/>`); }
    const gy = [hi - m, (hi + lo) / 2, lo + m].map(v => `<text x="${pad.g - 8}" y="${(yv(v) + 4).toFixed(1)}" text-anchor="end">${U.eur(v, 0)}</text>`).join('');
    const zero = lo < 0 && hi > 0 ? `<line x1="${pad.g}" x2="${W - pad.d}" y1="${yv(0).toFixed(1)}" y2="${yv(0).toFixed(1)}" class="zero"/>` : '';
    const mn = prev.min;
    return `<svg class="tr-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Solde prévu sur 90 jours : de ${U.eur(prev.points[0].solde, 0)} à ${U.eur(prev.fin, 0)}, au plus bas ${U.eur(mn.solde, 0)} le ${U.dfr(mn.date)}">
      ${ticks.join('')}${gy}${zero}<path d="${aire}" class="area ${mn.solde < 0 ? 'neg' : ''}"/><path d="${path}" class="line ${mn.solde < 0 ? 'neg' : ''}"/>
      <circle cx="${x(mn.date).toFixed(1)}" cy="${yv(mn.solde).toFixed(1)}" r="5" class="min ${mn.solde < 0 ? 'neg' : ''}"><title>Au plus bas : ${U.eur(mn.solde, 0)} le ${U.dfr(mn.date)}</title></circle></svg>`;
  },

  tache() {
    if (!Store.c) return null;
    try {
      const p = Tresor.prevision();
      if (p.min.solde < 0) return { niv: 'danger', ico: '📉', titre: `Risque de découvert le ${U.dfr(p.min.date)}`, texte: `D'après vos factures, vos échéances et vos dépenses régulières, le compte descendrait à ${U.eur(p.min.solde, 0)}. Relancez les clients, décalez une dépense ou prévoyez un apport.`, bouton: 'Voir la trésorerie', lien: '#/tresorerie' };
    } catch (e) { /* données incomplètes */ }
    return null;
  },
};

Pages.tresorerie = {
  titre: 'Trésorerie', menu: 'Trésorerie',
  aide: `<p>Cette page répond à deux questions : <b>combien d'argent est vraiment à moi</b>, et <b>combien il y aura sur le compte dans 3 mois</b>.</p>
    <ul><li><b>À mettre de côté</b> : la TVA encaissée pour l'État, les cotisations URSSAF (micro-entreprise) et l'impôt sur les sociétés estimé, pas encore payés.</li>
    <li><b>Prévision</b> : les factures clients à encaisser (à leur échéance ; 15 jours plus tard si elles sont déjà en retard), les déclarations à payer et les dépenses qui reviennent chaque mois (loyer, abonnements…), repérées automatiquement.</li>
    <li>C'est une <b>estimation</b> : elle devient plus juste à mesure que vos opérations et factures sont à jour (banque reliée = idéal).</li>
    <li>Non compté : votre impôt sur le revenu personnel et les dépenses exceptionnelles.</li></ul>`,
  render() {
    const d = Tresor.disponible();
    const prev = Tresor.prevision();
    const reg = Tresor.recurrentes();
    return `<div class="kpis">${UI.kpi('Sur le compte', U.eur(d.solde, 0), d.source === 'banque' ? 'solde lu à la banque' : 'solde de la comptabilité')}
        ${UI.kpi('À mettre de côté', U.eur(d.aCote, 0), d.provisions.length ? d.provisions.length + ' paiement(s) à venir' : 'rien à prévoir')}
        ${UI.kpi('Vraiment disponible', U.eur(d.dispo, 0), 'ce que vous pouvez dépenser', d.dispo < 0 ? 'neg' : 'accent')}
        ${UI.kpi('Dans 90 jours', U.eur(prev.fin, 0), 'au plus bas ' + U.eur(prev.min.solde, 0) + ' le ' + U.dfr(prev.min.date), prev.min.solde < 0 ? 'neg' : '')}</div>
      ${prev.min.solde < 0 ? `<div class="card warn-card"><b>⚠️ Risque de découvert le ${U.dfr(prev.min.date)}</b> (${U.eur(prev.min.solde, 0)}). Pistes : relancer les clients en retard, décaler une dépense, négocier un délai ou prévoir un apport.</div>` : ''}
      <div class="card"><h3>Solde prévu sur 90 jours</h3>${Tresor.courbe(prev)}</div>
      <div class="grid2">
        <div class="card"><h3>À mettre de côté</h3>${d.provisions.length ? `<table class="tbl"><tbody>${d.provisions.map(p => `<tr><td><a href="${p.lien}">${U.esc(p.lib)}</a><br><small class="muted">à payer vers le ${U.dfr(p.date)}</small></td><td class="num"><b>${U.eur(p.montant)}</b></td></tr>`).join('')}<tr class="total"><td>Total</td><td class="num">${U.eur(d.aCote)}</td></tr></tbody></table>` : '<p class="ok-msg">✓ Rien à mettre de côté pour l\'instant.</p>'}
          <p class="hint">Astuce : virez ce montant sur un compte d'épargne à part. Le jour de la déclaration, l'argent est prêt.</p></div>
        <div class="card"><h3>Dépenses et recettes régulières</h3>${reg.length ? `<table class="tbl"><tbody>${reg.slice(0, 12).map(r => `<tr><td>${U.esc(r.lib)}<br><small class="muted">vers le ${r.jour} de chaque mois</small></td><td class="num ${r.type === 'recette' ? 'pos' : ''}">${r.type === 'recette' ? '+' : '−'}${U.eur(r.montant)}</td></tr>`).join('')}</tbody></table><p class="hint">Repérées automatiquement : même libellé, chaque mois, montant proche.</p>` : '<p class="muted">Pas encore assez d\'historique (il faut 3 mois d\'opérations).</p>'}</div>
      </div>
      <div class="card flush"><h3 class="pad">Entrées et sorties prévues</h3>${prev.ev.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Quoi</th><th class="num">Montant</th><th class="num">Solde prévu</th></tr></thead><tbody>
        ${prev.ev.map(e => `<tr><td class="nowrap">${U.dfr(e.date)}</td><td><a href="${e.lien}">${U.esc(e.lib)}</a></td><td class="num ${e.montant >= 0 ? 'pos' : 'neg'}">${e.montant >= 0 ? '+' : ''}${U.eur(e.montant)}</td><td class="num ${e.solde < 0 ? 'neg' : ''}">${U.eur(e.solde)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="pad muted">Aucune entrée ni sortie prévue.</p>'}</div>`;
  },
};
