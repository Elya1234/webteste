// Analyse et notation des pistes (sans IA). L'IA, si elle est activée, vient compléter ce résultat.

const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* ------------------------------------------------------------------ */
/*  1. Logements repérés dans la base DPE (ADEME)                      */
/* ------------------------------------------------------------------ */

const LABEL_PTS = { G: 30, F: 25, E: 14, D: 4, C: 0, B: 0, A: 0 };

/** Note un logement ou un immeuble à partir de sa fiche DPE. */
export function scoreProperty(d) {
  const reasons = [];
  let s = 0;
  const label = d.etiquette_dpe;
  const energy = strip(d.type_energie_principale_chauffage);
  const gen = strip(`${d.type_generateur_chauffage_principal || ''} ${d.description_installation_chauffage_n1 || ''}`);
  const type = d.type_batiment;
  const collectif = strip(d.type_installation_chauffage).includes('collectif');

  s += LABEL_PTS[label] ?? 0;
  if (label) reasons.push(`Étiquette DPE ${label}${label >= 'F' ? ' (passoire thermique)' : ''}`);

  if (energy.includes('fioul')) { s += 30; reasons.push('Chauffage au fioul : remplacement fortement aidé'); }
  else if (energy.includes('charbon')) { s += 30; reasons.push('Chauffage au charbon'); }
  else if (energy.includes('gpl') || energy.includes('propane') || energy.includes('butane')) { s += 26; reasons.push('Chauffage au gaz en citerne (GPL/propane), très coûteux'); }
  else if (energy.includes('gaz')) { s += 16; reasons.push('Chaudière gaz'); }
  else if (energy.includes('electricite')) {
    if (/convecteur|panneau rayonnant|radiateur electrique|effet joule|plafond|plancher rayonnant/.test(gen)) { s += 18; reasons.push('Radiateurs électriques (effet Joule) : PAC air-air ou air-eau = grosse économie'); }
    else if (/pompe a chaleur|pac /.test(gen)) { s -= 40; reasons.push('Déjà équipé d’une pompe à chaleur'); }
    else s += 8;
  } else if (/reseau de chauffage urbain/.test(energy)) { s -= 30; reasons.push('Raccordé à un réseau de chaleur'); }
  else if (energy.includes('bois')) { s -= 10; reasons.push('Chauffage bois'); }

  if (/standard|avant 19[0-9]{2}|ancienne|classique/.test(gen) && /chaudiere/.test(gen)) { s += 5; reasons.push('Chaudière ancienne / non condensation'); }

  if (type === 'maison') { s += 10; reasons.push('Maison individuelle : cible idéale'); }
  else if (type === 'immeuble') {
    const n = Number(d.nombre_appartement) || 0;
    s += collectif ? 16 : 6;
    reasons.push(`Immeuble${n ? ` de ${n} logements` : ''}${collectif ? ' en chauffage collectif : gros chantier (PAC collective)' : ''}`);
  } else if (type === 'appartement') {
    if (collectif) { s -= 5; reasons.push('Appartement en chauffage collectif : décision en copropriété'); }
  }

  const per = String(d.periode_construction || '');
  if (/avant 1948|1948-1974/.test(per)) { s += 4; reasons.push(`Construit ${per}`); }

  const surf = Number(d.surface_habitable_logement || d.surface_habitable_immeuble) || 0;
  if (surf >= 70 && surf <= 300) s += 4;

  const days = d.date_etablissement_dpe ? (Date.now() - Date.parse(d.date_etablissement_dpe)) / 864e5 : 999;
  if (days <= 45) { s += 10; reasons.push('DPE tout récent : bien très probablement en vente ou en location'); }
  else if (days <= 120) { s += 5; reasons.push('DPE récent (vente / location probable)'); }

  return finish(s, reasons);
}

/** Type de pompe à chaleur recommandé pour un logement DPE. */
export function recommendProperty(d) {
  const energy = strip(d.type_energie_principale_chauffage);
  const emit = strip(`${d.type_emetteur_installation_chauffage_n1 || ''} ${d.description_installation_chauffage_n1 || ''}`);
  const collectif = strip(d.type_installation_chauffage).includes('collectif');
  if (d.type_batiment === 'immeuble' || (collectif && d.type_batiment !== 'maison')) {
    return 'PAC collective air-eau (ou hybride) en chaufferie, à étudier avec le syndic';
  }
  if (energy.includes('electricite') && !/radiateur.*eau|plancher chauffant eau/.test(emit)) {
    return 'PAC air-air (multisplit) — ou air-eau si pose de radiateurs à eau envisagée';
  }
  const hot = /fonte|haute temperature|radiateur/.test(emit) && /avant 1948|1948-1974/.test(d.periode_construction || '');
  return hot ? 'PAC air-eau haute température (radiateurs existants conservés)' : 'PAC air-eau basse/moyenne température';
}

