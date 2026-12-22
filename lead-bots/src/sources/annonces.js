// Robot « annonces » : pour chaque maison / immeuble qui a un audit de vente (donc mis en vente),
// retrouve l'annonce immobilière correspondante sur les sites d'annonces, via un moteur de recherche.
//  - On ne lit jamais les pages des sites d'annonces (Leboncoin, SeLoger… l'interdisent) : seulement
//    le titre et l'extrait que le moteur de recherche affiche publiquement.
//  - Rapprochement : même commune + même surface (à 2 m² près), renforcé par l'étiquette DPE et l'énergie.
//  - Si le vendeur a écrit lui-même un numéro dans le titre / l'extrait, il est repris (« publié par le vendeur »).
import { env, config } from '../config.js';
import { auditsSansAnnonce, setAnnonce } from '../db.js';
import { serpapi, brave } from './search.js';
import { extractContacts } from '../contacts.js';

import { estUneAnnonce } from '../analyze.js';
import { typeVendeur } from '../vendeur.js';
export { estUneAnnonce };

export const SITES = ['leboncoin.fr', 'seloger.com', 'pap.fr', 'bienici.com', 'logic-immo.com', 'paruvendu.fr', 'ouestfrance-immo.com', 'superimmo.com', 'avendrealouer.fr', 'figaroimmo.fr'];

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

export function typeMot(d) {
  const t = norm(d?.type_batiment || d?.kind);
  return /immeuble/.test(t) ? 'immeuble' : /appartement/.test(t) ? 'appartement' : 'maison';
}
export function surfaceOf(d) {
  const s = Number(d?.surface_habitable_logement || d?.surface_habitable_immeuble || 0);
  return s > 8 ? Math.round(s) : null;
}

/** Requête de recherche pour retrouver l'annonce d'un bien. */
export function queryFor(lead, { sites = SITES } = {}) {
  const d = lead.data || {};
  const surf = surfaceOf(d);
  if (!surf || !lead.city) return null;
  const filtre = sites.map(x => `site:${x}`).join(' OR ');
  return `${typeMot(d)} "${surf} m²" ${lead.city} vente (${filtre})`;
}

