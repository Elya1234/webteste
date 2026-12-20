// Robots « bâtiments chauffés au gaz ou au fioul » — données publiques de l'ADEME (licence ouverte Etalab).
//
//  dpe-maisons     maisons individuelles (DPE depuis juillet 2021)
//  dpe-immeubles   immeubles entiers (DPE d'immeuble)
//  dpe-collectifs  appartements en chauffage COLLECTIF : regroupés par adresse = un immeuble à équiper
//  audits-vente    audits énergétiques « état initial » : obligatoires à la VENTE d'une maison / d'un immeuble mal classé
//  dpe-tertiaire   bureaux, commerces, locaux d'activité
//
// Chaque robot a deux passages :
//  - « récents » : les documents des derniers jours (rapide, plusieurs fois par jour)
//  - « historique » : TOUT le stock de la zone depuis 2021, parcouru page par page et repris là où il s'était arrêté
//
// Contrôles appliqués à chaque fiche : énergie de chauffage = gaz ou fioul, AUCUNE pompe à chaleur
// (ni générateur principal, ni appoint, ni 2e installation). Le robot « controle » revérifie ensuite chaque adresse.
import { config } from '../config.js';
import { getState, setState } from '../db.js';
import { scoreProperty, recommendProperty, eligibility, hasHeatPump, isTargetEnergy } from '../analyze.js';

const BASE = 'https://data.ademe.fr/data-fair/api/v1/datasets/';
export const DS = {
  dpe: 'dpe03existant',
  audit: 'ync2epx48x9azbdnggbygqp0',
  tertiaire: 'j9ol0fwjqckyf49vr29nknbu',
};

const GEN_DPE = ['type_generateur_chauffage_principal', 'type_generateur_n1_installation_n1', 'type_generateur_n2_installation_n1',
  'type_generateur_n1_installation_n2', 'type_generateur_n2_installation_n2', 'description_installation_chauffage_n1',
  'description_installation_chauffage_n2', 'type_energie_generateur_n1_installation_n2', 'type_energie_generateur_n2_installation_n1'];
const GEN_AUDIT = ['type_generateur_principal_chauffage', 'type_generateur_n1_installation_chauffage_n1', 'type_generateur_n2_installation_chauffage_n1',
  'type_generateur_n1_installation_chauffage_n2', 'type_generateur_n2_installation_chauffage_n2',
  'type_energie_generateur_n2_installation_chauffage_n1', 'type_energie_generateur_n1_installation_chauffage_n2'];

const quote = v => `"${String(v).replace(/"/g, '')}"`;
const energies = () => config.ademe?.energies || ['Gaz naturel', 'Fioul domestique', 'GPL', 'Propane', 'Butane'];

