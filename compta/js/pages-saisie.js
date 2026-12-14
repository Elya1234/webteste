/* =====================================================================
   Compta Facile — saisie : opérations, import bancaire, factures, immobilisations.
   ===================================================================== */
'use strict';

/* =================== OPÉRATIONS =================== */
const Ops = {
  table(list, { compact = false, selectable = false } = {}) {
    return `<div class="table-wrap"><table class="tbl ops">
      <thead><tr>${selectable ? '<th class="w1"><input type="checkbox" data-act="opSelAll" aria-label="Tout sélectionner"></th>' : ''}<th>Date</th><th>Libellé</th><th>Catégorie</th>${P.hasTva() && !compact ? '<th class="num">TVA</th>' : ''}<th class="num">Montant</th>${compact ? '' : '<th class="w1" title="Justificatif">📎</th><th class="w1" title="Pointé sur le relevé">✓</th><th class="w1"></th>'}</tr></thead>
      <tbody>${list.map(o => {
        const s = Engine.split(o); const cat = CAT[o.cat];
        const catCell = compact || o.factureId ? `<span class="tag ${cat ? '' : 'warn'}">${U.esc(cat ? cat.label : 'À classer')}</span>`
          : `<select class="inline-cat ${cat ? '' : 'warn'}" data-change="opCat" data-id="${o.id}" aria-label="Catégorie">${UI.catOptions(o.type, o.cat)}</select>`;
        return `<tr class="${o.type}">
          ${selectable ? `<td class="c-sel"><input type="checkbox" class="opSel" value="${o.id}" aria-label="Sélectionner"></td>` : ''}
          <td class="nowrap c-date">${U.dfr(o.date)}</td>
          <td class="c-lib"><a href="#" data-act="editOp" data-id="${o.id}" class="op-lib">${U.esc(o.libelle || '(sans libellé)')}</a>${o.tiers ? `<small>${U.esc(o.tiers)}</small>` : ''}${o.factureId ? '<small class="tag">facture</small>' : ''}${o.aPayer ? `<small class="tag warn" title="Facture fournisseur pas encore payée">à payer${typeof o.aPayer === 'string' ? ' avant le ' + U.dfr(o.aPayer) : ''}</small>` : ''}</td>
          <td class="c-cat">${catCell}</td>
          ${P.hasTva() && !compact ? `<td class="num muted c-tva">${s.tva ? U.eur(o.type === 'depense' ? s.tvaRec : s.tva) : '—'}</td>` : ''}
          <td class="num amount c-mt ${o.type}">${o.type === 'depense' ? '−' : '+'}${U.eur(o.ttc)}</td>
          ${compact ? '' : `<td class="c-j">${o.justif ? `<a href="#" data-act="voirJustif" data-id="${o.id}" title="${U.esc(o.justif.name)}">📎</a>` : `<a href="#" data-act="editOp" data-id="${o.id}" class="muted" title="Ajouter un justificatif">＋</a>`}</td>
          <td class="c-p"><input type="checkbox" data-change="opPointe" data-id="${o.id}" ${o.pointe ? 'checked' : ''} aria-label="Pointé"></td>
          <td class="c-d"><button class="icon-btn" data-act="delOp" data-id="${o.id}" title="Supprimer" aria-label="Supprimer">🗑</button></td>`}
        </tr>`;
      }).join('')}</tbody></table></div>`;
  },

  form(op) {
    const isNew = !op.id;
    op = Object.assign({ type: 'depense', date: U.today(), libelle: '', tiers: '', ttc: '', cat: 'a_classer', paiement: 'cb', ref: '', note: '' }, op);
    const tiersList = [...new Set(Store.c.operations.map(o => o.tiers).filter(Boolean))].slice(0, 200);
    UI.modal({
      titre: isNew ? (op.type === 'recette' ? 'Nouvelle recette' : 'Nouvelle dépense') : 'Modifier l\'opération',
      body: `<form id="opForm" class="form" novalidate>
        <div class="seg"><label><input type="radio" name="type" value="recette" ${op.type === 'recette' ? 'checked' : ''}><span>Recette (argent reçu)</span></label><label><input type="radio" name="type" value="depense" ${op.type === 'depense' ? 'checked' : ''}><span>Dépense (argent payé)</span></label></div>
        <div class="grid2">
          <label>Date *<input type="date" name="date" required value="${op.date}"></label>
          <label>Montant TTC payé / reçu (€) *<input name="ttc" inputmode="decimal" required value="${op.ttc !== '' ? U.nb(op.ttc).replace(/\s/g, '') : ''}" placeholder="0,00"></label>
          <label class="span2">Libellé *<input name="libelle" required value="${U.esc(op.libelle)}" placeholder="ex. Facture EDF mars, Vente site web…"></label>
          <label>Client / fournisseur<input name="tiers" list="tiersList" value="${U.esc(op.tiers)}"><datalist id="tiersList">${tiersList.map(t => `<option value="${U.esc(t)}">`).join('')}</datalist></label>
          <label>Mode de paiement<select name="paiement">${Object.entries(MODES_PAIEMENT).map(([k, v]) => `<option value="${k}" ${op.paiement === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="span2">Catégorie <small class="muted" id="catAuto"></small><select name="cat" id="opCat">${UI.catOptions(op.type, op.cat)}</select></label>
          <p class="span2 hint" id="catAide"></p>
          <label class="tva-f">Taux de TVA<select name="tauxTva">${UI.tvaOptions(op.tauxTva ?? (CAT[op.cat] || {}).tva ?? 20)}</select></label>
          <label class="ded-f">TVA récupérable (%)<input name="dedPct" inputmode="decimal" value="${op.ded != null && op.ded !== '' ? Math.round(op.ded * 100) : ''}" placeholder="auto"></label>
          <label class="immo-f">Durée d'amortissement (années) ${UI.tip('Durées usuelles : informatique 3 ans, véhicule 5 ans, mobilier 10 ans, machine 5 à 10 ans.')}<input name="duree" inputmode="numeric" value="${U.esc(op.duree || '')}"></label>
          <label class="immo-f">Date de mise en service<input type="date" name="dateService" value="${U.esc(op.dateService || '')}"></label>
          <div class="span2 calc" id="opCalc"></div>
          <label>N° de pièce / facture<input name="ref" value="${U.esc(op.ref)}"></label>
          <label>Justificatif (photo, PDF) ${UI.tip('Photographiez votre ticket ou facture. Les images sont compressées automatiquement. Conservez les originaux 10 ans.')}<input type="file" id="justifFile" accept="image/*,application/pdf" capture="environment"></label>
          <div class="span2" id="justifPrev">${op.justif ? `📎 ${U.esc(op.justif.name)} <button type="button" class="btn ghost small" data-act="rmJustif">Retirer</button>` : ''}</div>
          <label class="span2">Note<textarea name="note" rows="2">${U.esc(op.note)}</textarea></label>
          ${isNew ? `<label class="span2 check"><input type="checkbox" name="repeter"> Répéter chaque mois (loyer, abonnement…) pendant <input name="nbMois" inputmode="numeric" value="12" class="mini"> mois</label>` : ''}
        </div></form>`,
      footer: `${!isNew ? `<button class="btn ghost danger" data-act="delOp" data-id="${op.id}">Supprimer</button>` : ''}<span class="spacer"></span>
        <button class="btn ghost" data-act="closeModal">Annuler</button>${isNew ? '<button class="btn ghost" data-act="saveOp" data-again="1">Enregistrer et nouvelle</button>' : ''}<button class="btn" data-act="saveOp">Enregistrer</button>`,
      onOpen: m => {
        const f = m.querySelector('#opForm');
        f._op = op; f._justif = op.justif || null;
        let catTouched = !isNew && op.cat !== 'a_classer';
        const maj = () => {
          const d = UI.formData(f);
          const cat = CAT[d.cat];
          f.querySelector('#catAide').textContent = cat && cat.aide ? 'ℹ️ ' + cat.aide : '';
          const tvaOn = P.hasTva() && cat && ['produit', 'charge', 'immo'].includes(cat.kind);
          f.querySelectorAll('.tva-f').forEach(e => e.classList.toggle('hidden', !tvaOn));
          f.querySelectorAll('.ded-f').forEach(e => e.classList.toggle('hidden', !(tvaOn && d.type === 'depense')));
          f.querySelectorAll('.immo-f').forEach(e => e.classList.toggle('hidden', !(cat && cat.kind === 'immo')));
          if (cat && cat.kind === 'immo' && !f.duree.value) f.duree.value = cat.duree;
          const tmp = Ops.lire(f); const s = Engine.split(tmp);
          let txt = '';
          if (tvaOn && s.rate) txt = `HT : <b>${U.eur(s.ht)}</b> · TVA ${U.nb(s.rate, 1)} % : <b>${U.eur(s.tva)}</b>${d.type === 'depense' && s.tvaRec !== s.tva ? ` (récupérable : ${U.eur(s.tvaRec)})` : ''}`;
          if (cat && cat.kind === 'immo') {
            const dur = U.num(d.duree) || cat.duree;
            txt += `${txt ? '<br>' : ''}Investissement amorti sur ${dur} an(s) : environ <b>${U.eur(s.cout / dur)}</b> déduits par an.`;
            if (s.ht < Store.rates.seuilImmo) txt += ' <span class="warn-txt">Moins de 500 € HT : vous pouvez le passer en « petit matériel » (déduit en une fois).</span>';
          }
          if (cat && cat.kind === 'capital') txt += `${txt ? '<br>' : ''}Ce mouvement n'est ni un revenu ni une charge : il n'impacte pas le bénéfice.`;
          if (d.type === 'depense' && cat && cat.kind === 'charge' && s.ht >= Store.rates.seuilImmo && ['petit_equip', 'fournitures'].includes(d.cat)) txt += `${txt ? '<br>' : ''}<span class="warn-txt">Plus de 500 € HT : il s'agit probablement d'une immobilisation (à amortir).</span>`;
          f.querySelector('#opCalc').innerHTML = txt;
        };
        const deviner = () => {
          if (catTouched) return;
          const d = UI.formData(f);
          const g = Engine.guessCat(d.libelle + ' ' + d.tiers, d.type);
          f.cat.value = g; f.querySelector('#catAuto').textContent = g !== 'a_classer' ? '(proposée automatiquement)' : '';
          if (CAT[g]) f.tauxTva.value = CAT[g].tva;
          maj();
        };
        f.addEventListener('input', e => { if (e.target.name === 'libelle' || e.target.name === 'tiers') deviner(); maj(); });
        f.addEventListener('change', e => {
          if (e.target.name === 'type') { f.cat.innerHTML = UI.catOptions(e.target.value, 'a_classer'); catTouched = false; deviner(); }
          if (e.target.name === 'cat') { catTouched = true; f.querySelector('#catAuto').textContent = ''; const c = CAT[e.target.value]; if (c) { f.tauxTva.value = c.tva; f.duree.value = c.duree || ''; } }
          maj();
        });
        f.querySelector('#justifFile').addEventListener('change', async e => {
          const file = e.target.files[0]; if (!file) return;
          try { f._justif = await Ops.lireJustif(file); f.querySelector('#justifPrev').innerHTML = `📎 ${U.esc(f._justif.name)} (${Math.round(f._justif.data.length * 0.75 / 1024)} Ko)`; }
          catch (err) { UI.toast(err.message, 'error', 6000); e.target.value = ''; }
        });
        maj();
      },
    });
  },

  lire(f) {
    const d = UI.formData(f);
    const op = Object.assign({}, f._op, {
      type: d.type, date: d.date, libelle: d.libelle.trim(), tiers: d.tiers.trim(), ttc: U.r2(Math.abs(U.num(d.ttc))), cat: d.cat,
      tauxTva: Number(d.tauxTva || 0), paiement: d.paiement, ref: d.ref, note: d.note, justif: f._justif || null,
    });
    // le montant exact de TVA d'une facture électronique ne vaut que si le montant et le taux ne changent pas
    if (f._op && f._op.tvaMontant != null && (op.ttc !== U.r2(f._op.ttc) || op.tauxTva !== Number(f._op.tauxTva || 0) || op.type !== 'depense')) delete op.tvaMontant;
    op.ded = d.dedPct !== '' && d.dedPct != null ? Math.min(100, Math.max(0, U.num(d.dedPct))) / 100 : null;
    if (CAT[d.cat] && CAT[d.cat].kind === 'immo') { op.duree = U.num(d.duree) || CAT[d.cat].duree; op.dateService = d.dateService || ''; } else { delete op.duree; delete op.dateService; }
    return op;
  },

  lireJustif(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      if (file.type === 'application/pdf') {
        if (file.size > 1500000) return reject(new Error('PDF trop lourd (max 1,5 Mo). Compressez-le ou prenez une photo.'));
        r.onload = () => resolve({ name: file.name, type: file.type, data: r.result }); r.onerror = reject; r.readAsDataURL(file); return;
      }
      if (!file.type.startsWith('image/')) return reject(new Error('Format non pris en charge (image ou PDF).'));
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1400; const k = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          resolve({ name: file.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data: cv.toDataURL('image/jpeg', 0.7) });
        };
        img.onerror = () => reject(new Error('Image illisible.'));
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  },

  filtrer(params) {
    const exo = Store.exo();
    let list = Store.c.operations.filter(o => o.date >= exo.debut && o.date <= exo.fin);
    const q = U.norm(params.q || '');
    if (params.type) list = list.filter(o => o.type === params.type);
    if (params.cat) list = list.filter(o => o.cat === params.cat);
    if (params.mois) list = list.filter(o => o.date.slice(0, 7) === params.mois);
    if (params.filtre === 'a_classer') list = list.filter(o => !CAT[o.cat]);
    if (params.filtre === 'sans_justif') list = list.filter(o => o.type === 'depense' && !o.justif && !o.pasDeJustif && o.cat !== 'ik' && CAT[o.cat] && ['charge', 'immo'].includes(CAT[o.cat].kind));
    if (params.filtre === 'non_pointe') list = list.filter(o => !o.pointe);
    if (q) list = list.filter(o => U.norm(o.libelle + ' ' + o.tiers + ' ' + o.ref + ' ' + (CAT[o.cat] ? CAT[o.cat].label : '') + ' ' + o.ttc).includes(q));
    return list.sort((a, b) => b.date.localeCompare(a.date) || (b.id > a.id ? 1 : -1));
  },
};

Pages.operations = {
  titre: 'Recettes et dépenses', menu: 'Opérations',
  badge: () => { const n = Store.c.operations.filter(o => !CAT[o.cat]).length; return n ? `<em class="badge">${n}</em>` : ''; },
  aide: `<p>Enregistrez ici <b>tout l'argent qui entre et qui sort</b> de votre compte professionnel.</p>
    <ol><li>Cliquez sur <b>+ Recette</b> ou <b>+ Dépense</b>, indiquez le montant <b>TTC</b> (celui réellement payé).</li>
    <li>Tapez le libellé : <b>la catégorie est proposée automatiquement</b>. Corrigez-la si besoin.</li>
    <li>Ajoutez la photo du justificatif (ticket, facture).</li></ol>
    <p><b>Plus rapide :</b> importez le relevé de votre banque (page « Import bancaire ») : tout est trié automatiquement.</p>
    <p><b>Rapprochement bancaire :</b> en bas de page, saisissez le solde de votre relevé : le site vérifie que tout correspond. Cochez ✓ les lignes vérifiées.</p>
    <p>Une catégorie mal choisie ? Changez-la directement dans le tableau : le site peut retenir votre choix pour les prochaines fois.</p>`,
  render(params) {
    const list = Ops.filtrer(params);
    const exo = Store.exo();
    const rec = U.sum(list.filter(o => o.type === 'recette'), o => o.ttc), dep = U.sum(list.filter(o => o.type === 'depense'), o => o.ttc);
    const mois = []; for (let n = 0; n < 12; n++) mois.push(U.addMonths(exo.debut.slice(0, 7) + '-01', n).slice(0, 7));
    const usedCats = [...new Set(Store.c.operations.map(o => o.cat))].filter(c => CAT[c]);
    const solde = Engine.soldeTresorerie(U.today());
    const rb = Store.c.rapprochement || {};
    return `
      <div class="toolbar">
        <button class="btn" data-act="newOp" data-type="recette">+ Recette</button>
        <button class="btn alt" data-act="newOp" data-type="depense">+ Dépense</button>
        <a class="btn ghost" href="#/import">${icon('import')} Importer un relevé</a>
        ${Assistant.aClasser().length ? `<a class="btn warn" href="#/classer">⚡ Trier ${Assistant.aClasser().length} opération(s)</a>` : ''}
        ${P.isMicro() ? '' : '<button class="btn ghost" data-act="fraisKm" title="Indemnités kilométriques au barème fiscal">🚗 Frais km</button>'}
        <button class="btn ghost" data-act="facturesRecues" title="Factures électroniques reçues de vos fournisseurs (Factur-X, CII, UBL)">📥 Factures reçues</button>
        <span class="spacer"></span>
        <button class="btn ghost small" data-act="exportOps">Exporter (Excel/CSV)</button>
      </div>
      <form class="filters" id="opFilters">
        <input type="search" name="q" placeholder="Rechercher (libellé, montant, client…)" value="${U.esc(params.q || '')}" aria-label="Rechercher">
        <select name="type" aria-label="Type"><option value="">Recettes et dépenses</option><option value="recette" ${params.type === 'recette' ? 'selected' : ''}>Recettes</option><option value="depense" ${params.type === 'depense' ? 'selected' : ''}>Dépenses</option></select>
        <select name="mois" aria-label="Mois"><option value="">Tous les mois</option>${mois.map(m => `<option value="${m}" ${params.mois === m ? 'selected' : ''}>${U.mois(Number(m.slice(5)) - 1)} ${m.slice(0, 4)}</option>`).join('')}</select>
        <select name="cat" aria-label="Catégorie"><option value="">Toutes catégories</option>${usedCats.map(c => `<option value="${c}" ${params.cat === c ? 'selected' : ''}>${U.esc(CAT[c].label)}</option>`).join('')}</select>
        <select name="filtre" aria-label="Filtre"><option value="">Aucun filtre</option><option value="a_classer" ${params.filtre === 'a_classer' ? 'selected' : ''}>À classer</option><option value="sans_justif" ${params.filtre === 'sans_justif' ? 'selected' : ''}>Sans justificatif</option><option value="non_pointe" ${params.filtre === 'non_pointe' ? 'selected' : ''}>Non pointées</option></select>
      </form>
      <div class="sumbar"><span>${list.length} opération(s)</span><span class="pos">Recettes : ${U.eur(rec)}</span><span class="neg">Dépenses : ${U.eur(dep)}</span><b>Solde : ${U.eur(rec - dep)}</b></div>
      <div class="bulk hidden" id="bulkBar"><span id="bulkN"></span><select id="bulkCat"></select><button class="btn small" data-act="bulkCat">Appliquer la catégorie</button><button class="btn small ghost danger" data-act="bulkDel">Supprimer</button></div>
      <div class="card flush">${list.length ? Ops.table(list, { selectable: true }) : UI.empty('Aucune opération', 'Ajoutez votre première recette ou dépense, ou importez un relevé bancaire.', '<button class="btn" data-act="newOp" data-type="depense">+ Ajouter</button>')}</div>
      ${P.isMicro() && Store.info.regimeTva === 'franchise' && !Store.c.operations.length ? '' : `
      <div class="card"><h3>Rapprochement bancaire ${UI.tip('Comparez le solde calculé avec celui de votre relevé bancaire à la même date. S\'ils diffèrent, une opération manque ou est en double.')}</h3>
        <form class="inline-form" id="rbForm"><label>Date du relevé<input type="date" name="date" value="${rb.date || U.today()}"></label><label>Solde du relevé (€)<input name="solde" inputmode="decimal" value="${rb.solde != null ? U.nb(rb.solde).replace(/\s/g, '') : ''}"></label><button class="btn small">Vérifier</button></form>
        <div id="rbRes">${rb.date ? Pages.operations.rb(rb) : `<p class="muted">Solde bancaire calculé aujourd'hui : <b>${U.eur(solde)}</b></p>`}</div></div>`}`;
  },
  rb(rb) {
    const calc = Engine.soldeTresorerie(rb.date);
    const ec = U.r2(U.num(rb.solde) - calc);
    return `<p>Solde calculé au ${U.dfr(rb.date)} : <b>${U.eur(calc)}</b> · Relevé : <b>${U.eur(rb.solde)}</b> → ${Math.abs(ec) < 0.01 ? '<span class="ok-msg">✓ Parfait, tout correspond.</span>' : `<span class="warn-txt">Écart de ${U.eur(ec)} : ${ec > 0 ? 'une recette manque ou une dépense est en trop' : 'une dépense manque ou une recette est en trop'}. Vérifiez aussi le solde d'ouverture (Mon entreprise).</span>`}</p>`;
  },
  after(params) {
    if (params.nouveau) { history.replaceState(null, '', '#/operations'); Ops.form({ type: params.nouveau === 'recette' ? 'recette' : 'depense' }); }
    const f = document.getElementById('opFilters');
    const apply = () => { const d = UI.formData(f); const q = new URLSearchParams(Object.entries(d).filter(([, v]) => v)).toString(); history.replaceState(null, '', '#/operations' + (q ? '?' + q : '')); UI.refresh(); };
    let tm; f.addEventListener('input', e => { if (e.target.name === 'q') { clearTimeout(tm); tm = setTimeout(() => { apply(); const s = document.querySelector('#opFilters [name=q]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 350); } });
    f.addEventListener('change', e => { if (e.target.name !== 'q') apply(); });
    f.addEventListener('submit', e => e.preventDefault());
    const rbf = document.getElementById('rbForm');
    if (rbf) rbf.addEventListener('submit', e => { e.preventDefault(); const d = UI.formData(rbf); Store.c.rapprochement = { date: d.date, solde: U.num(d.solde) }; Store.save(); document.getElementById('rbRes').innerHTML = Pages.operations.rb(Store.c.rapprochement); });
    const majBulk = () => {
      const sel = [...document.querySelectorAll('.opSel:checked')];
      const bar = document.getElementById('bulkBar'); if (!bar) return;
      bar.classList.toggle('hidden', !sel.length);
      document.getElementById('bulkN').textContent = sel.length + ' sélectionnée(s)';
      const types = new Set(sel.map(s => (Store.c.operations.find(o => o.id === s.value) || {}).type));
      document.getElementById('bulkCat').innerHTML = types.size === 1 ? UI.catOptions([...types][0], null, { aClasser: false }) : '<option value="">(choisissez des opérations du même type)</option>';
    };
    document.querySelectorAll('.opSel').forEach(c => c.addEventListener('change', majBulk));
    Pages.operations._majBulk = majBulk;
  },
};

Actions.newOp = el => Ops.form({ type: el.dataset.type || 'depense' });
Actions.editOp = el => { const op = Store.c.operations.find(o => o.id === el.dataset.id); if (op) Ops.form(U.clone(op)); };
Actions.saveOp = el => {
  const f = document.getElementById('opForm');
  const op = Ops.lire(f);
  if (!op.date || !op.libelle || !op.ttc) { UI.toast('Date, libellé et montant sont obligatoires.', 'error'); return; }
  if (!(Number(op.ttc) > 0)) { UI.toast('Le montant doit être positif (choisissez « Dépense » pour une sortie d\'argent).', 'error'); return; }
  const d = UI.formData(f); const encore = !!el.dataset.again;
  const finir = () => {
    if (d.repeter && !op.id) {
      const n = Math.min(60, Math.max(1, U.num(d.nbMois)));
      for (let k = 0; k < n; k++) Store.c.operations.push(Object.assign(U.clone(op), { id: U.uid(), date: U.addMonths(op.date, k), justif: k === 0 ? op.justif : null }));
      Store.save(); UI.toast(`${n} opérations créées.`);
    } else { Store.upsertOp(op); UI.toast('Opération enregistrée.'); }
    UI.close(); UI.refresh();
    if (encore) Ops.form({ type: op.type, date: op.date, paiement: op.paiement });
  };
  // contrôles avant enregistrement
  const pb = [];
  const doublon = Store.c.operations.find(o => o.id !== op.id && o.type === op.type && o.date === op.date && U.r2(o.ttc) === U.r2(op.ttc));
  if (doublon) pb.push(`Une opération identique existe déjà : « ${U.esc(doublon.libelle)} » du ${U.dfr(doublon.date)} (${U.eur(doublon.ttc)}).`);
  if (op.date > U.addDays(U.today(), 1)) pb.push(`La date (${U.dfr(op.date)}) est dans le futur.`);
  if (op.date < U.addMonths(U.today(), -36)) pb.push(`La date (${U.dfr(op.date)}) a plus de 3 ans : vérifiez l'année.`);
  if (Number(op.ttc) >= 100000) pb.push(`Le montant (${U.eur(op.ttc)}) est très élevé : vérifiez qu'il n'y a pas un zéro de trop.`);
  if (!pb.length) { finir(); return; }
  const exo = Store.exo();
  if (op.date < exo.debut || op.date > exo.fin) pb.push(`Elle sera comptée dans un autre exercice que ${exo.label}.`);
  UI.confirm('<b>Vérifiez avant d\'enregistrer :</b><br>' + pb.join('<br>'), finir, { oui: 'Enregistrer quand même', danger: false });
};
Actions.delOp = el => {
  const op = Store.c.operations.find(o => o.id === el.dataset.id); if (!op) return;
  UI.confirm(`Supprimer l'opération « ${U.esc(op.libelle)} » (${U.eur(op.ttc)}) ?`, () => { Store.deleteOp(op.id); UI.toast('Opération supprimée.'); UI.refresh(); });
};
Actions.rmJustif = () => { const f = document.getElementById('opForm'); f._justif = null; document.getElementById('justifPrev').innerHTML = ''; };
Actions.voirJustif = el => {
  const op = Store.c.operations.find(o => o.id === el.dataset.id); if (!op || !op.justif) return;
  const j = op.justif;
  if (!j.data || !j.data.startsWith('data:')) { UI.toast('Ce justificatif n\'est pas encore sur cet appareil : connectez-vous à votre compte pour le récupérer.', 'error', 6000); return; }
  UI.modal({ titre: j.name, large: true, body: j.type === 'application/pdf' ? `<iframe src="${j.data}" class="pdf-view" title="Justificatif"></iframe>` : `<img src="${j.data}" alt="Justificatif" class="justif-img">`,
    footer: `<button class="btn ghost" data-act="dlJustif" data-id="${op.id}">Télécharger</button><button class="btn" data-act="closeModal">Fermer</button>` });
};
Actions.dlJustif = el => { const op = Store.c.operations.find(o => o.id === el.dataset.id); if (!op.justif.data || !op.justif.data.startsWith('data:')) return; fetch(op.justif.data).then(r => r.blob()).then(b => U.download(op.justif.name, b)); };
Actions.opSelAll = el => { document.querySelectorAll('.opSel').forEach(c => { c.checked = el.checked; }); Pages.operations._majBulk(); };
Actions.bulkCat = () => {
  const cat = document.getElementById('bulkCat').value; if (!CAT[cat]) return;
  const ids = new Set([...document.querySelectorAll('.opSel:checked')].map(c => c.value));
  Store.c.operations.forEach(o => { if (ids.has(o.id) && o.type === CAT[cat].type) { o.cat = cat; o.tauxTva = CAT[cat].tva; } });
  Store.save(); UI.toast(`${ids.size} opération(s) classée(s).`); UI.refresh();
};
Actions.bulkDel = () => {
  const ids = new Set([...document.querySelectorAll('.opSel:checked')].map(c => c.value));
  UI.confirm(`Supprimer ${ids.size} opération(s) ?`, () => { Store.c.operations = Store.c.operations.filter(o => !ids.has(o.id)); Store.save(); UI.refresh(); });
};
Actions.exportOps = () => {
  const list = Ops.filtrer(UI.route.params).slice().reverse();
  const rows = [['Date', 'Type', 'Libellé', 'Tiers', 'Catégorie', 'Compte', 'Montant TTC', 'Taux TVA', 'HT', 'TVA', 'TVA récupérable', 'Paiement', 'Pièce', 'Justificatif', 'Pointé']];
  list.forEach(o => { const s = Engine.split(o); const c = CAT[o.cat]; rows.push([U.dfr(o.date), o.type, o.libelle, o.tiers, c ? c.label : 'À classer', c ? c.compte : '471', U.nb(o.ttc), s.rate, U.nb(s.ht), U.nb(s.tva), U.nb(s.tvaRec), MODES_PAIEMENT[o.paiement] || '', o.ref, o.justif ? 'oui' : 'non', o.pointe ? 'oui' : 'non']); });
  U.download(`operations-${Store.exo().label}.csv`, UI.csv(rows), 'text/csv;charset=utf-8');
};
Changes.opCat = el => {
  const op = Store.c.operations.find(o => o.id === el.dataset.id); if (!op) return;
  op.cat = el.value; if (CAT[el.value]) op.tauxTva = CAT[el.value].tva;
  Store.save();
  el.classList.toggle('warn', !CAT[el.value]);
  // proposer une règle
  const mot = U.norm(op.tiers || op.libelle).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(carte|cb|prlv|vir|sepa|paiement|achat|facture|du|des|les)$/.test(w))[0];
  if (CAT[el.value] && mot) {
    const t = document.createElement('div'); t.className = 'toast ok action';
    t.innerHTML = `Catégorie enregistrée. <button class="btn small">Toujours classer « ${U.esc(mot)} » ainsi</button>`;
    t.querySelector('button').onclick = () => {
      Store.c.rules.unshift({ mots: mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), type: op.type, cat: op.cat });
      let n = 0; Store.c.operations.forEach(o => { if (!CAT[o.cat] && o.type === op.type && U.norm(o.libelle + ' ' + o.tiers).includes(mot)) { o.cat = op.cat; o.tauxTva = CAT[op.cat].tva; n++; } });
      Store.save(); t.remove(); UI.toast(`Règle créée${n ? ` et ${n} autre(s) opération(s) classée(s)` : ''}.`); UI.refresh();
    };
    document.getElementById('toasts').appendChild(t); setTimeout(() => t.remove(), 8000);
  }
  UI.renderNav();
};
Changes.opPointe = el => { const op = Store.c.operations.find(o => o.id === el.dataset.id); if (op) { op.pointe = el.checked; Store.save(); } };

/* =================== IMPORT BANCAIRE =================== */
const Import = {
  rows: [], cols: [], map: {}, preview: [],
  parseCSV(text) {
    const first = text.split(/\r?\n/).slice(0, 5).join('\n');
    const sep = [';', '\t', ',', '|'].map(s => [s, (first.match(new RegExp(s === '|' ? '\\|' : s, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(c => c !== '')) rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    row.push(cell.trim()); if (row.some(c => c !== '')) rows.push(row);
    return rows;
  },
  parseOFX(text) {
    const out = [];
    const re = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi; let m;
    const tag = (b, t) => { const r = new RegExp('<' + t + '>([^<\\r\\n]*)', 'i').exec(b); return r ? r[1].trim() : ''; };
    while ((m = re.exec(text))) {
      const b = m[1]; const d = tag(b, 'DTPOSTED');
      out.push([`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, (tag(b, 'NAME') + ' ' + tag(b, 'MEMO')).trim(), tag(b, 'TRNAMT')]);
    }
    return [['Date', 'Libellé', 'Montant']].concat(out);
  },
  parseDate(s) {
    s = String(s || '').trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/.exec(s);
    if (m) { let y = m[3]; if (y.length === 2) y = '20' + y; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    m = /^(\d{4})(\d{2})(\d{2})$/.exec(s); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return '';
  },
  detect(rows) {
    // ligne d'en-tête = première ligne contenant un mot-clé ou majoritairement du texte
    let h = rows.findIndex(r => r.some(c => /date|libell|montant|d[ée]bit|cr[ée]dit|amount|description/i.test(c)));
    if (h < 0) h = -1;
    const head = h >= 0 ? rows[h] : rows[0].map((_, k) => 'Colonne ' + (k + 1));
    const data = rows.slice(h + 1).filter(r => r.length >= 2);
    const find = re => head.findIndex(c => re.test(U.norm(c)));
    const map = {
      date: find(/date( op| d.op|.*operation)?$|^date/),
      lib: find(/libell|description|intitul|detail|memo|nature|label/),
      montant: find(/^montant|amount|valeur$|somme/),
      debit: find(/debit|sortie|depense/),
      credit: find(/credit|entree|recette/),
    };
    if (map.date < 0) map.date = head.findIndex((_, k) => data.slice(0, 5).every(r => Import.parseDate(r[k])));
    if (map.lib < 0) map.lib = head.findIndex((_, k) => k !== map.date && data.slice(0, 5).some(r => /[a-z]{3}/i.test(r[k] || '')));
    if (map.montant < 0 && map.debit < 0) map.montant = head.findIndex((_, k) => k !== map.date && data.slice(0, 5).every(r => /^-?[\d\s.,]+$/.test(r[k] || '')));
    return { head, data, map };
  },
  build() {
    const { data, map } = Import;
    const exist = new Set(Store.c.operations.map(o => o.date + '|' + U.r2(o.ttc) + '|' + o.type));
    Import.preview = data.map(r => {
      const date = Import.parseDate(r[map.date]);
      let m = 0;
      if (map.montant >= 0) m = U.num(r[map.montant]);
      else m = U.num(r[map.credit]) - Math.abs(U.num(r[map.debit]));
      const type = m >= 0 ? 'recette' : 'depense';
      const lib = (r[map.lib] || '').replace(/\s+/g, ' ').trim();
      const ttc = U.r2(Math.abs(m));
      const dup = exist.has(date + '|' + ttc + '|' + type);
      return { date, libelle: lib, ttc, type, cat: Engine.guessCat(lib, type), dup, ok: !!date && ttc > 0 && !dup };
    }).filter(x => x.date && x.ttc > 0);
  },
};

Pages.import = {
  titre: 'Import du relevé bancaire', menu: 'Import bancaire',
  aide: `<p>Gagnez un temps énorme : téléchargez le relevé de votre compte professionnel depuis le site de votre banque, au format <b>CSV</b> (Excel) ou <b>OFX</b>, puis déposez-le ici.</p>
    <ol><li>Sur le site de votre banque : « Mes comptes » → « Télécharger / Exporter les opérations » → format CSV ou OFX.</li>
    <li>Déposez le fichier ci-dessous.</li><li>Vérifiez les colonnes détectées et les catégories proposées.</li><li>Cliquez sur « Importer ».</li></ol>
    <p>Les <b>doublons</b> (même date, même montant) sont détectés et décochés automatiquement.</p>
    <p>Les lignes non reconnues arrivent « à classer » : classez-les une fois, et créez une règle pour que le site s'en souvienne.</p>`,
  render() {
    return `<div class="card">
      <div class="dropzone" id="drop"><p><b>Déposez votre relevé ici</b><br><span class="muted">ou</span></p>
        <label class="btn">Choisir un fichier (CSV, OFX)<input type="file" id="impFile" accept=".csv,.txt,.ofx,.qfx,text/csv" hidden></label>
        <p class="muted small">Le fichier est lu dans votre navigateur : il n'est envoyé nulle part.</p></div>
      <div id="impStep"></div></div>`;
  },
  after() {
    const file = document.getElementById('impFile'); const drop = document.getElementById('drop');
    const lire = f => {
      const r = new FileReader();
      r.onload = () => {
        let text = r.result;
        if (/�/.test(text)) { const r2 = new FileReader(); r2.onload = () => go(r2.result); r2.readAsText(f, 'windows-1252'); return; }
        go(text);
      };
      const go = text => {
        const rows = /<OFX>|<STMTTRN>/i.test(text) ? Import.parseOFX(text) : Import.parseCSV(text);
        if (rows.length < 2) { UI.toast('Fichier vide ou illisible.', 'error'); return; }
        const d = Import.detect(rows); Object.assign(Import, d);
        Pages.import.etape2();
      };
      r.readAsText(f, 'utf-8');
    };
    file.addEventListener('change', e => e.target.files[0] && lire(e.target.files[0]));
    ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => e.dataTransfer.files[0] && lire(e.dataTransfer.files[0]));
  },
  etape2() {
    const { head, map } = Import;
    const sel = (k, lib, opt = false) => `<label>${lib}<select data-map="${k}">${opt ? '<option value="-1">— aucune —</option>' : ''}${head.map((h, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${U.esc(h || 'Colonne ' + (i + 1))}</option>`).join('')}</select></label>`;
    document.getElementById('impStep').innerHTML = `
      <h3>Colonnes détectées</h3><p class="muted">Vérifiez que chaque information correspond à la bonne colonne.</p>
      <div class="grid4">${sel('date', 'Date')}${sel('lib', 'Libellé')}${sel('montant', 'Montant (+/−)', true)}${sel('debit', 'ou Débit', true)}${sel('credit', 'et Crédit', true)}</div>
      <div id="impPrev"></div>`;
    document.querySelectorAll('[data-map]').forEach(s => s.addEventListener('change', () => { Import.map[s.dataset.map] = Number(s.value); Pages.import.apercu(); }));
    Pages.import.apercu();
  },
  apercu() {
    Import.build();
    const p = Import.preview;
    const nb = p.filter(x => x.ok).length;
    const auto = p.filter(x => x.ok && CAT[x.cat]).length;
    document.getElementById('impPrev').innerHTML = p.length ? `
      <div class="sumbar"><span>${p.length} ligne(s) lue(s)</span><span>${p.filter(x => x.dup).length} doublon(s) écarté(s)</span><span class="pos">${auto} classée(s) automatiquement</span><b>${nb} à importer</b></div>
      <div class="table-wrap tall"><table class="tbl"><thead><tr><th class="w1"><input type="checkbox" id="impAll" checked aria-label="Tout"></th><th>Date</th><th>Libellé</th><th>Catégorie proposée</th><th class="num">Montant</th></tr></thead><tbody>
      ${p.map((x, k) => `<tr class="${x.dup ? 'muted' : ''}"><td><input type="checkbox" data-k="${k}" class="impChk" ${x.ok ? 'checked' : ''}></td><td class="nowrap">${U.dfr(x.date)}</td><td>${U.esc(x.libelle)}${x.dup ? ' <span class="tag warn">doublon ?</span>' : ''}</td>
        <td><select data-kc="${k}" class="inline-cat ${CAT[x.cat] ? '' : 'warn'}">${UI.catOptions(x.type, x.cat)}</select></td><td class="num amount ${x.type}">${x.type === 'depense' ? '−' : '+'}${U.eur(x.ttc)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="actions"><label>Mode de paiement par défaut <select id="impPay">${Object.entries(MODES_PAIEMENT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><span class="spacer"></span><button class="btn" data-act="doImport">Importer les opérations cochées</button></div>`
      : '<p class="warn-txt">Aucune ligne exploitable : vérifiez les colonnes Date et Montant.</p>';
    const all = document.getElementById('impAll');
    if (all) all.addEventListener('change', () => document.querySelectorAll('.impChk').forEach(c => { c.checked = all.checked; }));
    document.querySelectorAll('[data-kc]').forEach(s => s.addEventListener('change', () => { Import.preview[s.dataset.kc].cat = s.value; s.classList.toggle('warn', !CAT[s.value]); }));
  },
};
Actions.doImport = () => {
  const pay = document.getElementById('impPay').value;
  const idx = [...document.querySelectorAll('.impChk:checked')].map(c => Number(c.dataset.k));
  idx.forEach(k => { const x = Import.preview[k]; Store.c.operations.push({ id: U.uid(), date: x.date, type: x.type, libelle: x.libelle, tiers: '', ttc: x.ttc, cat: x.cat, tauxTva: CAT[x.cat] ? CAT[x.cat].tva : 20, paiement: pay, ref: '', note: 'Importé', pointe: true }); });
  Store.save();
  const rest = idx.filter(k => !CAT[Import.preview[k].cat]).length;
  UI.toast(`${idx.length} opération(s) importée(s).${rest ? ` ${rest} à classer.` : ''}`);
  UI.go(rest ? '#/classer' : '#/operations');
};

/* =================== FACTURES, DEVIS, AVOIRS =================== */
const DOCS = { facture: 'Facture', devis: 'Devis', avoir: 'Avoir' };
const Fact = {
  numero(doc, date) {
    const pre = doc === 'devis' ? 'D' : doc === 'avoir' ? 'A' : (Store.info.prefixeFacture || 'F');
    const y = (date || U.today()).slice(0, 4);
    const nums = Store.c.factures.filter(f => (f.doc || 'facture') === doc && f.numero && f.numero.startsWith(pre + y)).map(f => parseInt(f.numero.split('-').pop(), 10) || 0);
    return `${pre}${y}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  },
  statutLabel(f) {
    if (f.doc === 'devis') return { brouillon: ['Brouillon', ''], emise: ['Envoyé', 'info'], accepte: ['Accepté', 'ok'], refuse: ['Refusé', 'neg'] }[f.statut] || ['—', ''];
    const reste = U.r2(Engine.factureTotaux(f).ttc - Engine.facturePaye(f));
    if (f.statut === 'brouillon') return ['Brouillon', ''];
    if (f.statut === 'annulee') return ['Annulée', 'neg'];
    if (f.statut === 'payee' || Math.abs(reste) < 0.01) return ['Payée', 'ok'];
    if (f.echeance && f.echeance < U.today()) return ['En retard', 'neg'];
    return [Engine.facturePaye(f) ? 'Partiellement payée' : 'En attente', 'info'];
  },
  defaultCat() { const a = Store.info.activite; return a === 'vente' ? 'vente_march' : a === 'bnc' ? 'prest_bnc' : 'prest_serv'; },
  echeance(date) { const m = /(\d+)\s*jours?/.exec(Store.info.conditionsPaiement || ''); return U.addDays(date, m ? Number(m[1]) : 30); },

  form(f) {
    const isNew = !f.id;
    f = Object.assign({ doc: 'facture', date: U.today(), statut: 'brouillon', client: { nom: '', adresse: '', siren: '', tvaIntra: '', email: '' }, lignes: [{ desc: '', qte: 1, pu: '', tva: P.hasTva() ? 20 : 0, cat: Fact.defaultCat(), unite: '' }], notes: '', nature: '' }, f);
    if (!f.echeance) f.echeance = Fact.echeance(f.date);
    const clients = {}; Store.c.factures.forEach(x => { if (x.client && x.client.nom) clients[x.client.nom] = x.client; });
    const catsVente = ['vente_march', 'prest_serv', 'prest_bnc', 'produits_annexes'];
    const ligne = (l, k) => `<tr data-l="${k}">
      <td><textarea name="desc" rows="1" placeholder="Désignation">${U.esc(l.desc)}</textarea></td>
      <td><input name="qte" inputmode="decimal" value="${U.esc(l.qte)}" class="mini"></td>
      <td><input name="unite" value="${U.esc(l.unite || '')}" class="mini" placeholder="u, h, j"></td>
      <td><input name="pu" inputmode="decimal" value="${l.pu !== '' ? U.esc(String(l.pu).replace('.', ',')) : ''}" class="small-in" placeholder="0,00"></td>
      ${P.hasTva() ? `<td><select name="tva">${UI.tvaOptions(l.tva)}</select></td>` : ''}
      <td><select name="cat" title="Nature (pour la comptabilité)">${catsVente.map(c => `<option value="${c}" ${l.cat === c ? 'selected' : ''}>${{ vente_march: 'Vente', prest_serv: 'Service', prest_bnc: 'Honoraires', produits_annexes: 'Annexe' }[c]}</option>`).join('')}</select></td>
      <td class="num lt"></td><td><button type="button" class="icon-btn" data-act="rmLigne" aria-label="Retirer la ligne">✕</button></td></tr>`;
    UI.modal({
      titre: isNew ? `Nouveau ${DOCS[f.doc].toLowerCase()}` : `${DOCS[f.doc]} ${f.numero || '(brouillon)'}`, large: true,
      body: `<form id="fForm" class="form" novalidate>
        <div class="grid4">
          <label>Type<select name="doc" ${isNew ? '' : 'disabled'}>${Object.entries(DOCS).map(([k, v]) => `<option value="${k}" ${f.doc === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>Date *<input type="date" name="date" value="${f.date}"></label>
          <label>${f.doc === 'devis' ? 'Valable jusqu\'au' : 'Échéance de paiement'}<input type="date" name="echeance" value="${f.echeance}"></label>
          <label>Date de livraison / prestation<input type="date" name="dateLivraison" value="${U.esc(f.dateLivraison || '')}"></label>
        </div>
        <fieldset><legend>Client</legend><div class="grid2">
          <label>Nom / raison sociale *<input name="cnom" list="clList" value="${U.esc(f.client.nom)}"><datalist id="clList">${Object.keys(clients).map(n => `<option value="${U.esc(n)}">`).join('')}</datalist></label>
          <label>E-mail<input name="cemail" value="${U.esc(f.client.email || '')}"></label>
          <label>Adresse<textarea name="cadresse" rows="2">${U.esc(f.client.adresse || '')}</textarea></label>
          <div class="grid2 tight"><label>SIREN du client ${UI.tip('Obligatoire sur les factures entre professionnels avec la réforme de la facturation électronique.')}<input name="csiren" value="${U.esc(f.client.siren || '')}"></label><label>N° TVA client<input name="ctva" value="${U.esc(f.client.tvaIntra || '')}"></label></div>
        </div></fieldset>
        <div class="table-wrap"><table class="tbl lignes"><thead><tr><th>Désignation</th><th>Qté</th><th>Unité</th><th>Prix unit. HT</th>${P.hasTva() ? '<th>TVA</th>' : ''}<th>Nature</th><th class="num">Total HT</th><th></th></tr></thead>
          <tbody id="lignes">${f.lignes.map(ligne).join('')}</tbody></table></div>
        <button type="button" class="btn ghost small" data-act="addLigne">+ Ajouter une ligne</button>
        <div class="totaux" id="fTot"></div>
        <label>Notes (affichées sur le document)<textarea name="notes" rows="2" placeholder="ex. Merci pour votre confiance. Acompte de 30 % à la commande.">${U.esc(f.notes || '')}</textarea></label>
      </form>`,
      footer: `${!isNew && f.statut === 'brouillon' ? '<button class="btn ghost danger" data-act="delFact">Supprimer</button>' : ''}<span class="spacer"></span>
        <button class="btn ghost" data-act="closeModal">Annuler</button>
        <button class="btn ghost" data-act="saveFact" data-st="brouillon">Enregistrer en brouillon</button>
        <button class="btn" data-act="saveFact" data-st="emise">${f.statut === 'brouillon' ? (f.doc === 'devis' ? 'Valider le devis' : 'Valider et numéroter') : 'Enregistrer'}</button>`,
      onOpen: m => {
        const form = m.querySelector('#fForm'); form._f = f; form._tpl = ligne;
        const maj = () => {
          const tmp = Fact.lire(form); const t = Engine.factureTotaux(tmp);
          form.querySelectorAll('#lignes tr').forEach((tr, k) => { const l = tmp.lignes[k]; tr.querySelector('.lt').textContent = U.eur(U.num(l.qte) * U.num(l.pu)); });
          form.querySelector('#fTot').innerHTML = `<div><span>Total HT</span><b>${U.eur(t.ht)}</b></div>${P.hasTva() ? Object.entries(t.parTaux).filter(([r]) => Number(r)).map(([r, x]) => `<div><span>TVA ${U.nb(r, r % 1 ? 1 : 0)} %</span><b>${U.eur(x.tva * t.sign)}</b></div>`).join('') : '<div class="muted"><span>TVA non applicable, art. 293 B du CGI</span></div>'}<div class="grand"><span>Total TTC</span><b>${U.eur(t.ttc)}</b></div>`;
        };
        form.addEventListener('input', maj); form.addEventListener('change', e => {
          if (e.target.name === 'cnom' && clients[e.target.value]) { const c = clients[e.target.value]; form.cadresse.value = c.adresse || ''; form.cemail.value = c.email || ''; form.csiren.value = c.siren || ''; form.ctva.value = c.tvaIntra || ''; }
          if (e.target.name === 'date' && e.target.form.doc.value !== 'devis') form.echeance.value = Fact.echeance(e.target.value);
          maj();
        });
        form._maj = maj; maj();
      },
    });
  },
  lire(form) {
    const d = UI.formData(form);
    const lignes = [...form.querySelectorAll('#lignes tr')].map(tr => ({
      desc: tr.querySelector('[name=desc]').value, qte: U.num(tr.querySelector('[name=qte]').value), unite: tr.querySelector('[name=unite]').value,
      pu: U.num(tr.querySelector('[name=pu]').value), tva: P.hasTva() ? Number(tr.querySelector('[name=tva]').value) : 0, cat: tr.querySelector('[name=cat]').value,
    }));
    return Object.assign({}, form._f, {
      doc: form._f.id ? form._f.doc : d.doc, date: d.date, echeance: d.echeance, dateLivraison: d.dateLivraison, notes: d.notes,
      client: { nom: d.cnom.trim(), adresse: d.cadresse, email: d.cemail, siren: d.csiren, tvaIntra: d.ctva }, lignes,
      avoir: (form._f.id ? form._f.doc : d.doc) === 'avoir',
    });
  },

  html(f) {
    const i = Store.info; const t = Engine.factureTotaux(f);
    const titre = f.doc === 'avoir' ? 'AVOIR' : f.doc === 'devis' ? 'DEVIS' : 'FACTURE';
    const hasBiens = f.lignes.some(l => l.cat === 'vente_march'), hasServ = f.lignes.some(l => l.cat !== 'vente_march');
    const nature = hasBiens && hasServ ? 'Livraison de biens et prestation de services' : hasBiens ? 'Livraison de biens' : 'Prestation de services';
    const ref = f.factureOrigine ? Store.c.factures.find(x => x.id === f.factureOrigine) : null;
    return `<div class="invoice">
      <header><div>${i.logo ? `<img src="${i.logo}" class="inv-logo" alt="">` : ''}<h2>${U.esc(i.nom)}</h2>
        <p>${U.esc(i.adresse)}<br>${U.esc(i.cp)} ${U.esc(i.ville)}<br>${i.email ? U.esc(i.email) + '<br>' : ''}${i.tel ? U.esc(i.tel) + '<br>' : ''}
        SIREN : ${U.esc(i.siren || '—')}${i.tvaIntra ? '<br>TVA : ' + U.esc(i.tvaIntra) : ''}${P.isSociete() && i.capital ? `<br>${FORMES[i.forme].label.split(' (')[0]} au capital de ${U.eur(i.capital, 0)}` : ''}${i.forme === 'micro' || i.forme === 'ei' ? '<br>Entrepreneur individuel (EI)' : ''}</p></div>
        <div class="inv-meta"><h1>${titre}</h1><p><b>N° ${U.esc(f.numero || 'BROUILLON')}</b><br>Date : ${U.dfr(f.date)}${f.dateLivraison ? '<br>' + (hasBiens ? 'Livraison' : 'Exécution') + ' : ' + U.dfr(f.dateLivraison) : ''}<br>${f.doc === 'devis' ? 'Valable jusqu\'au' : 'Échéance'} : ${U.dfr(f.echeance)}${ref ? `<br>Avoir sur facture ${U.esc(ref.numero)}` : ''}</p>
          <div class="inv-client"><b>${U.esc(f.client.nom)}</b><br>${U.esc(f.client.adresse || '').replace(/\n/g, '<br>')}${f.client.siren ? '<br>SIREN : ' + U.esc(f.client.siren) : ''}${f.client.tvaIntra ? '<br>TVA : ' + U.esc(f.client.tvaIntra) : ''}</div></div></header>
      <p class="inv-nature">Nature de l'opération : ${nature}</p>
      <table><thead><tr><th>Désignation</th><th>Qté</th><th>Prix unit. HT</th>${P.hasTva() ? '<th>TVA</th>' : ''}<th>Total HT</th></tr></thead><tbody>
        ${f.lignes.map(l => `<tr><td>${U.esc(l.desc).replace(/\n/g, '<br>')}</td><td>${U.nb(l.qte, l.qte % 1 ? 2 : 0)} ${U.esc(l.unite || '')}</td><td>${U.eur(l.pu)}</td>${P.hasTva() ? `<td>${U.nb(l.tva, l.tva % 1 ? 1 : 0)} %</td>` : ''}<td>${U.eur(U.num(l.qte) * U.num(l.pu) * t.sign)}</td></tr>`).join('')}
      </tbody></table>
      <div class="inv-tot"><div><span>Total HT</span><b>${U.eur(t.ht)}</b></div>
        ${P.hasTva() ? Object.entries(t.parTaux).filter(([r]) => Number(r)).map(([r, x]) => `<div><span>TVA ${U.nb(r, r % 1 ? 1 : 0)} % sur ${U.eur(x.base * t.sign)}</span><b>${U.eur(x.tva * t.sign)}</b></div>`).join('') : ''}
        <div class="grand"><span>${f.doc === 'avoir' ? 'Montant de l\'avoir TTC' : 'Total TTC'}</span><b>${U.eur(t.ttc)}</b></div>
        ${f.doc === 'facture' && Engine.facturePaye(f) ? `<div><span>Déjà réglé</span><b>${U.eur(Engine.facturePaye(f))}</b></div><div class="grand"><span>Reste à payer</span><b>${U.eur(t.ttc - Engine.facturePaye(f))}</b></div>` : ''}</div>
      ${f.notes ? `<p class="inv-notes">${U.esc(f.notes).replace(/\n/g, '<br>')}</p>` : ''}
      <footer>
        ${!P.hasTva() ? '<p><b>TVA non applicable, art. 293 B du CGI.</b></p>' : ''}
        ${P.hasTva() && i.tvaSurDebits && hasServ ? '<p>Option pour le paiement de la taxe d\'après les débits.</p>' : ''}
        ${f.doc === 'devis' ? '<p>Bon pour accord : date, signature et mention « Bon pour accord ».</p>' : `<p>${U.esc(i.conditionsPaiement)}. Pas d'escompte pour paiement anticipé.</p><p>${U.esc(i.penalites)}</p>`}
        ${i.iban && f.doc !== 'devis' ? `<p>Règlement par virement : IBAN ${U.esc(i.iban)}${i.bic ? ' · BIC ' + U.esc(i.bic) : ''}</p>` : ''}
        ${i.mentionsFacture ? `<p>${U.esc(i.mentionsFacture)}</p>` : ''}
      </footer></div>`;
  },
};

Pages.factures = {
  titre: 'Factures et devis', menu: 'Factures',
  badge: () => { const n = Store.c.factures.filter(f => f.statut === 'emise' && (f.doc || 'facture') === 'facture' && f.echeance < U.today() && Math.abs(Engine.factureTotaux(f).ttc - Engine.facturePaye(f)) > 0.01).length; return n ? `<em class="badge">${n}</em>` : ''; },
  aide: `<p>Créez des factures <b>conformes</b> (toutes les mentions obligatoires sont ajoutées automatiquement) et suivez les paiements.</p>
    <ol><li><b>Nouvelle facture</b> → client, lignes, prix HT.</li><li><b>Valider</b> : un numéro chronologique est attribué (obligatoire, sans trou).</li>
    <li>Imprimez ou enregistrez en PDF et envoyez-la.</li><li>Quand le client paie, cliquez <b>« Encaisser »</b> : la recette est créée automatiquement.</li></ol>
    <p><b>Erreur sur une facture validée ?</b> Ne la supprimez pas : créez un <b>avoir</b> (bouton « Avoir »).</p>
    <p><b>Devis</b> : une fois accepté, transformez-le en facture en un clic.</p>
    <p><b>Facturation électronique :</b> depuis le 1er septembre 2026, toute entreprise doit pouvoir <b>recevoir</b> des factures électroniques via une plateforme agréée. L'<b>émission</b> devient obligatoire au 1er septembre 2027 pour les PME et micro-entreprises. Choisissez dès maintenant votre plateforme agréée (liste sur impots.gouv.fr).</p>`,
  render(params) {
    const exo = Store.exo();
    const tab = params.doc || 'facture';
    const list = Store.c.factures.filter(f => (f.doc || 'facture') === tab && (f.statut === 'brouillon' || (f.date >= exo.debut && f.date <= exo.fin) || (f.statut === 'emise' && tab === 'facture'))).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.numero || '').localeCompare(a.numero || ''));
    const factures = Store.c.factures.filter(f => (f.doc || 'facture') === 'facture' && Engine.factureActive(f));
    const du = U.sum(factures, f => Engine.factureTotaux(f).ttc - Engine.facturePaye(f));
    const retard = U.sum(factures.filter(f => f.echeance < U.today()), f => Engine.factureTotaux(f).ttc - Engine.facturePaye(f));
    const factExo = factures.filter(f => f.date >= exo.debut && f.date <= exo.fin);
    return `<div class="toolbar"><button class="btn" data-act="newFact" data-doc="facture">+ Facture</button><button class="btn ghost" data-act="newFact" data-doc="devis">+ Devis</button><span class="spacer"></span><button class="btn ghost" data-act="facturesRecues">📥 Factures fournisseurs reçues</button></div>
      <div class="kpis">${UI.kpi('Facturé sur l\'exercice', U.eur(U.sum(factExo, f => Engine.factureTotaux(f).ht), 0), 'HT')}${UI.kpi('Reste à encaisser', U.eur(du, 0), 'TTC')}${UI.kpi('Dont en retard', U.eur(retard, 0), 'à relancer', retard > 0 ? 'neg' : '')}</div>
      <div class="tabs">${Object.entries({ facture: 'Factures', devis: 'Devis', avoir: 'Avoirs' }).map(([k, v]) => `<a href="#/factures?doc=${k}" class="${tab === k ? 'on' : ''}">${v}</a>`).join('')}</div>
      <div class="card flush">${list.length ? `<div class="table-wrap"><table class="tbl facts"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th class="num">HT</th><th class="num">TTC</th><th>Statut</th><th></th></tr></thead><tbody>
        ${list.map(f => { f.doc = f.doc || 'facture'; const t = Engine.factureTotaux(f); const [st, cl] = Fact.statutLabel(f); const reste = U.r2(t.ttc - Engine.facturePaye(f));
          return `<tr><td class="f-num"><a href="#" data-act="editFact" data-id="${f.id}">${U.esc(f.numero || 'Brouillon')}</a></td><td class="f-date">${U.dfr(f.date)}</td><td class="f-cli">${U.esc(f.client.nom)}</td><td class="num f-ht">${U.eur(t.ht)}</td><td class="num f-ttc">${U.eur(t.ttc)}</td><td class="f-st"><span class="tag ${cl}">${st}</span></td>
          <td class="nowrap right f-act">
            <button class="btn small ghost" data-act="printFact" data-id="${f.id}">Imprimer / PDF</button>
            ${f.doc === 'facture' && f.statut === 'emise' && Math.abs(reste) > 0.01 ? `<button class="btn small" data-act="payFact" data-id="${f.id}">Encaisser</button>` : ''}
            ${f.doc === 'facture' && f.statut === 'emise' && reste > 0.01 && f.echeance && f.echeance < U.today() ? `<button class="btn small warn" data-act="relanceFact" data-id="${f.id}" title="${(f.relances || []).length ? 'Relancée ' + f.relances.length + ' fois, dernière le ' + U.dfr(f.relances[f.relances.length - 1]) : 'Préparer un e-mail de relance'}">Relancer${(f.relances || []).length ? ' (' + f.relances.length + ')' : ''}</button>` : ''}
            ${f.doc === 'facture' && f.statut !== 'brouillon' ? `<button class="btn small ghost" data-act="avoirFact" data-id="${f.id}">Avoir</button>` : ''}
            ${f.doc !== 'devis' && f.statut !== 'brouillon' && f.numero ? `<button class="btn small ghost" data-act="einvoice" data-id="${f.id}" title="Facture électronique (format CII / Factur-X)">XML</button>` : ''}
            ${f.doc === 'devis' && f.statut !== 'brouillon' ? `<button class="btn small" data-act="devis2fact" data-id="${f.id}">→ Facture</button>` : ''}
            <button class="btn small ghost" data-act="dupFact" data-id="${f.id}" title="Dupliquer">⧉</button></td></tr>`; }).join('')}
      </tbody></table></div>` : UI.empty(`Aucun ${DOCS[tab].toLowerCase()}`, 'Créez votre premier document : toutes les mentions légales sont ajoutées pour vous.', `<button class="btn" data-act="newFact" data-doc="${tab === 'avoir' ? 'facture' : tab}">+ Créer</button>`)}</div>`;
  },
  after(params) { if (params.new) { history.replaceState(null, '', '#/factures'); Fact.form({}); } },
};
Actions.newFact = el => Fact.form({ doc: el.dataset.doc || 'facture' });
Actions.editFact = el => {
  const f = Store.c.factures.find(x => x.id === el.dataset.id);
  if (f.statut !== 'brouillon' && f.doc !== 'devis') {
    UI.modal({ titre: `${DOCS[f.doc || 'facture']} ${f.numero}`, large: true, body: `<div class="inv-preview">${Fact.html(f)}</div>`,
      footer: `<p class="muted small">Une facture validée ne se modifie plus : faites un avoir pour la corriger.</p><span class="spacer"></span><button class="btn ghost" data-act="einvoice" data-id="${f.id}">Facture électronique (XML)</button><button class="btn ghost" data-act="printFact" data-id="${f.id}">Imprimer / PDF</button><button class="btn" data-act="closeModal">Fermer</button>` });
    return;
  }
  Fact.form(U.clone(f));
};
Actions.addLigne = () => { const form = document.getElementById('fForm'); const tb = form.querySelector('#lignes'); tb.insertAdjacentHTML('beforeend', form._tpl({ desc: '', qte: 1, pu: '', tva: P.hasTva() ? 20 : 0, cat: Fact.defaultCat() }, tb.children.length)); form._maj(); };
Actions.rmLigne = el => { const form = document.getElementById('fForm'); if (form.querySelectorAll('#lignes tr').length > 1) el.closest('tr').remove(); form._maj(); };
Actions.saveFact = el => {
  const form = document.getElementById('fForm'); const f = Fact.lire(form);
  if (!f.client.nom) { UI.toast('Indiquez le client.', 'error'); return; }
  f.lignes = f.lignes.filter(l => l.desc.trim() || l.pu);
  if (!f.lignes.length) { UI.toast('Ajoutez au moins une ligne.', 'error'); return; }
  const st = el.dataset.st;
  if (st === 'emise' && f.statut === 'brouillon') {
    // contrôle de chronologie
    const last = Store.c.factures.filter(x => (x.doc || 'facture') === f.doc && x.numero && x.statut !== 'brouillon').sort((a, b) => b.date.localeCompare(a.date))[0];
    if (last && f.doc !== 'devis' && f.date < last.date) { UI.toast(`La date doit être postérieure au ${U.dfr(last.date)} (dernier document ${last.numero}) : la numérotation doit rester chronologique.`, 'error', 7000); return; }
    f.numero = Fact.numero(f.doc, f.date); f.statut = 'emise';
  } else if (st === 'brouillon' && f.statut === 'brouillon') f.statut = 'brouillon';
  const c = Store.c;
  if (!f.id) { f.id = U.uid(); c.factures.push(f); } else c.factures[c.factures.findIndex(x => x.id === f.id)] = f;
  Store.save(); UI.close(); UI.toast(f.numero ? `${DOCS[f.doc]} ${f.numero} enregistré(e).` : 'Brouillon enregistré.'); UI.go('#/factures?doc=' + f.doc);
};
Actions.delFact = () => { const f = document.getElementById('fForm')._f; UI.confirm('Supprimer ce brouillon ?', () => { Store.c.factures = Store.c.factures.filter(x => x.id !== f.id); Store.save(); UI.refresh(); }); };
Actions.printFact = el => { const f = Store.c.factures.find(x => x.id === el.dataset.id); UI.printHtml(`${DOCS[f.doc || 'facture']} ${f.numero || ''}`, Fact.html(f)); };
Actions.dupFact = el => { const f = U.clone(Store.c.factures.find(x => x.id === el.dataset.id)); delete f.id; delete f.numero; f.statut = 'brouillon'; f.date = U.today(); f.echeance = Fact.echeance(f.date); if (f.doc === 'avoir') f.doc = 'facture'; f.avoir = false; Fact.form(f); };
Actions.devis2fact = el => { const d = Store.c.factures.find(x => x.id === el.dataset.id); d.statut = 'accepte'; Store.save(); const f = U.clone(d); delete f.id; delete f.numero; f.doc = 'facture'; f.statut = 'brouillon'; f.date = U.today(); f.echeance = Fact.echeance(f.date); f.notes = (f.notes ? f.notes + '\n' : '') + `Selon devis ${d.numero}.`; Fact.form(f); };
Actions.avoirFact = el => { const o = Store.c.factures.find(x => x.id === el.dataset.id); const f = U.clone(o); delete f.id; delete f.numero; f.doc = 'avoir'; f.avoir = true; f.statut = 'brouillon'; f.date = U.today(); f.echeance = U.today(); f.factureOrigine = o.id; f.notes = `Avoir sur la facture ${o.numero} du ${U.dfr(o.date)}.`; Fact.form(f); };
Actions.payFact = el => {
  const f = Store.c.factures.find(x => x.id === el.dataset.id);
  const reste = U.r2(Engine.factureTotaux(f).ttc - Engine.facturePaye(f));
  UI.modal({ titre: `Encaisser la facture ${f.numero}`, body: `<form id="payForm" class="form"><div class="grid2">
      <label>Date du paiement<input type="date" name="date" value="${U.today()}"></label>
      <label>Montant reçu (€)<input name="montant" inputmode="decimal" value="${U.nb(reste).replace(/\s/g, '')}"></label>
      <label>Mode de paiement<select name="paiement">${Object.entries(MODES_PAIEMENT).map(([k, v]) => `<option value="${k}" ${k === 'virement' ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <p class="hint">Une recette « Paiement de facture client » sera créée automatiquement. Si ce paiement figure déjà dans un relevé importé, supprimez la ligne importée en double.</p></form>`,
    footer: `<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="payOk">Enregistrer le paiement</button>`,
    onOpen: m => m.querySelector('#payOk').onclick = () => {
      const d = UI.formData(m.querySelector('#payForm')); const mt = U.r2(U.num(d.montant));
      if (!mt) return;
      Store.c.operations.push({ id: U.uid(), date: d.date, type: f.avoir ? 'depense' : 'recette', libelle: `Paiement facture ${f.numero}`, tiers: f.client.nom, ttc: Math.abs(mt), cat: 'encaissement_client', tauxTva: 0, paiement: d.paiement, ref: f.numero, factureId: f.id });
      if (Math.abs(reste - mt) < 0.01) f.statut = 'payee';
      Store.save(); UI.close(); UI.toast('Paiement enregistré.'); UI.refresh();
    } });
};

/* =================== IMMOBILISATIONS =================== */
Pages.immos = {
  titre: 'Immobilisations et amortissements', menu: 'Immobilisations',
  visible: () => !P.isMicro(),
  aide: `<p>Un achat <b>durable de plus de 500 € HT</b> (ordinateur, véhicule, machine, mobilier) ne se déduit pas en une fois : il est <b>amorti</b> sur sa durée d'utilisation.</p>
    <p>Quand vous saisissez une dépense dans une catégorie « Investissement », elle apparaît ici automatiquement et l'amortissement est calculé au jour près (prorata temporis).</p>
    <p>Vous pouvez aussi ajouter un bien acheté avant d'utiliser le site, ou apporté par vous (bouton « Ajouter un bien existant »).</p>
    <p><b>Durées usuelles :</b> informatique 3 ans, logiciel 1 à 3 ans, véhicule 4-5 ans, mobilier 10 ans, matériel 5-10 ans, agencements 10 ans.</p>`,
  render() {
    const exo = Store.exo(); const list = Engine.immobilisations();
    return `<div class="toolbar"><button class="btn" data-act="newImmo">+ Ajouter un bien existant</button><button class="btn ghost" data-act="newOp" data-type="depense">+ Nouvel achat (dépense)</button></div>
      <div class="card flush">${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Bien</th><th>Mise en service</th><th class="num">Valeur</th><th>Durée</th><th class="num">Dotation ${exo.label}</th><th class="num">Cumul amorti</th><th class="num">Valeur nette</th><th></th></tr></thead><tbody>
      ${list.map(im => `<tr><td>${U.esc(im.libelle)}<small>${U.esc(CAT[im.cat].label)}</small></td><td>${U.dfr(im.date)}</td><td class="num">${U.eur(im.base)}</td><td>${im.duree} an(s)</td>
        <td class="num"><b>${U.eur(Engine.dotation(im, exo.debut, exo.fin))}</b></td><td class="num">${U.eur(Engine.amortCumul(im, exo.fin))}</td><td class="num">${U.eur(im.base - Engine.amortCumul(im, exo.fin))}</td>
        <td class="nowrap"><button class="btn small ghost" data-act="planImmo" data-id="${im.id}">Plan</button>${im.manuel ? `<button class="icon-btn" data-act="delImmo" data-id="${im.id}" aria-label="Supprimer">🗑</button>` : `<button class="btn small ghost" data-act="editOp" data-id="${im.opId}">Modifier</button>`}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4">Total</td><td class="num"><b>${U.eur(U.sum(list, im => Engine.dotation(im, exo.debut, exo.fin)))}</b></td><td colspan="3"></td></tr></tfoot></table></div>`
      : UI.empty('Aucune immobilisation', 'Vos achats d\'investissement (ordinateur, véhicule…) apparaîtront ici avec leur amortissement calculé automatiquement.')}</div>`;
  },
};
Actions.planImmo = el => {
  const im = Engine.immobilisations().find(x => x.id === el.dataset.id);
  UI.modal({ titre: 'Plan d\'amortissement : ' + im.libelle, body: `<p>Valeur : <b>${U.eur(im.base)}</b> · Linéaire sur ${im.duree} an(s) · Mise en service le ${U.dfr(im.date)}</p>
    <table class="tbl"><thead><tr><th>Exercice</th><th class="num">Dotation</th><th class="num">Cumul</th><th class="num">Valeur nette</th></tr></thead><tbody>${Engine.planAmort(im).map(r => `<tr><td>${r.exo.label}</td><td class="num">${U.eur(r.dotation)}</td><td class="num">${U.eur(r.cumul)}</td><td class="num">${U.eur(r.vnc)}</td></tr>`).join('')}</tbody></table>`,
    footer: '<button class="btn" data-act="closeModal">Fermer</button>' });
};
Actions.newImmo = () => {
  const cats = CATEGORIES.filter(c => c.kind === 'immo');
  UI.modal({ titre: 'Ajouter un bien existant', body: `<form id="imForm" class="form"><div class="grid2">
    <label class="span2">Désignation<input name="libelle" required></label>
    <label>Type de bien<select name="cat">${cats.map(c => `<option value="${c.id}">${U.esc(c.label)}</option>`).join('')}</select></label>
    <label>Date d'acquisition / mise en service<input type="date" name="date" value="${Store.exo().debut}"></label>
    <label>Valeur d'origine (€ HT, ou TTC si TVA non récupérée)<input name="base" inputmode="decimal"></label>
    <label>Durée (années)<input name="duree" inputmode="numeric" value="3"></label></div>
    <p class="hint">Le bien est enregistré comme un apport (${P.isSociete() ? 'compte courant d\'associé' : 'compte de l\'exploitant'}). S'il a été payé par le compte bancaire de l'entreprise, saisissez plutôt une dépense.</p></form>`,
    footer: '<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="imOk">Ajouter</button>',
    onOpen: m => {
      m.querySelector('[name=cat]').onchange = e => { m.querySelector('[name=duree]').value = CAT[e.target.value].duree; };
      m.querySelector('#imOk').onclick = () => {
        const d = UI.formData(m.querySelector('#imForm'));
        if (!d.libelle || !U.num(d.base)) { UI.toast('Désignation et valeur obligatoires.', 'error'); return; }
        Store.c.immos.push({ id: U.uid(), libelle: d.libelle, cat: d.cat, date: d.date, base: U.num(d.base), duree: U.num(d.duree) || 3 });
        Store.save(); UI.close(); UI.refresh();
      };
    } });
};
Actions.delImmo = el => UI.confirm('Supprimer ce bien ?', () => { Store.c.immos = Store.c.immos.filter(i => i.id !== el.dataset.id); Store.save(); UI.refresh(); });

/* =================== RELANCES DE FACTURES IMPAYÉES =================== */
const Relance = {
  /* 3 niveaux : rappel courtois, relance ferme, mise en demeure */
  texte(f, niveau) {
    const i = Store.info; const t = Engine.factureTotaux(f);
    const reste = U.r2(t.ttc - Engine.facturePaye(f));
    const pro = !!(f.client.siren || f.client.tvaIntra); // indemnité de 40 € : clients professionnels seulement
    const avant = (f.relances || []).slice(-1)[0];
    const ref = `la facture n° ${f.numero} du ${U.dfr(f.date)}, d'un montant de ${U.eur(t.ttc)} TTC, échue le ${U.dfr(f.echeance)}`;
    const paie = i.iban ? `\n\nRèglement par virement : IBAN ${i.iban}${i.bic ? ' — BIC ' + i.bic : ''} (référence ${f.numero}).` : '';
    const sign = `\n\nCordialement,\n${i.nom}${i.tel ? '\n' + i.tel : ''}${i.email ? '\n' + i.email : ''}`;
    const penal = pro ? `\n\nNous vous rappelons qu'en application de l'article L441-10 du Code de commerce, tout retard de paiement entraîne des pénalités de retard ainsi qu'une indemnité forfaitaire de 40 € pour frais de recouvrement.` : '';
    if (niveau === 1) return {
      objet: `Rappel — facture ${f.numero} en attente de règlement`,
      corps: `Bonjour,\n\nSauf erreur de notre part, ${ref}, n'a pas encore été réglée. Le montant restant dû est de ${U.eur(reste)}.\n\nPourriez-vous procéder au règlement dans les meilleurs délais ? Si le paiement a été effectué entre-temps, merci de ne pas tenir compte de ce message.${paie}${sign}` };
    if (niveau === 2) return {
      objet: `Deuxième relance — facture ${f.numero} impayée`,
      corps: `Bonjour,\n\nMalgré notre précédente relance${avant ? ' du ' + U.dfr(avant) : ''}, ${ref}, reste impayée. Le montant restant dû est de ${U.eur(reste)}.\n\nNous vous remercions de bien vouloir régulariser cette situation sous 8 jours.${penal}${paie}${sign}` };
    return {
      objet: `Mise en demeure de payer — facture ${f.numero}`,
      corps: `${f.client.nom}\n\nObjet : mise en demeure de payer\n\nMadame, Monsieur,\n\nMalgré nos relances, ${ref}, reste impayée à ce jour pour un montant de ${U.eur(reste)}.\n\nPar la présente, nous vous mettons en demeure de régler cette somme dans un délai de 8 jours à compter de la réception de ce courrier. À défaut, nous engagerons sans autre avis une procédure de recouvrement (injonction de payer), dont les frais seront à votre charge.${penal}${paie}\n\nFait le ${U.dfr(U.today())}.${sign}` };
  },
  ouvrir(f, niveau) {
    const n = niveau || Math.min(3, (f.relances || []).length + 1);
    const tx = Relance.texte(f, n);
    const noms = { 1: 'Rappel courtois', 2: 'Relance ferme', 3: 'Mise en demeure' };
    UI.modal({ titre: `Relancer ${f.client.nom} — facture ${f.numero}`, large: true,
      body: `<div class="seg">${[1, 2, 3].map(k => `<a href="#" data-act="relanceNiv" data-id="${f.id}" data-n="${k}" class="${k === n ? 'on' : ''}">${k}. ${noms[k]}</a>`).join('')}</div>
        ${(f.relances || []).length ? `<p class="muted small">Déjà relancée ${f.relances.length} fois (dernière fois le ${U.dfr(f.relances[f.relances.length - 1])}).</p>` : ''}
        <form id="relForm" class="form">
          <label>Destinataire<input name="a" type="email" value="${U.esc(f.client.email || '')}" placeholder="adresse e-mail du client"></label>
          <label>Objet<input name="objet" value="${U.esc(tx.objet)}"></label>
          <label>Message<textarea name="corps" rows="14">${U.esc(tx.corps)}</textarea></label>
        </form>
        ${n === 3 ? '<p class="hint">Une mise en demeure s\'envoie de préférence par <b>lettre recommandée avec accusé de réception</b> : imprimez-la et joignez une copie de la facture. C\'est le préalable à une injonction de payer (formulaire Cerfa 12948 auprès du tribunal).</p>' : '<p class="hint">Le message est modifiable. Envoyez-le depuis votre messagerie, puis la relance est notée sur la facture.</p>'}`,
      footer: `<button class="btn ghost" data-act="closeModal">Annuler</button><span class="spacer"></span><button class="btn ghost" id="relCopy">Copier le texte</button>${n === 3 ? '<button class="btn ghost" id="relPrint">Imprimer</button>' : ''}<button class="btn" id="relMail">Ouvrir ma messagerie</button>`,
      onOpen: m => {
        const lire = () => UI.formData(m.querySelector('#relForm'));
        const noter = () => { f.relances = (f.relances || []).concat(U.today()); Store.save(); };
        m.querySelector('#relCopy').onclick = () => { const d = lire(); navigator.clipboard.writeText(`${d.objet}\n\n${d.corps}`).then(() => { noter(); UI.toast('Texte copié : collez-le dans votre e-mail. Relance notée.'); UI.close(); UI.refresh(); }, () => UI.toast('Copie impossible ici : sélectionnez le texte à la main.', 'error')); };
        m.querySelector('#relMail').onclick = () => { const d = lire(); location.href = `mailto:${encodeURIComponent(d.a || '')}?subject=${encodeURIComponent(d.objet)}&body=${encodeURIComponent(d.corps)}`; noter(); UI.toast('Relance notée sur la facture.'); UI.close(); UI.refresh(); };
        const pr = m.querySelector('#relPrint');
        if (pr) pr.onclick = () => { const d = lire(); const w = window.open('', '_blank'); if (!w) { UI.toast('Autorisez les fenêtres pour imprimer.', 'error'); return; } w.document.write(`<!doctype html><meta charset="utf-8"><title>${U.esc(d.objet)}</title><body style="font:14px/1.6 Georgia,serif;max-width:640px;margin:40px auto;white-space:pre-wrap">${U.esc(Store.info.nom)}\n${U.esc(Store.info.adresse || '')} ${U.esc(Store.info.cp || '')} ${U.esc(Store.info.ville || '')}\n\n${U.esc(d.corps)}</body>`); w.document.close(); w.print(); noter(); UI.close(); UI.refresh(); };
      } });
  },
};
Actions.relanceFact = el => Relance.ouvrir(Store.c.factures.find(x => x.id === el.dataset.id));
Actions.relanceNiv = el => { UI.close(); Relance.ouvrir(Store.c.factures.find(x => x.id === el.dataset.id), Number(el.dataset.n)); };

/* =================== FRAIS KILOMÉTRIQUES =================== */
const FraisKm = {
  /* Montant annuel du barème pour une distance totale */
  bareme(km, cv, elec) {
    const t = BAREME_KM.voiture[Math.min(7, Math.max(3, cv))].find(([max]) => km <= max);
    return U.r2((km * t[1] + t[2]) * (elec ? BAREME_KM.electrique : 1));
  },
  /* Kilomètres déjà comptés dans l'année civile (même véhicule) */
  dejaFaits(annee, cv, elec, sauf) {
    return U.sum(Store.c.operations.filter(o => o.cat === 'ik' && o.km && o.id !== sauf && o.date.slice(0, 4) === annee && Number(o.cv) === cv && !!o.elec === elec), o => Number(o.km));
  },
  /* Le barème n'est pas linéaire : on calcule la différence entre le cumul avant et après le trajet */
  montant(date, km, cv, elec) {
    const avant = FraisKm.dejaFaits(date.slice(0, 4), cv, elec);
    return { avant, montant: U.r2(FraisKm.bareme(avant + km, cv, elec) - FraisKm.bareme(avant, cv, elec)) };
  },
};
Actions.fraisKm = () => {
  const der = Store.c.operations.filter(o => o.cat === 'ik' && o.cv).sort((a, b) => b.date.localeCompare(a.date))[0];
  UI.modal({ titre: 'Frais kilométriques', body: `<form id="ikForm" class="form">
      <p class="muted">Vous utilisez votre voiture personnelle pour l'activité ? Les trajets professionnels se déduisent au <b>barème fiscal ${BAREME_KM.annee}</b>. Le calcul tient compte des kilomètres déjà saisis dans l'année.</p>
      <div class="grid2">
        <label>Date<input type="date" name="date" value="${U.today()}"></label>
        <label>Kilomètres (aller-retour)<input name="km" inputmode="decimal" placeholder="ex. 84"></label>
        <label class="span2">Trajet / motif<input name="libelle" placeholder="ex. Rendez-vous client Dupont, Lyon"></label>
        <label>Puissance fiscale<select name="cv">${[3, 4, 5, 6, 7].map(c => `<option value="${c}" ${(der ? Number(der.cv) : 5) === c ? 'selected' : ''}>${c === 3 ? '3 CV et moins' : c === 7 ? '7 CV et plus' : c + ' CV'}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" name="elec" ${der && der.elec ? 'checked' : ''}> Voiture 100 % électrique (+20 %)</label>
      </div>
      <div class="ik-res"><span id="ikDetail" class="muted small">Indiquez la distance.</span><b id="ikMontant">0,00 €</b></div>
      <p class="hint">Le barème couvre carburant, assurance, entretien et usure : ne déduisez pas en plus ces frais pour cette voiture. Gardez une trace des trajets (agenda, rendez-vous). Remboursez-vous ce montant par virement depuis le compte professionnel.</p>
    </form>`,
    footer: `<button class="btn ghost" data-act="closeModal">Annuler</button><button class="btn" id="ikOk">Enregistrer la dépense</button>`,
    onOpen: m => {
      const form = m.querySelector('#ikForm');
      const calc = () => {
        const d = UI.formData(form); const km = Math.max(0, U.num(d.km)); const cv = Number(d.cv); const elec = !!form.elec.checked;
        if (!km || !d.date) { m.querySelector('#ikMontant').textContent = U.eur(0); return null; }
        const r = FraisKm.montant(d.date, km, cv, elec);
        m.querySelector('#ikMontant').textContent = U.eur(r.montant);
        m.querySelector('#ikDetail').textContent = `${U.nb(km, 0)} km · déjà ${U.nb(r.avant, 0)} km en ${d.date.slice(0, 4)} avec ce véhicule`;
        return { d, km, cv, elec, r };
      };
      form.addEventListener('input', calc); form.addEventListener('change', calc);
      m.querySelector('#ikOk').onclick = () => {
        const x = calc();
        if (!x) { UI.toast('Indiquez la date et le nombre de kilomètres.', 'error'); return; }
        if (x.km > 2000) { UI.toast('Plus de 2 000 km pour un seul trajet : vérifiez la distance.', 'error'); return; }
        Store.upsertOp({ date: x.d.date, type: 'depense', libelle: 'Indemnités km — ' + (x.d.libelle || 'trajet professionnel') + ` (${U.nb(x.km, 0)} km)`, ttc: x.r.montant, cat: 'ik', tauxTva: 0, paiement: 'virement', km: x.km, cv: x.cv, elec: x.elec });
        UI.close(); UI.toast(`Frais kilométriques enregistrés : ${U.eur(x.r.montant)}.`); UI.refresh();
      };
      setTimeout(() => form.km.focus(), 50);
    } });
};
