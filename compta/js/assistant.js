/* =====================================================================
   Compta Facile — assistant : « ma prochaine action » et tri rapide
   des opérations (une à la fois, en un clic).
   ===================================================================== */
'use strict';

const Assistant = {
  /* Mot-clé d'une opération (pour créer une règle de classement automatique) */
  motCle(op) {
    return U.norm(op.tiers || op.libelle).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
      .filter(w => w.length > 2 && !/^\d+$/.test(w) && !/^(carte|cb|prlv|prelevement|vir|virement|sepa|paiement|achat|facture|du|des|les|une|pour|avec|chez)$/.test(w))[0] || '';
  },
  aClasser: () => Store.c.operations.filter(o => !CAT[o.cat]),
  sansJustif() {
    const exo = Store.exo();
    return Store.c.operations.filter(o => o.type === 'depense' && !o.justif && !o.pasDeJustif && o.cat !== 'ik' && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind) && o.date >= exo.debut && o.date <= exo.fin);
  },

  /* Toutes les tâches, de la plus urgente à la moins urgente */
  taches() {
    const t = [];
    const y = new Date().getFullYear();
    const ech = typeof Echeances !== 'undefined' ? Echeances.liste(y - 1).concat(Echeances.liste(y)) : [];
    ech.filter(e => e.etat === 'retard').sort((a, b) => a.date.localeCompare(b.date)).forEach(e =>
      t.push({ niv: 'danger', ico: '⏰', titre: `Déclarer : ${e.titre}`, texte: `En retard depuis le ${U.dfr(e.date)}. Le site a préparé les montants : il ne reste qu'à les recopier sur le site officiel, puis cliquer « C'est fait ».`, bouton: 'Préparer la déclaration', lien: e.lien || '#/declarations' }));
    if (typeof Banque !== 'undefined') Banque.taches().forEach(x => t.push(x));
    const tr = typeof Tresor !== 'undefined' && Tresor.tache(); if (tr) t.push(tr);
    const fp = Store.c.operations.filter(o => o.aPayer && typeof o.aPayer === 'string' && o.aPayer <= U.addDays(U.today(), 5));
    if (fp.length) t.push({ niv: fp.some(o => o.aPayer < U.today()) ? 'warn' : 'info', ico: '🧾', titre: `Payer ${fp.length} facture${fp.length > 1 ? 's' : ''} fournisseur`, texte: `${U.eur(U.sum(fp, o => o.ttc))} à régler${fp.length === 1 ? ' à ' + U.esc(fp[0].tiers || '') + ' avant le ' + U.dfr(fp[0].aPayer) : ''}. Le paiement sera reconnu tout seul quand il passera à la banque.`, bouton: 'Voir les factures à payer', lien: '#/operations?q=' + encodeURIComponent('Facture') });
    const ac = Assistant.aClasser().length;
    if (ac) t.push({ niv: 'warn', ico: '🗂️', titre: `Trier ${ac} opération${ac > 1 ? 's' : ''}`, texte: 'Une à la fois, un clic par opération. Le site retient vos choix pour classer tout seul les suivantes.', bouton: 'Commencer le tri', lien: '#/classer' });
    ech.filter(e => e.etat === 'bientot' && e.jours <= 10).sort((a, b) => a.date.localeCompare(b.date)).forEach(e =>
      t.push({ niv: 'warn', ico: '📅', titre: `Bientôt : ${e.titre}`, texte: `À faire avant le ${U.dfr(e.date)} (dans ${e.jours} jour${e.jours > 1 ? 's' : ''}). Les montants sont prêts.`, bouton: 'Préparer', lien: e.lien || '#/declarations' }));
    const retard = Store.c.factures.filter(f => (f.doc || 'facture') === 'facture' && f.statut === 'emise' && f.echeance && f.echeance < U.today() && Engine.factureTotaux(f).ttc - Engine.facturePaye(f) > 0.01);
    if (retard.length) t.push({ niv: 'warn', ico: '💶', titre: `${retard.length} client${retard.length > 1 ? 's' : ''} en retard de paiement`, texte: `${U.eur(U.sum(retard, f => Engine.factureTotaux(f).ttc - Engine.facturePaye(f)))} à encaisser. Le message de relance est déjà rédigé.`, bouton: 'Relancer', lien: '#/factures' });
    const sj = Assistant.sansJustif().length;
    if (sj) t.push({ niv: 'info', ico: '📎', titre: `Joindre ${sj} justificatif${sj > 1 ? 's' : ''}`, texte: 'Une photo du ticket ou la facture PDF, dépense par dépense. Indispensable en cas de contrôle.', bouton: 'Ajouter les justificatifs', lien: '#/classer?mode=justif' });
    const bq = typeof Banque !== 'undefined' && Banque.tacheConnexion(); if (bq) t.push(bq);
    if (typeof Sync !== 'undefined' && !Sync.user) t.push({ niv: 'info', ico: '☁️', titre: 'Mettre vos données à l\'abri', texte: 'Créez votre compte gratuit : tout est enregistré dans la base de données en ligne, avec l\'historique.', bouton: 'Créer mon compte', lien: '#/compte?mode=signup' });
    return t;
  },

  /* Carte du tableau de bord */
  carte() {
    const t = Assistant.taches();
    if (!t.length) return `<div class="next-action ok"><div class="na-ico">✅</div><div class="na-txt"><small>Ma prochaine action</small><b>Tout est à jour</b><p>Rien d'urgent. Pensez simplement à saisir vos nouvelles recettes et dépenses.</p></div>
      <div class="na-btn"><button class="btn big" data-act="newOp" data-type="depense">+ Saisir une dépense</button></div></div>`;
    const a = t[0];
    return `<div class="next-action ${a.niv}"><div class="na-ico">${a.ico}</div><div class="na-txt"><small>Ma prochaine action</small><b>${U.esc(a.titre)}</b><p>${a.texte}</p>
      ${t.length > 1 ? `<details><summary>Ensuite : ${t.length - 1} autre${t.length > 2 ? 's' : ''} chose${t.length > 2 ? 's' : ''} à faire</summary><ul>${t.slice(1).map(x => `<li><a href="${x.lien}">${x.ico} ${U.esc(x.titre)}</a></li>`).join('')}</ul></details>` : ''}</div>
      <div class="na-btn"><a class="btn big" href="${a.lien}">${U.esc(a.bouton)} →</a></div></div>`;
  },

  /* Catégories proposées pour une opération : devinée, puis les plus utilisées */
  propositions(op) {
    const out = [];
    const g = Engine.guessCat((op.libelle || '') + ' ' + (op.tiers || ''), op.type);
    if (CAT[g]) out.push(g);
    const freq = {};
    Store.c.operations.forEach(o => { if (o.type === op.type && CAT[o.cat] && CAT[o.cat].kind !== 'tiers') freq[o.cat] = (freq[o.cat] || 0) + 1; });
    Object.entries(freq).sort((a, b) => b[1] - a[1]).forEach(([c]) => out.push(c));
    const defaut = op.type === 'recette' ? [Fact.defaultCat(), 'produits_annexes', 'apport_exploitant', 'apport_capital', 'subvention', 'remb_tva', 'virement_in']
      : ['fournitures', 'logiciels', 'telecom', 'repas', 'deplacements', 'carburant', 'banque', 'achat_march', 'loyer', 'prelevement'];
    defaut.forEach(c => out.push(c));
    const ok = new Set(P.catsFor(op.type).map(c => c.id));
    return [...new Set(out)].filter(c => ok.has(c)).slice(0, 6);
  },
};

