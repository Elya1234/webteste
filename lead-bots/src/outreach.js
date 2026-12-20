// Prise de contact conforme au droit français. Le système prépare les messages ; un humain les envoie.
//  - Démarchage téléphonique pour des travaux de rénovation énergétique : INTERDIT (loi n° 2020-901 du 24 juillet 2020,
//    art. L223-1 du Code de la consommation), sauf si la personne l'a demandé.
//  - Email / SMS de prospection à un particulier : seulement avec son consentement préalable (art. L34-5 CPCE).
//  - Courrier postal adressé : autorisé, avec information sur l'origine des données et droit d'opposition (RGPD art. 14 et 21).
//  - Message public : répondre de façon utile à quelqu'un qui demande lui-même des conseils ou des devis.
import { config, env } from './config.js';
import { argumentaire } from './argumentaire.js';

const E = () => config.entreprise || {};

export function outreachFor(lead) {
  if (lead.consent || lead.contact?.accord) {
    const nom = lead.contact?.nom || lead.data?.prenom || '';
    return {
      canaux: ['Téléphone', 'Email', 'SMS'],
      interdits: [],
      conseil: 'La personne a demandé à être recontactée : rappelez-la vite (idéalement sous 1 heure), au créneau choisi.',
      message: `Bonjour${nom ? ' ' + nom : ''},\n\nVous nous avez demandé d'être rappelé au sujet d'une pompe à chaleur. Je suis ${E().nom}, installateur ${E().rge || 'RGE'}. ` +
        `Quand pouvons-nous faire le point (10 minutes) sur votre logement et les aides possibles ?\n\n${E().nom}${E().telephone ? ' — ' + E().telephone : ''}`,
    };
  }
  if (lead.kind === 'demande') {
    return {
      canaux: ['Réponse publique sous le message', 'Message privé uniquement si la personne invite les professionnels à la contacter'],
      interdits: ['Appel ou SMS non sollicité', 'Email non sollicité', 'Messages répétés'],
      conseil: 'Répondez une seule fois, avec un vrai conseil utile. Pas de copier-coller identique sur plusieurs messages.',
      message: lead.reply || publicReply(lead),
    };
  }
  if (lead.data?.kind === 'tertiaire') {
    return {
      canaux: ['Courrier « À l’attention du responsable des lieux »', 'Appel ou email à l’entreprise occupante (prospection entre professionnels, avec possibilité de refus)'],
      interdits: ['Insister après un refus'],
      conseil: 'Bâtiment professionnel : identifiez l’entreprise occupante (enseigne, annuaire des entreprises) et proposez une étude PAC + CEE tertiaire.',
      message: letter(lead).replace('Aux occupants', 'À l’attention du responsable des lieux'),
    };
  }
  if (lead.data?.annonce) {
    return {
      canaux: ['Agence immobilière qui publie l’annonce (partenariat professionnel)', 'Courrier postal si l’adresse est connue'],
      interdits: ['Message commercial via la messagerie de la plateforme d’annonces (contraire à ses conditions)', 'Appel non sollicité au vendeur'],
      conseil: 'Proposez à l’agence un « chiffrage PAC + aides » offert pour ses acquéreurs : un bien F/G se vend mieux avec un devis de travaux aidés.',
      message: agencyMail(lead),
    };
  }
  return {
    canaux: ['Courrier postal « Aux occupants »', 'Boîtage de prospectus dans le quartier'],
    interdits: ['Démarchage téléphonique (interdit pour la rénovation énergétique)', 'Email / SMS sans consentement', 'Porte-à-porte insistant'],
    conseil: 'Envoyez un courrier sobre et utile. Respectez immédiatement toute demande d’opposition (bouton « Ne plus contacter »).',
    message: letter(lead),
  };
}

