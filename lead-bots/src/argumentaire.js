// Argumentaire de chaque piste : points faibles du logement, arguments pour convaincre et petit texte prêt à dire / écrire.
// Tout est calculé à partir des données publiques (DPE / audit / annonce) et de la fiche client. Les chiffres sont des
// ESTIMATIONS (ordre de grandeur) : ils servent à ouvrir la discussion, le devis les remplace.

const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const euros = n => `${Math.round(n / 50) * 50 >= 1000 ? (Math.round(n / 50) * 50).toLocaleString('fr-FR') : Math.round(n / 10) * 10} €`;

// Part de la facture de chauffage économisée en passant à une PAC air-eau (ordre de grandeur, COP ≈ 3)
const GAIN = { fioul: 0.65, gpl: 0.65, gaz: 0.5 };

export function energieDe(d) {
  const e = strip(d.type_energie_principale_chauffage);
  return /fioul|mazout/.test(e) ? 'fioul' : /gpl|propane|butane/.test(e) ? 'gpl' : /gaz/.test(e) ? 'gaz' : /electri/.test(e) ? 'electrique' : e ? 'autre' : null;
}

/** Âge approximatif de la chaudière à partir du libellé ADEME (« Chaudière fioul standard 1991-2015 »…). */
export function ageChaudiere(gen) {
  const g = strip(gen);
  if (!g) return null;
  if (/avant 19(70|80|91)|1976|1981|1985/.test(g)) return { texte: 'de plus de 35 ans', vieille: true };
  if (/1991-2015|1991|1981-1990/.test(g)) return { texte: 'de 10 à 35 ans', vieille: true };
  if (/apres 2015|2016|2020/.test(g)) return { texte: 'de moins de 10 ans', vieille: false };
  if (/standard|classique/.test(g)) return { texte: 'ancienne', vieille: true };
  return null;
}