/* ---------- Définition des robots ---------- */
export const BOTS = {
  'dpe-maisons': {
    ds: DS.dpe, dep: 'code_departement_ban', cp: 'code_postal_ban', date: 'date_etablissement_dpe',
    filtre: 'type_batiment:maison',
    fields: ['numero_dpe', 'identifiant_ban', 'adresse_ban', 'complement_adresse_logement', 'code_postal_ban', 'nom_commune_ban', 'code_departement_ban', '_geopoint',
      'etiquette_dpe', 'type_batiment', 'surface_habitable_logement', 'periode_construction', 'type_energie_principale_chauffage', 'type_installation_chauffage',
      'type_emetteur_installation_chauffage_n1', 'cout_total_5_usages', 'cout_chauffage', 'date_etablissement_dpe', ...GEN_DPE],
    norm: d => ({ ...d, kind: 'maison' }),
  },
  'dpe-immeubles': {
    ds: DS.dpe, dep: 'code_departement_ban', cp: 'code_postal_ban', date: 'date_etablissement_dpe',
    filtre: 'type_batiment:immeuble',
    fields: ['numero_dpe', 'identifiant_ban', 'adresse_ban', 'code_postal_ban', 'nom_commune_ban', 'code_departement_ban', '_geopoint', 'etiquette_dpe', 'type_batiment',
      'nombre_appartement', 'surface_habitable_immeuble', 'periode_construction', 'type_energie_principale_chauffage', 'type_installation_chauffage',
      'type_emetteur_installation_chauffage_n1', 'cout_total_5_usages', 'date_etablissement_dpe', 'numero_immatriculation_copropriete', ...GEN_DPE],
    norm: d => ({ ...d, kind: 'immeuble' }),
  },
  'dpe-collectifs': {
    ds: DS.dpe, dep: 'code_departement_ban', cp: 'code_postal_ban', date: 'date_etablissement_dpe',
    filtre: 'type_batiment:appartement AND type_installation_chauffage:collectif',
    fields: ['numero_dpe', 'identifiant_ban', 'adresse_ban', 'code_postal_ban', 'nom_commune_ban', 'code_departement_ban', '_geopoint', 'etiquette_dpe',
      'periode_construction', 'type_energie_principale_chauffage', 'type_installation_chauffage', 'type_emetteur_installation_chauffage_n1',
      'date_etablissement_dpe', 'numero_immatriculation_copropriete', ...GEN_DPE],
    // Un appartement en chauffage collectif = la chaufferie de tout l'immeuble : on fiche l'immeuble.
    norm: d => ({ ...d, kind: 'immeuble', type_batiment: 'immeuble', depuisAppartement: true }),
  },
  'audits-vente': {
    ds: DS.audit, dep: 'n_departement_ban', cp: 'code_postal_ban', date: 'date_etablissement_audit',
    filtre: 'etape_travaux:"état initial"',
    fields: ['n_audit', 'numero_dpe', 'identifiant_ban', 'adresse_ban', 'code_postal_ban', 'nom_commune_ban', 'n_departement_ban', '_geopoint', 'classe_bilan_dpe',
      'methode_application_dpe', 'nb_appartement', 'surface_habitable_logement', 'surface_habitable_immeuble', 'annee_construction', 'periode_constuction',
      'type_energie_principale_chauffage', 'type_installation_chauffage_n1', 'type_emetteur_installation_chauffage_n1', 'cout_5_usages', 'cout_travaux',
      'date_etablissement_audit', 'n_immatriculation_copro', ...GEN_AUDIT],
    norm: d => {
      const immeuble = /immeuble/.test(d.methode_application_dpe || '');
      return {
        ...d, kind: immeuble ? 'immeuble' : 'maison', audit: true,
        numero_dpe: d.numero_dpe || d.n_audit, etiquette_dpe: d.classe_bilan_dpe, type_batiment: immeuble ? 'immeuble' : 'maison',
        code_departement_ban: d.n_departement_ban, nombre_appartement: d.nb_appartement, periode_construction: d.periode_constuction,
        type_generateur_chauffage_principal: d.type_generateur_principal_chauffage,
        type_installation_chauffage: /collectif/.test(d.methode_application_dpe || '') ? 'collectif' : 'individuel',
        cout_total_5_usages: d.cout_5_usages, date_etablissement_dpe: d.date_etablissement_audit,
      };
    },
  },
  'dpe-tertiaire': {
    ds: DS.tertiaire, dep: 'code_departement_ban', cp: 'code_postal_ban', date: 'date_etablissement_dpe',
    filtre: null,
    fields: ['numero_dpe', 'identifiant_ban', 'adresse_ban', 'code_postal_ban', 'nom_commune_ban', 'code_departement_ban', '_geopoint', 'etiquette_dpe',
      'secteur_activite', 'categorie_erp', 'surface_utile', 'periode_construction', 'nom_residence', 'type_energie_principale_chauffage',
      'type_energie_n1', 'type_energie_n2', 'frais_annuel_energie_n1', 'date_etablissement_dpe'],
    norm: d => ({ ...d, kind: 'tertiaire', type_batiment: 'tertiaire', surface_habitable_logement: d.surface_utile, cout_total_5_usages: d.frais_annuel_energie_n1 }),
  },
};

/* ---------- Construction de la requête ---------- */
export function buildQuery(bot, { since } = {}, zones = config.zones) {
  const parts = [];
  const z = [...(zones.departements || []).map(d => `${bot.dep}:${quote(d)}`), ...(zones.codesPostaux || []).map(c => `${bot.cp}:${quote(c)}`)];
  if (z.length) parts.push(`(${z.join(' OR ')})`);
  if (bot.filtre) parts.push(bot.filtre);
  parts.push(`type_energie_principale_chauffage:(${energies().map(quote).join(' OR ')})`);
  if (since) parts.push(`${bot.date}:[${since} TO *]`);
  return parts.join(' AND ');
}

async function getJson(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000), headers: { 'User-Agent': 'hy-lead-bots/2 (veille open data)' } });
      if (r.status === 429 || r.status >= 500) throw new Error(`ADEME ${r.status}`);
      if (!r.ok) throw Object.assign(new Error(`ADEME ${r.status} ${(await r.text()).slice(0, 200)}`), { fatal: true });
      return await r.json();
    } catch (e) {
      if (e.fatal || i >= tries) throw e;
      await sleep(2000 * i * i);
    }
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * Parcourt les fiches d'un robot. mode = 'recents' (derniers jours) ou 'historique' (tout le stock, reprise automatique).
 * Rend des pistes prêtes à enregistrer ; les fiches avec PAC ou mauvaise énergie sont comptées dans stats.exclus.
 */
