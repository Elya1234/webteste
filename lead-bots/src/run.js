// Chef d'orchestre : la liste de TOUS les robots, leur lancement, le filtrage et l'enregistrement.
import { fetchAnnonces } from './sources/annonces.js';
import { fetchParticuliers } from './sources/particuliers.js';
import { config } from './config.js';
import { saveLead, isOptedOut, startRun, endRun, purgeOld } from './db.js';
import { inZone } from './analyze.js';
import { fetchAdeme, BOTS as ADEME } from './sources/ademe.js';
import { runControle } from './sources/controle.js';
import { makeSearchBot } from './sources/search.js';
import { fetchRss } from './sources/rss.js';
import { fetchReddit } from './sources/reddit.js';
import { fetchWebsearch } from './sources/websearch.js';
import { writeReport } from './report.js';
import { fetchConseiller, fetchQualite } from './sources/maison.js';

/** Tous les robots. groupe = clé de config (actif / intervalle). */
const NOMS = { 'dpe-maisons': '🏠 Maisons gaz / fioul', 'dpe-immeubles': '🏢 Immeubles gaz / fioul', 'dpe-collectifs': '🏬 Appartements chauffage collectif', 'audits-vente': '🏷 Maisons en vente (audits)', 'dpe-tertiaire': '🏪 Locaux professionnels' };
export const ROBOTS = {
  ...Object.fromEntries(Object.keys(ADEME).flatMap(n => [
    [`${n}/recents`, { groupe: 'ademe', intervalle: 'ademe-recents', nom: `${NOMS[n] || n} : nouveaux diagnostics`, fn: o => fetchAdeme(n, { ...o, mode: 'recents' }) }],
    [`${n}/historique`, { groupe: 'ademe', intervalle: 'ademe-historique', nom: `${NOMS[n] || n} : tout le stock`, fn: o => fetchAdeme(n, { ...o, mode: 'historique' }) }],
  ]).filter(([k]) => (config.ademe?.robots || Object.keys(ADEME)).includes(k.split('/')[0]))),
  conseiller: { groupe: 'conseiller', intervalle: 'conseiller', nom: '🧠 Conseiller : plan du jour', fn: o => fetchConseiller(o) },
  qualite: { groupe: 'qualite', intervalle: 'qualite', nom: '🧹 Contrôleur qualité : corrige les fiches', fn: o => fetchQualite(o) },
  controle: { groupe: 'controle', intervalle: 'controle', nom: '🔍 Contrôleur : revérifie qu’il n’y a pas déjà de PAC', fn: o => runControle(o) },
  annonces: { groupe: 'annonces', intervalle: 'annonces', nom: '🏷 Chercheur d’annonces (Leboncoin, PAP…)', fn: o => fetchAnnonces(o) },
  particuliers: { groupe: 'particuliers', intervalle: 'particuliers', nom: '👤 Chasseur d’annonces de particuliers', fn: o => fetchParticuliers(o) },
  google: { groupe: 'recherche', intervalle: 'google', nom: '🌐 Chercheur Google (demandes)', fn: makeSearchBot('google') },
  brave: { groupe: 'recherche', intervalle: 'brave', nom: '🦁 Chercheur Brave (demandes)', fn: makeSearchBot('brave') },
  rss: { groupe: 'rss', intervalle: 'rss', nom: '📰 Alertes RSS', fn: () => fetchRss() },
  reddit: { groupe: 'reddit', intervalle: 'reddit', nom: '💬 Reddit', fn: () => fetchReddit() },
  websearch: { groupe: 'websearch', intervalle: 'websearch', nom: '✨ Recherche IA Gemini (demandes)', fn: () => fetchWebsearch() },
};
const running = new Set();

export async function runRobot(name, { log = console.log } = {}) {
  const R = ROBOTS[name];
  if (!R) throw new Error(`robot inconnu : ${name}`);
  if (config[R.groupe]?.actif === false) return { name, skipped: 'désactivé' };
  if (running.has(name)) return { name, skipped: 'déjà en cours' };
  running.add(name);
  const runId = startRun(name);
  const stats = {};
  let seen = 0, added = 0, updated = 0, error = null;
  try {
    for await (const lead of R.fn({ stats })) {
      seen++;
      if (!lead) { stats.pagesPro = (stats.pagesPro || 0) + 1; continue; }
      if ((lead.dept || lead.postcode) && !inZone(lead, config.zones)) { stats.horsZone = (stats.horsZone || 0) + 1; continue; }
      // Les bâtiments ADEME sont tous gardés (déjà filtrés : gaz / fioul, sans PAC) ; la note sert à les classer.
      const ademe = lead.id.startsWith('adr:');
      if (!ademe && !lead.consent && lead.source !== 'particuliers' && lead.score < (config.scoreMinimum ?? 35)) { stats.tropFaibles = (stats.tropFaibles || 0) + 1; continue; }
      if (isOptedOut(lead.address, lead.url, lead.data?.author && `${lead.source}:${lead.data.author}`)) { stats.opposition = (stats.opposition || 0) + 1; continue; }
      const r = saveLead(lead);
      if (r === 'new') added++; else if (r === 'updated') updated++;
    }
  } catch (e) { error = e.message; }
  finally { running.delete(name); endRun(runId, { seen, added, updated, error, details: stats }); }
  log(`[${name}] ${seen} analysées, ${added} nouvelles, ${updated} complétées${stats.exclusPac ? `, ${stats.exclusPac} écartées (PAC)` : ''}${stats.controles ? `, ${stats.controles} contrôlées (${stats.exclus || 0} exclues)` : ''}${stats.cherchees != null ? `, ${stats.annonces} annonces retrouvées sur ${stats.cherchees} biens (${stats.avecNumero} avec numéro)` : ''}${stats.annoncesVues != null ? `, ${stats.particuliers} annonces de particuliers sur ${stats.annoncesVues} vues` : ''}${stats.conseils != null ? `, ${stats.conseils} conseils préparés` : ''}${stats.doublons != null ? `, qualité : ${stats.relancesAjoutees} relances ajoutées, ${stats.annoncesAnciennes} annonces anciennes, ${stats.numerosInvalides} numéros invalides, ${stats.doublons} doublons` : ''}${error ? ` — ${error}` : ''}`);
  return { name, seen, added, updated, error, stats };
}

export async function runAll(opts) {
  const out = await Promise.all(Object.keys(ROBOTS).map(n => runRobot(n, opts)));
  purgeOld();
  return out;
}

// Ligne de commande : node src/run.js [robot | ademe | rapport]
if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv[2];
  const job = !a ? runAll() : a === 'rapport' ? Promise.resolve(console.log(writeReport()))
    : a === 'ademe' ? Promise.all(Object.keys(ROBOTS).filter(n => n.includes('/')).map(n => runRobot(n))) : runRobot(a);
  job.then(() => process.exit(0));
}