function publicReply(lead) {
  const t = `${lead.title} ${lead.text}`.toLowerCase();
  const tip = /fioul|mazout/.test(t)
    ? 'En remplacement d’une chaudière fioul, une PAC air-eau est en général le meilleur choix, et c’est le cas le plus aidé (MaPrimeRénov’ selon revenus + prime CEE).'
    : /convecteur|radiateur électrique|radiateur electrique/.test(t)
      ? 'Avec des radiateurs électriques, une PAC air-air divise souvent la consommation de chauffage par 3 ; l’air-eau est possible si vous ajoutez des radiateurs à eau.'
      : 'Le bon dimensionnement compte plus que la marque : demandez une étude des déperditions pièce par pièce avant tout devis.';
  return `Bonjour, ${tip} Pensez à vérifier que l’installateur est bien RGE (sinon pas d’aides) et à comparer 2 ou 3 devis. ` +
    `Je suis installateur ${E().rge || 'RGE'} (${E().nom}) : si vous voulez un avis sur vos devis, c’est volontiers et sans engagement.`;
}

export const lienEtude = lead => `${(env.publicUrl || '').replace(/\/$/, '')}/etude?ref=${encodeURIComponent(lead.id)}`;

function letter(lead) {
  const d = lead.data || {};
  const aides = lead.eligibility?.aides?.filter(a => !/^Attention/.test(a)).slice(0, 3).join(', ');
  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const eco = argumentaire(lead).economie;
  const ecoTxt = eco ? ` D'après le diagnostic, le chauffage représente environ ${eco.actuel.toLocaleString('fr-FR')} € par an : l'économie possible est de l'ordre de ${(Math.round(eco.gain / 50) * 50).toLocaleString('fr-FR')} € par an (estimation, à confirmer par une étude).` : '';
  return `${E().nom}
${E().site || ''}

Aux occupants
${lead.address || ''}

Le ${today}

Objet : votre chauffage${d.type_energie_principale_chauffage ? ` au ${String(d.type_energie_principale_chauffage).toLowerCase()}` : ''} et les aides pour une pompe à chaleur

Madame, Monsieur,

Le diagnostic de performance énergétique (DPE) de ce logement, publié dans la base publique de l'ADEME, indique une étiquette ${d.etiquette_dpe || '—'}${d.type_energie_principale_chauffage ? ` et un chauffage au ${String(d.type_energie_principale_chauffage).toLowerCase()}` : ''}.

Pour ce type de logement, une ${lead.recommendation || 'pompe à chaleur'} permet souvent de réduire fortement la facture de chauffage.${ecoTxt} Des aides peuvent financer une partie des travaux${aides ? ` : ${aides}` : ''} (montants selon vos revenus, à vérifier ensemble).

Nous sommes installateur ${E().rge || 'RGE'}. Nous vous proposons une étude gratuite et sans engagement.${E().telephone ? ` Appelez-nous au ${E().telephone}, ou laissez` : ' Laissez'} simplement votre numéro (1 minute) sur :
${lienEtude(lead)}
et nous vous rappelons au moment de votre choix.

Si vous êtes locataire, n'hésitez pas à transmettre ce courrier à votre propriétaire.

Veuillez agréer, Madame, Monsieur, nos salutations distinguées.

${E().nom}

—
Information sur vos données : l'adresse de ce logement provient de la base publique des DPE de l'ADEME (données ouvertes). Nous ne détenons ni votre nom ni vos coordonnées. Pour ne plus recevoir de courrier de notre part, contactez-nous (${E().telephone || 'formulaire ci-dessus'}) : l'adresse sera ajoutée à notre liste d'opposition.`;
}

function agencyMail(lead) {
  return `Objet : chiffrage pompe à chaleur offert pour vos biens classés ${lead.data?.etiquette_dpe || 'E, F ou G'}

Bonjour,

J'ai vu votre annonce « ${lead.title} ». Les acquéreurs hésitent souvent devant un DPE faible et un chauffage ${lead.data?.type_energie_principale_chauffage ? 'au ' + String(lead.data.type_energie_principale_chauffage).toLowerCase() : 'ancien'}.

Nous sommes installateur ${E().rge || 'RGE'} (${E().nom}). Nous pouvons fournir, gratuitement, une estimation « pompe à chaleur + aides » à joindre au dossier de vente : cela rassure les acheteurs et aide à défendre le prix.

Seriez-vous ouvert à un essai sur ce bien ?

Bien cordialement,
${E().nom}${E().telephone ? ' — ' + E().telephone : ''}

Pour ne plus recevoir nos messages, répondez simplement « STOP ».`;
}
