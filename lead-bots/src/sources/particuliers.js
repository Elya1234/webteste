// Robot « Chasseur de particuliers » : cherche directement les annonces de maisons à vendre PAR DES PARTICULIERS dans la zone.
// Une recherche = jusqu'à 20 annonces vérifiées (au lieu d'une seule maison par recherche pour le robot « annonces »).
//  - On ne lit jamais les pages Leboncoin / PAP : seulement le titre et l'extrait publics du moteur de recherche.
//  - On ne garde que les annonces où le vendeur est un PARTICULIER prouvé (src/vendeur.js) et sans pompe à chaleur.
import { env, config } from '../config.js';
import { getLead, getState, setState } from '../db.js';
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
    qs.push({ q: `site:pap.fr vente maison ${v}`, ville: v });
    qs.push({ q: `site:leboncoin.fr ventes_immobilieres maison ${v} particulier`, ville: v });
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

export async function* fetchParticuliers({ stats = {} } = {}) {
  if (!env.serpapiKey && !env.braveKey) throw new Error('SERPAPI_KEY ou BRAVE_API_KEY absente : chasseur de particuliers en attente');
  const qs = requetes();
  const per = config.particuliers?.requetesParPassage ?? 3;
  let i = getState('particuliers:curseur') || 0;
  Object.assign(stats, { requetes: [], annoncesVues: 0, particuliers: 0, rejets: {} });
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
      const lead = await postToLead({ source: 'particuliers', externalId: id, title: r.title, text: r.snippet, url: r.url, location: Q.ville, forceListing: true,
        extra: { requete: Q.q, domaine: tri.host, annonceTrouvee: { url: r.url, titre: r.title, extrait: r.snippet, site: tri.host, confiance: 'forte', particulier: true, vendeur: tri.vendeur, telephones: c?.telephones || [], emails: c?.emails || [], trouvee_le: new Date().toISOString() } } });
      if (c?.telephones?.length) lead.contacts = { ...(lead.contacts || {}), telephones: c.telephones };
      yield lead;
    }
    setState('particuliers:curseur', (i + 1) % qs.length);
    await new Promise(r => setTimeout(r, 1200));
  }
}
