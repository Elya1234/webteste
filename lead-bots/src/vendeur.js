// Qui vend ? Un particulier ou un professionnel (agence, mandataire, promoteur, notaire, société) ?
// On n'a que ce qui est public : titre + extrait affichés par le moteur de recherche, le site, et un éventuel nom de vendeur.
// Règle : « particulier » seulement avec au moins une vraie preuve ET aucun signe de professionnel. Dans le doute : « à vérifier ».

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

// Réseaux d'agences et de mandataires (un mandataire iad, Safti… est un professionnel, même s'il signe avec son prénom)
const RESEAUX = /\b(iad|safti|capifrance|optimhome|megagence|proprietes privees|efficity|century ?21|orpi|laforet|guy hoquet|stephane plaza|era immobilier|square habitat|nexity|foncia|bsk|keller williams|exp realty|sextant|dr house|immo de france|citya|arthurimmo|arthur immo|cimm|agence du coin|immonot|notaires? de france|blot|primmo|human immobilier|abrinor|selection habitat)\b/;
const PRO = [
  [/\bagences?\b/, 'mot « agence »'],
  [/\bimmobili(?:er|ere)\b.{0,15}\b(?:sas|sarl|eurl|groupe|conseil|transaction)|\b(?:cabinet|groupe|reseau) immobilier/, 'société immobilière'],
  [/\bmandataire|\bmandat (?:exclusif|simple|n)|\bagent commercial|conseill(?:er|ere) (?:immobilier|en immobilier)|\bnegociat(?:eur|rice)\b/, 'mandataire / négociateur'],
  [/\bhonoraires\b|frais d.agence (?:inclus|a la charge)|a la charge (?:de l.)?(?:acquereur|vendeur)|\bttc\b.{0,10}honoraires/, 'honoraires d’agence'],
  [/\b(?:siret|siren|rcs|rsac|carte (?:t|professionnelle)|n° ?(?:de )?carte|garantie financiere|caisse de garantie)\b/, 'numéro SIRET / carte pro'],
  [/\b(?:sas|sasu|sarl|eurl|sci)\b(?=[\s,.)]|$)/, 'forme de société (SARL, SAS…)'],
  [/\b(?:promoteur|programme neuf|vefa|frais de notaire reduits|lots? disponibles?|residence neuve|investisseurs?)\b/, 'promoteur / programme neuf'],
  [/\bref(?:erence)?\.? ?(?:annonce|du bien)?\s?:?\s?[a-z]{0,4}\d{3,}/, 'référence d’agence'],
  [/\bnotaire (?:vend|propose)|etude notariale|vente aux encheres|\bencheres\b|marchand de biens/, 'notaire / enchères / marchand de biens'],
  [/\bpro\b(?!pri)|\bprofessionnel\b/, 'compte « pro »'],
];
const PART = [
  [/de particulier a particulier|\bentre particuliers\b/, '« de particulier à particulier »'],
  [/\b(?:pas|sans|aucun|aucuns) (?:d.)?(?:frais d.)?agences?\b|agences? s.abstenir|agences? (?:non merci|svp non)/, '« pas d’agence »'],
  [/\b(?:je vends|nous vendons|vends (?:ma|notre)|vendons (?:ma|notre)|notre maison|ma maison|nous quittons|cause (?:mutation|demenagement|depart|retraite|divorce|succession))\b/, 'écrit à la 1re personne (« je vends », « notre maison »)'],
  [/\bvendeur particulier\b|\bparticulier vend\b|\bvente (?:par|de) particulier\b|\bparticulier\b(?! ou pro)/, 'se présente comme particulier'],
];
// Prénoms courants : un vendeur « Philippe M. » ou « Nathalie » est en général un particulier (sauf réseau de mandataires)
const PRENOMS = new Set('jean pierre michel philippe alain patrick nicolas christophe christian daniel bernard eric frederic laurent stephane david olivier thierry pascal julien sebastien francois jacques dominique gerard didier bruno vincent franck marc thomas guillaume antoine alexandre maxime romain kevin anthony jerome cedric fabrice yves claude andre rene paul louis henri gilles serge joel marcel roger georges hugo lucas mathieu benoit arnaud ludovic gregory yannick florian quentin adrien damien mickael marie nathalie isabelle sylvie catherine francoise christine monique valerie sandrine sophie veronique nicole celine stephanie anne patricia martine corinne laurence brigitte chantal aurelie julie emilie caroline helene virginie elodie audrey camille sarah laura emma manon pauline claire agnes beatrice delphine karine florence murielle josiane jacqueline danielle odile annie colette genevieve mohamed ahmed karim rachid samir nadia fatima leila yasmine sofiane mehdi'.split(' '));

export function nomParticulier(nom) {
  const n = norm(nom).trim();
  if (!n || RESEAUX.test(n) || PRO.some(([re]) => re.test(n)) || /immo|habitat|conseil|transaction|groupe|patrimoine|invest|home|maison|logement|realty|properties|\d/.test(n)) return false;
  const mots = n.split(/[\s.-]+/).filter(Boolean);
  return mots.length >= 1 && mots.length <= 3 && PRENOMS.has(mots[0]);
}

/**
 * @returns {{ type: 'particulier'|'pro'|'inconnu', preuves: string[] }}
 */
export function typeVendeur({ texte = '', host = '', nom = '' } = {}) {
  const t = norm(texte);
  // Les phrases « pas d'agence », « agences s'abstenir »… prouvent le particulier : on les retire avant de chercher des signes de pro
  const NEG = /\b(?:pas|sans|aucun|aucuns) (?:d.)?(?:frais d.)?agences?\b|agences? s.abstenir|agences? (?:non merci|svp non)|frais d.agence offerts|de particulier a particulier/g;
  const tp = t.replace(NEG, ' ');
  const h = String(host || '').replace(/^www\./, '');
  const pro = [], part = [];
  const reseau = tp.match(RESEAUX) || norm(nom).match(RESEAUX);
  if (reseau) pro.push(`réseau ${reseau[1].toUpperCase()}`);
  for (const [re, why] of PRO) if (re.test(tp) || (nom && re.test(norm(nom)))) pro.push(why);
  for (const [re, why] of PART) if (re.test(t)) part.push(why);
  if (h.endsWith('pap.fr')) part.push('publié sur PAP (site réservé aux particuliers)');
  if (nom && nomParticulier(nom)) part.push(`vendeur au nom d’une personne (« ${nom} »)`);
  else if (nom && /immo|habitat|conseil|transaction|groupe|patrimoine|invest|realty|properties|agence|promotion|construction/.test(norm(nom))) pro.push(`nom d’entreprise (« ${nom} »)`);
  if (/seloger|logic-immo|bienici|figaroimmo|avendrealouer|superimmo/.test(h) && !part.length) pro.push('site où publient surtout les agences');
  // « particulier » dans « annonce de particulier » ne pèse rien face à des honoraires ou un réseau
  if (pro.length) return { type: 'pro', preuves: [...new Set(pro)].slice(0, 3) };
  if (part.length) return { type: 'particulier', preuves: [...new Set(part)].slice(0, 3) };
  return { type: 'inconnu', preuves: ['rien dans l’extrait ne dit si c’est un particulier : ouvrez l’annonce'] };
}