/* =================== TRI RAPIDE =================== */
Pages.classer = {
  titre: 'Trier mes opérations', menu: 'Trier vite',
  visible: () => !!Store.c && (Assistant.aClasser().length > 0 || UI.route.page === 'classer'),
  badge: () => { const n = Store.c ? Assistant.aClasser().length : 0; return n ? `<em class="badge">${n}</em>` : ''; },
  aide: `<p>Le moyen le plus rapide de mettre votre comptabilité à jour : les opérations arrivent <b>une par une</b>.</p>
    <ul><li>Cliquez sur la bonne catégorie (ou tapez son numéro <b>1</b> à <b>6</b> au clavier).</li>
    <li>Laissez cochée la case « Classer pareil… » : le site crée une règle et classera tout seul les opérations semblables, maintenant et lors des prochains imports.</li>
    <li>Pour une dépense, joignez la photo du ticket au passage (sur téléphone, l'appareil photo s'ouvre directement).</li>
    <li>Pas sûr ? « Plus tard » la met de côté.</li></ul>`,
  passees: new Set(),
  file(mode) {
    const l = mode === 'justif' ? Assistant.sansJustif() : Assistant.aClasser();
    return l.filter(o => !Pages.classer.passees.has(mode + o.id)).sort((a, b) => b.date.localeCompare(a.date));
  },
  render(params) {
    const mode = params.mode === 'justif' ? 'justif' : 'cat';
    const total = (mode === 'justif' ? Assistant.sansJustif() : Assistant.aClasser()).length;
    const file = Pages.classer.file(mode);
    const onglets = `<div class="seg links">${[['cat', `Catégories (${Assistant.aClasser().length})`], ['justif', `Justificatifs (${Assistant.sansJustif().length})`]].map(([k, v]) => `<a href="#/classer${k === 'justif' ? '?mode=justif' : ''}" class="${mode === k ? 'on' : ''}">${v}</a>`).join('')}</div>`;
    if (!file.length) {
      const reste = total - file.length;
      return `<div class="tri-wrap">${onglets}<div class="card tri-fini"><div class="tri-ok">🎉</div><h3>${mode === 'justif' ? 'Tous les justificatifs sont là' : 'Tout est trié'}</h3>
        <p class="muted">${reste ? `${reste} opération(s) mises de côté pour plus tard. <a href="#" data-act="triReprendre" data-mode="${mode}">Les reprendre</a>` : 'Votre comptabilité est à jour sur ce point.'}</p>
        <div class="actions center"><a class="btn" href="#/accueil">Retour au tableau de bord</a>${mode === 'cat' && Assistant.sansJustif().length ? '<a class="btn ghost" href="#/classer?mode=justif">Joindre les justificatifs</a>' : ''}</div></div></div>`;
    }
    const op = file[0];
    const fait = total - file.length;
    const pct = total ? Math.round((total - file.length) / total * 100) : 0;
    const mot = Assistant.motCle(op);
    const semblables = mot ? Store.c.operations.filter(o => o.id !== op.id && !CAT[o.cat] && o.type === op.type && U.norm(o.libelle + ' ' + (o.tiers || '')).includes(mot)).length : 0;
    const montant = `<div class="tri-mt ${op.type}">${op.type === 'recette' ? '+' : '−'}${U.eur(op.ttc)}</div>`;
    const tete = `<div class="tri-prog"><div><b>${file.length}</b> restante${file.length > 1 ? 's' : ''}${fait ? ` · ${fait} faite${fait > 1 ? 's' : ''}` : ''}</div><div class="bar"><i style="width:${pct}%"></i></div></div>
      <div class="tri-op"><div><small>${U.dfr(op.date)} · ${op.type === 'recette' ? 'Argent reçu' : 'Argent payé'}${op.paiement && MODES_PAIEMENT[op.paiement] ? ' · ' + U.esc(MODES_PAIEMENT[op.paiement]) : ''}</small>
        <h3>${U.esc(op.libelle || '(sans libellé)')}</h3>${op.tiers ? `<p class="muted">${U.esc(op.tiers)}</p>` : ''}</div>${montant}</div>`;
    const justifBloc = op.type === 'depense' ? `<label class="tri-justif ${op.justif ? 'ok' : ''}"><input type="file" id="triFile" accept="image/*,application/pdf" hidden>
        <span>${op.justif ? `📎 ${U.esc(op.justif.name)} — <u>remplacer</u>` : '📷 Joindre le justificatif <small>(photo du ticket ou PDF)</small>'}</span></label>` : '';
    if (mode === 'justif') {
      return `<div class="tri-wrap">${onglets}<div class="card tri">${tete}<p class="muted">Catégorie : <b>${U.esc(CAT[op.cat].label)}</b></p>${justifBloc}
        <div class="tri-bas"><button class="btn ghost" data-act="triPasser" data-id="${op.id}" data-mode="justif">Plus tard</button><button class="btn ghost" data-act="triSansJustif" data-id="${op.id}" title="Ex. frais bancaires : le relevé suffit">Pas de justificatif</button></div></div></div>`;
    }
    const props = Assistant.propositions(op);
    return `<div class="tri-wrap">${onglets}<div class="card tri">${tete}
      <p class="tri-q">C'est quoi, cette ${op.type === 'recette' ? 'rentrée d\'argent' : 'dépense'} ?</p>
      <div class="tri-cats">${props.map((c, k) => `<button class="tri-cat${k === 0 ? ' best' : ''}" data-act="triCat" data-id="${op.id}" data-cat="${c}"><kbd>${k + 1}</kbd><span>${U.esc(CAT[c].label)}</span>${k === 0 ? '<em>suggéré</em>' : ''}</button>`).join('')}</div>
      <div class="tri-autre"><select id="triAutre" aria-label="Autre catégorie">${UI.catOptions(op.type, null, { aClasser: false }).replace(/^/, '<option value="">Autre catégorie…</option>')}</select></div>
      ${mot ? `<label class="tri-regle"><input type="checkbox" id="triRegle" checked><span>Classer pareil tout ce qui contient « <b>${U.esc(mot)}</b> », maintenant et à l'avenir${semblables ? ` — <b>${semblables}</b> autre${semblables > 1 ? 's' : ''} opération${semblables > 1 ? 's' : ''} d'un coup` : ''}</span></label>` : ''}
      ${justifBloc}
      <div class="tri-bas"><button class="btn ghost" data-act="triPasser" data-id="${op.id}" data-mode="cat">Plus tard</button><button class="btn ghost" data-act="editOp" data-id="${op.id}">Modifier l'opération</button></div></div></div>`;
  },
  after(params) {
    const sel = document.getElementById('triAutre');
    if (sel) sel.addEventListener('change', () => { if (sel.value) Actions.triCat({ dataset: { id: document.querySelector('[data-act=triCat]').dataset.id, cat: sel.value } }); });
    const f = document.getElementById('triFile');
    if (f) f.addEventListener('change', async () => {
      const file = f.files[0]; if (!file) return;
      const id = (document.querySelector('[data-act=triPasser]') || {}).dataset.id;
      const op = Store.c.operations.find(o => o.id === id); if (!op) return;
      try {
        op.justif = await Ops.lireJustif(file); Store.save();
        UI.toast('Justificatif ajouté.');
        if (params.mode === 'justif') UI.refresh(); else { const l = f.closest('.tri-justif'); l.classList.add('ok'); l.querySelector('span').innerHTML = `📎 ${U.esc(op.justif.name)} — <u>remplacer</u>`; }
      } catch (e) { UI.toast(e.message || 'Fichier illisible.', 'error', 6000); }
    });
  },
};

