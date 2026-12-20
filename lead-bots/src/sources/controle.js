// Robot CONTRÔLEUR : revérifie chaque bâtiment trouvé, adresse par adresse, dans TOUS les DPE et audits publiés.
// Exclut la fiche si un document plus récent montre une pompe à chaleur ou un autre chauffage que gaz / fioul
// (ex. : les propriétaires ont déjà fait les travaux). Sinon la fiche passe en « confirmé ».
import { config } from '../config.js';
import { leadsToVerify, setVerification } from '../db.js';
import { DS } from './ademe.js';
import { hasHeatPump, isTargetEnergy } from '../analyze.js';

const BASE = 'https://data.ademe.fr/data-fair/api/v1/datasets/';
const DPE_FIELDS = ['numero_dpe', 'identifiant_ban', 'date_etablissement_dpe', 'type_batiment', 'type_installation_chauffage', 'type_energie_principale_chauffage',
  'type_generateur_chauffage_principal', 'type_generateur_n1_installation_n1', 'type_generateur_n2_installation_n1', 'type_generateur_n1_installation_n2',
  'description_installation_chauffage_n1', 'complement_adresse_logement'];
const AUDIT_FIELDS = ['n_audit', 'identifiant_ban', 'date_etablissement_audit', 'etape_travaux', 'type_energie_principale_chauffage', 'type_generateur_principal_chauffage',
  'type_generateur_n1_installation_chauffage_n1', 'type_generateur_n2_installation_chauffage_n1'];

async function byAddress(ds, fields, ids, extra = '') {
  const qs = new URLSearchParams({ size: '1000', select: fields.join(','),
    qs: `identifiant_ban:(${ids.map(i => `"${i}"`).join(' OR ')})${extra}` });
  const r = await fetch(`${BASE}${ds}/lines?${qs}`, { signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`ADEME ${r.status}`);
  return (await r.json()).results || [];
}

/** Décision pour une adresse à partir de tous ses documents. Exportée pour les tests. */
export function decide(lead, docs) {
  const kind = lead.data?.kind || 'maison';
  const fieldsOf = d => [d.type_generateur_n1_installation_n1, d.type_generateur_n2_installation_n1, d.type_generateur_n1_installation_n2,
    d.description_installation_chauffage_n1, d.type_generateur_n1_installation_chauffage_n1, d.type_generateur_n2_installation_chauffage_n1,
    d.type_generateur_principal_chauffage, d.type_generateur_chauffage_principal];
  const norm = docs.map(d => ({
    numero: d.numero_dpe || d.n_audit, date: d.date_etablissement_dpe || d.date_etablissement_audit,
    energie: d.type_energie_principale_chauffage, generateur: d.type_generateur_chauffage_principal || d.type_generateur_principal_chauffage,
    pac: hasHeatPump({ x: fieldsOf(d).filter(Boolean).join(' | ') }, ['x']),
    collectif: /collectif/.test(d.type_installation_chauffage || '') || d.type_batiment === 'immeuble',
    maison: d.type_batiment === 'maison' || (!d.type_batiment && d.n_audit),
  })).sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Pour une maison : le document le plus récent fait foi. Pour un immeuble : les documents de la chaufferie collective.
  const relevant = kind === 'immeuble' ? norm.filter(d => d.collectif) : kind === 'maison' ? norm.filter(d => d.maison) : norm;
  const pool = relevant.length ? relevant : norm;
  const latest = pool[0];
  const controles = [`Contrôle du ${new Date().toLocaleDateString('fr-FR')} : ${docs.length} document(s) publiés à cette adresse examinés`];
  if (!latest) return { statut: 'confirme', controles: [...controles, 'Aucun autre document publié : la fiche d’origine fait foi'] };
  controles.push(`Document le plus récent : n° ${latest.numero} du ${latest.date} — ${latest.energie}${latest.generateur ? ` (${latest.generateur})` : ''}`);
  if (latest.pac) return { statut: 'exclu', motif: `Pompe à chaleur déjà présente (document n° ${latest.numero} du ${latest.date})`, controles };
  if (!isTargetEnergy(latest.energie)) return { statut: 'exclu', motif: `Chauffage actuel : ${latest.energie} (document n° ${latest.numero} du ${latest.date})`, controles };
  const pacAilleurs = kind === 'immeuble' && pool.some(d => d.pac);
  if (pacAilleurs) controles.push('Attention : une PAC apparaît dans un autre document de l’immeuble (à vérifier sur place)');
  controles.push(`Confirmé : chauffage ${String(latest.energie).toLowerCase()}, aucune pompe à chaleur`);
  return { statut: pacAilleurs ? 'a_verifier' : 'confirme', controles };
}

export async function* runControle({ stats = {} } = {}) {
  const c = config.controle || {};
  const batches = c.lotsParPassage || 10;
  for (let b = 0; b < batches; b++) {
    const leads = leadsToVerify(40, c.recontrolerApresJours || 30);
    if (!leads.length) break;
    const ids = leads.map(l => l.id.slice(4));
    const [dpes, audits] = await Promise.all([
      byAddress(DS.dpe, DPE_FIELDS, ids),
      byAddress(DS.audit, AUDIT_FIELDS, ids, ' AND etape_travaux:"état initial"'),
    ]);
    for (const lead of leads) {
      const ban = lead.id.slice(4);
      const docs = [...dpes, ...audits].filter(d => d.identifiant_ban === ban);
      const v = decide(lead, docs);
      const verification = { ...(lead.verification || {}), ...v, controles: [...(lead.verification?.controles || []).filter(x => !/^Contrôle du|^Document le plus récent|^Confirmé|^Attention/.test(x)), ...v.controles], controle_le: new Date().toISOString() };
      setVerification(lead.id, verification, { exclude: v.statut === 'exclu', reason: v.motif });
      stats.controles = (stats.controles || 0) + 1;
      if (v.statut === 'exclu') stats.exclus = (stats.exclus || 0) + 1; else stats.confirmes = (stats.confirmes || 0) + 1;
      // le contrôleur ne crée pas de piste : il ne « rend » rien
    }
    await new Promise(r => setTimeout(r, 500));
  }
  yield* [];
}
