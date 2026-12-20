// Rapport écrit : ce que chaque robot a fait, et la liste complète des pistes avec lien, coordonnées publiées et contrôles.
// Écrit chaque jour dans lead-bots/rapports/ (HTML lisible + CSV pour Excel) et consultable sur /rapport.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, config, env } from './config.js';
import { runsSince, leadsSince } from './db.js';
import { outreachFor } from './outreach.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VSTAT = { confirme: '✔ Confirmé', exclu: '✘ Exclu', a_verifier: '? À vérifier', a_controler: '… Contrôle en attente' };

export function buildReport({ days = 1 } = {}) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const runs = runsSince(since);
  const leads = leadsSince(since, 50000);
  const per = {};
  for (const r of runs) {
    const p = per[r.source] ||= { passages: 0, analysees: 0, nouvelles: 0, completees: 0, exclusPac: 0, exclusEnergie: 0, controles: 0, exclusControle: 0, requetes: 0, pagesLues: 0, erreurs: new Set() };
    const d = r.details || {};
    p.passages++; p.analysees += r.seen || 0; p.nouvelles += r.added || 0; p.completees += r.updated || 0;
    p.exclusPac += d.exclusPac || 0; p.exclusEnergie += d.exclusEnergie || 0; p.controles += d.controles || 0; p.exclusControle += d.exclus || 0;
    p.requetes += (d.requetes || []).length; p.pagesLues += d.pagesLues || 0;
    if (r.error) p.erreurs.add(r.error);
    (d.erreurs || []).forEach(e => p.erreurs.add(e));
  }
  return { since, days, runs, per, leads };
}

