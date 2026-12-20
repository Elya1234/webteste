// Robots « maison » : ils ne cherchent pas sur Internet, ils travaillent sur vos fiches.
//  - conseiller : prépare le plan du jour (qui appeler, qui relancer, quels courriers, quelles annonces chercher).
//  - qualite    : contrôle et corrige les fiches (relances oubliées, annonces trop vieilles, numéros invalides, doublons).
import { db, listLeads, getState, setState, PHONE_SQL, retier } from '../db.js';
import { env } from '../config.js';

const today = () => new Date().toISOString().slice(0, 10);
const plusJours = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const court = (s, n = 60) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const n = sql => db.prepare(sql).get().n;

/** Plan du jour : une liste courte d'actions, les plus rentables d'abord. */
export function planDuJour() {
  const a = [];
  const prio = listLeads({ tier: 'prioritaire', limit: 5 });
  if (prio.total) a.push({ icone: '🔥', titre: `${prio.total} prioritaire${prio.total > 1 ? 's' : ''} à traiter`, detail: prio.leads.slice(0, 3).map(l => court(l.contact?.nom || l.title, 40)).join(' · '), filtre: { tier: 'prioritaire' } });
  const rel = listLeads({ relance: 1, limit: 3 });
  if (rel.total) a.push({ icone: '📅', titre: `${rel.total} relance${rel.total > 1 ? 's' : ''} aujourd’hui`, detail: rel.leads.map(l => court(l.contact?.nom || l.title, 40)).join(' · '), filtre: { tier: 'relance' } });
  const part = listLeads({ particulier: 1, limit: 3 });
  if (part.total) a.push({ icone: '👤', titre: `${part.total} annonce${part.total > 1 ? 's' : ''} de particulier`, detail: 'Vendeurs qui décident eux-mêmes : écrivez-leur via l’annonce', filtre: { tier: 'particulier' } });
  const forms = n("SELECT COUNT(*) n FROM leads WHERE source = 'site' AND status = 'nouveau'");
  if (forms) a.push({ icone: '✋', titre: `${forms} demande${forms > 1 ? 's' : ''} reçue${forms > 1 ? 's' : ''} par la page Étude`, detail: 'Rappelez dans l’heure : c’est là que se signent les devis', filtre: { tier: 'prioritaire' } });
  // Courriers : la commune qui a le plus de « Sûrs » pas encore contactés
  const ville = db.prepare("SELECT city, COUNT(*) n FROM leads WHERE tier = 'sur' AND status = 'nouveau' AND city IS NOT NULL GROUP BY city ORDER BY n DESC LIMIT 1").get();
  if (ville?.n) a.push({ icone: '✉️', titre: `Courriers : ${Math.min(ville.n, 20)} maisons à ${ville.city}`, detail: `${ville.n} logements « Sûrs » pas encore contactés dans cette commune`, lien: `/courriers?tier=sur&q=${encodeURIComponent(ville.city)}&max=20` });
  const sansAnnonce = n("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND tier IN ('sur','secondaire') AND data LIKE '%\"type\":\"Audit énergétique\"%' AND json_extract(data, '$.annonceTrouvee.url') IS NULL");
  if (sansAnnonce) a.push({ icone: '🔎', titre: `${sansAnnonce.toLocaleString('fr-FR')} maisons en vente sans annonce retrouvée`, detail: 'Ouvrez-en une et touchez « Chercher son annonce » (3 par jour)', filtre: { tier: 'sur', q: '' } });
  const oublis = n("SELECT COUNT(*) n FROM leads WHERE status IN ('contacte','rdv','devis') AND relance IS NULL");
  if (oublis) a.push({ icone: '⏰', titre: `${oublis} client${oublis > 1 ? 's' : ''} sans date de relance`, detail: 'Le contrôleur leur a mis une relance automatique', filtre: { tier: 'relance' } });
  if (!env.braveKey) a.push({ icone: '🔑', titre: 'Clé Brave manquante', detail: 'Gratuite : 10 fois plus d’annonces cherchées chaque jour' });
  if (!env.geminiKey) a.push({ icone: '🔑', titre: 'Clé Gemini manquante', detail: 'Gratuite : réveille le robot qui trouve les gens qui demandent une PAC' });
  return { date: new Date().toISOString(), actions: a.slice(0, 8) };
}

export async function* fetchConseiller({ stats = {} } = {}) {
  const p = planDuJour();
  setState('conseils', p);
  stats.conseils = p.actions.length;
}