/** Aides probables. Indicatif : les barèmes changent, toujours vérifier avant de chiffrer. */
export function eligibility(d) {
  const energy = strip(d.type_energie_principale_chauffage);
  const reco = recommendProperty(d);
  const aides = [];
  const fossile = /fioul|gaz|gpl|propane|charbon|butane/.test(energy);
  if (d.type_batiment === 'immeuble') {
    aides.push('MaPrimeRénov’ Copropriété (rénovation d’ampleur)', 'CEE chauffage collectif', 'Éco-PTZ copropriété');
  } else if (/air-air/.test(reco)) {
    aides.push('CEE (selon barème en vigueur)', 'TVA 10 %');
    aides.push('Attention : la PAC air-air n’ouvre pas droit à MaPrimeRénov’');
  } else {
    aides.push('MaPrimeRénov’ (montant selon revenus du foyer)');
    if (fossile) aides.push('CEE « Coup de pouce chauffage » (remplacement chaudière fossile)');
    aides.push('TVA 5,5 %', 'Éco-PTZ');
  }
  if (['F', 'G'].includes(d.etiquette_dpe)) aides.push('Rénovation d’ampleur possible (gain de 2 classes) : aides majorées');
  return { eligible: !/deja equipe|reseau de chauffage urbain/.test(energy), aides, aVerifier: true };
}

/* ------------------------------------------------------------------ */
/*  2. Messages publics (forums, Reddit, flux RSS, recherche web)      */
/* ------------------------------------------------------------------ */

const TOPIC = /pompe a chaleur|\bpac\b|aerotherm|air[- ]eau|air[- ]air|climatisation reversible|chaudiere|fioul|mazout|maprimerenov|prime renov|coup de pouce chauffage|renovation energetique|passoire|dpe/;
const NEED = [
  [/(je )?cherche (un |une |des )?(installateur|artisan|chauffagiste|entreprise|pro|plombier)/, 25, 'Cherche un installateur'],
  [/(demande|besoin|obtenir|faire|recu|comparer).{0,25}devis/, 22, 'Demande / compare des devis'],
  [/(quelqu.un|vous) (connait|connaissez|recommande|recommandez|conseillez)/, 20, 'Demande une recommandation'],
  [/(remplacer|changer|virer|abandonner|sortir du).{0,30}(chaudiere|fioul|gaz|convecteur|radiateur)/, 22, 'Veut remplacer son chauffage'],
  [/(installer|faire installer|poser|passer a|passer en).{0,25}(pompe a chaleur|pac|clim)/, 22, 'Projet d’installation de PAC'],
  [/(on|nous|je) (vient|venons|viens) d.acheter|(achat|achete|acquisition) (d.une|une) maison|compromis/, 14, 'Vient d’acheter un logement'],
  [/maprimerenov|prime renov|aides?.{0,15}(etat|anah)|cee|coup de pouce/, 10, 'Se renseigne sur les aides'],
  [/facture.{0,30}(enorme|explose|chere|elevee)|on a froid|mal isole|passoire/, 10, 'Problème de chauffage / factures'],
  [/(urgent|rapidement|avant l.hiver|panne|en panne|ne marche plus)/, 10, 'Urgence'],
  [/\?/, 3, null],
];
const NEGATIVE = [
  [/(nous|notre societe|notre entreprise) (installons|proposons)|devis gratuit.{0,20}(appelez|contactez)|promo|offre speciale/, -60, 'Publicité d’un professionnel'],
  [/(recrute|recrutement|offre d.emploi|cdi|alternance|technicien h\/f)/, -60, 'Offre d’emploi'],
  [/(vends|a vendre|vente).{0,20}(pompe a chaleur|pac|unite exterieure)/, -30, 'Vente de matériel'],
  [/arnaque|demarchage|harcel/, -5, null],
];

/** Note un message public où quelqu'un pourrait chercher une pompe à chaleur. */
export function scorePost({ title = '', text = '', published_at, location } = {}) {
  const t = strip(`${title} \n ${text}`);
  const reasons = [];
  if (!TOPIC.test(t)) return finish(0, ['Hors sujet chauffage']);
  let s = 15;
  for (const [re, pts, why] of [...NEED, ...NEGATIVE]) if (re.test(t)) { s += pts; if (why) reasons.push(why); }
  if (/pompe a chaleur|\bpac\b|aerotherm/.test(t)) { s += 8; reasons.push('Parle explicitement de PAC'); }
  if (location) { s += 6; reasons.push(`Localisé : ${location}`); }
  const age = published_at ? (Date.now() - Date.parse(published_at)) / 864e5 : null;
  if (age !== null && !Number.isNaN(age)) {
    if (age <= 3) { s += 12; reasons.push('Publié il y a moins de 3 jours'); }
    else if (age <= 14) s += 6;
    else if (age > 90) { s -= 20; reasons.push('Message ancien'); }
  }
  return finish(s, reasons);
}

