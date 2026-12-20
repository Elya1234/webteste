// Robots CHERCHEURS sur Google (et Brave) : des dizaines de requêtes × les villes de votre zone,
// pour trouver les gens qui veulent une pompe à chaleur ET les annonces de maisons chauffées au gaz / fioul.
//  google  : vrais résultats Google via SerpAPI (clé SERPAPI_KEY)
//  brave   : moteur Brave Search (clé BRAVE_API_KEY), complète Google
// Chaque passage traite une tranche de requêtes et reprend ensuite où il s'était arrêté (toutes les requêtes tournent).
import { config, env } from '../config.js';
import { getState, setState, getLead } from '../db.js';
import { postToLead, hash } from './post.js';
import { readPage } from './reader.js';

let communesCache = null;
/** Villes de la zone, les plus peuplées d'abord (API officielle geo.api.gouv.fr). */
export async function communes() {
  if (communesCache) return communesCache;
  const max = config.recherche?.villesParDepartement || 25;
  const out = [];
  for (const d of config.zones.departements || []) {
    try {
      const r = await fetch(`https://geo.api.gouv.fr/departements/${d}/communes?fields=nom,population`, { signal: AbortSignal.timeout(20000) });
      const list = (await r.json()).sort((a, b) => (b.population || 0) - (a.population || 0)).slice(0, max);
      out.push(...list.map(c => c.nom));
    } catch {}
  }
  for (const cp of config.zones.codesPostaux || []) out.push(cp);
  return (communesCache = out.length ? out : ['France']);
}

/** Toutes les requêtes : modèles × villes. type = 'demande' (quelqu'un cherche) ou 'annonce' (bien à vendre). */
export async function allQueries() {
  const r = config.recherche || {};
  const villes = await communes();
  const qs = [];
  for (const v of villes) {
    for (const t of r.modelesDemandes || []) qs.push({ q: t.replaceAll('{ville}', v), type: 'demande', ville: v });
    for (const t of r.modelesAnnonces || []) qs.push({ q: t.replaceAll('{ville}', v), type: 'annonce', ville: v });
  }
  return qs;
}

// Quota SerpAPI (offre gratuite : 250 recherches / mois) : compteur par jour et par mois, conservé dans la base,
// pour ne jamais dépasser même si l'application redémarre. Chaque robot a sa part du jour.
function quotaSerp(usage) {
  const Q = config.recherche?.quotaSerpapi || {};
  const now = new Date(), mois = now.toISOString().slice(0, 7), jour = now.toISOString().slice(0, 10);
  const m = getState(`serpapi:${mois}`) || 0, j = getState(`serpapi:${jour}:${usage}`) || 0;
  const parJour = (Q.parJour || {})[usage] ?? 2;
  if (m >= (Q.mois ?? 240)) throw new Error(`quota SerpAPI du mois atteint (${m} recherches) : reprise le mois prochain`);
  if (j >= parJour) throw new Error(`quota du jour atteint pour ${usage} (${j}/${parJour}) : reprise demain`);
  setState(`serpapi:${mois}`, m + 1); setState(`serpapi:${jour}:${usage}`, j + 1);
}
export async function serpapi(q, { periode, usage = 'google' } = {}) {
  quotaSerp(usage);
  const p = new URLSearchParams({ engine: 'google', q, hl: 'fr', gl: 'fr', google_domain: 'google.fr', num: '20', tbs: periode ?? (config.recherche?.periodeGoogle || 'qdr:m'), api_key: env.serpapiKey });
  const r = await fetch(`https://serpapi.com/search.json?${p}`, { signal: AbortSignal.timeout(60000) });
  const js = await r.json();
  if (!r.ok || js.error) throw new Error(`SerpAPI : ${js.error || r.status}`);
  return (js.organic_results || []).map(x => ({ url: x.link, title: x.title, snippet: x.snippet, date: x.date }));
}
export async function brave(q, { periode } = {}) {
  const p = new URLSearchParams({ q, country: 'fr', search_lang: 'fr', count: '20', freshness: periode ?? (config.recherche?.periodeBrave || 'pm') });
  const r = await fetch(`https://api.search.brave.com/res/v1/web/search?${p}`, { headers: { 'X-Subscription-Token': env.braveKey, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Brave ${r.status}`);
  return ((await r.json()).web?.results || []).map(x => ({ url: x.url, title: x.title, snippet: String(x.description || '').replace(/<[^>]+>/g, ''), date: x.page_age || x.age }));
}
const ENGINES = { google: { fn: serpapi, key: () => env.serpapiKey, nom: 'SERPAPI_KEY' }, brave: { fn: brave, key: () => env.braveKey, nom: 'BRAVE_API_KEY' } };

const frDate = s => { if (!s) return null; const d = Date.parse(s); if (!Number.isNaN(d)) return new Date(d).toISOString();
  const m = String(s).match(/il y a (\d+) (jour|heure|semaine|mois)/); if (!m) return null;
  const mult = { heure: 36e5, jour: 864e5, semaine: 6048e5, mois: 2592e6 }[m[2]]; return new Date(Date.now() - Number(m[1]) * mult).toISOString(); };

export function makeSearchBot(engine) {
  return async function* ({ stats = {} } = {}) {
    const E = ENGINES[engine];
    if (!E.key()) throw new Error(`${E.nom} absente du fichier .env : robot ${engine} en attente`);
    const queries = await allQueries();
    const per = config.recherche?.[`requetesParPassage_${engine}`] ?? config.recherche?.requetesParPassage ?? 10;
    const key = `search:${engine}:curseur`;
    let i = getState(key) || 0;
    stats.requetes = [];
    for (let n = 0; n < Math.min(per, queries.length); n++, i++) {
      const Q = queries[i % queries.length];
      let results = [];
      try { results = await E.fn(Q.q); } catch (e) { stats.erreurs = [...(stats.erreurs || []), e.message]; if (/401|403|Invalid API key|quota|plan/i.test(e.message)) break; continue; }
      stats.requetes.push(`${Q.q} → ${results.length} résultats`);
      for (const res of results) {
        if (!res.url) continue;
        const id = hash(res.url);
        if (getLead(`web:${id}`)) continue; // déjà analysé
        // On lit la page publique (sauf sites qui l'interdisent) pour avoir la demande complète et la date
        const page = Q.type === 'demande' ? await readPage(res.url) : null;
        stats.pagesLues = (stats.pagesLues || 0) + (page ? 1 : 0);
        yield postToLead({ source: 'web', externalId: id, title: res.title, text: [res.snippet, page?.text].filter(Boolean).join('\n\n'), url: res.url,
          published_at: page?.date || frDate(res.date), location: Q.ville, forceListing: Q.type === 'annonce',
          extra: { moteur: engine, requete: Q.q, domaine: new URL(res.url).hostname.replace(/^www\./, '') } });
      }
      setState(key, (i + 1) % queries.length);
      await new Promise(r => setTimeout(r, 1200));
    }
    stats.totalRequetes = queries.length;
  };
}
