// Stockage SQLite intégré à Node (node:sqlite) : aucune installation nécessaire.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { env, config } from './config.js';
import { computeTier, vendeur } from './tier.js';
import { liensDe, siteAnnonce } from './links.js';
import { extractContacts } from './contacts.js';
import { ficheClient } from './client.js';
import { argumentaire } from './argumentaire.js';
import { isBusinessPage, isForumUrl, estUneAnnonce } from './analyze.js';

mkdirSync(dirname(env.dbPath), { recursive: true });
export const db = new DatabaseSync(env.dbPath);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 15000;
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,            -- source:identifiant
  source TEXT NOT NULL,           -- dpe, rss, reddit, websearch, site, manuel
  kind TEXT NOT NULL,             -- demande (quelqu'un cherche) | bien (logement éligible)
  title TEXT, text TEXT, url TEXT,
  address TEXT, postcode TEXT, city TEXT, dept TEXT, lat REAL, lon REAL,
  data TEXT,                      -- données brutes utiles (JSON)
  score INTEGER, grade TEXT, reasons TEXT, eligibility TEXT, recommendation TEXT,
  summary TEXT, reply TEXT,
  status TEXT NOT NULL DEFAULT 'nouveau',
  notes TEXT DEFAULT '',
  consent INTEGER DEFAULT 0,      -- 1 = la personne a elle-même demandé à être contactée
  published_at TEXT, found_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_score ON leads(score DESC);
CREATE INDEX IF NOT EXISTS leads_status ON leads(status);
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT, started_at TEXT, finished_at TEXT,
  seen INTEGER DEFAULT 0, added INTEGER DEFAULT 0, error TEXT
);
CREATE TABLE IF NOT EXISTS optout (value TEXT PRIMARY KEY, added_at TEXT);
CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT);
`);
// Colonnes ajoutées en version 2 (migration douce des bases existantes)
for (const [t, c] of [['leads', 'verification TEXT'], ['leads', 'contacts TEXT'], ['runs', 'mode TEXT'], ['runs', 'details TEXT'], ['runs', 'updated INTEGER DEFAULT 0'],
  ['leads', 'qualif TEXT'], ['leads', 'contact TEXT'], ['leads', 'journal TEXT'], ['leads', 'relance TEXT'], ['leads', 'tier TEXT'], ['leads', 'proba INTEGER'], ['leads', 'tier_motifs TEXT'], ['leads', 'vente TEXT'], ['leads', 'particulier INTEGER']]) {
  try { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}`); } catch {}
}
db.exec('CREATE INDEX IF NOT EXISTS leads_found ON leads(found_at); CREATE INDEX IF NOT EXISTS leads_tier ON leads(tier, proba DESC);');

const now = () => new Date().toISOString();
const cols = ['id', 'source', 'kind', 'title', 'text', 'url', 'address', 'postcode', 'city', 'dept', 'lat', 'lon', 'data',
  'score', 'grade', 'reasons', 'eligibility', 'recommendation', 'summary', 'reply', 'consent', 'published_at', 'verification', 'contacts'];

const insertStmt = db.prepare(`INSERT INTO leads (${cols.join(',')}, found_at, updated_at)
  VALUES (${cols.map(c => ':' + c).join(',')}, :found_at, :updated_at)
  ON CONFLICT(id) DO NOTHING`);

/**
 * Enregistre une piste. Renvoie 'new' (nouvelle), 'updated' (adresse déjà connue, complétée) ou false.
 * Les bâtiments sont rangés par ADRESSE : un DPE, un audit et un DPE d'appartement au même endroit = une seule fiche.
 */
export function saveLead(l) {
  const old = l.id.startsWith('adr:') ? getLead(l.id) : null;
  const r = old ? (mergeBuilding(old, l) ? 'updated' : false) : (insertLead(l) ? 'new' : false);
  if (r) retier(l.id);
  return r;
}