export async function* fetchAdeme(name, { mode = 'recents', stats = {} } = {}) {
  const bot = BOTS[name];
  const c = config.ademe || {};
  const key = `ademe:${name}:historique`;
  let url, pages = 0;
  const maxPages = mode === 'historique' ? (c.pagesHistoriqueParPassage || 20) : (c.pagesRecentsParPassage || 10);
  if (mode === 'historique') {
    const st = getState(key);
    if (st?.termine && Date.now() - Date.parse(st.termine) < (c.reparcoursHistoriqueJours || 7) * 864e5) return; // stock déjà parcouru récemment
    url = st?.next || null;
  }
  if (!url) {
    const since = mode === 'recents' ? new Date(Date.now() - (c.joursRecents || 30) * 864e5).toISOString().slice(0, 10) : (c.depuis || '2021-07-01');
    const qs = new URLSearchParams({ size: String(c.taillePage || 500), select: bot.fields.join(','), qs: buildQuery(bot, { since }),
      sort: mode === 'recents' ? `-${bot.date}` : bot.date });
    url = `${BASE}${bot.ds}/lines?${qs}`;
  }
  stats.requete = decodeURIComponent(new URL(url).searchParams.get('qs') || '');
  while (url && pages < maxPages) {
    const js = await getJson(url);
    pages++;
    stats.total = js.total;
    for (const raw of js.results || []) {
      const d = bot.norm(raw);
      stats.fiches = (stats.fiches || 0) + 1;
      const pac = hasHeatPump(d, name === 'audits-vente' ? GEN_AUDIT : GEN_DPE);
      if (pac) { stats.exclusPac = (stats.exclusPac || 0) + 1; continue; }
      if (!isTargetEnergy(d.type_energie_principale_chauffage)) { stats.exclusEnergie = (stats.exclusEnergie || 0) + 1; continue; }
      yield toLead(d, name);
    }
    url = js.next || null;
    if (mode === 'historique') setState(key, url ? { next: url, pages: (getState(key)?.pages || 0) + 1 } : { termine: new Date().toISOString() });
    await sleep(c.pauseMs ?? 400);
  }
  stats.pages = pages;
}

/* ---------- Fiche → piste ---------- */
const TYPES = { maison: 'Maison', immeuble: 'Immeuble', tertiaire: 'Local tertiaire' };

export function toLead(d, bot) {
  const { score, grade, reasons } = scoreProperty(d);
  const [lat, lon] = String(d._geopoint || '').split(',').map(Number);
  const surf = d.surface_habitable_logement || d.surface_habitable_immeuble;
  const energy = d.type_energie_principale_chauffage;
  const doc = d.audit ? 'Audit énergétique' : 'DPE';
  const extra = [];
  if (d.audit) { reasons.unshift('Audit énergétique réglementaire : maison / immeuble EN VENTE (obligatoire pour vendre un bien mal classé)'); }
  if (d.depuisAppartement) reasons.unshift('Chaufferie collective repérée via le DPE d’un appartement : tout l’immeuble est concerné');
  if (d.kind === 'tertiaire') reasons.unshift(`Bâtiment professionnel${d.secteur_activite ? ` (${d.secteur_activite})` : ''} : prospection B2B possible`);
  const finalScore = Math.min(100, score + (d.audit ? 12 : 0) + (d.kind === 'immeuble' ? 4 : 0));
  return {
    id: `adr:${d.identifiant_ban || d.numero_dpe}`,
    source: bot,
    kind: 'bien',
    title: `${TYPES[d.kind] || 'Bâtiment'} ${d.etiquette_dpe || ''} — chauffage ${String(energy || '?').toLowerCase()}${d.nombre_appartement > 1 ? ` — ${d.nombre_appartement} logements` : ''}${surf ? ` — ${Math.round(surf)} m²` : ''}`.replace(/\s+/g, ' '),
    text: [d.type_generateur_chauffage_principal && `Générateur : ${d.type_generateur_chauffage_principal}`,
      d.type_emetteur_installation_chauffage_n1 && `Émetteurs : ${d.type_emetteur_installation_chauffage_n1}`,
      d.periode_construction && `Construction : ${d.periode_construction}`, d.secteur_activite && `Activité : ${d.secteur_activite}`,
      d.cout_total_5_usages && `Facture énergie estimée : ${Math.round(d.cout_total_5_usages)} €/an`,
      d.cout_travaux && `Travaux chiffrés par l'auditeur : ${Math.round(d.cout_travaux)} €`,
      d.numero_immatriculation_copropriete || d.n_immatriculation_copro ? `Copropriété n° ${d.numero_immatriculation_copropriete || d.n_immatriculation_copro}` : null,
      `${doc} n° ${d.n_audit || d.numero_dpe} du ${d.date_etablissement_dpe}`, ...extra].filter(Boolean).join('\n'),
    url: d.audit ? null : `https://observatoire-dpe-audit.ademe.fr/afficher-dpe/${d.numero_dpe}`,
    address: d.adresse_ban, postcode: d.code_postal_ban, city: d.nom_commune_ban, dept: d.code_departement_ban,
    lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null,
    data: { ...d, documents: [{ type: doc, numero: d.n_audit || d.numero_dpe, date: d.date_etablissement_dpe, energie: energy, generateur: d.type_generateur_chauffage_principal || null, robot: bot }] },
    score: finalScore, grade: finalScore >= 70 ? 'A' : finalScore >= 50 ? 'B' : finalScore >= 30 ? 'C' : 'D', reasons,
    eligibility: eligibility(d), recommendation: recommendProperty(d),
    verification: {
      statut: 'a_controler',
      controles: [
        `Chauffage principal : ${energy} (${doc} officiel n° ${d.n_audit || d.numero_dpe})`,
        'Aucune pompe à chaleur dans la fiche (générateur principal, appoint et 2e installation vérifiés)',
      ],
    },
    published_at: d.date_etablissement_dpe,
  };
}
