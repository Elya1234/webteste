// Serveur : tableau de bord, API, réception des demandes du site et planification des robots.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { config, env, ROOT } from './config.js';
import { listLeads, getLead, updateLead, stats, saveLead, addOptout, purgeOld, retierAll, retier, takeLease } from './db.js';
import { QUESTIONS, NIVEAUX } from './tier.js';
import { runRobot, ROBOTS } from './run.js';
import { buildReport, reportHtml, reportCsv, writeReport } from './report.js';
import { outreachFor } from './outreach.js';
import { postToLead, hash } from './sources/post.js';
import { aiEnabled } from './ai.js';

const page = name => readFileSync(join(ROOT, 'public', name), 'utf8');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
async function readBody(req, limit = 200e3) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('trop gros'); chunks.push(c); }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  if ((req.headers['content-type'] || '').includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw));
  return JSON.parse(raw);
}
function isAdmin(req) {
  if (!env.adminPassword) return true;
  const m = (req.headers.authorization || '').match(/^Basic (.+)$/);
  if (!m) return false;
  const pass = Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':');
  return safeEq(pass, env.adminPassword);
}
const cors = { 'Access-Control-Allow-Origin': env.siteOrigin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Ingest-Token' };

/** Demande envoyée par le formulaire du site (avec consentement) : priorité maximale. */
async function ingestSite(body) {
  const f = body.fields || {};
  const pick = (...keys) => { for (const k of Object.keys(f)) if (keys.some(x => k.toLowerCase().includes(x))) return f[k]; return ''; };
  const consent = /^(oui|on|true|1)$/i.test(pick('consentement', 'consent'));
  const text = Object.entries(f).filter(([k]) => !/consent|website/i.test(k)).map(([k, v]) => `${k.replace(/^contact\[|\]$/g, '')} : ${v}`).join('\n');
  const cp = pick('code postal', 'postal', 'zip');
  const lead = await postToLead({
    source: 'site', externalId: hash(text + Date.now()), title: `Demande site : ${pick('demande') || 'formulaire'} — ${pick('prénom', 'prenom', 'name') || 'contact'}`,
    text, url: body.page || null, location: cp || null, consent,
    extra: { telephone: pick('phone', 'téléphone', 'telephone'), email: pick('email'), prenom: pick('prénom', 'prenom') },
  });
  lead.kind = 'demande';
  saveLead(lead);
  retier(lead.id);
  return lead;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    // --- Points d'entrée publics (protégés par jeton) -----------------
    if (p === '/api/ingest/site') {
      if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain', cors);
      const body = await readBody(req);
      const tok = req.headers['x-ingest-token'] || body.token || url.searchParams.get('token');
      if (!env.ingestToken || !safeEq(tok || '', env.ingestToken)) return send(res, 401, { error: 'jeton invalide' }, undefined, cors);
      if (body.fields?.website) return send(res, 204, '', 'text/plain', cors); // champ piège anti-robot
      const lead = await ingestSite(body);
      return send(res, 201, { ok: true, id: lead.id }, undefined, cors);
    }
    if (p === '/health') return send(res, 200, { ok: true });

    // --- Tout le reste : réservé à l'équipe ---------------------------
    if (!isAdmin(req)) return send(res, 401, 'Authentification requise', 'text/plain; charset=utf-8', { 'WWW-Authenticate': 'Basic realm="Veille PAC"' });

    if (p === '/' || p === '/index.html') return send(res, 200, page('index.html'), 'text/html; charset=utf-8');
    if (p === '/capture') return send(res, 200, page('capture.html'), 'text/html; charset=utf-8');

    if (p === '/api/questions') return send(res, 200, { questions: QUESTIONS, niveaux: NIVEAUX });
    if (p === '/api/leads' && req.method === 'GET') return send(res, 200, listLeads(Object.fromEntries(url.searchParams)));
    if (p === '/api/stats') return send(res, 200, { ...stats(), robots: Object.fromEntries(Object.entries(ROBOTS).map(([k, r]) => [k, r.nom])), ia: aiEnabled(), zones: config.zones, entreprise: config.entreprise });
    if (p === '/rapport') return send(res, 200, reportHtml(buildReport({ days: Number(url.searchParams.get('jours')) || 1 })), 'text/html; charset=utf-8');
    if (p === '/rapport.csv') return send(res, 200, reportCsv(buildReport({ days: Number(url.searchParams.get('jours')) || 1 })), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="rapport-veille-pac.csv"' });

    let m;
    if ((m = p.match(/^\/api\/leads\/(.+?)(\/outreach)?$/))) {
      const id = decodeURIComponent(m[1]);
      const lead = getLead(id);
      if (!lead) return send(res, 404, { error: 'introuvable' });
      if (m[2]) return send(res, 200, outreachFor(lead));
      if (req.method === 'PATCH') return send(res, 200, updateLead(id, await readBody(req)));
      return send(res, 200, lead);
    }
    if (p === '/api/optout' && req.method === 'POST') {
      const { id } = await readBody(req);
      const lead = getLead(id);
      if (!lead) return send(res, 404, { error: 'introuvable' });
      [lead.address, lead.url, lead.data?.author && `${lead.source}:${lead.data.author}`, lead.data?.email, lead.data?.telephone].filter(Boolean).forEach(addOptout);
      return send(res, 200, updateLead(id, { status: 'ecarte', notes: `${lead.notes || ''}\n[Opposition enregistrée le ${new Date().toLocaleDateString('fr-FR')}]`.trim() }));
    }
    if (p === '/api/run' && req.method === 'POST') {
      const { source } = await readBody(req);
      const names = source ? Object.keys(ROBOTS).filter(n => n === source || n.startsWith(source)) : Object.keys(ROBOTS);
      names.forEach(enqueue); // en arrière-plan, l'un après l'autre
      return send(res, 202, { lancés: names });
    }
    if (p === '/api/manual' && req.method === 'POST') {
      // Ajout manuel ou marque-page : personne rencontrée, appel reçu, annonce Leboncoin, publication Facebook…
      const b = await readBody(req);
      if (!b.text && !b.title) return send(res, 400, { error: 'texte manquant' });
      const lead = await postToLead({ source: 'manuel', externalId: hash(b.url || b.text + (b.telephone || '')), title: b.title || (b.nom ? `${b.nom} — ` : '') + String(b.text).slice(0, 90),
        text: b.text || '', url: b.url || null, location: b.location || null, published_at: new Date().toISOString() });
      const added = saveLead(lead);
      if (b.nom || b.telephone || b.accord) updateLead(lead.id, { contact: { nom: b.nom, telephone: b.telephone, accord: !!b.accord, adresse: b.location } });
      return send(res, 201, { added, lead: getLead(lead.id) });
    }
    if (p === '/api/export.csv') {
      const { leads } = listLeads({ ...Object.fromEntries(url.searchParams), limit: 5000 });
      const cols = { niveau: l => l.tier, probabilite: l => l.proba, statut: l => l.status, nom: l => l.contact?.nom || l.data?.prenom, telephone: l => l.contact?.telephone || l.data?.telephone,
        email: l => l.contact?.email || l.data?.email, accord_appel: l => (l.contact?.accord || l.consent) ? 'oui' : '', relance: l => l.relance, situation: l => l.qualif?.situation,
        titre: l => l.title, adresse: l => l.address, code_postal: l => l.postcode, ville: l => l.city, source: l => l.source, lien: l => l.url,
        pourquoi: l => (l.tier_motifs || []).join(' | '), solution: l => l.recommendation, dernier_echange: l => l.journal?.[0]?.texte, trouve_le: l => l.found_at };
      const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = '\ufeff' + [Object.keys(cols).join(';'), ...leads.map(l => Object.values(cols).map(f => esc(f(l))).join(';'))].join('\n');
      return send(res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="pistes-pac.csv"' });
    }
    send(res, 404, { error: 'introuvable' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

// --- Planification : chaque robot tourne à son rythme -----------------
// Les robots passent un par un (file d'attente) pour ménager la mémoire de l'hébergement.
const queue = []; let busy = false;
function enqueue(name) {
  if (queue.includes(name)) return;
  queue.push(name); pump();
}
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const name = queue.shift();
    try { await runRobot(name); } catch (e) { console.error(`[${name}]`, e.message); }
  }
  busy = false;
}
const OWNER = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
let leader = false, scheduled = false;
function schedule() {
  if (scheduled) return; scheduled = true;
  const every = config.intervallesMinutes || {};
  let delay = 5000;
  for (const [name, R] of Object.entries(ROBOTS)) {
    const min = Number(every[R.intervalle]);
    if (!min || config[R.groupe]?.actif === false) continue;
    setTimeout(() => enqueue(name), (delay += 2000));
    setInterval(() => leader && enqueue(name), min * 60e3);
  }
  // Rapport écrit chaque jour (et nettoyage RGPD)
  const daily = () => { if (!leader) return; try { console.log(`[rapport] ${writeReport()}`); } catch (e) { console.error(e); } purgeOld(); };
  setInterval(daily, (Number(every.rapport) || 1440) * 60e3);
}
function tryLead() {
  try {
    const got = takeLease('robots', OWNER, 120e3);
    if (got && !leader) {
      leader = true;
      console.log(`Processus ${OWNER} : chef des robots`);
      try { console.log(`Classement Sûr / Secondaire / Impossible : ${retierAll()} pistes recalculées`); } catch (e) { console.error(e.message); }
      schedule();
    } else if (!got && leader) { leader = false; queue.length = 0; console.log(`Processus ${OWNER} : n'est plus chef`); }
  } catch (e) { console.error('[bail]', e.message); }
}

server.listen(env.port, () => {
  console.log(`Veille PAC : http://localhost:${env.port}  (IA ${aiEnabled() ? 'activée' : 'non configurée : analyse par règles'})`);
  if (!env.adminPassword) console.warn('⚠ ADMIN_PASSWORD vide : le tableau de bord est ouvert à tous. Renseignez-le avant de mettre en ligne.');
  if (process.env.NO_SCHEDULE !== '1') { tryLead(); setInterval(tryLead, 30e3); }
});
