// Stockage SQLite intégré à Node (node:sqlite) : aucune installation nécessaire.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { env, config } from './config.js';

mkdirSync(dirname(env.dbPath), { recursive: true });
export const db = new DatabaseSync(env.dbPath);

db.exec(`
PRAGMA journal_mode = WAL;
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
`);

const now = () => new Date().toISOString();
const cols = ['id', 'source', 'kind', 'title', 'text', 'url', 'address', 'postcode', 'city', 'dept', 'lat', 'lon', 'data',
  'score', 'grade', 'reasons', 'eligibility', 'recommendation', 'summary', 'reply', 'consent', 'published_at'];

const insertStmt = db.prepare(`INSERT INTO leads (${cols.join(',')}, found_at, updated_at)
  VALUES (${cols.map(c => ':' + c).join(',')}, :found_at, :updated_at)
  ON CONFLICT(id) DO NOTHING`);

/** Enregistre une piste ; renvoie true si elle est nouvelle. */
export function saveLead(l) {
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

export function isOptedOut(...values) {
  const st = db.prepare('SELECT 1 FROM optout WHERE value = ?');
  return values.filter(Boolean).some(v => st.get(norm(v)));
}
export function addOptout(value) {
  db.prepare('INSERT OR IGNORE INTO optout (value, added_at) VALUES (?, ?)').run(norm(value), now());
}
const norm = v => String(v).trim().toLowerCase();

const parse = r => r && ({ ...r, data: j(r.data), reasons: j(r.reasons), eligibility: j(r.eligibility), consent: !!r.consent });
const j = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

export function listLeads({ kind, status, source, dept, minScore, q, limit = 200, offset = 0 } = {}) {
  const w = [], p = {};
  if (kind) { w.push('kind = :kind'); p.kind = kind; }
  if (status) { w.push('status = :status'); p.status = status; } else w.push("status != 'ecarte'");
  if (source) { w.push('source = :source'); p.source = source; }
  if (dept) { w.push('dept = :dept'); p.dept = dept; }
  if (minScore) { w.push('score >= :minScore'); p.minScore = Number(minScore); }
  if (q) { w.push('(title LIKE :q OR text LIKE :q OR address LIKE :q OR city LIKE :q)'); p.q = `%${q}%`; }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`SELECT * FROM leads ${where} ORDER BY consent DESC, score DESC, found_at DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`).all(p);
  const total = db.prepare(`SELECT COUNT(*) n FROM leads ${where}`).get(p).n;
  return { total, leads: rows.map(parse) };
}

export const getLead = id => parse(db.prepare('SELECT * FROM leads WHERE id = ?').get(id));

export function updateLead(id, { status, notes }) {
  const allowed = ['nouveau', 'a_contacter', 'contacte', 'rdv', 'gagne', 'perdu', 'ecarte'];
  if (status && !allowed.includes(status)) throw new Error('statut inconnu');
  db.prepare(`UPDATE leads SET status = COALESCE(:status, status), notes = COALESCE(:notes, notes), updated_at = :u WHERE id = :id`)
    .run({ id, status: status ?? null, notes: notes ?? null, u: now() });
  return getLead(id);
}

export function stats() {
  const by = (col) => db.prepare(`SELECT ${col} k, COUNT(*) n FROM leads WHERE status != 'ecarte' GROUP BY ${col}`).all();
  return {
    total: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte'").get().n,
    chaudes: db.prepare("SELECT COUNT(*) n FROM leads WHERE status != 'ecarte' AND (grade = 'A' OR consent = 1)").get().n,
    dernieres24h: db.prepare("SELECT COUNT(*) n FROM leads WHERE found_at > ?").get(new Date(Date.now() - 864e5).toISOString()).n,
    parKind: by('kind'), parSource: by('source'), parStatut: by('status'),
    runs: db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 15').all(),
  };
}

export function startRun(source) {
  return db.prepare('INSERT INTO runs (source, started_at) VALUES (?, ?)').run(source, now()).lastInsertRowid;
}
export function endRun(id, { seen = 0, added = 0, error = null }) {
  db.prepare('UPDATE runs SET finished_at = ?, seen = ?, added = ?, error = ? WHERE id = ?').run(now(), seen, added, error, id);
}

/** RGPD : supprime les pistes jamais traitées au-delà de la durée de conservation. */
export function purgeOld(days = config.conservationJours || 180) {
  const limit = new Date(Date.now() - days * 864e5).toISOString();
  return db.prepare("DELETE FROM leads WHERE status IN ('nouveau','ecarte','perdu') AND consent = 0 AND updated_at < ?").run(limit).changes;
}
