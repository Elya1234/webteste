/* =====================================================================
   Compta Facile — configuration : plan comptable, catégories, taux,
   règles de tri automatique, textes d'aide.
   Tous les taux sont modifiables dans « Paramètres ».
   ===================================================================== */
'use strict';

const APP_NAME = 'Compta Facile';
const APP_VERSION = '1.0.0';

/* ---------- Formes juridiques ---------- */
const FORMES = {
  micro: { label: 'Micro-entreprise (auto-entrepreneur)', regime: 'micro', societe: false },
  ei:    { label: 'Entreprise individuelle au réel (EI)', regime: 'ir', societe: false },
  eurl:  { label: 'EURL (SARL à associé unique)', regime: 'is', societe: true, gerantTNS: true },
  sarl:  { label: 'SARL', regime: 'is', societe: true, gerantTNS: true },
  sasu:  { label: 'SASU', regime: 'is', societe: true },
  sas:   { label: 'SAS', regime: 'is', societe: true },
  sci:   { label: 'SCI (à l\'IR)', regime: 'ir', societe: true },
};

const ACTIVITES = {
  vente:        { label: 'Vente de marchandises / restauration / hébergement (BIC)', micro: 'vente', cfp: 'commercant' },
  services_bic: { label: 'Prestations de services commerciales ou artisanales (BIC)', micro: 'services', cfp: 'artisan' },
  bnc:          { label: 'Activité libérale / conseil / prestations intellectuelles (BNC)', micro: 'bnc', cfp: 'liberal' },
  mixte:        { label: 'Activité mixte (vente + services)', micro: 'mixte', cfp: 'commercant' },
};

const REGIMES_TVA = {
  franchise: 'Franchise en base (pas de TVA facturée)',
  rs:        'Réel simplifié (déclaration annuelle CA12 + 2 acomptes)',
  rn:        'Réel normal (déclaration CA3 mensuelle ou trimestrielle)',
};

/* ---------- Taux et seuils 2026 (modifiables) ---------- */
const DEFAULT_RATES = {
  annee: 2026,
  tvaTaux: [20, 10, 5.5, 2.1, 0],
  micro: {
    cotis: { vente: 12.3, services: 21.2, bnc: 26.1, bnc_cipav: 23.2 },
    cfp: { commercant: 0.1, artisan: 0.3, liberal: 0.2 },
    vl: { vente: 1, services: 1.7, bnc: 2.2 },
    abattement: { vente: 71, services: 50, bnc: 34 },
    plafond: { vente: 203100, services: 83600 },
    acreReduction: 50,
  },
  franchiseTva: {
    vente: 85000, venteMajore: 93500,
    services: 37500, servicesMajore: 41250,
  },
  is: { tauxReduit: 15, plafondReduit: 42500, tauxNormal: 25, seuilAcomptes: 3000 },
  ir: [ // barème par part (revenus de l'année précédente)
    { jusqua: 11600, taux: 0 },
    { jusqua: 29579, taux: 11 },
    { jusqua: 84577, taux: 30 },
    { jusqua: 181917, taux: 41 },
    { jusqua: Infinity, taux: 45 },
  ],
  tnsTauxGlobal: 43,     // estimation des cotisations TNS en % du revenu (indicatif)
  assimileSalarieTaux: 75, // charges patronales + salariales approx. en % du net (indicatif)
  seuilImmo: 500,       // en dessous : charge directe (petit matériel)
};

