// « Le client en bref » : ce qu'il veut, ce qu'il a dit (et quand), son intérêt pour une PAC, les aides de l'État.
// Les montants d'aides sont indicatifs (barèmes nationaux récents) : toujours vérifier sur france-renov.gouv.fr avant de chiffrer.
import { energieDe } from './argumentaire.js';
import { isBusinessPage } from './analyze.js';

const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dateFr = s => { const t = Date.parse(s); return Number.isNaN(t) ? null : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); };

const PAC = /pompe a chaleur|\bpac\b|aerotherm|air[- ]eau|geotherm/;
const CHAUFFAGE = /chauffage|chaudiere|fioul|mazout|\bgaz\b|radiateur|plancher chauffant|eau chaude|hiver|froid/;
const CLIM = /climatis|\bclim\b|rafraich|canicule|fraicheur/;

const ENVIES = [
  [/(je )?cherche (un |une |des )?(installateur|artisan|chauffagiste|entreprise|pro|plombier)|trouver (un|une) (installateur|artisan|chauffagiste)/, '🔎', 'Trouver un installateur'],
  [/(demande|besoin|obtenir|faire|recu|comparer|avoir).{0,25}devis/, '🧾', 'Obtenir ou comparer des devis'],
  [/(quelqu.un|vous) (connait|connaissez|recommande|recommandez|conseillez)/, '🤝', 'Un artisan recommandé'],
  [/(remplacer|changer|virer|abandonner|sortir du|se debarrasser).{0,30}(chaudiere|fioul|gaz|convecteur|radiateur|cuve)/, '🔁', 'Remplacer sa chaudière / son chauffage'],
  [/(installer|faire installer|poser|passer a|passer en|projet).{0,25}(pompe a chaleur|pac|aerotherm)/, '♨️', 'Installer une pompe à chaleur'],
  [/maprimerenov|prime renov|aides?.{0,15}(etat|anah)|\bcee\b|coup de pouce|subvention/, '🏛', 'Connaître les aides de l’État'],
  [/facture|trop cher|cout.{0,10}chauffage|economi/, '💸', 'Payer moins cher de chauffage'],
  [/(on a|j.ai|nous avons) froid|mal isole|passoire|humidite/, '🥶', 'Avoir plus chaud chez lui'],
  [/(urgent|rapidement|avant l.hiver|panne|en panne|ne marche plus|ne fonctionne plus)/, '⏰', 'Une solution rapide (panne / avant l’hiver)'],
  [/(vient|venons|viens) d.acheter|compromis|achat (d.une|une) maison/, '🔑', 'Rénover le logement qu’il vient d’acheter'],
  [/avis|retour d.experience|ca vaut le coup|rentable/, '❓', 'Savoir si une PAC vaut le coup'],
];

