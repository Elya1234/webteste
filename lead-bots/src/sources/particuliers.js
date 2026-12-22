// Robot « Chasseur de particuliers » : cherche directement les annonces de maisons à vendre PAR DES PARTICULIERS dans la zone.
// Une recherche = jusqu'à 20 annonces vérifiées (au lieu d'une seule maison par recherche pour le robot « annonces »).
//  - On ne lit jamais les pages Leboncoin / PAP : seulement le titre et l'extrait publics du moteur de recherche.
//  - On ne garde que les annonces où le vendeur est un PARTICULIER prouvé (src/vendeur.js) et sans pompe à chaleur.
import { env, config } from '../config.js';
import { getLead, getState, setState, ademeCommune, setData, listLeads } from '../db.js';
import { serpapi, brave } from './search.js';
import { postToLead, hash } from './post.js';
import { estUneAnnonce } from '../analyze.js';
import { typeVendeur } from '../vendeur.js';
import { extractContacts } from '../contacts.js';

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VILLES = ['Villeurbanne', 'Vénissieux', 'Caluire-et-Cuire', 'Bron', 'Vaulx-en-Velin', 'Saint-Priest', 'Villefranche-sur-Saône', 'Rillieux-la-Pape', 'Meyzieu', 'Oullins', 'Décines-Charpieu', 'Sainte-Foy-lès-Lyon', 'Tassin-la-Demi-Lune', 'Écully', 'Givors', 'Mions', 'Genas', 'Brignais', 'Saint-Genis-Laval', 'Francheville', 'Craponne', 'Limonest', 'Anse', 'Tarare', 'Belleville-en-Beaujolais', 'Gleizé', 'Limas', 'Chaponost', 'Corbas', 'Neuville-sur-Saône', 'Lyon'];

export function requetes(villes = config.particuliers?.villes || VILLES) {
  const qs = [];
  for (const v of villes) {
    qs.push({ q: `site:pap.fr inurl:annonces/maison ${v}`, ville: v });
    qs.push({ q: `site:leboncoin.fr ventes_immobilieres "particulier" maison ${v}`, ville: v });
    qs.push({ q: `maison à vendre ${v} "particulier" (fioul OR gaz) -agence (site:leboncoin.fr OR site:pap.fr OR site:paruvendu.fr)`, ville: v });
  }
  return qs;
}