const TIER_RANK = "CASE tier WHEN 'prioritaire' THEN 0 WHEN 'sur' THEN 1 WHEN 'annonce' THEN 2 WHEN 'secondaire' THEN 3 ELSE 4 END";
// Un numéro de téléphone est connu : publié par la personne (demande, annonce) ou saisi dans la fiche client
export const PHONE_SQL = "(json_extract(contacts, '$.telephones[0]') IS NOT NULL OR COALESCE(json_extract(contact, '$.telephone'), '') != '')";

/** Recalcule le niveau Sûr / Secondaire / Impossible d'une piste. */
export function retier(id) {
  const l = getLead(id);
  if (!l) return null;
  const t = computeTier(l);
  const site = siteAnnonce(l), v = vendeur(l);
  const part = !(site || v.annonce) ? null : v.particulier ? (t.niveau === 'secondaire' || t.niveau === 'impossible' ? 0 : 1) : v.agence ? -1 : 0;
  db.prepare('UPDATE leads SET tier = ?, proba = ?, tier_motifs = ?, vente = ?, particulier = ? WHERE id = ?').run(t.niveau, t.proba, JSON.stringify(t.motifs), site?.cle || null, part, id);
  return t;
}
/** Recalcule tout (au démarrage, ou après un changement des règles). */
export function retierAll() {
  const ids = db.prepare('SELECT id FROM leads').all().map(r => r.id);
  db.exec('BEGIN');
  try { ids.forEach(retier); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  return ids.length;
}

function insertLead(l) {
  const row = {};
  for (const c of cols) {
    let v = l[c];
    if (v && typeof v === 'object') v = JSON.stringify(v);
    if (typeof v === 'boolean') v = v ? 1 : 0;
    row[c] = v ?? null;
  }
  row.found_at = row.updated_at = now();
  return insertStmt.run(row).changes > 0;
}

function mergeBuilding(old, l) {
  const docs = [...(old.data?.documents || [])];
  const known = new Set(docs.map(d => d.numero));
  const added = (l.data?.documents || []).filter(d => !known.has(d.numero));
  if (!added.length) return false;
  docs.push(...added);
  docs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const sources = [...new Set([...(old.data?.sources || [old.source]), l.source])];
  const reasons = [...new Set([...(l.reasons || []), ...(old.reasons || [])])];
  const newer = String(l.published_at || '') > String(old.published_at || '');
  const base = newer ? l : old;
  const score = Math.min(100, Math.max(old.score, l.score) + (sources.length > 1 ? 3 : 0));
  const data = { ...(newer ? { ...old.data, ...l.data } : { ...l.data, ...old.data }), documents: docs, sources };
  const verification = { ...(old.verification || {}), controles: [...new Set([...(old.verification?.controles || []), ...(l.verification?.controles || [])])] };
  db.prepare(`UPDATE leads SET title = :title, text = :text, data = :data, score = :score, grade = :grade, reasons = :reasons,
      eligibility = :eligibility, recommendation = :recommendation, published_at = :published_at, verification = :verification, updated_at = :u WHERE id = :id`).run({
    id: old.id, title: base.title, text: base.text, data: JSON.stringify(data), score,
    grade: score >= 70 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D', reasons: JSON.stringify(reasons),
    eligibility: JSON.stringify(base.eligibility), recommendation: base.recommendation, published_at: base.published_at,
    verification: JSON.stringify(verification), u: now(),
  });
  return true;
}

export function setVerification(id, verification, { exclude = false, reason } = {}) {
  db.prepare(`UPDATE leads SET verification = :v, status = CASE WHEN :ex = 1 AND status = 'nouveau' THEN 'ecarte' ELSE status END,
      notes = CASE WHEN :ex = 1 THEN trim(COALESCE(notes,'') || char(10) || :r) ELSE notes END, updated_at = :u WHERE id = :id`)
    .run({ id, v: JSON.stringify(verification), ex: exclude ? 1 : 0, r: reason ? `[Contrôle] ${reason}` : '', u: now() });
  retier(id);
}

/** Bâtiments à (re)contrôler : jamais contrôlés, ou contrôlés il y a plus de N jours. */
export function leadsToVerify(limit = 40, days = 30) {
  const limitDate = new Date(Date.now() - days * 864e5).toISOString();
  return db.prepare(`SELECT id, data, verification FROM leads WHERE id LIKE 'adr:%' AND status != 'ecarte'
      AND (json_extract(verification, '$.controle_le') IS NULL OR json_extract(verification, '$.controle_le') < ?)
      ORDER BY json_extract(verification, '$.controle_le') IS NOT NULL, score DESC LIMIT ?`).all(limitDate, limit).map(parse);
}

// Bail « chef d'orchestre » : si l'hébergeur lance plusieurs processus, un seul fait tourner les robots.
export function takeLease(name, owner, ttlMs) {
  const now = Date.now();
  const r = db.prepare(`INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value
    WHERE json_extract(state.value, '$.owner') = ? OR json_extract(state.value, '$.until') < ?`)
    .run('lease:' + name, JSON.stringify({ owner, until: now + ttlMs }), owner, now);
  return r.changes > 0;
}
// --- Annonces de vente retrouvées pour les maisons / immeubles sous audit ---
export function auditsSansAnnonce(limit = 15, apresJours = 7) {
  const avant = new Date(Date.now() - apresJours * 864e5).toISOString();
  return db.prepare(`SELECT * FROM leads WHERE status != 'ecarte' AND tier != 'impossible'
      AND data LIKE '%"type":"Audit énergétique"%'
      AND json_extract(data, '$.annonceTrouvee.url') IS NULL
      AND COALESCE(json_extract(data, '$.annonceCherchee'), '') < ?
    ORDER BY COALESCE(json_extract(data, '$.annonceCherchee'), '') , proba DESC LIMIT ?`).all(avant, limit).map(parse);
}
/** Maisons ADEME (gaz / fioul, sans PAC) d'une commune : pour retrouver le chauffage et l'adresse d'une annonce. */
export function ademeCommune({ postcode, city }) {
  if (!postcode && !city) return [];
  const rows = postcode
    ? db.prepare("SELECT * FROM leads WHERE id LIKE 'adr:%' AND postcode = ? LIMIT 5000").all(postcode)
    : db.prepare("SELECT * FROM leads WHERE id LIKE 'adr:%' AND city = ? COLLATE NOCASE LIMIT 5000").all(city);
  return rows.map(parse);
}

export function setData(id, data, { city, postcode, verification } = {}) {
  db.prepare('UPDATE leads SET data = ?, city = COALESCE(?, city), postcode = COALESCE(?, postcode), verification = COALESCE(?, verification) WHERE id = ?')
    .run(JSON.stringify(data), city || null, postcode || null, verification ? JSON.stringify(verification) : null, id);
  retier(id);
}

export function setAnnonce(id, annonce) {
  const l = getLead(id);
  if (!l) return;
  const data = { ...l.data, annonceCherchee: new Date().toISOString() };
  let contacts = l.contacts;
  if (annonce) {
    data.annonceTrouvee = annonce;
    if (annonce.telephones?.length || annonce.emails?.length) {
      contacts = { telephones: [...new Set([...(contacts?.telephones || []), ...(annonce.telephones || [])])].slice(0, 3),
        emails: [...new Set([...(contacts?.emails || []), ...(annonce.emails || [])])].slice(0, 3), origine: 'publiées par le vendeur dans son annonce' };
    }
  }
  db.prepare('UPDATE leads SET data = ?, contacts = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(data), contacts ? JSON.stringify(contacts) : null, new Date().toISOString(), id);
  retier(id);
}
// Nettoyage des faux positifs (pages d'installateurs prises pour des demandes, pages de résultats prises pour des annonces)
export function nettoyage({ annonceValide } = {}) {
  let pro = 0, listes = 0;
  for (const r of db.prepare("SELECT * FROM leads WHERE (source = 'web' AND kind = 'demande' AND status != 'ecarte' AND COALESCE(notes, '') NOT LIKE '%page d’un professionnel%') OR json_extract(data, '$.annonceTrouvee.url') IS NOT NULL").all()) {
    const l = parse(r);
    if (l.data?.forcePrioritaire) continue;
    if (l.source === 'web' && l.kind === 'demande' && isBusinessPage(`${l.title} ${l.text}`, l.url)) {
      db.prepare("UPDATE leads SET status = 'ecarte', contacts = NULL, notes = TRIM(COALESCE(notes, '') || ' [Écartée : page d’un professionnel, pas un particulier]') WHERE id = ?").run(l.id);
      pro++;
    } else if (l.source === 'web' && l.contacts && !isForumUrl(l.url)) {
      db.prepare('UPDATE leads SET contacts = NULL WHERE id = ?').run(l.id);
    }
    if (l.data?.annonceTrouvee?.url && (!estUneAnnonce(l.data.annonceTrouvee.url) || (annonceValide && !annonceValide(l, l.data.annonceTrouvee)))) {
      const data = { ...l.data }; delete data.annonceTrouvee;
      db.prepare('UPDATE leads SET data = ?, contacts = ? WHERE id = ?').run(JSON.stringify(data), /annonce/.test(l.contacts?.origine || '') ? null : (l.contacts ? JSON.stringify(l.contacts) : null), l.id);
      listes++;
    }
  }
  // Remise en prioritaire (demandée) des pistes écartées lors du premier nettoyage
  if (!getState('restauration:pro-v1')) {
    for (const r of db.prepare("SELECT id FROM leads WHERE notes LIKE '%page d’un professionnel%'").all()) setPriorite(r.id, true);
    setState('restauration:pro-v1', true);
  }
  return { pro, listes };
}
export const getState = k => j(db.prepare('SELECT value FROM state WHERE key = ?').get(k)?.value);
export const setState = (k, v) => db.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));

