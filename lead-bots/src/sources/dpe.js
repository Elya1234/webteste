// Robot « logements éligibles » : base officielle des DPE (ADEME, données ouvertes, licence ouverte Etalab).
// Les DPE ne contiennent aucun nom : on obtient une adresse, l'étiquette énergie et le mode de chauffage.
// Un DPE tout juste réalisé signale très souvent une mise en vente ou en location.
import { config } from '../config.js';
import { scoreProperty, recommendProperty, eligibility } from '../analyze.js';

const API = 'https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines';
const FIELDS = ['numero_dpe', 'adresse_ban', 'code_postal_ban', 'nom_commune_ban', 'code_departement_ban', '_geopoint',
  'etiquette_dpe', 'etiquette_ges', 'type_batiment', 'nombre_appartement', 'surface_habitable_logement', 'surface_habitable_immeuble',
  'periode_construction', 'type_energie_principale_chauffage', 'type_generateur_chauffage_principal', 'type_installation_chauffage',
  'type_emetteur_installation_chauffage_n1', 'description_installation_chauffage_n1', 'conso_5_usages_par_m2_ep',
  'cout_total_5_usages', 'date_etablissement_dpe', 'complement_adresse_logement'];

const quote = v => `"${String(v).replace(/"/g, '')}"`;

export function buildQuery(cfg = config.dpe, zones = config.zones) {
  const parts = [];
  const deps = zones.departements || [], cps = zones.codesPostaux || [];
  const z = [...deps.map(d => `code_departement_ban:${quote(d)}`), ...cps.map(c => `code_postal_ban:${quote(c)}`)];
  if (z.length) parts.push(`(${z.join(' OR ')})`);
  if (cfg.etiquettes?.length) parts.push(`etiquette_dpe:(${cfg.etiquettes.join(' OR ')})`);
  if (cfg.typesBatiment?.length) parts.push(`type_batiment:(${cfg.typesBatiment.join(' OR ')})`);
  if (cfg.energies?.length) parts.push(`type_energie_principale_chauffage:(${cfg.energies.map(quote).join(' OR ')})`);
  const since = new Date(Date.now() - (cfg.joursRecents || 60) * 864e5).toISOString().slice(0, 10);
  parts.push(`date_etablissement_dpe:[${since} TO *]`);
  return parts.join(' AND ');
}

export async function* fetchDpe({ max = config.dpe.maxParPassage || 500 } = {}) {
  const qs = new URLSearchParams({ size: '100', select: FIELDS.join(','), qs: buildQuery(), sort: '-date_etablissement_dpe' });
  let url = `${API}?${qs}`, n = 0;
  while (url && n < max) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`ADEME ${r.status}`);
    const js = await r.json();
    for (const d of js.results || []) { if (n++ >= max) break; yield toLead(d); }
    url = js.next;
  }
}

export function toLead(d) {
  const { score, grade, reasons } = scoreProperty(d);
  const [lat, lon] = String(d._geopoint || '').split(',').map(Number);
  const type = { maison: 'Maison', immeuble: 'Immeuble', appartement: 'Appartement' }[d.type_batiment] || 'Logement';
  const surf = d.surface_habitable_logement || d.surface_habitable_immeuble;
  return {
    id: `dpe:${d.numero_dpe}`,
    source: 'dpe',
    kind: 'bien',
    title: `${type} ${d.etiquette_dpe} — ${d.type_energie_principale_chauffage || 'chauffage ?'}${surf ? ` — ${Math.round(surf)} m²` : ''}`,
    text: [d.description_installation_chauffage_n1, d.periode_construction && `Construction : ${d.periode_construction}`,
      d.nombre_appartement > 1 && `${d.nombre_appartement} logements`, d.cout_total_5_usages && `Facture énergie estimée : ${Math.round(d.cout_total_5_usages)} €/an`]
      .filter(Boolean).join(' · '),
    url: `https://observatoire-dpe-audit.ademe.fr/afficher-dpe/${d.numero_dpe}`,
    address: [d.adresse_ban, d.complement_adresse_logement].filter(Boolean).join(', '),
    postcode: d.code_postal_ban, city: d.nom_commune_ban, dept: d.code_departement_ban,
    lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null,
    data: d, score, grade, reasons,
    eligibility: eligibility(d), recommendation: recommendProperty(d),
    published_at: d.date_etablissement_dpe,
  };
}
