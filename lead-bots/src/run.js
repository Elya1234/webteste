// Chef d'orchestre : lance un ou plusieurs robots, filtre et enregistre les pistes.
import { config } from './config.js';
import { saveLead, isOptedOut, startRun, endRun, purgeOld } from './db.js';
import { inZone } from './analyze.js';
import { fetchDpe } from './sources/dpe.js';
import { fetchRss } from './sources/rss.js';
import { fetchReddit } from './sources/reddit.js';
import { fetchWebsearch } from './sources/websearch.js';

export const SOURCES = { dpe: fetchDpe, rss: fetchRss, reddit: fetchReddit, websearch: fetchWebsearch };
const running = new Set();

export async function runSource(name, { log = console.log } = {}) {
  if (!SOURCES[name]) throw new Error(`robot inconnu : ${name}`);
  if (config[name]?.actif === false) return { name, skipped: 'désactivé dans config.json' };
  if (running.has(name)) return { name, skipped: 'déjà en cours' };
  running.add(name);
  const runId = startRun(name);
  let seen = 0, added = 0, error = null;
  try {
    for await (const lead of SOURCES[name]()) {
      seen++;
      // Les demandes non localisées sont gardées (souvent la ville n'est pas citée) ; les biens hors zone sont ignorés.
      if ((lead.dept || lead.postcode) && !inZone(lead, config.zones)) continue;
      if (!lead.consent && lead.score < (config.scoreMinimum ?? 35)) continue;
      if (isOptedOut(lead.address, lead.url, lead.data?.author && `${lead.source}:${lead.data.author}`)) continue;
      if (saveLead(lead)) added++;
    }
  } catch (e) { error = e.message; }
  finally { running.delete(name); endRun(runId, { seen, added, error }); }
  log(`[${name}] ${seen} analysées, ${added} nouvelles pistes${error ? ` — erreur : ${error}` : ''}`);
  return { name, seen, added, error };
}

export async function runAll(opts) {
  const out = [];
  for (const name of Object.keys(SOURCES)) out.push(await runSource(name, opts));
  const purged = purgeOld();
  if (purged) console.log(`[rgpd] ${purged} pistes anciennes supprimées`);
  return out;
}

// Utilisation en ligne de commande : node src/run.js [dpe|rss|reddit|websearch]
if (import.meta.url === `file://${process.argv[1]}`) {
  const name = process.argv[2];
  (name ? runSource(name) : runAll()).then(() => process.exit(0));
}
