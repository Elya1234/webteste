import { typeVendeur } from './vendeur.js';
// Classement de chaque piste en trois niveaux, avec une probabilité d'accepter une pompe à chaleur :
//   « sur »         très probable : à traiter en premier
//   « secondaire »  possible, mais moins chaud ou plus long à décider
//   « impossible »  PAC déjà là, autre chauffage, refus, pas de place, opposition…
// Le calcul combine ce que les robots ont trouvé ET ce que vous notez dans la fiche client (situation).

const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Questions de la fiche « Situation ». Chaque réponse modifie la probabilité (pts) ou rend la piste impossible. */
export const QUESTIONS = {
  interet: { label: 'Intérêt', options: {
    tres: ['Très intéressé, veut un devis', 30], relancer: ['À relancer / réfléchit', 5], froid: ['Peu intéressé', -20], non: ['Pas intéressé (refus)', 'impossible'] } },
  occupant: { label: 'Qui est-ce ?', options: {
    proprio: ['Propriétaire occupant', 12], bailleur: ['Propriétaire bailleur', 8], acquereur: ['Acquéreur (achat en cours)', 15],
    syndic: ['Syndic / copropriété', -10], locataire: ['Locataire', -25], locataire_refus: ['Locataire, propriétaire refuse', 'impossible'] } },
  revenus: { label: 'Revenus (MaPrimeRénov’)', options: {
    tres_modestes: ['Très modestes (bleu)', 15], modestes: ['Modestes (jaune)', 12], intermediaires: ['Intermédiaires (violet)', 4], superieurs: ['Supérieurs (rose)', -5] } },
  chauffage: { label: 'Chauffage actuel (confirmé)', options: {
    fioul: ['Fioul', 10], gpl: ['GPL / propane', 10], gaz: ['Gaz', 0], electrique: ['Électrique', -15], bois: ['Bois', -20],
    pac: ['Pompe à chaleur déjà installée', 'impossible'], urbain: ['Réseau de chaleur urbain', 'impossible'] } },
  chaudiere: { label: 'État de la chaudière', options: {
    panne: ['En panne / à bout', 25], vieille: ['Plus de 15 ans', 12], moyenne: ['5 à 15 ans', 0], recente: ['Moins de 5 ans', -25] } },
  emetteurs: { label: 'Émetteurs', options: {
    radiateurs: ['Radiateurs à eau', 6], plancher: ['Plancher chauffant', 8], convecteurs: ['Convecteurs électriques', -5], aucun: ['Rien (à créer)', -10] } },
  delai: { label: 'Délai du projet', options: {
    urgent: ['Urgent (moins de 3 mois)', 20], six_mois: ['Dans les 6 mois', 10], an: ['Dans plus d’un an', -10], aucun: ['Aucun projet', -20] } },
  exterieur: { label: 'Place pour l’unité extérieure', options: {
    oui: ['Oui', 5], verifier: ['À vérifier', 0], difficile: ['Difficile (bruit, ABF, copro)', -15], non: ['Impossible', 'impossible'] } },
  vendeur: { label: 'Annonce publiée par', options: {
    particulier: ['Particulier (son propre numéro)', 15], agence: ['Agence / mandataire', 0] } },
  budget: { label: 'Financement', options: {
    ok: ['Budget prêt', 10], aides: ['Seulement avec les aides', 0], credit: ['Besoin d’un crédit / éco-PTZ', -3], aucun: ['Pas de budget du tout', -25] } },
};

export const NIVEAUX = { prioritaire: '🔥 Prioritaire', sur: '✅ Sûr', annonce: '🏢 Annonce agence / sans numéro', secondaire: '🟡 Secondaire', impossible: '⛔ Impossible' };
export const ORDRE = ['prioritaire', 'sur', 'annonce', 'secondaire', 'impossible'];


/** Qui publie l'annonce, et le numéro est-il personnel ? */
export function vendeur(lead) {
  const d = lead.data || {}, q = lead.qualif || {}, a = d.annonceTrouvee || {};
  const annonce = !!(d.annonce || a.url || lead.contact?.annonce);
  const host = (() => { try { return new URL(a.url || lead.contact?.annonce || lead.url || '').hostname; } catch { return ''; } })();
  const texte = annonce ? `${a.titre || ''} ${a.extrait || ''} ${d.annonce ? `${lead.title} ${lead.text}` : ''}` : `${lead.title} ${lead.text}`;
  const auto = typeVendeur({ texte, host, nom: a.vendeur_nom || d.vendeur_nom || '' });
  // Votre choix dans la fiche l'emporte toujours
  const type = q.vendeur === 'particulier' ? 'particulier' : q.vendeur === 'agence' ? 'pro' : auto.type;
  const preuves = q.vendeur ? ['indiqué par vous dans la fiche'] : auto.preuves;
  const phones = [...(lead.contacts?.telephones || []), ...(q.vendeur === 'particulier' && lead.contact?.telephone ? [lead.contact.telephone] : [])];
  const particulier = type === 'particulier', agence = type === 'pro';
  const mobile = phones.some(p => /^0[67]/.test(String(p).replace(/\D/g, '').replace(/^33/, '0')));
  const numeroPerso = phones.length > 0 && (particulier || (mobile && !agence));
  return { annonce, particulier, agence, type, preuves, numeroPerso, phones };
}