/** Contrôleur qualité : corrige ce qui peut l'être, compte le reste. */
export async function* fetchQualite({ stats = {} } = {}) {
  const now = new Date().toISOString();
  // 1. Clients contactés sans relance → relance dans 7 jours
  const sansRel = db.prepare("SELECT id, journal FROM leads WHERE status IN ('contacte','rdv','devis') AND relance IS NULL").all();
  for (const r of sansRel) {
    const j = JSON.parse(r.journal || '[]');
    j.unshift({ date: now, texte: '🤖 Relance ajoutée automatiquement (J+7)', auto: true });
    db.prepare('UPDATE leads SET relance = ?, journal = ? WHERE id = ?').run(plusJours(7), JSON.stringify(j), r.id);
  }
  stats.relancesAjoutees = sansRel.length;
  // 2. Annonces trouvées il y a plus de 120 jours : peut-être vendues → on autorise une nouvelle recherche
  const vieilles = db.prepare("SELECT id, data FROM leads WHERE json_extract(data, '$.annonceTrouvee.trouvee_le') < ?").all(new Date(Date.now() - 120 * 864e5).toISOString());
  for (const r of vieilles) {
    const d = JSON.parse(r.data); d.annonceTrouvee.ancienne = true; delete d.annonceCherchee;
    db.prepare('UPDATE leads SET data = ? WHERE id = ?').run(JSON.stringify(d), r.id);
  }
  stats.annoncesAnciennes = vieilles.length;
  // 3. Numéros invalides saisis à la main
  let invalides = 0;
  for (const r of db.prepare("SELECT id, contact FROM leads WHERE json_extract(contact, '$.telephone') IS NOT NULL AND json_extract(contact, '$.telephone') != ''").all()) {
    const c = JSON.parse(r.contact);
    if (c.telephoneInvalide === c.telephone) continue;
    const t = String(c.telephone).replace(/[^\d+]/g, '');
    if (!/^(?:\+33|0033|0)[1-9]\d{8}$/.test(t) && !/^\+\d{8,15}$/.test(t)) { c.telephoneInvalide = c.telephone; invalides++; db.prepare('UPDATE leads SET contact = ? WHERE id = ?').run(JSON.stringify(c), r.id); }
  }
  stats.numerosInvalides = invalides;
  // 4. Doublons web (même lien publié deux fois)
  const doublons = db.prepare("SELECT url, GROUP_CONCAT(id) ids, COUNT(*) n FROM leads WHERE url IS NOT NULL AND url != '' AND kind = 'demande' AND status != 'ecarte' GROUP BY url HAVING n > 1").all();
  for (const d of doublons) for (const id of d.ids.split(',').slice(1)) db.prepare("UPDATE leads SET status = 'ecarte', notes = TRIM(COALESCE(notes,'') || ' [Doublon]') WHERE id = ?").run(id);
  stats.doublons = doublons.reduce((s, d) => s + d.n - 1, 0);
  // 5. Relances dépassées depuis plus de 3 jours → remises en tête (aujourd'hui)
  const r5 = db.prepare("UPDATE leads SET relance = ? WHERE relance IS NOT NULL AND relance < ? AND status NOT IN ('gagne','perdu','ecarte')").run(today(), plusJours(-3));
  stats.relancesRetard = Number(r5.changes || 0);
  setState('qualite', { date: now, ...stats });
  if (stats.relancesAjoutees || stats.numerosInvalides) for (const r of sansRel) retier(r.id);
}

/** État de chaque robot : dernier passage, résultat, problème éventuel. */
export function etatRobots(robots) {
  const last = db.prepare('SELECT source, MAX(id) id FROM runs GROUP BY source').all();
  const byId = Object.fromEntries(last.map(r => [r.source, r.id]));
  return Object.entries(robots).map(([k, R]) => {
    const run = byId[k] ? db.prepare('SELECT * FROM runs WHERE id = ?').get(byId[k]) : null;
    const err = run?.error || '';
    const etat = !run ? 'attente' : /absente|manquant|en attente/i.test(err) ? 'cle' : /quota/i.test(err) ? 'quota' : err ? 'erreur' : 'ok';
    return { cle: k, nom: R.nom, etat, dernier: run?.finished_at || run?.started_at || null, vus: run?.seen || 0, nouveaux: run?.added || 0, message: err ? court(err, 90) : null };
  });
}
