// Transforme un message public (forum, Reddit, RSS, recherche web, marque-page, formulaire du site) en piste notée.
import { createHash } from 'node:crypto';
import { isBusinessPage, isForumUrl, scorePost, findLocation, recommendPost, deptOf, looksLikeListing, scoreListing, recommendProperty, eligibility } from '../analyze.js';
import { qualifyPost } from '../ai.js';
import { extractContacts } from '../contacts.js';

export const hash = s => createHash('sha1').update(String(s)).digest('hex').slice(0, 16);

export async function postToLead({ source, externalId, title, text, url, author, published_at, location, consent = false, extra, forceListing = false }) {
  const loc = findLocation(`${location || ''} ${title || ''} ${text || ''}`) || {};
  if (!consent && (forceListing || looksLikeListing(`${title} ${text}`))) return listingLead({ source, externalId, title, text, url, author, published_at, location, loc, extra });
  // Page d'un installateur / d'une entreprise : ce n'est pas un particulier qui demande (et le numéro est celui de l'entreprise)
  if (!consent && source === 'web' && isBusinessPage(`${title} ${text}`, url)) return null;
  const base = scorePost({ title, text, published_at, location: location || loc.postcode || loc.dept });
  let { score, grade, reasons } = base;
  let summary = null, reply = null, recommendation = recommendPost(`${title} ${text}`);

  // Complément IA (si activée) : affine l'intention et propose une réponse publique.
  if (score >= 25 && !consent) {
    try {
      const ai = await qualifyPost({ title, text, url });
      if (ai) {
        if (ai.pertinent === false || ai.auteur === 'professionnel') score = Math.min(score, 15);
        else score = Math.round(score * 0.5 + (Number(ai.intention) || 0) * 0.5);
        summary = ai.resume || null; reply = ai.reponse || null;
        if (ai.projet) recommendation = ai.projet;
        reasons = [...reasons, `IA : intention ${ai.intention}/100, urgence ${ai.urgence}`];
        grade = score >= 70 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D';
      }
    } catch (e) { reasons = [...reasons, 'IA indisponible : analyse par règles']; }
  }
  if (consent) { score = 100; grade = 'A'; reasons = ['Demande reçue directement (consentement donné)', ...reasons.filter(r => !/Hors sujet/.test(r))]; }

  return {
    id: `${source}:${externalId || hash(url || title + text)}`,
    source, kind: 'demande',
    title: String(title || '').slice(0, 300),
    text: String(text || '').slice(0, 5000),
    url, address: location || null,
    postcode: loc.postcode || null, dept: loc.dept || (loc.postcode ? deptOf(loc.postcode) : null),
    data: { author: author || null, ...extra },
    score, grade, reasons, summary, reply, recommendation,
    eligibility: null, consent, published_at: published_at || null,
    contacts: consent || (source === 'web' && !isForumUrl(url)) ? null : extractContacts(text),
  };
}

/** Annonce immobilière (vente / location) : notée comme un logement, pas comme une demande. */
function listingLead({ source, externalId, title, text, url, author, published_at, location, loc, extra }) {
  let { score, grade, reasons, dpe } = scoreListing(`${title} ${text}`);
  const e = dpe.type_energie_principale_chauffage || '';
  let verification;
  if (/PAC/.test(e)) { score = 0; grade = 'D'; reasons = ['Déjà chauffé par pompe à chaleur : écarté', ...reasons]; verification = { statut: 'exclu', motif: 'PAC mentionnée dans l’annonce' }; }
  else if (/fioul|gaz|gpl/i.test(e)) verification = { statut: 'confirme', controles: [`Chauffage ${e.toLowerCase()} indiqué dans l’annonce`, 'Aucune pompe à chaleur mentionnée'] };
  else { score = Math.min(score, 45); verification = { statut: 'a_verifier', controles: ['Type de chauffage non précisé dans l’annonce : à vérifier'] }; if (e) { score = Math.min(score, 25); reasons.unshift(`Chauffage ${e.toLowerCase()} (pas gaz / fioul)`); } }
  grade = score >= 70 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D';
  return {
    id: `${source}:${externalId || hash(url || title + text)}`,
    source, kind: 'bien',
    title: String(title || '').slice(0, 300), text: String(text || '').slice(0, 5000), url,
    address: location || null, postcode: loc.postcode || null, dept: loc.dept || (loc.postcode ? deptOf(loc.postcode) : null),
    data: { author: author || null, annonce: true, ...dpe, ...extra },
    score, grade, reasons, summary: null, reply: null,
    recommendation: recommendProperty(dpe), eligibility: eligibility(dpe),
    consent: false, published_at: published_at || null, verification,
  };
}
