// Liens pour aller vérifier soi-même chaque piste : l'annonce, le document officiel, la maison sur la carte.
// (mêmes identifiants que sources/ademe.js, recopiés pour éviter une dépendance circulaire avec db.js)
const DS = { dpe: 'dpe03existant', audit: 'ync2epx48x9azbdnggbygqp0', tertiaire: 'j9ol0fwjqckyf49vr29nknbu' };

const ADEME = 'https://data.ademe.fr/data-fair/api/v1/datasets/';

// Quel jeu de données ADEME contient ce document ?
export function datasetOf(doc) {
  const n = String(doc?.numero || '');
  if (/audit/i.test(doc?.type || '') || /^A/i.test(n)) return { ds: DS.audit, champ: 'n_audit' };
  if (/^\d{4}T/i.test(n) || /tertiaire/.test(doc?.robot || '')) return { ds: DS.tertiaire, champ: 'numero_dpe' };
  return { ds: DS.dpe, champ: 'numero_dpe' };
}

export function ademeLineUrl(doc) {
  const { ds, champ } = datasetOf(doc);
  return `${ADEME}${ds}/lines?size=1&qs=${encodeURIComponent(`${champ}:"${doc.numero}"`)}`;
}

export function liensDe(l) {
  const out = [];
  const d = l.data || {};
  const docs = (d.documents || []).filter(x => x?.numero);
  // 1. Annonce / demande d'origine (web, Leboncoin via le favori, Reddit, formulaire…)
  if (l.contact?.annonce) out.push({ type: 'annonce', label: 'Voir l’annonce (lien enregistré dans la fiche)', url: l.contact.annonce });
  if (d.annonceTrouvee?.url && d.annonceTrouvee.url !== l.contact?.annonce) {
    const a = d.annonceTrouvee;
    out.push({ type: 'annonce', label: `Voir l’annonce de vente sur ${a.site || 'le site'} (rapprochement ${a.confiance} : ${(a.motifs || []).join(', ')})`, url: a.url });
  }
  if (l.url && !String(l.url).includes('observatoire-dpe-audit')) {
    out.push({ type: 'annonce', label: l.kind === 'demande' ? 'Voir la demande d’origine' : 'Voir l’annonce', url: l.url });
  }
  // 2. Documents officiels (DPE / audit) : fiche lisible dans la veille + site officiel ADEME
  for (const doc of docs) {
    const audit = datasetOf(doc).ds === DS.audit;
    out.push({ type: 'document', label: `${audit ? 'Audit' : 'DPE'} n° ${doc.numero}${doc.date ? ` du ${String(doc.date).slice(0, 10)}` : ''} — fiche détaillée`,
      url: `/document?n=${encodeURIComponent(doc.numero)}&t=${encodeURIComponent(doc.type || '')}` });
    if (!audit) out.push({ type: 'officiel', label: `DPE n° ${doc.numero} sur le site officiel ADEME`, url: `https://observatoire-dpe-audit.ademe.fr/afficher-dpe/${doc.numero}` });
  }
  // 3. Voir le bâtiment
  if (l.lat && l.lon) {
    out.push({ type: 'streetview', label: 'Voir la façade (Street View)', url: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${l.lat},${l.lon}` });
  }
  if (l.address) out.push({ type: 'carte', label: 'Carte', url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address)}` });
  // 4. Bien en vente (audit de vente) sans annonce retrouvée : recherches prêtes à cliquer
  const enVente = docs.some(x => datasetOf(x).ds === DS.audit) || /vente|à vendre/i.test(l.title || '');
  if (enVente && !out.some(x => x.type === 'annonce')) {
    const surf = Math.round(Number(d.surface_habitable_logement || d.surface_habitable_immeuble || 0));
    const type = /immeuble/.test(d.type_batiment || d.kind || '') ? 'immeuble' : /appartement/.test(d.type_batiment || '') ? 'appartement' : 'maison';
    if (surf && l.city) {
      const base = `${type} "${surf} m²" ${l.city}`;
      out.push({ type: 'vente', label: `Chercher l’annonce sur Leboncoin (${type} ${surf} m² à ${l.city})`, url: `https://www.google.com/search?q=${encodeURIComponent(`${base} site:leboncoin.fr`)}` });
      out.push({ type: 'vente2', label: 'Chercher sur tous les sites d’annonces (SeLoger, PAP, Bien’ici…)', url: `https://www.google.com/search?q=${encodeURIComponent(`${base} à vendre (site:seloger.com OR site:pap.fr OR site:bienici.com OR site:logic-immo.com OR site:paruvendu.fr OR site:leboncoin.fr)`)}` });
    } else if (l.address) {
      out.push({ type: 'vente', label: 'Chercher l’annonce de vente', url: `https://www.google.com/search?q=${encodeURIComponent(`"${l.address.replace(/\b\d{5}\b.*$/, '').trim()}" ${l.city || ''} à vendre`)}` });
    }
  }
  return out;
}

/** Site d'annonces d'une piste (clé courte + nom lisible), ou null. */
export const SITES_NOMS = { 'leboncoin.fr': 'Leboncoin', 'pap.fr': 'PAP', 'seloger.com': 'SeLoger', 'bienici.com': 'Bien’ici', 'logic-immo.com': 'Logic-Immo',
  'paruvendu.fr': 'ParuVendu', 'ouestfrance-immo.com': 'Ouest-France Immo', 'superimmo.com': 'Superimmo', 'avendrealouer.fr': 'AVendreALouer', 'figaroimmo.fr': 'Figaro Immo', 'proprietes.lefigaro.fr': 'Figaro Immo' };
export function siteAnnonce(l) {
  const d = l.data || {};
  for (const u of [d.annonceTrouvee?.url, l.contact?.annonce, l.url]) {
    if (!u) continue;
    let h = ''; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch { continue; }
    const k = Object.keys(SITES_NOMS).find(x => h === x || h.endsWith('.' + x));
    if (k) return { cle: k.split('.')[0], nom: SITES_NOMS[k], url: u };
  }
  return null;
}