/** La phrase la plus parlante du message (celle qui parle de PAC / chauffage / aides). */
function citation(texte) {
  const phrases = String(texte || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(p => p.length > 15);
  const score = p => { const s = strip(p); return (PAC.test(s) ? 3 : 0) + (CHAUFFAGE.test(s) ? 2 : 0) + (/devis|aide|cherche|besoin|remplacer|installer|installateur|artisan|rge|chauffagiste/.test(s) ? 2 : 0) + (/\?/.test(p) ? 1 : 0); };
  const top = phrases.map((p, i) => [score(p), i, p]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).sort((a, b) => a[1] - b[1]).map(x => x[2]).join(' ');
  const out = top || phrases.slice(0, 2).join(' ');
  if (!out) return null;
  return out.length > 360 ? out.slice(0, 357) + '…' : out;
}

/** Aides de l'État probables, avec ordre de grandeur. */
export function aidesEtat(l) {
  const d = l.data || {}, q = l.qualif || {};
  const en = energieDe(d) || (['fioul', 'gpl', 'gaz'].includes(q.chauffage) ? q.chauffage : null);
  const fossile = ['fioul', 'gpl', 'gaz'].includes(en);
  const t = strip(`${l.title} ${l.text}`);
  const type = d.kind === 'tertiaire' ? 'local' : d.type_batiment === 'immeuble' || d.kind === 'immeuble' || strip(d.type_installation_chauffage).includes('collectif') && d.type_batiment !== 'maison' ? 'collectif'
    : (l.kind === 'demande' && CLIM.test(t) && !PAC.test(t) && !CHAUFFAGE.test(t)) || /air-air/.test(l.recommendation || '') ? 'airair' : 'maison';
  const lab = d.etiquette_dpe || d.classe_bilan_dpe;
  const aides = [];
  if (type === 'local') {
    aides.push({ nom: 'CEE tertiaire (fiche PAC)', montant: 'selon puissance', condition: 'Bâtiment professionnel : pas de MaPrimeRénov’' });
    return { aides, total: 'Prime CEE à chiffrer selon la puissance', type };
  }
  if (type === 'collectif') {
    aides.push({ nom: 'MaPrimeRénov’ Copropriété', montant: '30 à 45 % des travaux', condition: 'Rénovation d’ampleur votée en AG (gain d’au moins 35 % d’énergie)' });
    aides.push({ nom: 'CEE chauffage collectif', montant: 'prime selon logements', condition: 'Remplacement de chaudière collective fioul / gaz' });
    aides.push({ nom: 'Éco-PTZ copropriété', montant: 'prêt à 0 %', condition: 'Jusqu’à 50 000 € par logement' });
    return { aides, total: 'Jusqu’à 45 % des travaux pris en charge, plus des primes individuelles pour les foyers modestes', type };
  }
  if (type === 'airair') {
    aides.push({ nom: 'PAC air-air (clim réversible)', montant: 'pas de MaPrimeRénov’', condition: 'Seuls CEE et TVA 10 % possibles : orientez vers une PAC air-eau si chauffage central' });
    aides.push({ nom: 'TVA réduite', montant: '10 %', condition: 'Logement de plus de 2 ans' });
    return { aides, total: 'Peu d’aides pour la clim réversible : la PAC air-eau est bien plus aidée', type };
  }
  aides.push({ nom: 'MaPrimeRénov’ (PAC air-eau)', montant: 'jusqu’à 5 000 €', condition: '5 000 € (revenus très modestes), 4 000 € (modestes), 3 000 € (intermédiaires) · propriétaire, logement de plus de 15 ans, installateur RGE' });
  if (fossile || !en) aides.push({ nom: 'Prime CEE « Coup de pouce chauffage »', montant: '≈ 2 500 à 5 000 €', condition: `Remplacement d’une chaudière ${en === 'fioul' ? 'au fioul' : en === 'gaz' ? 'au gaz' : en === 'gpl' ? 'GPL' : 'fioul / gaz / charbon'} · cumulable avec MaPrimeRénov’, pour tous les revenus` });
  aides.push({ nom: 'Éco-prêt à taux zéro', montant: 'jusqu’à 15 000 €', condition: 'Prêt sans intérêts pour payer le reste à charge' });
  aides.push({ nom: 'TVA réduite', montant: '5,5 %', condition: 'Au lieu de 20 %, appliquée directement sur le devis' });
  if (['F', 'G', 'E'].includes(lab)) aides.push({ nom: 'MaPrimeRénov’ rénovation d’ampleur', montant: 'jusqu’à 80 % des travaux', condition: `Logement classé ${lab} : si PAC + isolation font gagner 2 classes, accompagné par Mon Accompagnateur Rénov’` });
  aides.push({ nom: 'Aides locales', montant: 'en plus', condition: 'Ex. Écoréno’v (Métropole de Lyon), aides de la Région ou de la commune : à vérifier selon l’adresse' });
  return { aides, total: fossile || !en ? 'Jusqu’à ≈ 10 000 € de primes + prêt à taux zéro + TVA 5,5 % (selon revenus)' : 'Jusqu’à 5 000 € de prime + prêt à taux zéro + TVA 5,5 % (selon revenus)', type };
}

export function ficheClient(l) {
  const d = l.data || {}, c = l.contact || {};
  const t = strip(`${l.title} ${l.text}`);
  const pro = l.kind === 'demande' && !l.consent && l.source === 'web' && isBusinessPage(`${l.title} ${l.text}`, l.url);
  const parlePac = PAC.test(t), parleChauffage = CHAUFFAGE.test(t), parleClim = CLIM.test(t);
  const sujet = l.kind === 'bien' ? `Logement chauffé ${({ fioul: 'au fioul', gaz: 'au gaz', gpl: 'au GPL / propane' })[energieDe(d)] || 'au fossile'} : candidat PAC` : parlePac ? 'Pompe à chaleur' : parleClim && !parleChauffage ? 'Climatisation (pas le chauffage)' : parleChauffage ? 'Chauffage' : l.kind === 'bien' ? 'Logement chauffé au fossile' : 'À préciser';
  const veut = [];
  let dit = null, interet;

  if (l.kind === 'bien') {
    const en = energieDe(d);
    veut.push({ icone: '🤫', texte: 'N’a rien demandé : c’est vous qui le repérez' });
    if (l.recommendation) veut.push({ icone: '💡', texte: `Besoin probable : ${l.recommendation}` });
    if (d.annonce || d.annonceTrouvee || d.audit) veut.push({ icone: '🏷', texte: 'Vend son logement : une PAC l’aide à mieux vendre (meilleure étiquette)' });
    if (c.accord && (c.telephone || c.email)) {
      veut.unshift({ icone: '📞', texte: `Veut être rappelé${c.moment ? ` (${c.moment})` : ''}` });
      dit = { texte: (l.journal || []).find(j => /répondu au courrier/i.test(j.texte))?.texte || 'A laissé son numéro pour une étude gratuite', date: dateFr(l.updated_at), source: 'Formulaire « Étude gratuite »', url: null };
      interet = { niveau: 'fort', label: 'Très intéressé', pourquoi: 'A demandé lui-même à être rappelé pour une PAC' };
    } else if (d.annonceTrouvee?.url) {
      const a = d.annonceTrouvee;
      veut.splice(0, veut.length, { icone: '🏷', texte: `Vend son logement ${a.particulier ? 'lui-même (annonce de particulier)' : 'par une agence'} sur ${a.site}` },
        ...(a.telephones?.length ? [{ icone: '☎', texte: `Numéro publié dans son annonce : ${a.telephones.join(', ')}` }] : []),
        { icone: '💡', texte: `Besoin probable : ${l.recommendation || 'pompe à chaleur'} pour mieux vendre (meilleure étiquette)` });
      dit = { texte: `${a.titre}. ${a.extrait || ''}`.trim(), date: dateFr(a.trouvee_le), source: `Annonce ${a.site}`, url: a.url };
      interet = { niveau: 'moyen', label: a.particulier ? 'Vendeur particulier : à convaincre' : 'Vend via une agence : passer par l’agence', pourquoi: 'Il vend son bien classé ' + (d.etiquette_dpe || '?') + ' : une PAC chiffrée avec les aides peut l’aider à vendre plus vite ou plus cher' };
    } else {
      const dt = dateFr(d.date_etablissement_dpe || d.date_etablissement_audit);
      dit = { texte: `Aucun message de sa part. Ce qu’on sait vient du diagnostic officiel${dt ? ` du ${dt}` : ''} : chauffage ${en === 'fioul' ? 'au fioul' : en === 'gaz' ? 'au gaz' : en === 'gpl' ? 'au GPL / propane' : String(d.type_energie_principale_chauffage || 'fossile').toLowerCase()}${d.etiquette_dpe ? `, étiquette ${d.etiquette_dpe}` : ''}.`, date: dt, source: 'Base publique ADEME', url: null };
      interet = l.tier === 'impossible' ? { niveau: 'non', label: 'Pas pour une PAC', pourquoi: (l.tier_motifs || [])[0] || 'Logement non adapté' }
        : l.proba >= 65 ? { niveau: 'moyen', label: 'Bon profil, à convaincre', pourquoi: 'Tout indique qu’une PAC lui ferait économiser beaucoup, mais il n’a rien demandé' }
        : { niveau: 'faible', label: 'Peu probable pour l’instant', pourquoi: 'Profil moins favorable : à garder pour un courrier' };
    }
  } else {
    for (const [re, icone, texte] of ENVIES) if (re.test(t)) veut.push({ icone, texte });
    if (c.moment) veut.push({ icone: '🕒', texte: `À rappeler : ${c.moment}` });
    if (!veut.length) veut.push({ icone: '❔', texte: parlePac ? 'Se renseigne sur les pompes à chaleur' : 'Intention pas claire : lire le message' });
    dit = { texte: l.consent ? String(l.text || '').split('\n').filter(x => !/consent/i.test(x)).slice(0, 8).join(' · ') : (citation(l.text) || citation(l.title)),
      date: dateFr(l.published_at) || dateFr(l.found_at), source: l.consent ? 'Formulaire (demande directe)' : (l.url ? new URL(l.url).hostname.replace(/^www\./, '') : l.source), url: l.url || null };
    if (pro) veut.splice(0, veut.length, { icone: '🏢', texte: 'Rien à acheter : c’est un installateur qui fait sa publicité' }, { icone: '🤝', texte: 'Utile seulement pour un partenariat ou de la sous-traitance' });
    if (pro) interet = { niveau: 'pro', label: 'Professionnel (pas un particulier)', pourquoi: `Page d’une entreprise${parleClim && !parlePac ? ' qui parle de climatisation' : ''} : contact entre pros (partenariat, sous-traitance), pas un client qui veut une PAC` };
    else if (l.consent || (c.accord && c.telephone)) interet = { niveau: 'fort', label: 'Très intéressé', pourquoi: 'A demandé lui-même à être recontacté' };
    else if (parleClim && !parlePac && !parleChauffage) interet = { niveau: 'faible', label: 'Veut de la clim, pas une PAC chauffage', pourquoi: 'Parle de fraîcheur / climatisation : au mieux une PAC air-air (peu d’aides de l’État)' };
    else if (parlePac && veut.some(v => /installateur|devis|Installer|Remplacer|recommandé/.test(v.texte))) interet = { niveau: 'fort', label: 'Intéressé : projet de PAC', pourquoi: 'Parle de pompe à chaleur et cherche des devis / un installateur' };
    else if (parlePac || veut.some(v => /aides|Remplacer|chauffage/.test(v.texte))) interet = { niveau: 'moyen', label: 'Se renseigne', pourquoi: 'Réfléchit à changer de chauffage : à conseiller' };
    else interet = { niveau: 'faible', label: 'Pas clair', pourquoi: 'Ne parle pas clairement de pompe à chaleur' };
  }
  return { sujet, veut: veut.slice(0, 6), dit, interet, ...aidesEtat(l) };
}