/** Note la ressemblance entre un résultat de recherche et le bien (0 = rien à voir). */
export function matchResult(lead, r) {
  const d = lead.data || {};
  const surf = surfaceOf(d);
  const txt = norm(`${r.title} ${r.snippet}`);
  const host = (() => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  if (!SITES.some(x => host.endsWith(x))) return { score: 0 };
  if (!estUneAnnonce(r.url) || /\b\d+ annonces\b|resultats de recherche/.test(norm(r.title + ' ' + r.snippet))) return { score: 0 };
  if (/location|a louer|\/locations?\//.test(txt + norm(r.url)) && !/vente|a vendre/.test(txt)) return { score: 0 };
  const surfaces = [...txt.matchAll(/(\d{2,4}(?:[.,]\d+)?)\s?m(?:2|²|\s?carres?)/g)].map(m => Number(m[1].replace(',', '.')));
  const surfOk = surf && surfaces.some(x => Math.abs(x - surf) <= 2);
  const city = norm(lead.city).replace(/-/g, ' ');
  let cityOk = city && (txt.replace(/-/g, ' ').includes(city) || (lead.postcode && txt.includes(lead.postcode)));
  // Paris, Lyon, Marseille : le bon arrondissement est obligatoire (sinon « Lyon 6e » passerait pour « Lyon 4e »)
  const arr = /^(75|69|13)0\d\d$/.test(lead.postcode || '') && /^(paris|lyon|marseille)/.test(city) ? Number(String(lead.postcode).slice(-2)) : null;
  if (cityOk && arr) {
    const cites = [...txt.matchAll(/\b(\d{1,2}) ?(?:e|er|eme|ieme)\b|\b(?:75|69|13)0(\d\d)\b/g)].map(m => Number(m[1] || m[2]));
    cityOk = cites.includes(arr) && cites.every(n => n === arr);
  }
  if (!surfOk || !cityOk) return { score: 0 };
  // Maison ≠ appartement
  const type = typeMot(d);
  const ditAppart = /appartement|\bappart\b|\bstudio\b|\bduplex\b|\bloft\b/.test(txt), ditMaison = /\bmaison\b|\bvilla\b|pavillon|longere|ferme\b/.test(txt);
  if (type === 'maison' && ditAppart && !ditMaison) return { score: 0 };
  if (type === 'appartement' && ditMaison && !ditAppart) return { score: 0 };
  let score = 60;
  const motifs = [`surface ${surf} m²`, `commune ${lead.city}`];
  const lab = String(d.etiquette_dpe || d.classe_bilan_dpe || '').toLowerCase();
  if (lab && new RegExp(`(dpe|classe|energie|etiquette)\\W{0,12}${lab}\\b`).test(txt)) { score += 20; motifs.push(`DPE ${lab.toUpperCase()}`); }
  const en = norm(d.type_energie_principale_chauffage);
  if ((/fioul/.test(en) && /fioul|mazout/.test(txt)) || (/gaz/.test(en) && /\bgaz\b/.test(txt)) || (/gpl|propane/.test(en) && /gpl|propane|citerne/.test(txt))) { score += 10; motifs.push('même chauffage'); }
  if (typeMot(d) !== 'maison' || /maison|villa|pavillon/.test(txt)) score += 5;
  const vendeur = typeVendeur({ texte: `${r.title} ${r.snippet}`, host });
  return { score: score + (vendeur.type === 'particulier' ? 5 : 0), motifs, particulier: vendeur.type === 'particulier', vendeur, host };
}

/** Moteur : SerpAPI (Google) en priorité, puis Brave quand le quota SerpAPI est épuisé. */
async function chercher(q, usage) {
  if (env.serpapiKey) {
    try { return { results: await serpapi(q, { periode: 'qdr:y', usage }), moteur: 'Google' }; }
    catch (e) { if (!env.braveKey || !/quota/i.test(e.message)) throw e; }
  }
  if (env.braveKey) return { results: await brave(q, { periode: 'py' }), moteur: 'Brave' };
  throw new Error('SERPAPI_KEY ou BRAVE_API_KEY absente');
}

/** Rapproche les résultats d'un bien et enregistre l'annonce trouvée (ou « rien trouvé »). */
function enregistrer(lead, results) {
  const best = results.map(r => ({ r, m: matchResult(lead, r) })).filter(x => x.m.score >= 60).sort((a, b) => b.m.score - a.m.score)[0];
  if (!best) { setAnnonce(lead.id, null); return null; }
  const c = extractContacts(`${best.r.title} ${best.r.snippet}`);
  const annonce = {
    url: best.r.url, titre: best.r.title, extrait: best.r.snippet, site: best.m.host,
    confiance: best.m.score >= 80 ? 'forte' : 'moyenne', motifs: best.m.motifs, particulier: best.m.particulier, vendeur: best.m.vendeur,
    telephones: c?.telephones || [], emails: c?.emails || [], trouvee_le: new Date().toISOString(),
  };
  setAnnonce(lead.id, annonce);
  return annonce;
}

/** Bouton « Chercher son annonce » sur une fiche : une recherche, tout de suite. */
export async function chercherAnnonce(lead) {
  const q = queryFor(lead);
  if (!q) return { ok: false, message: 'Surface ou commune inconnue : impossible de retrouver l’annonce automatiquement. Utilisez les liens 🔎 de la fiche.' };
  const { results, moteur } = await chercher(q, 'manuel');
  const a = enregistrer(lead, results);
  if (!a) return { ok: true, trouve: false, message: `Aucune annonce correspondante trouvée sur ${moteur} (${results.length} résultats vérifiés). Le bien est peut-être vendu, ou l’annonce ne donne pas la surface.` };
  return { ok: true, trouve: true, annonce: a, message: `Annonce trouvée sur ${a.site}${a.particulier ? ' (particulier)' : ''}${a.telephones.length ? ` avec le numéro ${a.telephones.join(', ')}` : ' — pas de numéro visible dans l’extrait : ouvrez l’annonce'}.` };
}

export async function* fetchAnnonces({ stats = {} } = {}) {
  if (!env.serpapiKey && !env.braveKey) throw new Error('SERPAPI_KEY ou BRAVE_API_KEY absente : robot annonces en attente (le bouton « Chercher son annonce » reste disponible)');
  const cfg = config.annonces || {};
  const lots = auditsSansAnnonce(cfg.parPassage ?? 15, cfg.rechercherDeNouveauApresJours ?? 7);
  stats.cherchees = 0; stats.annonces = 0; stats.avecNumero = 0;
  for (const lead of lots) {
    const q = queryFor(lead);
    if (!q) { setAnnonce(lead.id, null); continue; }
    stats.cherchees++;
    let results = [];
    try { ({ results } = await chercher(q, 'annonces')); } catch (e) { stats.erreurs = (stats.erreurs || 0) + 1; if (/401|403|invalid|quota|credits|run out|absente/i.test(e.message)) throw e; continue; }
    const a = enregistrer(lead, results);
    if (a) { stats.annonces++; if (a.telephones.length) stats.avecNumero++; }
    await new Promise(r => setTimeout(r, 1200));
  }
  // Rien à créer : le robot complète des pistes existantes.
}
