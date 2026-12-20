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
  // 4. Bien en vente (audit de vente) : retrouver l'annonce immobilière
  const enVente = docs.some(x => datasetOf(x).ds === DS.audit) || /vente|à vendre/i.test(l.title || '');
  if (enVente && l.address) {
    const rue = l.address.replace(/\b\d{5}\b.*$/, '').trim();
    const q = `"${rue}" ${l.city || ''} maison OR appartement OR immeuble à vendre`;
    out.push({ type: 'vente', label: 'Chercher l’annonce de vente', url: `https://www.google.com/search?q=${encodeURIComponent(q)}` });
  }
  return out;
}