/** Repère un code postal / département / ville cités dans un texte. */
export function findLocation(text) {
  const t = String(text || '');
  const cp = t.match(/\b((?:0[1-9]|[1-8]\d|9[0-5]|2[AB])\d{3}|97[1-6]\d{2})\b/);
  if (cp) return { postcode: cp[1], dept: deptOf(cp[1]) };
  const dep = t.match(/\((\d{2}|2[AB]|97\d)\)|\bdans le (\d{2})\b|\bd[ée]partement (\d{2})\b/i);
  if (dep) return { dept: (dep[1] || dep[2] || dep[3]).toUpperCase() };
  return null;
}
export const deptOf = cp => (cp.startsWith('97') ? cp.slice(0, 3) : cp.slice(0, 2));

/** Recommandation générique pour une demande. */
export function recommendPost(text) {
  const t = strip(text);
  if (/convecteur|radiateur electrique|grille.pain/.test(t)) return 'PAC air-air ou air-eau selon les émetteurs : visite technique';
  if (/fioul|mazout|chaudiere|gaz|radiateur/.test(t)) return 'PAC air-eau en remplacement de la chaudière';
  if (/clim|climatisation|air[- ]air/.test(t)) return 'PAC air-air réversible';
  return 'Qualifier le besoin (type de chauffage, surface, émetteurs)';
}

/* ------------------------------------------------------------------ */

function finish(s, reasons) {
  const score = Math.max(0, Math.min(100, Math.round(s)));
  const grade = score >= 70 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D';
  return { score, grade, reasons };
}

/** Zone surveillée ? (département ou code postal) */
export function inZone({ dept, postcode } = {}, zones = {}) {
  const deps = zones.departements || [], cps = zones.codesPostaux || [];
  if (!deps.length && !cps.length) return true;
  if (postcode && cps.some(c => postcode.startsWith(c))) return true;
  if (dept && deps.includes(dept)) return true;
  if (postcode && deps.includes(deptOf(postcode))) return true;
  return false;
}

/* ------------------------------------------------------------------ */
/*  3. Annonces immobilières (texte collé ou capturé depuis une annonce) */
/* ------------------------------------------------------------------ */

/** Une annonce de vente / location de logement ? */
export function looksLikeListing(text) {
  const t = strip(text);
  return /(a vendre|en vente|vend (ma |notre )?maison|prix de vente|a louer|loyer|honoraires|frais d.agence)/.test(t)
    && /(\d+\s?m2|\d+\s?m²|pieces?|chambres?|terrain)/.test(t + String(text));
}