export function argumentaire(l) {
  const d = l.data || {};
  const q = l.qualif || {};
  const en = energieDe(d) || (q.chauffage && ['fioul', 'gpl', 'gaz'].includes(q.chauffage) ? q.chauffage : null);
  const lab = d.etiquette_dpe || d.classe_bilan_dpe || null;
  const surf = Math.round(Number(d.surface_habitable_logement || d.surface_habitable_immeuble || 0)) || null;
  const type = d.kind === 'immeuble' || d.type_batiment === 'immeuble' ? 'immeuble' : d.kind === 'tertiaire' ? 'local' : d.type_batiment === 'appartement' ? 'appartement' : 'maison';
  const gen = d.type_generateur_chauffage_principal || (d.documents || []).map(x => x.generateur).find(Boolean) || '';
  const age = q.chaudiere === 'panne' ? { texte: 'en panne', vieille: true } : q.chaudiere === 'vieille' ? { texte: 'de plus de 15 ans', vieille: true } : ageChaudiere(gen);
  const enVente = !!(d.audit || (d.documents || []).some(x => /audit/i.test(x.type || '')) || d.annonce || d.annonceTrouvee);
  const bailleur = q.occupant === 'bailleur';
  const ancien = /avant 1948|1948-1974/.test(d.periode_construction || '') || (Number(d.annee_construction) && Number(d.annee_construction) < 1975);
  const emet = strip(d.type_emetteur_installation_chauffage_n1);
  const radiateurs = /radiateur|plancher/.test(emet) || q.emetteurs === 'radiateurs' || q.emetteurs === 'plancher';
  const coutTotal = Number(d.cout_total_5_usages) || 0;
  const coutChauffage = Number(d.cout_chauffage) || (coutTotal ? coutTotal * 0.7 : 0);
  const gain = GAIN[en] && coutChauffage > 200 ? coutChauffage * GAIN[en] : 0;
  const nomEn = { fioul: 'au fioul', gpl: 'au gaz en citerne (GPL / propane)', gaz: 'au gaz', electrique: 'à l’électricité' }[en] || '';

  const faiblesses = [], args = [];
  // --- Points faibles (ce qui fait mal au client aujourd'hui)
  if (en === 'fioul') faiblesses.push({ icone: '🛢️', titre: 'Chauffage au fioul', detail: 'Énergie chère et instable, cuve à remplir et à entretenir, chaudières fioul neuves interdites depuis 2022.' });
  if (en === 'gpl') faiblesses.push({ icone: '🛢️', titre: 'Gaz en citerne (GPL / propane)', detail: 'L’énergie de chauffage la plus chère, avec location de citerne et livraisons.' });
  if (en === 'gaz') faiblesses.push({ icone: '🔥', titre: 'Chauffage au gaz', detail: 'Abonnement et taxes en hausse, prix qui suit les marchés.' });
  if (age?.vieille) faiblesses.push({ icone: '⚙️', titre: `Chaudière ${age.texte}`, detail: `${gen ? gen + '. ' : ''}Rendement faible, risque de panne en plein hiver, pièces de plus en plus rares.` });
  if (lab === 'G' || lab === 'F') faiblesses.push({ icone: '🏚️', titre: `Passoire énergétique (DPE ${lab})`, detail: 'Fait partie des logements les plus énergivores de France.' });
  else if (lab === 'E') faiblesses.push({ icone: '🏠', titre: 'DPE E', detail: 'Logement énergivore, concerné par l’interdiction de location en 2034.' });
  if (coutTotal > 0) faiblesses.push({ icone: '💸', titre: `Facture d’énergie ≈ ${euros(coutTotal)} / an`, detail: `Estimation du diagnostic${coutChauffage ? `, dont environ ${euros(coutChauffage)} pour le chauffage` : ''}.` });
  if (lab === 'G') faiblesses.push({ icone: '🚫', titre: 'Location interdite depuis 2025', detail: 'Un logement G ne peut plus être mis en location (nouveau bail ou renouvellement).' });
  else if (lab === 'F') faiblesses.push({ icone: '⏳', titre: 'Location interdite en 2028', detail: 'Les logements F ne pourront plus être loués à partir de 2028.' });
  if (enVente && (lab === 'F' || lab === 'G')) faiblesses.push({ icone: '📉', titre: 'Bien en vente avec un mauvais DPE', detail: 'Les acheteurs négocient fort sur les passoires : les études des notaires montrent une décote nette des biens F et G.' });
  if (ancien) faiblesses.push({ icone: '🧱', titre: `Construit ${d.periode_construction || 'avant 1975'}`, detail: 'Peu ou pas isolé à l’origine : le chauffage pèse lourd.' });

  // --- Arguments (ce que la pompe à chaleur lui apporte)
  if (gain) args.push({ icone: '💰', titre: `Économie estimée ≈ ${euros(gain)} / an`, detail: `Soit environ ${euros(gain * 10)} sur 10 ans (estimation : une PAC air-eau divise la facture de chauffage ${en === 'gaz' ? 'par 2 environ' : 'par 2,5 à 3'} par rapport ${nomEn.replace(/ \(.*\)/, '')}).` });
  else if (en) args.push({ icone: '💰', titre: 'Facture de chauffage divisée par 2 à 3', detail: 'Une PAC produit 3 à 4 kWh de chaleur pour 1 kWh d’électricité consommé.' });
  const aides = (l.eligibility?.aides || []).filter(a => !/^Attention/.test(a));
  if (aides.length) args.push({ icone: '🎁', titre: 'Aides de l’État', detail: `${aides.slice(0, 4).join(', ')}. Une grande partie peut être financée selon les revenus.` });
  if (radiateurs && type !== 'immeuble') args.push({ icone: '♨️', titre: 'Garde ses radiateurs', detail: 'La PAC air-eau se branche sur le circuit de chauffage existant : peu de travaux dans la maison.' });
  if (lab === 'G' || lab === 'F' || lab === 'E') args.push({ icone: '📈', titre: 'Meilleur DPE', detail: 'Remplacer une chaudière fossile par une PAC fait souvent gagner une ou plusieurs classes (selon l’isolation).' });
  if (enVente) args.push({ icone: '🏷️', titre: 'Aide à vendre', detail: 'Un devis « PAC + aides » joint au dossier de vente rassure les acheteurs et aide à défendre le prix.' });
  if (bailleur || lab === 'G' || lab === 'F') args.push({ icone: '🔑', titre: 'Permet de (re)louer', detail: 'Sortir du statut de passoire évite l’interdiction de location et la baisse de loyer.' });
  if (en === 'fioul' || en === 'gpl') args.push({ icone: '🧹', titre: 'Fin des livraisons et de la cuve', detail: 'Plus de commandes de fioul, plus d’odeur, plus de ramonage obligatoire.' });
  if (en) args.push({ icone: '🌱', titre: 'Jusqu’à 3 à 4 fois moins de CO₂', detail: 'Chauffage bas carbone, en phase avec la réglementation qui se durcit pour les énergies fossiles.' });
  if (type === 'immeuble') args.push({ icone: '🏢', titre: 'Projet collectif aidé', detail: 'MaPrimeRénov’ Copropriété et CEE collectifs ; un seul chantier pour tout l’immeuble.' });
  if (age?.vieille) args.push({ icone: '🛡️', titre: 'Anticiper la panne', detail: 'Changer avant la panne, c’est choisir son moment et ne pas subir un remplacement en urgence.' });

  // --- Petit texte pour convaincre
  const lieu = l.city ? ` à ${l.city}` : '';
  const phrases = [];
  const quoi = `${type === 'immeuble' ? 'Votre immeuble' : type === 'appartement' ? 'Votre appartement' : type === 'local' ? 'Votre local' : 'Votre maison'}${surf ? ` de ${surf} m²` : ''}${lieu}`;
  phrases.push(`${quoi} est chauffé${type === 'maison' ? 'e' : ''} ${nomEn || 'avec une énergie fossile'}${age?.vieille ? ` avec une chaudière ${age.texte}` : ''}${lab ? ` et classé${type === 'maison' ? 'e' : ''} ${lab} au DPE` : ''}.`);
  if (coutChauffage > 200) phrases.push(`Le chauffage vous coûte environ ${euros(coutChauffage)} par an.`);
  if (gain) phrases.push(`Une ${l.recommendation ? l.recommendation.replace(/^PAC/, 'pompe à chaleur').split(' (')[0].split(' —')[0] : 'pompe à chaleur air-eau'}${radiateurs && type !== 'immeuble' ? ', raccordée à vos radiateurs actuels,' : ''} peut réduire cette facture d’environ ${Math.round(GAIN[en] * 100)} %, soit près de ${euros(gain)} d’économie chaque année.`);
  else phrases.push(`Une pompe à chaleur peut diviser votre facture de chauffage par 2 à 3.`);
  if (aides.length) phrases.push(`Avec ${aides.some(a => /MaPrimeR/.test(a)) ? 'MaPrimeRénov’, ' : ''}la prime CEE et l’éco-PTZ, une grande partie de l’installation peut être financée.`);
  if (enVente) phrases.push(`Pour la vente, un devis pompe à chaleur avec les aides rassure les acheteurs et aide à défendre votre prix.`);
  else if (lab === 'G' || lab === 'F') phrases.push(`C’est aussi le moyen de sortir de la liste des passoires énergétiques${bailleur ? ' et de continuer à louer' : ''}.`);
  phrases.push(`Nous vous proposons une étude gratuite et sans engagement.`);

  const puces = [
    en && { icone: { fioul: '🛢️', gpl: '🛢️', gaz: '🔥' }[en] || '⚡', texte: { fioul: 'Fioul', gpl: 'GPL', gaz: 'Gaz', electrique: 'Électrique' }[en] || en },
    lab && { icone: '🏚️', texte: `DPE ${lab}` },
    age?.vieille && { icone: '⚙️', texte: `Chaudière ${age.texte}` },
    coutTotal > 0 && { icone: '💸', texte: `${euros(coutTotal)}/an` },
    gain && { icone: '💰', texte: `−${euros(gain)}/an possible` },
    enVente && { icone: '🏷️', texte: 'En vente' },
  ].filter(Boolean);

  return { faiblesses, arguments: args, texte: phrases.join(' '), puces, economie: gain ? { actuel: Math.round(coutChauffage), gain: Math.round(gain) } : null };
}