export function isOptedOut(...values) {
  const st = db.prepare('SELECT 1 FROM optout WHERE value = ?');
  return values.filter(Boolean).some(v => st.get(norm(v)));
}
export function addOptout(value) {
  db.prepare('INSERT OR IGNORE INTO optout (value, added_at) VALUES (?, ?)').run(norm(value), now());
}
const norm = v => String(v).trim().toLowerCase();

const parse = r => r && withLinks({ ...r, data: j(r.data), reasons: j(r.reasons), eligibility: j(r.eligibility), verification: j(r.verification), contacts: j(r.contacts),
  qualif: j(r.qualif) || {}, contact: j(r.contact) || {}, journal: j(r.journal) || [], tier_motifs: j(r.tier_motifs) || [], consent: !!r.consent });
const withLinks = l => { l.site = siteAnnonce(l); try { const v = vendeur(l); l.vendeur = v.annonce || l.site ? { type: v.type, preuves: v.preuves } : null; } catch { l.vendeur = null; } l.liens = liensDe(l); try { l.arg = argumentaire(l); } catch { l.arg = null; } try { l.client = ficheClient(l); } catch { l.client = null; } return l; };
const j = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

export function listLeads({ kind, status, source, dept, minScore, q, verif, tier, relance, tel, annonce, particulier, site, limit = 200, offset = 0 } = {}) {
  const w = [], p = {};
  if (kind) { w.push('kind = :kind'); p.kind = kind; }
  if (tel) w.push(PHONE_SQL);
  if (particulier) w.push('particulier = 1');
  if (site) { w.push('vente = :site'); p.site = site; }
  if (annonce) w.push("(json_extract(data, '$.annonceTrouvee.url') IS NOT NULL OR COALESCE(json_extract(contact, '$.annonce'), '') != '' OR json_extract(data, '$.annonce') = 1)");
  if (status) { w.push('status = :status'); p.status = status; } else if (tier !== 'impossible') w.push("status != 'ecarte'");
  if (source) { w.push('(source = :source OR source LIKE :sourceLike)'); p.source = source; p.sourceLike = source + '%'; }
  if (tier) { w.push('tier = :tier'); p.tier = tier; }
  if (relance) { w.push('relance IS NOT NULL AND relance <= :rel'); p.rel = new Date().toISOString().slice(0, 10); }
  if (verif) { w.push("json_extract(verification, '$.statut') = :verif"); p.verif = verif; }
  if (dept) { w.push('dept = :dept'); p.dept = dept; }
  if (minScore) { w.push('score >= :minScore'); p.minScore = Number(minScore); }
  if (q) { w.push('(title LIKE :q OR text LIKE :q OR address LIKE :q OR city LIKE :q OR notes LIKE :q OR contact LIKE :q)'); p.q = `%${q}%`; }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`SELECT * FROM leads ${where} ORDER BY ${relance ? 'relance, ' : ''}${TIER_RANK}, ${PHONE_SQL} DESC, COALESCE(particulier, 0) DESC, (vente = 'leboncoin') DESC, (vente IS NOT NULL) DESC, proba DESC, score DESC, found_at DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`).all(p);
  const total = db.prepare(`SELECT COUNT(*) n FROM leads ${where}`).get(p).n;
  return { total, leads: rows.map(parse) };
}