/* ---------- Plan comptable (extrait PCG) ---------- */
const PCG = {
  '101': 'Capital', '108': 'Compte de l\'exploitant', '110': 'Report à nouveau', '120': 'Résultat de l\'exercice',
  '164': 'Emprunts auprès des établissements de crédit',
  '205': 'Logiciels, sites internet', '2154': 'Matériel et outillage', '2182': 'Matériel de transport',
  '2183': 'Matériel de bureau et informatique', '2184': 'Mobilier',
  '2805': 'Amort. logiciels', '28154': 'Amort. matériel et outillage', '28182': 'Amort. matériel de transport',
  '28183': 'Amort. matériel informatique', '28184': 'Amort. mobilier',
  '401': 'Fournisseurs', '411': 'Clients', '421': 'Personnel - rémunérations dues',
  '431': 'Sécurité sociale', '444': 'État - impôt sur les bénéfices',
  '44551': 'TVA à décaisser', '44562': 'TVA déductible sur immobilisations', '44566': 'TVA déductible sur autres biens et services',
  '44567': 'Crédit de TVA à reporter', '44571': 'TVA collectée',
  '455': 'Associés - comptes courants', '457': 'Associés - dividendes à payer',
  '512': 'Banque', '530': 'Caisse', '580': 'Virements internes',
  '601': 'Achats de matières premières', '604': 'Achats de prestations, sous-traitance', '6061': 'Eau, énergie',
  '60622': 'Carburant', '6063': 'Petit équipement', '6064': 'Fournitures administratives', '607': 'Achats de marchandises',
  '6132': 'Locations immobilières', '6135': 'Locations mobilières', '615': 'Entretien et réparations', '616': 'Primes d\'assurance',
  '618': 'Documentation, formation', '6226': 'Honoraires', '623': 'Publicité, relations publiques', '624': 'Transports de biens',
  '6251': 'Voyages et déplacements', '62511': 'Indemnités kilométriques', '6257': 'Réceptions, repas d\'affaires', '626': 'Frais postaux et télécommunications',
  '627': 'Services bancaires', '6281': 'Cotisations professionnelles', '635': 'Impôts et taxes',
  '641': 'Rémunérations du personnel', '644': 'Rémunération du travail de l\'exploitant', '645': 'Charges de sécurité sociale',
  '646': 'Cotisations sociales personnelles de l\'exploitant', '651': 'Redevances logiciels, licences, abonnements',
  '658': 'Charges diverses de gestion', '661': 'Charges d\'intérêts', '671': 'Charges exceptionnelles',
  '6811': 'Dotations aux amortissements', '695': 'Impôt sur les bénéfices',
  '706': 'Prestations de services', '707': 'Ventes de marchandises', '708': 'Produits des activités annexes',
  '74': 'Subventions d\'exploitation', '768': 'Autres produits financiers', '778': 'Autres produits exceptionnels',
};

/* ---------- Catégories (ce que l'utilisateur choisit) ----------
   kind : produit | charge | immo | tiers | capital | tva | interne
   micro : rattachement au chiffre d'affaires micro (vente/services/bnc)
   ded : part de TVA récupérable (1 = 100 %) */