/** Extrait de l'annonce les mêmes informations qu'une fiche DPE, pour la noter comme un logement. */
export function listingToDpe(text) {
  const raw = String(text || ''), t = strip(raw);
  const lab = t.match(/(?:dpe|classe energie|classe energetique|etiquette energie|consommation energetique)\s*[:\-]?\s*(?:classe\s*)?\(?([a-g])\b/);
  const energy = /fioul|mazout/.test(t) ? 'Fioul domestique' : /propane|gpl|citerne/.test(t) ? 'GPL'
    : /chauffage (au )?gaz|chaudiere gaz|gaz de ville/.test(t) ? 'Gaz naturel'
    : /pompe a chaleur|\bpac\b/.test(t) ? 'Électricité (PAC)'
    : /electrique|convecteur|grille.pain/.test(t) ? 'Électricité' : /bois|poele|granule/.test(t) ? 'Bois' : null;
  const surf = raw.match(/(\d{2,4})\s?m(?:2|²)/i);
  const year = t.match(/(?:construit|construction|batie?|annee)\D{0,12}(1[89]\d{2}|20[0-2]\d)/);
  const y = year ? Number(year[1]) : null;
  return {
    etiquette_dpe: lab ? lab[1].toUpperCase() : null,
    type_energie_principale_chauffage: energy,
    type_generateur_chauffage_principal: energy === 'Électricité' ? 'Convecteur électrique' : energy === 'Électricité (PAC)' ? 'Pompe à chaleur' : (/chaudiere/.test(t) ? 'Chaudière' : ''),
    type_batiment: /immeuble|copropriete entiere|immeuble de rapport/.test(t) ? 'immeuble' : /appartement|\bt[1-6]\b|\bf[1-6]\b/.test(t) && !/\bmaison\b|\bvilla\b|pavillon/.test(t) ? 'appartement' : 'maison',
    type_installation_chauffage: /chauffage collectif/.test(t) ? 'collectif' : 'individuel',
    surface_habitable_logement: surf ? Number(surf[1]) : null,
    periode_construction: y ? (y < 1948 ? 'avant 1948' : y <= 1974 ? '1948-1974' : String(y)) : '',
    date_etablissement_dpe: null,
  };
}

/** Note une annonce immobilière : bien à vendre / à louer qui gagnerait à passer à la PAC. */
export function scoreListing(text) {
  const d = listingToDpe(text);
  const r = scoreProperty(d);
  const reasons = ['Annonce immobilière : futur acquéreur ou propriétaire à convaincre', ...r.reasons];
  let s = r.score + 8;
  if (!d.etiquette_dpe && !d.type_energie_principale_chauffage) { s -= 20; reasons.push('Ni DPE ni chauffage indiqués'); }
  return { ...finish(s, reasons), dpe: d };
}

/* ------------------------------------------------------------------ */
/*  4. Contrôles « cible » : gaz ou fioul, et surtout pas de PAC        */
/* ------------------------------------------------------------------ */

const PAC_RE = /pompe a chaleur|\bpac\b|hybride|thermodynamique|geotherm|aerotherm|air\/eau|eau\/eau|air\/air|sol\/eau/;

/** true si la fiche mentionne une pompe à chaleur dans l'un des champs de chauffage. */
export function hasHeatPump(d, fields = []) {
  const txt = strip([d.type_generateur_chauffage_principal, ...fields.map(f => d[f])].filter(Boolean).join(' | '));
  return PAC_RE.test(txt);
}

/** true si l'énergie de chauffage est du gaz (réseau ou citerne) ou du fioul. */
export function isTargetEnergy(e) {
  return /fioul|mazout|gaz|gpl|propane|butane/.test(strip(e));
}

/* ------------------------------------------------------------------ */
/*  4. Pages d'entreprises (installateurs, artisans) vs vraies demandes */
/* ------------------------------------------------------------------ */
const FORUM = /forum|reddit\.com|quechoisir\.org|commentcamarche|futura-sciences|forumconstruire|bricovideo|bricodepot.*conseil|toutsurlisolation|questions|discussions?|communaute|community|entraide|leboncoin\.fr|facebook\.com\/groups|nextdoor/;
const PRO = /nos (services|realisations|prestations|techniciens|clients|engagements|equipes?)|notre (entreprise|societe|equipe|savoir.faire|expertise)|devis (gratuit|offert|rapide)|demandez (votre|un) devis|intervention (rapide|sous)|zone d.intervention|nous intervenons|depuis 19\d\d|depuis 20[0-2]\d|\bsarl\b|\bsas\b|\bsiret\b|\bsiren\b|mentions legales|certifie (rge|qualipac)|installateur (agree|certifie|rge)|qualipac|artisan (chauffagiste|qualifie)|appelez.nous|contactez.nous|nos agences|prenez rendez.vous|\bactualites\b|\bblog\b/;
/** La page est-elle celle d'une entreprise (installateur, artisan, comparateur) plutôt qu'une demande d'un particulier ? */
export function isBusinessPage(text, url = '') {
  const u = strip(url), t = strip(text);
  if (FORUM.test(u)) return false;
  const hits = (t.match(new RegExp(PRO.source, 'g')) || []).length + (/\/(actualites|blog|services|nos-|prestations|realisations|zones?-d-intervention|ville|villes)\b|\.html$/.test(u) ? 1 : 0);
  return hits >= 1;
}
export const isForumUrl = url => FORUM.test(strip(url));

// Adresse d'une annonce individuelle (pas une page de résultats qui mélange plusieurs biens)
export const UNE_ANNONCE = [
  /leboncoin\.fr\/(ad\/ventes_immobilieres|vi)\/\d+/, /seloger\.com\/annonces\/achat\/.+\/\d+\.htm/, /pap\.fr\/annonces\/.+-r\d+/,
  /bienici\.com\/annonce\//, /logic-immo\.com\/detail-vente-/, /paruvendu\.fr\/immobilier\/vente\/.+\/\d+/, /\/annonce[s]?\/[^?]*\d{5,}/,
];
export const estUneAnnonce = url => UNE_ANNONCE.some(r => r.test(String(url || '')));