export const getLead = id => parse(db.prepare('SELECT * FROM leads WHERE id = ?').get(id));

const CONTACT_KEYS = ['nom', 'telephone', 'telephone2', 'email', 'moment', 'origine', 'accord', 'adresse', 'annonce'];

/** Mise à jour depuis le tableau de bord : statut, notes, coordonnées, situation, relance, nouvelle entrée de journal. */
export function updateLead(id, { status, notes, contact, qualif, relance, journal, priorite } = {}) {
  const allowed = ['nouveau', 'a_contacter', 'contacte', 'rdv', 'devis', 'gagne', 'perdu', 'ecarte'];
  if (status && !allowed.includes(status)) throw new Error('statut inconnu');
  const old = getLead(id);
  if (!old) throw new Error('introuvable');
  const clean = (o, keys) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => (!keys || keys.includes(k)) && v !== undefined)
    .map(([k, v]) => [k, typeof v === 'string' ? v.trim().slice(0, 2000) : v]));
  if (contact?.annonce && !/^https?:\/\//i.test(String(contact.annonce).trim())) contact.annonce = '';
  const c = contact ? { ...old.contact, ...clean(contact, CONTACT_KEYS) } : null;
  const q = qualif ? Object.fromEntries(Object.entries({ ...old.qualif, ...clean(qualif) }).filter(([, v]) => v !== '' && v !== null)) : null;
  let jr = null;
  const entries = [];
  if (journal && String(journal).trim()) entries.push({ date: now(), texte: String(journal).trim().slice(0, 4000) });
  if (status && status !== old.status) entries.push({ date: now(), texte: `Statut : ${old.status} → ${status}`, auto: true });
  if (entries.length) jr = [...entries.reverse(), ...old.journal];
  db.prepare(`UPDATE leads SET status = COALESCE(:status, status), notes = COALESCE(:notes, notes), contact = COALESCE(:contact, contact),
      qualif = COALESCE(:qualif, qualif), journal = COALESCE(:journal, journal),
      relance = CASE WHEN :setRel = 1 THEN :relance ELSE relance END, updated_at = :u WHERE id = :id`)
    .run({ id, status: status ?? null, notes: notes ?? null, contact: c ? JSON.stringify(c) : null, qualif: q ? JSON.stringify(q) : null,
      journal: jr ? JSON.stringify(jr) : null, setRel: relance !== undefined ? 1 : 0, relance: relance || null, u: now() });
  if (priorite !== undefined) setPriorite(id, !!priorite);
  retier(id);
  return getLead(id);
}