export function reportHtml(rep) {
  const { per, leads, since } = rep;
  const rows = Object.entries(per).map(([k, p]) => `<tr><td><b>${esc(k)}</b></td><td>${p.passages}</td><td>${p.analysees + p.controles}</td><td>${p.nouvelles}</td><td>${p.completees}</td>
    <td>${p.exclusPac + p.exclusControle}</td><td>${p.exclusEnergie}</td><td>${p.requetes || ''}</td><td>${p.pagesLues || ''}</td><td class="err">${esc([...p.erreurs].join(' ; '))}</td></tr>`).join('');
  const cards = leads.slice(0, 1500).map(l => {
    const o = outreachFor(l), v = l.verification || {}, c = l.contacts || {}, d = l.data || {};
    const ct = l.contact || {};
    return `<div class="card t-${l.tier}"><div class="h"><span class="sc ${l.tier}">${l.proba ?? ''}%</span><div><b>${esc({ prioritaire: '🔥 PRIORITAIRE', sur: '✅ SÛR', annonce: '🏢 ANNONCE AGENCE / SANS NUMÉRO', secondaire: '🟡 SECONDAIRE', impossible: '⛔ IMPOSSIBLE' }[l.tier] || '')} — ${esc(ct.nom ? ct.nom + ' — ' : '')}${esc(l.title)}</b><br>
      <small>${l.kind === 'bien' ? 'Bâtiment / logement' : 'Demande'} · robot ${esc(l.source)} · ${esc(l.published_at?.slice(0, 10) || '')}</small></div></div>
      ${l.address || l.city ? `<p>📍 ${esc(l.address || '')} ${esc(l.city && !String(l.address || '').includes(l.city) ? l.city : '')}</p>` : ''}
      ${(l.liens || []).length ? `<p>🔗 ${l.liens.filter(x => x.type !== 'carte').map(x => `<a href="${esc(abs(x.url))}">${esc(x.label)}</a>`).join(' · ')}</p>` : ''}
      ${ct.telephone || ct.email ? `<p>☎ Fiche client : ${esc([ct.telephone, ct.telephone2, ct.email].filter(Boolean).join(' · '))}${ct.moment ? ` (${esc(ct.moment)})` : ''}${ct.accord ? ' — accord pour être appelé' : ''}</p>` : ''}
      ${l.arg?.texte ? `<p>💬 <i>${esc(l.arg.texte)}</i></p>` : ''}
      ${l.qualif?.situation ? `<p><b>Situation :</b> ${esc(l.qualif.situation)}</p>` : ''}
      ${l.relance ? `<p>📅 À relancer le ${esc(new Date(l.relance).toLocaleDateString('fr-FR'))}</p>` : ''}
      ${l.journal?.length ? `<p><b>Dernier échange :</b> ${esc(l.journal[0].texte)}</p>` : ''}
      <p><b>Pourquoi ce classement :</b> ${esc((l.tier_motifs || []).join(' · '))}</p>
      ${d.telephone || d.email ? `<p>☎ Demande directe : ${esc(d.prenom || '')} ${esc(d.telephone || '')} ${esc(d.email || '')}</p>` : ''}
      ${c.telephones?.length || c.emails?.length ? `<p>☎ Coordonnées ${esc(c.origine)} : ${esc([...(c.telephones || []), ...(c.emails || [])].join(', '))}</p>` : ''}
      ${l.text ? `<p class="t">${esc(l.text.slice(0, 600))}</p>` : ''}
      <p><b>Contrôle :</b> ${esc(VSTAT[v.statut] || '—')}${v.motif ? ` — ${esc(v.motif)}` : ''}</p>${v.controles?.length ? `<ul>${v.controles.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      
      <p><b>Solution :</b> ${esc(l.recommendation || '—')}</p>
      <p><b>Contact autorisé :</b> ${esc(o.canaux.join(' / '))}</p></div>`;
  }).join('');
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport veille PAC</title><style>
  body{font:14px/1.45 system-ui,sans-serif;max-width:1100px;margin:24px auto;padding:0 16px;color:#1b2333;background:#f7f5ef}h1{color:#13294b;border-bottom:3px solid #c8a24a}
  table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #e4dfd3;padding:5px 8px;text-align:left;vertical-align:top}th{background:#13294b;color:#fff}
  .err{color:#a12a2a;font-size:12px}.card{background:#fff;border:1px solid #e4dfd3;border-radius:10px;padding:10px 14px;margin:10px 0}.card p{margin:4px 0}.t{white-space:pre-wrap;color:#555;font-size:13px}
  .h{display:flex;gap:10px;align-items:center}.sc{display:inline-grid;place-items:center;min-width:40px;height:40px;border-radius:8px;color:#fff;font-weight:700}
  .prioritaire{background:#d9480f}.sur{background:#1f8a4c}.annonce{background:#3b6ea8}.secondaire{background:#c48a12}.impossible{background:#9b3b3b}ul{margin:2px 0}</style></head><body>
  <h1>Rapport de la veille pompe à chaleur</h1>
  <p>${esc(config.entreprise?.nom || '')} — période : depuis le ${new Date(since).toLocaleString('fr-FR')} — zone : ${esc([...(config.zones.departements || []).map(d => 'dép. ' + d), ...(config.zones.codesPostaux || [])].join(', '))}</p>
  <h2>Ce que les robots ont fait</h2>
  <table><tr><th>Robot</th><th>Passages</th><th>Fiches / pages analysées</th><th>Nouvelles pistes</th><th>Fiches complétées</th><th>Écartées : PAC déjà là</th><th>Écartées : autre chauffage</th><th>Requêtes moteur</th><th>Pages lues</th><th>Problèmes</th></tr>${rows || '<tr><td colspan="10">Aucun passage sur la période.</td></tr>'}</table>
  <h2>${leads.length} piste(s) nouvelles ou mises à jour : ${['prioritaire', 'sur', 'annonce', 'secondaire', 'impossible'].map(t => `${leads.filter(l => l.tier === t).length} ${{ prioritaire: 'prioritaires', sur: 'sûres', annonce: 'annonces d’agence / sans numéro', secondaire: 'secondaires', impossible: 'impossibles' }[t]}`).join(', ')}</h2>${leads.length > 1500 ? '<p>Les 1 500 meilleures sont affichées ici ; la liste complète est dans le fichier CSV du même jour.</p>' : ''}${cards}</body></html>`;
}

const abs = u => (u && u.startsWith('/') ? env.publicUrl + u : u);

export function reportCsv(rep) {
  const cols = ['niveau', 'probabilite', 'nom', 'telephone', 'situation', 'score', 'type', 'robot', 'titre', 'adresse', 'ville', 'code_postal', 'lien', 'liens_verification', 'controle', 'details_controle', 'coordonnees_publiees', 'demande_directe', 'raisons', 'solution', 'contact_autorise', 'date'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rep.leads.map(l => {
    const c = l.contacts || {}, d = l.data || {};
    return [l.tier, l.proba, l.contact?.nom || d.prenom, l.contact?.telephone || d.telephone, l.qualif?.situation, l.score, l.kind, l.source, l.title, l.address, l.city, l.postcode, l.url || abs(l.liens?.[0]?.url || ''), (l.liens || []).filter(x => x.type !== 'carte').map(x => `${x.label} : ${abs(x.url)}`).join(' | '), VSTAT[l.verification?.statut] || '', (l.verification?.controles || []).join(' | '),
      [...(c.telephones || []), ...(c.emails || [])].join(' '), [d.prenom, d.telephone, d.email].filter(Boolean).join(' '),
      (l.reasons || []).join(' | '), l.recommendation, outreachFor(l).canaux.join(' / '), l.published_at?.slice(0, 10)].map(q).join(';');
  });
  return '\ufeff' + [cols.join(';'), ...lines].join('\n');
}

/** Écrit le rapport du jour dans lead-bots/rapports/ et renvoie le chemin du fichier HTML. */
export function writeReport({ days = 1 } = {}) {
  const dir = join(ROOT, 'rapports');
  mkdirSync(dir, { recursive: true });
  const rep = buildReport({ days });
  const day = new Date().toISOString().slice(0, 10);
  const html = join(dir, `rapport-${day}.html`);
  writeFileSync(html, reportHtml(rep));
  writeFileSync(join(dir, `rapport-${day}.csv`), reportCsv(rep));
  return html;
}
