// Serveur : tableau de bord, API, réception des demandes du site et planification des robots.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { config, env, ROOT } from './config.js';
import { datasetOf, ademeLineUrl } from './links.js';
import { listLeads, getLead, updateLead, stats, saveLead, addOptout, purgeOld, retierAll, retier, takeLease, nettoyage, getState } from './db.js';
import { QUESTIONS, NIVEAUX } from './tier.js';
import { runRobot, ROBOTS } from './run.js';
import { buildReport, reportHtml, reportCsv, writeReport } from './report.js';
import { outreachFor } from './outreach.js';
import { postToLead, hash } from './sources/post.js';
import { aiEnabled } from './ai.js';
import { etatRobots, planDuJour } from './sources/maison.js';
import { chercherAnnonce, matchResult } from './sources/annonces.js';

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

// --- Page publique « Étude gratuite » : la personne laisse elle-même son numéro (consentement) ---
const escH = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const envois = new Map(); // anti-abus : 5 envois par heure et par adresse IP
function tropDEnvois(ip) {
  const t = Date.now(), l = (envois.get(ip) || []).filter(x => t - x < 3600e3);
  l.push(t); envois.set(ip, l);
  if (envois.size > 5000) envois.clear();
  return l.length > 5;
}
async function demandeEtude(b) {
  const tel = String(b.telephone || '').replace(/[^\d+]/g, '');
  if (!/^(?:\+33|0033|0)[1-9]\d{8}$/.test(tel)) throw Object.assign(new Error('Numéro de téléphone invalide.'), { code: 400 });
  if (!/^\d{5}$/.test(String(b.cp || ''))) throw Object.assign(new Error('Code postal invalide.'), { code: 400 });
  if (b.consent !== true) throw Object.assign(new Error('Consentement requis.'), { code: 400 });
  const c = k => String(b[k] || '').trim().slice(0, 200);
  const nom = [c('prenom'), c('nom')].filter(Boolean).join(' ');
  const moment = c('moment');
  const contact = { nom, telephone: tel, email: c('email'), moment, accord: true, adresse: [c('adresse'), c('cp')].filter(Boolean).join(' '),
    origine: `Formulaire « Étude gratuite » rempli le ${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} (consentement coché)` };
  // Réponse à un courrier : on rattache le numéro directement à la fiche du logement.
  const ref = c('ref');
  if (ref && getLead(ref)) {
    updateLead(ref, { contact, status: 'a_contacter', relance: new Date().toISOString().slice(0, 10),
      journal: `📞 A répondu au courrier : ${nom}, ${tel}${moment ? `, à rappeler : ${moment}` : ''}. Chauffage déclaré : ${c('chauffage')}, ${c('statut')}.` });
    return ref;
  }
  const lead = await ingestSite({ fields: { 'Prénom': nom, 'Téléphone': tel, 'Email': c('email'), 'Adresse': c('adresse'), 'Code postal': c('cp'),
    'Logement': c('logement'), 'Chauffage actuel': c('chauffage'), 'Statut': c('statut'), 'Moment': moment, 'Demande': 'Étude gratuite PAC', consentement: 'oui' }, page: '/etude' });
  updateLead(lead.id, { contact, status: 'a_contacter', relance: new Date().toISOString().slice(0, 10) });
  return lead.id;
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
    if (p === '/etude' || p === '/etude/') {
      const e = config.entreprise || {};
      return send(res, 200, page('etude.html').replaceAll('{{NOM}}', escH(e.nom || 'Votre installateur')).replaceAll('{{RGE}}', escH(e.rge || 'Installateur RGE')), 'text/html; charset=utf-8');
    }
    if (p === '/api/etude' && req.method === 'POST') {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      if (tropDEnvois(ip)) return send(res, 429, { error: 'Trop d’envois, réessayez plus tard.' });
      const body = await readBody(req, 20e3);
      if (body.website) return send(res, 201, { ok: true }); // champ piège anti-robot
      try { await demandeEtude(body); return send(res, 201, { ok: true }); }
      catch (err) { return send(res, err.code || 500, { error: err.code ? err.message : 'Erreur, réessayez.' }); }
    }

    // --- Tout le reste : réservé à l'équipe ---------------------------
    if (!isAdmin(req)) return send(res, 401, 'Authentification requise', 'text/plain; charset=utf-8', { 'WWW-Authenticate': 'Basic realm="Veille PAC"' });

    if (p === '/' || p === '/index.html') return send(res, 200, page('index.html'), 'text/html; charset=utf-8');
    if (p === '/capture') return send(res, 200, page('capture.html'), 'text/html; charset=utf-8');

    if (p === '/api/questions') return send(res, 200, { questions: QUESTIONS, niveaux: NIVEAUX });
    if (p === '/api/leads' && req.method === 'GET') return send(res, 200, listLeads(Object.fromEntries(url.searchParams)));
    if (p === '/api/robots') return send(res, 200, { robots: etatRobots(ROBOTS), conseils: getState('conseils') || planDuJour(), qualite: getState('qualite') });
    if (p === '/api/stats') return send(res, 200, { ...stats(), robots: Object.fromEntries(Object.entries(ROBOTS).map(([k, r]) => [k, r.nom])), ia: aiEnabled(), zones: config.zones, entreprise: config.entreprise });
    if (p === '/document') return send(res, 200, await documentPage(url.searchParams.get('n'), url.searchParams.get('t')), 'text/html; charset=utf-8');
    if (p === '/courriers') {
      const f = Object.fromEntries(url.searchParams); delete f.offset;
      const { leads } = listLeads({ ...f, limit: Math.min(Number(f.max) || 100, 300) });
      const lettres = leads.filter(l => l.kind === 'bien' && l.address && l.tier !== 'impossible').map(l => ({ l, o: outreachFor(l) })).filter(x => /Aux occupants|responsable des lieux/.test(x.o.message));
      return send(res, 200, `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Courriers à imprimer (${lettres.length})</title>
<style>body{font:12pt Georgia,serif;margin:0;background:#eee}.p{background:#fff;width:21cm;min-height:27cm;margin:1cm auto;padding:2cm;box-sizing:border-box;white-space:pre-wrap;page-break-after:always}
.bar{font:14px system-ui;background:#10233f;color:#fff;padding:10px 16px;position:sticky;top:0}.bar button{font:inherit;padding:6px 12px;margin-left:10px}
@media print{.bar{display:none}body{background:#fff}.p{margin:0;width:auto;min-height:0}}</style>
<div class="bar">${lettres.length} courrier(s) « Aux occupants » pour les pistes affichées <button onclick="print()">Imprimer</button>
<span style="opacity:.75;margin-left:12px">Pensez à compléter téléphone et n° RGE dans config.json · après envoi, passez les pistes au statut « Contacté ».</span></div>
${lettres.map(x => `<div class="p">${esc(x.o.message)}</div>`).join('')}</html>`, 'text/html; charset=utf-8');
    }
    if (p === '/rapport') return send(res, 200, reportHtml(buildReport({ days: Number(url.searchParams.get('jours')) || 1 })), 'text/html; charset=utf-8');
    if (p === '/rapport.csv') return send(res, 200, reportCsv(buildReport({ days: Number(url.searchParams.get('jours')) || 1 })), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="rapport-veille-pac.csv"' });

    let m;
    if ((m = p.match(/^\/api\/leads\/(.+?)\/chercher-annonce$/)) && req.method === 'POST') {
      const lead = getLead(decodeURIComponent(m[1]));
      if (!lead) return send(res, 404, { error: 'introuvable' });
      try { const r = await chercherAnnonce(lead); retier(lead.id); return send(res, 200, r); }
      catch (e) { return send(res, 200, { ok: false, message: /quota/i.test(e.message) ? `${e.message}. Les liens 🔎 de la fiche restent utilisables gratuitement.` : e.message }); }
    }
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
        liens_verification: l => { const o = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`; return (l.liens || []).filter(x => x.type !== 'carte').map(x => `${x.label} : ${x.url.startsWith('/') ? o + x.url : x.url}`).join(' | '); },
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


// --- Fiche lisible d'un DPE / audit (données officielles ADEME) ---------
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHAMPS = [
  ['adresse_ban', 'Adresse'], ['complement_adresse_logement', 'Complément d’adresse'], ['nom_commune_ban', 'Commune'],
  ['type_batiment', 'Type de bâtiment'], ['etiquette_dpe', 'Étiquette énergie (DPE)'], ['classe_bilan_dpe', 'Étiquette énergie (audit)'],
  ['etiquette_ges', 'Étiquette climat (GES)'], ['date_etablissement_dpe', 'Date du document'], ['date_etablissement_audit', 'Date de l’audit'], ['date_visite_diagnostiqueur', 'Visite du diagnostiqueur'], ['date_visite_auditeur', 'Visite de l’auditeur'],
  ['etape_travaux', 'Étape (audit)'], ['periode_construction', 'Période de construction'], ['periode_constuction', 'Période de construction'], ['annee_construction', 'Année de construction'],
  ['surface_habitable_logement', 'Surface du logement (m²)'], ['surface_habitable_immeuble', 'Surface de l’immeuble (m²)'], ['nombre_appartement', 'Nombre de logements'],
  ['type_energie_principale_chauffage', 'Énergie de chauffage'], ['type_generateur_chauffage_principal', 'Chaudière / générateur'], ['type_generateur_principal_chauffage', 'Chaudière / générateur'],
  ['type_installation_chauffage', 'Installation de chauffage'], ['type_emetteur_installation_chauffage_n1', 'Émetteurs (radiateurs, plancher…)'],
  ['type_energie_principale_ecs', 'Énergie eau chaude'], ['conso_5_usages_par_m2_ep', 'Consommation (kWh/m²/an)'], ['conso_5_usages_m2', 'Consommation (kWh/m²/an)'], ['cout_total_5_usages', 'Coût annuel estimé (€)'], ['cout_5_usages', 'Coût annuel estimé (€)'], ['cout_travaux', 'Travaux chiffrés par l’audit (€)'],
  ['secteur_activite', 'Activité (tertiaire)'], ['numero_immatriculation_copropriete', 'N° de copropriété'],
];
async function documentPage(numero, type) {
  if (!numero || !/^[\w-]{6,30}$/.test(numero)) return '<p>Numéro de document invalide.</p>';
  const doc = { numero, type };
  const audit = datasetOf(doc).champ === 'n_audit';
  let row = null, err = '';
  try {
    const r = await fetch(ademeLineUrl(doc).replace('size=1', 'size=10'), { signal: AbortSignal.timeout(30000) });
    const js = await r.json();
    const rows = js.results || [];
    row = rows.find(x => /initial/i.test(x.etape_travaux || '')) || rows[0] || null;
  } catch (e) { err = e.message; }
  const lignes = row ? CHAMPS.filter(([k]) => row[k] != null && row[k] !== '').map(([k, lab]) => `<tr><th>${lab}</th><td>${esc(typeof row[k] === 'number' ? Math.round(row[k] * 10) / 10 : row[k])}</td></tr>`).join('') : '';
  const officiel = audit ? '' : `<a class="b" href="https://observatoire-dpe-audit.ademe.fr/afficher-dpe/${esc(numero)}" target="_blank" rel="noopener">Ouvrir sur le site officiel ADEME ↗</a>`;
  const maps = row?.adresse_ban ? `<a class="b" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(row.adresse_ban)}" target="_blank" rel="noopener">Carte ↗</a>` : '';
  const sv = row?._geopoint ? `<a class="b" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${esc(row._geopoint)}" target="_blank" rel="noopener">Voir la façade ↗</a>` : '';
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${audit ? 'Audit' : 'DPE'} ${esc(numero)}</title>
<style>body{font:15px system-ui,sans-serif;margin:0;background:#f4f6f8;color:#1d2733}main{max-width:760px;margin:0 auto;padding:18px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden}th,td{padding:8px 10px;border-bottom:1px solid #e6eaee;text-align:left;vertical-align:top}
th{width:42%;color:#56616d;font-weight:500}.b{display:inline-block;margin:4px 6px 12px 0;padding:8px 12px;background:#0d6b4f;color:#fff;border-radius:8px;text-decoration:none}
.n{color:#56616d;font-size:13px}</style><main>
<p><a href="/">← Tableau de bord</a></p>
<h1>${audit ? 'Audit énergétique' : 'DPE'} n° ${esc(numero)}</h1>
<p class="n">Données officielles publiées par l’ADEME (open data), telles que déclarées par le diagnostiqueur.${audit ? ' Un audit « état initial » est obligatoire pour mettre en vente une maison ou un immeuble classé E, F ou G : le bien est (ou a été) en vente.' : ''}</p>
${officiel}${sv}${maps}<a class="b" href="${esc(ademeLineUrl(doc))}" target="_blank" rel="noopener" style="background:#56616d">Données brutes ↗</a>
${row ? `<table>${lignes}</table>` : `<p>Document introuvable dans l’open data ADEME pour le moment${err ? ` (${esc(err)})` : ''}.</p>`}
</main></html>`;
}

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
      try { const n = nettoyage({ annonceValide: (l, a) => matchResult(l, { url: a.url, title: a.titre, snippet: a.extrait }).score >= 60 }); if (n.pro || n.listes) console.log(`Nettoyage : ${n.pro} pages de professionnels écartées, ${n.listes} annonces fausses ou non vérifiées retirées`); } catch (e) { console.error('[nettoyage]', e.message); }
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