const CATEGORIES = [
  // ---- Recettes
  { id: 'vente_march', type: 'recette', label: 'Vente de marchandises', compte: '707', tva: 20, kind: 'produit', micro: 'vente',
    aide: 'Vente de produits que vous avez achetés ou fabriqués, restauration, hébergement.' },
  { id: 'prest_serv', type: 'recette', label: 'Prestation de services (commerciale / artisanale)', compte: '706', tva: 20, kind: 'produit', micro: 'services',
    aide: 'Travaux, réparations, livraisons, services aux clients (BIC).' },
  { id: 'prest_bnc', type: 'recette', label: 'Honoraires (activité libérale / conseil)', compte: '706', tva: 20, kind: 'produit', micro: 'bnc',
    aide: 'Conseil, formation, développement, prestations intellectuelles (BNC).' },
  { id: 'produits_annexes', type: 'recette', label: 'Produits annexes (commissions, refacturation de frais)', compte: '708', tva: 20, kind: 'produit', micro: 'services' },
  { id: 'encaissement_client', type: 'recette', label: 'Paiement d\'une facture client déjà enregistrée', compte: '411', tva: 0, kind: 'tiers',
    aide: 'Utilisé automatiquement quand vous marquez une facture « payée ». La TVA est déjà comptée sur la facture.' },
  { id: 'subvention', type: 'recette', label: 'Subvention, aide publique', compte: '74', tva: 0, kind: 'produit' },
  { id: 'produits_fin', type: 'recette', label: 'Intérêts reçus (placements)', compte: '768', tva: 0, kind: 'produit' },
  { id: 'produit_exc', type: 'recette', label: 'Produit exceptionnel (indemnité, vente d\'un bien)', compte: '778', tva: 0, kind: 'produit' },
  { id: 'apport_exploitant', type: 'recette', label: 'Apport personnel (argent perso mis dans l\'entreprise)', compte: '108', tva: 0, kind: 'capital', pour: 'individuel' },
  { id: 'apport_capital', type: 'recette', label: 'Apport en capital (associés)', compte: '101', tva: 0, kind: 'capital', pour: 'societe' },
  { id: 'apport_cca', type: 'recette', label: 'Apport en compte courant d\'associé (prêt de l\'associé)', compte: '455', tva: 0, kind: 'capital', pour: 'societe' },
  { id: 'emprunt_recu', type: 'recette', label: 'Emprunt bancaire reçu', compte: '164', tva: 0, kind: 'capital' },
  { id: 'remb_tva', type: 'recette', label: 'Remboursement de crédit de TVA', compte: '44567', tva: 0, kind: 'tva' },
  { id: 'virement_in', type: 'recette', label: 'Virement interne (depuis un autre compte de l\'entreprise)', compte: '580', tva: 0, kind: 'interne' },

  // ---- Dépenses courantes
  { id: 'achat_march', type: 'depense', label: 'Achat de marchandises (pour revente)', compte: '607', tva: 20, kind: 'charge', registre: true },
  { id: 'achat_mat', type: 'depense', label: 'Matières premières, fournitures de fabrication', compte: '601', tva: 20, kind: 'charge', registre: true },
  { id: 'sous_traitance', type: 'depense', label: 'Sous-traitance, prestations achetées', compte: '604', tva: 20, kind: 'charge' },
  { id: 'fournitures', type: 'depense', label: 'Fournitures de bureau', compte: '6064', tva: 20, kind: 'charge' },
  { id: 'petit_equip', type: 'depense', label: 'Petit matériel, outillage (moins de 500 € HT)', compte: '6063', tva: 20, kind: 'charge' },
  { id: 'energie', type: 'depense', label: 'Eau, électricité, gaz', compte: '6061', tva: 20, kind: 'charge' },
  { id: 'carburant', type: 'depense', label: 'Carburant (véhicule)', compte: '60622', tva: 20, ded: 0.8, kind: 'charge',
    aide: 'TVA sur gazole/essence d\'un véhicule de tourisme : récupérable à 80 %. Véhicule utilitaire : 100 % (modifiable).' },
  { id: 'loyer', type: 'depense', label: 'Loyer et charges du local', compte: '6132', tva: 20, kind: 'charge' },
  { id: 'location', type: 'depense', label: 'Location de matériel, leasing', compte: '6135', tva: 20, kind: 'charge' },
  { id: 'logiciels', type: 'depense', label: 'Logiciels, abonnements en ligne, hébergement web', compte: '651', tva: 20, kind: 'charge' },
  { id: 'entretien', type: 'depense', label: 'Entretien, réparations', compte: '615', tva: 20, kind: 'charge' },
  { id: 'assurance', type: 'depense', label: 'Assurances', compte: '616', tva: 0, kind: 'charge', aide: 'Les assurances sont exonérées de TVA.' },
  { id: 'documentation', type: 'depense', label: 'Documentation, formation', compte: '618', tva: 20, kind: 'charge' },
  { id: 'honoraires', type: 'depense', label: 'Honoraires (comptable, avocat, expert)', compte: '6226', tva: 20, kind: 'charge' },
  { id: 'publicite', type: 'depense', label: 'Publicité, marketing, cartes de visite', compte: '623', tva: 20, kind: 'charge' },
  { id: 'transport', type: 'depense', label: 'Transport de marchandises, livraisons', compte: '624', tva: 20, kind: 'charge' },
  { id: 'deplacements', type: 'depense', label: 'Déplacements (train, avion, taxi, hôtel, péage)', compte: '6251', tva: 10, kind: 'charge',
    aide: 'Train, avion intérieur, taxi, hôtel : TVA 10 %. Péage, parking : 20 %. Hébergement du dirigeant : TVA non récupérable.' },
  { id: 'ik', type: 'depense', label: 'Indemnités kilométriques (véhicule personnel)', compte: '62511', tva: 0, kind: 'charge',
    aide: 'Trajets professionnels faits avec votre voiture personnelle, au barème fiscal. Utilisez l\'outil « Frais km » de la page Opérations.' },
  { id: 'repas', type: 'depense', label: 'Repas d\'affaires, réceptions', compte: '6257', tva: 10, kind: 'charge' },
  { id: 'telecom', type: 'depense', label: 'Téléphone, internet, frais postaux', compte: '626', tva: 20, kind: 'charge' },
  { id: 'banque', type: 'depense', label: 'Frais bancaires, commissions de paiement', compte: '627', tva: 0, kind: 'charge' },
  { id: 'cotisations_pro', type: 'depense', label: 'Cotisations professionnelles (syndicat, ordre)', compte: '6281', tva: 0, kind: 'charge' },
  { id: 'impots_taxes', type: 'depense', label: 'Impôts et taxes (CFE, taxe foncière…)', compte: '635', tva: 0, kind: 'charge' },
  { id: 'salaires', type: 'depense', label: 'Salaires des employés', compte: '641', tva: 0, kind: 'charge' },
  { id: 'remu_dirigeant', type: 'depense', label: 'Rémunération du dirigeant', compte: '644', tva: 0, kind: 'charge', pour: 'societe' },
  { id: 'charges_soc', type: 'depense', label: 'Charges sociales des salariés (URSSAF)', compte: '645', tva: 0, kind: 'charge' },
  { id: 'cotis_exploitant', type: 'depense', label: 'Cotisations sociales du dirigeant (URSSAF)', compte: '646', tva: 0, kind: 'charge' },
  { id: 'interets', type: 'depense', label: 'Intérêts d\'emprunt', compte: '661', tva: 0, kind: 'charge' },
  { id: 'autre_charge', type: 'depense', label: 'Autre charge', compte: '658', tva: 0, kind: 'charge' },
  { id: 'charges_exc', type: 'depense', label: 'Amendes, pénalités, charges exceptionnelles', compte: '671', tva: 0, kind: 'charge',
    aide: 'Attention : les amendes et pénalités ne sont pas déductibles fiscalement.' },

  // ---- Investissements (immobilisations)
  { id: 'immo_info', type: 'depense', label: 'Ordinateur, matériel informatique (plus de 500 € HT)', compte: '2183', amort: '28183', tva: 20, kind: 'immo', duree: 3 },
  { id: 'immo_vehicule', type: 'depense', label: 'Véhicule', compte: '2182', amort: '28182', tva: 20, ded: 0, kind: 'immo', duree: 5,
    aide: 'TVA non récupérable sur une voiture de tourisme. Récupérable sur un utilitaire (mettez 100 %).' },
  { id: 'immo_mobilier', type: 'depense', label: 'Mobilier', compte: '2184', amort: '28184', tva: 20, kind: 'immo', duree: 10 },
  { id: 'immo_materiel', type: 'depense', label: 'Machine, outillage professionnel', compte: '2154', amort: '28154', tva: 20, kind: 'immo', duree: 5 },
  { id: 'immo_logiciel', type: 'depense', label: 'Logiciel, création de site internet', compte: '205', amort: '2805', tva: 20, kind: 'immo', duree: 3 },

  // ---- Mouvements sans impact sur le résultat
  { id: 'prelevement', type: 'depense', label: 'Prélèvement personnel (argent pour vous)', compte: '108', tva: 0, kind: 'capital', pour: 'individuel' },
  { id: 'dividendes', type: 'depense', label: 'Versement de dividendes', compte: '457', tva: 0, kind: 'capital', pour: 'societe' },
  { id: 'remb_cca', type: 'depense', label: 'Remboursement du compte courant d\'associé', compte: '455', tva: 0, kind: 'capital', pour: 'societe' },
  { id: 'remb_emprunt', type: 'depense', label: 'Remboursement d\'emprunt (part capital)', compte: '164', tva: 0, kind: 'capital' },
  { id: 'paiement_tva', type: 'depense', label: 'Paiement de la TVA aux impôts', compte: '44551', tva: 0, kind: 'tva' },
  { id: 'paiement_is', type: 'depense', label: 'Paiement de l\'impôt sur les sociétés', compte: '444', tva: 0, kind: 'tva' },
  { id: 'virement_out', type: 'depense', label: 'Virement interne (vers un autre compte de l\'entreprise)', compte: '580', tva: 0, kind: 'interne' },
];
/* Barème kilométrique fiscal des voitures (publié en 2025, inchangé depuis 2024 ; à vérifier chaque année).
   Pour d = distance annuelle : d × a + b. Véhicule 100 % électrique : +20 %. */