/** Vous classez vous-même une piste en « Prioritaire » (ou la retirez). */
export function setPriorite(id, on) {
  const l = getLead(id);
  if (!l) return;
  const data = { ...l.data, forcePrioritaire: on || undefined };
  let status = l.status, contacts = l.contacts, notes = l.notes || '';
  if (on) {
    if (status === 'ecarte') status = 'nouveau';
    if (!contacts) contacts = extractContacts(`${l.title} ${l.text}`);
    notes = notes.replace(/\s*\[Écartée : page d’un professionnel, pas un particulier\]/, '');
  }
  db.prepare('UPDATE leads SET data = ?, status = ?, contacts = ?, notes = ?, journal = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(data), status, contacts ? JSON.stringify(contacts) : null, notes,
      JSON.stringify([{ date: now(), texte: on ? '⭐ Mise en prioritaire' : 'Retirée des prioritaires', auto: true }, ...(l.journal || [])]), now(), id);
  retier(id);
}

export function stats() {
  const by = (col) => db.prepare(`SELECT ${col} k, COUNT(*) n FROM leads WHERE status != 'ecarte' GROUP BY ${col}`).all();
  return {
    total: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte'").get().n,
    chaudes: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND (grade = 'A' OR consent = 1)").get().n,
    particuliers: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND particulier = 1").get().n,
    parSite: db.prepare("SELECT vente k, COUNT(*) n, SUM(particulier = 1) p FROM leads WHERE status != 'ecarte' AND vente IS NOT NULL GROUP BY vente ORDER BY n DESC").all(),
    avecNumero: db.prepare(`SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND ${PHONE_SQL}`).get().n,
    annoncesTrouvees: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND json_extract(data, '$.annonceTrouvee.url') IS NOT NULL").get().n,
    auditsVente: db.prepare(`SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND data LIKE '%"type":"Audit énergétique"%'`).get().n,
    dernieres24h: db.prepare("SELECT COUNT(*) n FROM leads WHERE found_at > ?").get(new Date(Date.now() - 864e5).toISOString()).n,
    parKind: by('kind'), parSource: by('source'), parStatut: by('status'),
    runs: db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 30').all().map(r => ({ ...r, details: j(r.details) })),
    parTier: db.prepare("SELECT tier k, COUNT(*) n FROM leads GROUP BY tier").all(),
    relances: db.prepare("SELECT COUNT(*) n FROM leads WHERE relance IS NOT NULL AND relance <= ? AND status NOT IN ('gagne','perdu','ecarte')").get(new Date().toISOString().slice(0, 10)).n,
    verifies: db.prepare("SELECT COUNT(*) n FROM leads WHERE json_extract(verification, '$.statut') = 'confirme'").get().n,
    exclusControle: db.prepare("SELECT COUNT(*) n FROM leads WHERE json_extract(verification, '$.statut') = 'exclu'").get().n,
  };
}