Actions.triCat = el => {
  const op = Store.c.operations.find(o => o.id === el.dataset.id); const cat = el.dataset.cat;
  if (!op || !CAT[cat]) return;
  op.cat = cat; op.tauxTva = CAT[cat].tva;
  let n = 0;
  const regle = document.getElementById('triRegle'); const mot = Assistant.motCle(op);
  if (regle && regle.checked && mot) {
    Store.c.rules = (Store.c.rules || []).filter(r => !(r.mots === mot && r.type === op.type));
    Store.c.rules.unshift({ mots: mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), type: op.type, cat });
    Store.c.operations.forEach(o => { if (o !== op && !CAT[o.cat] && o.type === op.type && U.norm(o.libelle + ' ' + (o.tiers || '')).includes(mot)) { o.cat = cat; o.tauxTva = CAT[cat].tva; n++; } });
  }
  Store.save();
  UI.toast(`✓ ${CAT[cat].label}${n ? ` — et ${n} opération${n > 1 ? 's' : ''} semblable${n > 1 ? 's' : ''} classée${n > 1 ? 's' : ''} aussi` : ''}.`, 'ok', 2500);
  UI.refresh();
};
Actions.triPasser = el => { Pages.classer.passees.add(el.dataset.mode + el.dataset.id); UI.refresh(); };
Actions.triReprendre = el => { [...Pages.classer.passees].filter(k => k.startsWith(el.dataset.mode)).forEach(k => Pages.classer.passees.delete(k)); UI.refresh(); };
Actions.triSansJustif = el => {
  const op = Store.c.operations.find(o => o.id === el.dataset.id); if (!op) return;
  op.pasDeJustif = true; // le relevé bancaire suffit (frais bancaires, prélèvements…)
  Store.save(); UI.toast('Noté : pas de justificatif pour cette dépense.', 'ok', 2000); UI.refresh();
};

/* Raccourcis clavier du tri : 1 à 6 = catégorie, P = plus tard */
document.addEventListener('keydown', e => {
  if (UI.route.page !== 'classer' || document.querySelector('.modal-back, .modal') || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || '') || e.ctrlKey || e.metaKey || e.altKey) return;
  const b = document.querySelectorAll('[data-act=triCat]');
  if (/^[1-6]$/.test(e.key) && b[Number(e.key) - 1]) { e.preventDefault(); b[Number(e.key) - 1].click(); }
  else if (e.key.toLowerCase() === 'p') { const p = document.querySelector('[data-act=triPasser]'); if (p) { e.preventDefault(); p.click(); } }
});