const BAREME_KM = {
  annee: 2025,
  voiture: {
    3: [[5000, 0.529, 0], [20000, 0.316, 1065], [Infinity, 0.370, 0]],
    4: [[5000, 0.606, 0], [20000, 0.340, 1330], [Infinity, 0.407, 0]],
    5: [[5000, 0.636, 0], [20000, 0.357, 1395], [Infinity, 0.427, 0]],
    6: [[5000, 0.665, 0], [20000, 0.374, 1457], [Infinity, 0.447, 0]],
    7: [[5000, 0.697, 0], [20000, 0.394, 1515], [Infinity, 0.470, 0]],
  },
  electrique: 1.2,
};
const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

const GROUPES_CAT = {
  recette: [
    ['Chiffre d\'affaires', ['vente_march', 'prest_serv', 'prest_bnc', 'produits_annexes', 'encaissement_client']],
    ['Autres produits', ['subvention', 'produits_fin', 'produit_exc']],
    ['Financement (pas un revenu)', ['apport_exploitant', 'apport_capital', 'apport_cca', 'emprunt_recu', 'remb_tva', 'virement_in']],
  ],
  depense: [
    ['Achats', ['achat_march', 'achat_mat', 'sous_traitance', 'fournitures', 'petit_equip', 'energie', 'carburant']],
    ['Frais généraux', ['loyer', 'location', 'logiciels', 'entretien', 'assurance', 'documentation', 'honoraires', 'publicite', 'transport', 'deplacements', 'ik', 'repas', 'telecom', 'banque', 'cotisations_pro', 'autre_charge']],
    ['Impôts, personnel, financier', ['impots_taxes', 'salaires', 'remu_dirigeant', 'charges_soc', 'cotis_exploitant', 'interets', 'charges_exc']],
    ['Investissements (amortis)', ['immo_info', 'immo_vehicule', 'immo_mobilier', 'immo_materiel', 'immo_logiciel']],
    ['Sans impact sur le bénéfice', ['prelevement', 'dividendes', 'remb_cca', 'remb_emprunt', 'paiement_tva', 'paiement_is', 'virement_out']],
  ],
};