export function startRun(source, mode = null) {
  return db.prepare('INSERT INTO runs (source, mode, started_at) VALUES (?, ?, ?)').run(source, mode, now()).lastInsertRowid;
}
export function endRun(id, { seen = 0, added = 0, updated = 0, error = null, details = null }) {
  db.prepare('UPDATE runs SET finished_at = ?, seen = ?, added = ?, updated = ?, error = ?, details = ? WHERE id = ?')
    .run(now(), seen, added, updated, error, details ? JSON.stringify(details) : null, id);
}
export function runsSince(iso) {
  return db.prepare('SELECT * FROM runs WHERE started_at >= ? ORDER BY id').all(iso).map(r => ({ ...r, details: j(r.details) }));
}
export function leadsSince(iso, limit = 5000) {
  return db.prepare("SELECT * FROM leads WHERE (found_at >= ? OR updated_at >= ?) AND status != 'ecarte' ORDER BY " + TIER_RANK + ", proba DESC LIMIT ?").all(iso, iso, limit).map(parse);
}

/** RGPD : supprime les pistes jamais traitées au-delà de la durée de conservation. */
export function purgeOld(days = config.conservationJours || 180) {
  const limit = new Date(Date.now() - days * 864e5).toISOString();
  return db.prepare("DELETE FROM leads WHERE status IN ('nouveau','ecarte','perdu') AND consent = 0 AND updated_at < ?").run(limit).changes;
}