/** Calcule { niveau, proba, motifs } pour une piste. */
export function computeTier(lead) {
  const d = lead.data || {}, q = lead.qualif || {}, v = lead.verification || {};
  const motifs = [];
  const impossible = m => ({ niveau: 'impossible', proba: 0, motifs: [m, ...motifs] });

  // 1. Impossibles « durs »
  if (lead.status === 'perdu') return impossible('Marquée perdue');
  if (v.statut === 'exclu') return impossible(v.motif || 'Écartée par le contrôle (PAC ou autre chauffage)');
  if (/opposition enregistree/.test(strip(lead.notes))) return impossible('La personne ne veut plus être contactée');
  for (const [k, Q] of Object.entries(QUESTIONS)) {
    const o = Q.options[q[k]];
    if (o && o[1] === 'impossible') return impossible(`${Q.label} : ${o[0]}`);
  }
  const energy = strip(d.type_energie_principale_chauffage);
  if (lead.kind === 'bien' && energy && !/fioul|gaz|gpl|propane|butane|charbon/.test(energy) && !q.chauffage) {
    if (/pac/.test(energy)) return impossible('Déjà chauffé par pompe à chaleur');
  }
  if (lead.status === 'gagne') return { niveau: 'sur', proba: 100, motifs: ['Gagné : chantier signé'] };
  const tDpe = Date.parse(d.date_etablissement_dpe || '');
  if (!q.chauffage && !Number.isNaN(tDpe) && Date.now() - tDpe > 3 * 31557600000) motifs.push(`⚠️ Diagnostic de ${new Date(tDpe).getFullYear()} : vérifier qu’aucune PAC n’a été posée depuis`);

  // 2. Base selon l'origine
  let p;
  const gen = strip(`${d.type_generateur_chauffage_principal || ''} ${(d.documents || []).map(x => x.generateur).join(' ')}`);
  const label = d.etiquette_dpe;
  const fioul = /fioul|gpl|propane|butane|charbon/.test(energy);
  const passoire = ['F', 'G'].includes(label);
  if (lead.consent) { p = 80; motifs.push('A demandé lui-même à être recontacté'); }
  else if (lead.kind === 'demande') {
    p = Math.round((lead.score || 0) * 0.65);
    motifs.push(lead.score >= 70 ? 'Demande publique avec forte intention' : 'Demande publique, intention moyenne');
  } else if (d.kind === 'tertiaire') { p = 30; motifs.push('Local professionnel : décision plus longue'); }
  else if (d.kind === 'immeuble') {
    const copro = d.numero_immatriculation_copropriete || d.n_immatriculation_copro;
    p = copro ? 25 : 45;
    motifs.push(copro ? 'Immeuble en copropriété : vote en assemblée générale, décision longue' : 'Immeuble sans copropriété : un seul propriétaire décide');
    if (fioul) { p += 10; motifs.push('Chaufferie au fioul : remplacement très aidé'); }
  } else {
    p = fioul ? (passoire ? 55 : 45) : (passoire ? 40 : 25);
    motifs.push(`Maison chauffée au ${fioul ? (energy.includes('fioul') ? 'fioul' : 'gaz en citerne') : 'gaz'}${passoire ? `, classée ${label} (passoire)` : label ? `, classée ${label}` : ''}`);
  }
  if (d.audit || (d.documents || []).some(x => x.type === 'Audit énergétique')) {
    p += 12; motifs.push('En vente avec audit : l’acheteur a déjà un plan de travaux');
  }
  if (d.annonce) { p += 5; motifs.push('Annonce immobilière en cours'); }
  if (d.annonceTrouvee?.url) { p += 4; motifs.push(`Annonce de vente retrouvée${d.annonceTrouvee.particulier ? ' (vendeur particulier)' : ''}`); }
  if (lead.contacts?.telephones?.length) { p += 6; motifs.push('☎ Numéro publié par la personne elle-même'); }

  // 3. Signaux techniques et réglementaires
  if (/avant 19|1976|1981|1991|standard|classique/.test(gen)) { p += 8; motifs.push('Chaudière ancienne'); }
  else if (/condensation.*(2015|apres)|apres 2015/.test(gen)) { p -= 12; motifs.push('Chaudière récente (après 2015) : moins pressé'); }
  if (label === 'G') { p += 6; motifs.push('Classé G : interdit à la location depuis 2025'); }
  else if (label === 'F') { p += 4; motifs.push('Classé F : interdit à la location en 2028'); }
  if (v.statut === 'confirme') p += 4;
  if (v.statut === 'a_verifier') { p -= 8; motifs.push('Chauffage à vérifier'); }

  // 4. Signaux repérés dans le texte d'une demande ou d'une annonce
  const t = strip(`${lead.title} ${lead.text}`);
  if (lead.kind === 'demande' || d.annonce) {
    if (/en panne|ne marche plus|a bout|hs\b/.test(t)) { p += 15; motifs.push('Panne mentionnée'); }
    if (/\blocataire\b/.test(t)) { p -= 20; motifs.push('Se dit locataire'); }
    if (/proprietaire|on vient d.acheter|nous avons achete/.test(t)) { p += 8; motifs.push('Propriétaire'); }
    if (/deja (une |eu une )?(pac|pompe a chaleur)|j.ai une pac|avons une pac/.test(t)) return impossible('Possède déjà une pompe à chaleur');
  }

  // 5. Fiche client remplie par vous : c'est ce qui pèse le plus
  let qualified = 0;
  for (const [k, Q] of Object.entries(QUESTIONS)) {
    const o = Q.options[q[k]];
    if (!o) continue;
    qualified++;
    p += o[1];
    motifs.push(`${Q.label} : ${o[0]}`);
  }
  if (q.occupant === 'bailleur' && passoire) { p += 8; motifs.push('Bailleur d’un logement F/G : obligé de rénover pour louer'); }
  if (lead.contact?.accord) { p += 5; motifs.push('Accord pour être rappelé'); }

  let proba = Math.max(1, Math.min(99, Math.round(p)));
  // Vendeur particulier qui a mis son propre numéro (ou demande publique avec numéro) : tout en haut, presque sûr
  const v2 = vendeur(lead);
  if (d.forcePrioritaire) {
    motifs.unshift(`⭐ Mise en prioritaire par vous${lead.source === 'web' && lead.kind === 'demande' ? ' (page d’un professionnel : contact entre pros)' : ''}`);
    return { niveau: 'prioritaire', proba: Math.max(proba, 95), motifs, qualifiee: qualified };
  }
  if (lead.consent || (lead.contact?.accord && (lead.contact?.telephone || lead.contact?.email))) {
    motifs.unshift(lead.consent ? '🔥 A demandé lui-même à être rappelé (formulaire)' : '🔥 D’accord pour être appelé : numéro dans la fiche');
    return { niveau: 'prioritaire', proba: Math.max(proba, 95), motifs, qualifiee: qualified };
  }
  if ((v2.annonce && v2.numeroPerso) || (lead.kind === 'demande' && v2.phones.length)) {
    motifs.unshift(lead.kind === 'demande' ? '🔥 A publié sa demande avec son numéro personnel' : '🔥 Vendeur particulier avec son numéro personnel dans l’annonce');
    return { niveau: 'prioritaire', proba: Math.max(proba, 95 + Math.min(4, Math.round((proba - 50) / 10))), motifs, qualifiee: qualified };
  }
  if (v2.annonce && !lead.consent && !lead.contact?.accord) {
    motifs.unshift(v2.agence ? '🏢 Annonce d’agence : passer par l’agence' : '🏷️ Annonce sans numéro personnel');
    // Particulier : mis en avant SEULEMENT si le chauffage gaz / fioul est confirmé (sinon il a peut-être déjà une PAC)
    if (v2.particulier && v.statut !== 'confirme' && !q.chauffage) { motifs.unshift('❔ Chauffage non vérifié : il a peut-être déjà une pompe à chaleur'); return { niveau: 'secondaire', proba: Math.min(proba, 40), motifs, qualifiee: qualified }; }
    if (v2.particulier) { motifs.unshift('👤 Particulier qui vend lui-même'); return { niveau: 'annonce', proba: Math.max(60, Math.min(85, proba)), motifs, qualifiee: qualified }; }
    if (proba >= 30) return { niveau: 'annonce', proba: Math.max(55, Math.min(80, proba)), motifs, qualifiee: qualified };
  }
  // Sans fiche remplie, on reste prudent : « sûr » demande des signaux forts
  const seuil = qualified >= 3 ? 60 : 65;
  // « Impossible » est réservé aux vrais blocages (ci-dessus) : une piste peu probable reste « secondaire ».
  const niveau = proba >= seuil ? 'sur' : 'secondaire';
  return { niveau, proba, motifs, qualifiee: qualified };
}