/* ---------- Règles de tri automatique (mots-clés → catégorie) ---------- */
const DEFAULT_RULES = [
  { mots: 'urssaf', type: 'depense', cat: 'cotis_exploitant' },
  { mots: 'dgfip|impots.gouv|impot|cfe|tresor public|sip ', type: 'depense', cat: 'impots_taxes' },
  { mots: 'edf|engie|total ?energies|ekwateur|veolia|eau de|suez|gaz', type: 'depense', cat: 'energie' },
  { mots: 'orange|sfr|bouygues|free mobile|free telecom|sosh|red by|la poste|colissimo', type: 'depense', cat: 'telecom' },
  { mots: 'ovh|o2switch|ionos|hostinger|google ?workspace|gsuite|microsoft|office 365|adobe|canva|notion|dropbox|apple\\.com|icloud|shopify|wix|squarespace|github|openai|anthropic|chatgpt|zoom|slack', type: 'depense', cat: 'logiciels' },
  { mots: 'sncf|ouigo|air france|easyjet|ryanair|transavia|uber|bolt|taxi|g7|blablacar|hotel|booking\\.com|airbnb|ibis|accor|peage|vinci autoroute|sanef|aprr|parking|indigo', type: 'depense', cat: 'deplacements' },
  { mots: 'total(?! ?energies)|shell|esso|bp |avia|carburant|station|intermarche carbu|leclerc carbu', type: 'depense', cat: 'carburant' },
  { mots: 'restaurant|resto|brasserie|mcdo|burger|deliveroo|uber ?eats|just ?eat|cafe ', type: 'depense', cat: 'repas' },
  { mots: 'axa|maif|macif|matmut|allianz|generali|groupama|hiscox|mma|assurance|mutuelle', type: 'depense', cat: 'assurance' },
  { mots: 'frais|commission|cotisation carte|agios|abonnement banc|tenue de compte|stripe fee|sumup|paypal fee', type: 'depense', cat: 'banque' },
  { mots: 'loyer|bail|sci ', type: 'depense', cat: 'loyer' },
  { mots: 'amazon|bureau vallee|office depot|lyreco|cdiscount', type: 'depense', cat: 'fournitures' },
  { mots: 'leroy merlin|castorama|brico|manomano|point p|wurth', type: 'depense', cat: 'petit_equip' },
  { mots: 'expert.comptable|avocat|notaire|huissier|honoraires', type: 'depense', cat: 'honoraires' },
  { mots: 'google ads|facebook ads|meta platforms|vistaprint|linkedin', type: 'depense', cat: 'publicite' },
  { mots: 'salaire|paie |net a payer', type: 'depense', cat: 'salaires' },
  { mots: 'echeance pret|remboursement pret|ech pret', type: 'depense', cat: 'remb_emprunt' },
  { mots: 'interets', type: 'depense', cat: 'interets' },
  { mots: 'retrait|dab ', type: 'depense', cat: 'prelevement' },
  { mots: 'stripe|sumup|paypal|lydia pro|virement de|vir sepa recu|remise cheque|remise cb|encaissement', type: 'recette', cat: 'prest_serv' },
  { mots: 'remboursement tva|dgfip', type: 'recette', cat: 'remb_tva' },
  { mots: 'bpifrance|subvention|region |aide ', type: 'recette', cat: 'subvention' },
  { mots: 'apport', type: 'recette', cat: 'apport_exploitant' },
  { mots: 'pret |deblocage', type: 'recette', cat: 'emprunt_recu' },
];