/** Résultat de recherche → annonce de particulier gardée, ou raison du rejet. */
export function trier(r) {
  const host = (() => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const t = norm(`${r.title} ${r.snippet}`);
  if (!/leboncoin\.fr|pap\.fr|paruvendu\.fr|entreparticuliers\.com|ouestfrance-immo\.com/.test(host)) return { ok: false, pourquoi: 'site' };
  if (!estUneAnnonce(r.url) || /\b\d+ annonces\b|resultats/.test(t)) return { ok: false, pourquoi: 'pas une annonce' };
  if (/location|a louer|\/locations?\//.test(t + norm(r.url)) && !/vente|a vendre/.test(t)) return { ok: false, pourquoi: 'location' };
  if (/appartement|studio|\bt[1-5]\b|terrain seul|parking|garage seul/.test(t) && !/maison|villa|pavillon/.test(t)) return { ok: false, pourquoi: 'pas une maison' };
  if (/pompe a chaleur|\bpac\b|aerotherm|geotherm/.test(t)) return { ok: false, pourquoi: 'déjà une PAC' };
  const v = typeVendeur({ texte: `${r.title} ${r.snippet}`, host });
  if (v.type !== 'particulier') return { ok: false, pourquoi: v.type === 'pro' ? 'pro / agence' : 'vendeur non prouvé', vendeur: v };
  return { ok: true, host, vendeur: v };
}

async function chercher(q) {
  if (env.serpapiKey) {
    try { return await serpapi(q, { periode: 'qdr:m', usage: 'particuliers' }); }
    catch (e) { if (!env.braveKey || !/quota/i.test(e.message)) throw e; }
  }
  if (env.braveKey) return brave(q, { periode: 'pm' });
  throw new Error('SERPAPI_KEY ou BRAVE_API_KEY absente');
}

/** Infos de la maison lues dans l'annonce : commune, code postal, surface, pièces, prix, DPE, chauffage. */
export function infosAnnonce(texte, ville) {
  const t = norm(texte);
  const cp = texte.match(/\b(69\d{3})\b/);
  const surf = t.match(/(\d{2,4})(?:[.,]\d+)?\s?m(?:2|²|\s?carres?)/);
  const pieces = t.match(/(\d{1,2})\s?pieces?\b|\bt(\d)\b|\bf(\d)\b/);
  const prix = texte.match(/(\d{1,3}(?:[ .\u202f\u00a0]?\d{3}){1,2})\s?(?:€|euros?)/i) || texte.match(/\b(\d{1,3}(?:[.\u202f\u00a0 ]\d{3}){1,2})(?![\d)])/);
  const dpe = t.match(/(?:dpe|classe energie|etiquette)\W{0,12}([a-g])\b/);
  const ch = /fioul|mazout/.test(t) ? 'Fioul' : /\bgaz\b|chaudiere gaz/.test(t) ? 'Gaz' : /pompe a chaleur|\bpac\b/.test(t) ? 'PAC' : /electrique|radiateurs?/.test(t) ? 'Électrique' : /\bbois\b|poele|granules/.test(t) ? 'Bois' : null;
  // La vraie commune de l'annonce (« Lyon 3E (69003) », « Bron (69500) ») plutôt que celle de la recherche
  const arr = t.match(/\blyon\s?(\d{1,2})\s?(?:e|er|eme)\b/);
  let postcode = cp?.[1] || (arr ? `690${String(arr[1]).padStart(2, '0')}` : null);
  if (arr || /^690\d\d$/.test(postcode || '')) ville = `Lyon ${Number((postcode || '').slice(-2)) || arr?.[1]}e`;
  else { const vm = texte.match(/([A-ZÉÈ][\p{L}' -]{2,40}?)\s*\((69\d{3})\)/u); if (vm) ville = vm[1].trim().replace(/^.*m²\s*/, ''); }
  return { v: 3, ville, postcode, surface: surf ? Number(surf[1]) : null, pieces: pieces ? Number(pieces[1] || pieces[2] || pieces[3]) : null,
    prix: prix ? Number(prix[1].replace(/\D/g, '')) : null, dpe: dpe ? dpe[1].toUpperCase() : null, chauffage: ch };
}

/** Croise l'annonce avec les diagnostics officiels (ADEME) de la commune : même surface (±2 m²), et même DPE si connu. */
export function croiserAdeme(info) {
  if (!info.surface) return { statut: 'inconnu', candidats: [] };
  const sameCity = l => !!info.postcode || !info.ville || !l.city || norm(l.city).replace(/-/g, ' ').startsWith(norm(info.ville).replace(/-/g, ' ').split(' ')[0]);
  const c = ademeCommune(info).filter(l => {
    const d = l.data || {}, s = Number(d.surface_habitable_logement || 0);
    return sameCity(l) && /maison/i.test(d.type_batiment || 'maison') && s && Math.abs(s - info.surface) <= 2 && (!info.dpe || !d.etiquette_dpe || d.etiquette_dpe === info.dpe);
  });
  const fiche = l => ({ id: l.id, adresse: l.address && l.postcode && String(l.address).includes(l.postcode) ? l.address : [l.address, l.postcode, l.city].filter(Boolean).join(' '), date: l.data?.date_etablissement_dpe || l.published_at || null, chauffage: l.data?.type_energie_principale_chauffage || null, dpe: l.data?.etiquette_dpe || null, surface: Number(l.data?.surface_habitable_logement) || null, annee: l.data?.periode_construction || l.data?.annee_construction || null });
  if (c.length === 1) return { statut: 'trouve', candidats: [fiche(c[0])] };
  if (c.length > 1 && c.length <= 4) return { statut: 'plusieurs', candidats: c.map(fiche) };
  return { statut: c.length ? 'trop' : 'aucun', nombre: c.length, candidats: [] };
}

/** Annonces déjà enregistrées sans fiche « maison » : on complète (commune, surface, chauffage via ADEME). */
export function completerAnciennes() {
  let n = 0;
  for (const l of listLeads({ source: 'particuliers', limit: 500 }).leads) {
    const d = l.data || {};
    if (d.maison?.v === 3 && d.dpeProbable && d.chauffageVerif) continue;
    const info = infosAnnonce(`${l.title} ${l.text}`, l.address || l.city);
    const ville = info.ville;
    const croise = croiserAdeme(info);
    const vc = verifChauffage(info, croise);
    const data = { ...d, maison: info, dpeProbable: croise, chauffageVerif: vc.statut, type_batiment: 'maison', surface_habitable_logement: info.surface,
      type_energie_principale_chauffage: vc.statut === 'confirme' ? vc.chauffage : null, etiquette_dpe: info.dpe || null };
    setData(l.id, data, { city: ville, postcode: info.postcode, verification: vc.statut === 'exclu' ? { statut: 'exclu', motif: vc.motif } : { statut: vc.statut, controles: vc.controles } });
    n++;
  }
  return n;
}

/**
 * Le chauffage est-il VRAIMENT gaz / fioul, sans PAC ? Confirmé seulement si :
 *  - l'annonce l'écrit elle-même (gaz / fioul, sans parler de PAC), ou
 *  - UNE seule maison correspond dans les diagnostics officiels ET ce diagnostic a moins de 3 ans
 *    (un diagnostic plus ancien peut dater d'avant l'installation d'une PAC).
 * Sinon : « à vérifier » — la maison n'est PAS mise en avant.
 */
export function verifChauffage(info, croise, now = Date.now()) {
  if (info.chauffage === 'PAC') return { statut: 'exclu', motif: 'L’annonce parle d’une pompe à chaleur' };
  if (info.chauffage === 'Gaz' || info.chauffage === 'Fioul') return { statut: 'confirme', chauffage: info.chauffage, controles: [`Chauffage ${info.chauffage.toLowerCase()} écrit dans l’annonce`, 'L’annonce ne parle pas de pompe à chaleur'] };
  const c1 = croise.statut === 'trouve' ? croise.candidats[0] : null;
  if (c1) {
    const t = Date.parse(c1.date || ''), age = Number.isNaN(t) ? null : (now - t) / 31557600000;
    if (age != null && age <= 3) return { statut: 'confirme', chauffage: c1.chauffage, controles: [`Chauffage ${String(c1.chauffage).toLowerCase()} d’après le diagnostic officiel du ${new Date(t).toLocaleDateString('fr-FR')}`, 'Aucune pompe à chaleur dans ce diagnostic récent'] };
    return { statut: 'a_verifier', chauffage: c1.chauffage, controles: [`Diagnostic officiel ${age != null ? `de ${new Date(t).getFullYear()}` : 'sans date'} : ${String(c1.chauffage).toLowerCase()} à l’époque, une PAC a pu être installée depuis`] };
  }
  return { statut: 'a_verifier', controles: [croise.statut === 'trop' ? `${croise.nombre} maisons de cette surface dans la commune : impossible de savoir laquelle` : 'Chauffage non écrit dans l’annonce et aucun diagnostic officiel ne correspond', 'Il a peut-être déjà une pompe à chaleur : à vérifier avant tout'] };
}

export async function* fetchParticuliers({ stats = {} } = {}) {
  if (!env.serpapiKey && !env.braveKey) throw new Error('SERPAPI_KEY ou BRAVE_API_KEY absente : chasseur de particuliers en attente');
  const qs = requetes();
  const per = config.particuliers?.requetesParPassage ?? 3;
  let i = getState('particuliers:curseur') || 0;
  Object.assign(stats, { requetes: [], annoncesVues: 0, particuliers: 0, rejets: {} });
  stats.completees = completerAnciennes();
  for (let n = 0; n < per; n++, i++) {
    const Q = qs[i % qs.length];
    let results;
    try { results = await chercher(Q.q); }
    catch (e) { setState('particuliers:curseur', i % qs.length); if (/quota|401|403|absente/i.test(e.message)) throw e; stats.erreurs = (stats.erreurs || 0) + 1; continue; }
    stats.requetes.push(`${Q.q} → ${results.length}`);
    for (const r of results) {
      if (!r.url) continue;
      stats.annoncesVues++;
      const tri = trier(r);
      if (!tri.ok) { stats.rejets[tri.pourquoi] = (stats.rejets[tri.pourquoi] || 0) + 1; if ((stats.exemplesRejets ||= []).length < 6) stats.exemplesRejets.push(`${tri.pourquoi} : ${String(r.title).slice(0, 80)}`); continue; }
      const id = hash(r.url);
      if (getLead(`particuliers:${id}`)) continue;
      stats.particuliers++;
      const c = extractContacts(`${r.title} ${r.snippet}`);
      const info = infosAnnonce(`${r.title} ${r.snippet}`, Q.ville);
      if (!info.postcode && Q.ville === 'Lyon') info.ville = null;
      const croise = croiserAdeme(info);
      const vc = verifChauffage(info, croise);
      if (vc.statut === 'exclu') { stats.rejets['déjà une PAC'] = (stats.rejets['déjà une PAC'] || 0) + 1; continue; }
      if (vc.statut === 'confirme') stats.chauffageConfirme = (stats.chauffageConfirme || 0) + 1;
      const lead = await postToLead({ source: 'particuliers', externalId: id, title: r.title, text: r.snippet, url: r.url, location: Q.ville, forceListing: true,
        extra: { requete: Q.q, domaine: tri.host, maison: info, dpeProbable: croise, chauffageVerif: vc.statut, ...(vc.statut === 'confirme' ? { type_energie_principale_chauffage: vc.chauffage } : { type_energie_principale_chauffage: null }), etiquette_dpe: info.dpe || null, type_batiment: 'maison', surface_habitable_logement: info.surface, annonceTrouvee: { url: r.url, titre: r.title, extrait: r.snippet, site: tri.host, confiance: 'forte', particulier: true, vendeur: tri.vendeur, telephones: c?.telephones || [], emails: c?.emails || [], trouvee_le: new Date().toISOString() } } });
      lead.city = info.ville || Q.ville; if (info.postcode) { lead.postcode = info.postcode; lead.dept = '69'; }
      lead.verification = { statut: vc.statut, controles: vc.controles };
      if (vc.statut === 'confirme') { lead.score = Math.max(lead.score, 70); lead.grade = 'A'; }
      if (c?.telephones?.length) lead.contacts = { ...(lead.contacts || {}), telephones: c.telephones };
      yield lead;
    }
    setState('particuliers:curseur', (i + 1) % qs.length);
    await new Promise(r => setTimeout(r, 1200));
  }
}