const MODES_PAIEMENT = { virement: 'Virement', cb: 'Carte bancaire', prelevement: 'Prélèvement', cheque: 'Chèque', especes: 'Espèces', paypal: 'PayPal / Stripe / SumUp', autre: 'Autre' };

/* ---------- Glossaire ---------- */
const GLOSSAIRE = [
  ['HT / TTC', 'HT = hors taxes (prix sans TVA). TTC = toutes taxes comprises (ce que le client paie). TTC = HT + TVA.'],
  ['TVA collectée', 'La TVA que vous facturez à vos clients. Vous la reversez à l\'État.'],
  ['TVA déductible', 'La TVA que vous payez sur vos achats professionnels. Vous la récupérez en la retirant de la TVA collectée.'],
  ['Crédit de TVA', 'Quand vous avez payé plus de TVA sur vos achats que vous n\'en avez facturé : l\'État vous doit la différence (reportée ou remboursée).'],
  ['Chiffre d\'affaires (CA)', 'Total de vos ventes et prestations, hors taxes (sauf micro-entreprise en franchise : montant encaissé).'],
  ['Bénéfice / résultat', 'Produits − charges. C\'est sur lui que sont calculés l\'impôt et (au réel) les cotisations sociales.'],
  ['Immobilisation', 'Un bien durable acheté plus de 500 € HT (ordinateur, véhicule, machine). Il n\'est pas déduit en une fois mais « amorti » sur plusieurs années.'],
  ['Amortissement', 'La part annuelle du prix d\'une immobilisation qui est déduite du bénéfice. Ex. : ordinateur de 1 500 € sur 3 ans = 500 € par an.'],
  ['Partie double', 'Chaque opération est écrite deux fois : au débit d\'un compte et au crédit d\'un autre. Le site le fait automatiquement pour vous.'],
  ['Journal', 'Liste chronologique de toutes les écritures comptables.'],
  ['Grand livre', 'Toutes les écritures regroupées compte par compte.'],
  ['Balance', 'Le total des débits, crédits et soldes de chaque compte. Elle doit être équilibrée.'],
  ['Bilan', 'Photo du patrimoine de l\'entreprise à la clôture : ce qu\'elle possède (actif) et ce qu\'elle doit (passif).'],
  ['Compte de résultat', 'Film de l\'année : tous les produits et toutes les charges, et le bénéfice ou la perte.'],
  ['FEC', 'Fichier des écritures comptables. Obligatoire pour les entreprises au réel : à remettre à l\'administration en cas de contrôle.'],
  ['2035', 'Déclaration de résultat des professions libérales au réel (bénéfices non commerciaux, BNC) : recettes encaissées moins dépenses payées.'],
  ['Liasse fiscale', 'Ensemble des formulaires (2033 ou 2050) qui résument vos comptes pour les impôts, envoyés chaque année.'],
  ['CA3 / CA12', 'Formulaires de déclaration de TVA : CA3 (mensuelle ou trimestrielle, réel normal), CA12 (annuelle, réel simplifié).'],
  ['Franchise en base de TVA', 'Régime où vous ne facturez pas de TVA (mention obligatoire : « TVA non applicable, art. 293 B du CGI ») et ne la récupérez pas.'],
  ['Versement libératoire', 'Option micro-entreprise : vous payez l\'impôt sur le revenu en même temps que vos cotisations, en % du CA.'],
  ['CFE', 'Cotisation foncière des entreprises : impôt local payé chaque année avant le 15 décembre (exonérée la 1re année).'],
  ['IS', 'Impôt sur les sociétés : 15 % jusqu\'à 42 500 € de bénéfice (PME), 25 % au-delà.'],
  ['Exercice comptable', 'La période de 12 mois couverte par vos comptes (souvent du 1er janvier au 31 décembre).'],
  ['Rapprochement bancaire', 'Vérifier que vos opérations enregistrées correspondent exactement à votre relevé bancaire.'],
];
