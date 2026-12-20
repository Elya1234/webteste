import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DB_PATH = ':memory:';
const { scoreProperty, scorePost, findLocation, scoreListing, looksLikeListing, inZone, recommendProperty } = await import('../src/analyze.js');
const { parseFeed } = await import('../src/sources/rss.js');
const { buildQuery, BOTS, toLead } = await import('../src/sources/ademe.js');
const { hasHeatPump, isTargetEnergy } = await import('../src/analyze.js');
const { decide } = await import('../src/sources/controle.js');
const { extractContacts } = await import('../src/contacts.js');
const { postToLead } = await import('../src/sources/post.js');

const today = new Date().toISOString().slice(0, 10);

test('maison G au fioul avec DPE récent = piste A', () => {
  const r = scoreProperty({ etiquette_dpe: 'G', type_energie_principale_chauffage: 'Fioul domestique', type_batiment: 'maison', date_etablissement_dpe: today, periode_construction: '1948-1974', surface_habitable_logement: 110 });
  assert.equal(r.grade, 'A');
  assert.ok(r.reasons.some(x => /fioul/i.test(x)));
});

test('logement déjà équipé d’une PAC = écarté', () => {
  const r = scoreProperty({ etiquette_dpe: 'E', type_energie_principale_chauffage: 'Électricité', type_generateur_chauffage_principal: 'PAC air/eau', type_batiment: 'maison' });
  assert.ok(r.score < 30);
});

test('immeuble chauffage collectif gaz → PAC collective', () => {
  assert.match(recommendProperty({ type_batiment: 'immeuble', type_installation_chauffage: 'collectif', type_energie_principale_chauffage: 'Gaz naturel' }), /collective/);
});

test('un particulier qui cherche un installateur est bien noté', () => {
  const r = scorePost({ title: 'Cherche installateur pompe à chaleur Villeurbanne', text: 'Bonjour, je veux remplacer ma chaudière fioul, quelqu’un connaît un artisan RGE ? Besoin de devis avant l’hiver', published_at: new Date().toISOString(), location: '69100' });
  assert.ok(r.score >= 70, r.score);
});

test('une publicité de professionnel est écartée', () => {
  const r = scorePost({ title: 'Pompe à chaleur', text: 'Notre entreprise installe… nous installons des PAC, devis gratuit, appelez-nous ! Promo' });
  assert.ok(r.score < 35, r.score);
});

test('hors sujet = 0', () => assert.equal(scorePost({ title: 'Vends vélo', text: 'bon état' }).score, 0));

test('localisation : code postal et département', () => {
  assert.deepEqual(findLocation('maison à 69230 Saint-Genis'), { postcode: '69230', dept: '69' });
  assert.deepEqual(findLocation('je suis dans le 38'), { dept: '38' });
});

test('annonce immobilière avec DPE F et fioul', () => {
  const txt = 'Maison à vendre 120 m², 5 pièces, terrain 800 m². Chauffage fioul. DPE : F. Construite en 1965. Prix : 245 000 €';
  assert.ok(looksLikeListing(txt));
  const r = scoreListing(txt);
  assert.equal(r.dpe.etiquette_dpe, 'F');
  assert.equal(r.dpe.type_energie_principale_chauffage, 'Fioul domestique');
  assert.ok(r.score >= 70, r.score);
});

test('zone', () => {
  assert.ok(inZone({ postcode: '69100' }, { departements: ['69'] }));
  assert.ok(!inZone({ dept: '75' }, { departements: ['69'] }));
});

test('flux RSS / Atom (alertes Google)', () => {
  const xml = `<feed><entry><id>tag:1</id><title type="html">Cherche &lt;b&gt;pompe à chaleur&lt;/b&gt;</title><link href="https://www.google.com/url?rct=j&amp;url=https://forum.exemple.fr/t/123&amp;ct=ga"/><published>2026-12-18T10:00:00Z</published><content type="html">Besoin d’un devis</content></entry></feed>`;
  const [it] = parseFeed(xml);
  assert.equal(it.url, 'https://forum.exemple.fr/t/123');
  assert.equal(it.title, 'Cherche pompe à chaleur');
});

test('requête ADEME : zone, maisons, gaz / fioul', () => {
  const q = buildQuery(BOTS['dpe-maisons'], { since: '2026-01-01' }, { departements: ['69'], codesPostaux: [] });
  assert.match(q, /code_departement_ban:"69"/);
  assert.match(q, /type_batiment:maison/);
  assert.match(q, /"Fioul domestique"/);
  assert.match(q, /date_etablissement_dpe:\[2026-01-01 TO \*\]/);
  assert.match(buildQuery(BOTS['audits-vente'], {}, { departements: ['69'] }), /n_departement_ban:"69".*état initial/);
});

test('PAC détectée dans un appoint ou une 2e installation', () => {
  assert.ok(hasHeatPump({ type_generateur_chauffage_principal: 'Chaudière gaz à condensation', type_generateur_n2_installation_n1: 'PAC air/eau installée après 2014' }, ['type_generateur_n2_installation_n1']));
  assert.ok(hasHeatPump({ type_generateur_chauffage_principal: 'PAC hybride : partie chaudière gaz' }));
  assert.ok(!hasHeatPump({ type_generateur_chauffage_principal: 'Chaudière fioul standard' }));
  assert.ok(isTargetEnergy('Gaz naturel') && isTargetEnergy('Fioul domestique') && !isTargetEnergy('Électricité'));
});

test('fiche audit = maison en vente, rangée par adresse', () => {
  const d = BOTS['audits-vente'].norm({ n_audit: 'A1', identifiant_ban: '69103_0005_00275', classe_bilan_dpe: 'F', methode_application_dpe: 'dpe maison individuelle',
    type_energie_principale_chauffage: 'Fioul domestique', type_generateur_principal_chauffage: 'Chaudière fioul basse température', date_etablissement_audit: '2026-12-09', n_departement_ban: '69' });
  const l = toLead(d, 'audits-vente');
  assert.equal(l.id, 'adr:69103_0005_00275');
  assert.match(l.reasons[0], /VENTE/);
  assert.equal(l.grade, 'A');
});

test('contrôleur : exclut si un DPE plus récent montre une PAC', () => {
  const lead = { data: { kind: 'maison' } };
  const v = decide(lead, [
    { numero_dpe: 'X1', date_etablissement_dpe: '2023-01-01', type_batiment: 'maison', type_energie_principale_chauffage: 'Fioul domestique', type_generateur_chauffage_principal: 'Chaudière fioul' },
    { numero_dpe: 'X2', date_etablissement_dpe: '2026-06-01', type_batiment: 'maison', type_energie_principale_chauffage: 'Électricité', type_generateur_chauffage_principal: 'PAC air/eau' },
  ]);
  assert.equal(v.statut, 'exclu');
  assert.match(v.motif, /Pompe à chaleur/);
  const ok = decide(lead, [{ numero_dpe: 'X1', date_etablissement_dpe: '2026-01-01', type_batiment: 'maison', type_energie_principale_chauffage: 'Gaz naturel', type_generateur_chauffage_principal: 'Chaudière gaz' }]);
  assert.equal(ok.statut, 'confirme');
});

test('coordonnées publiées par l’auteur', () => {
  const c = extractContacts('Cherche devis PAC, contactez-moi au 06 12 34 56 78 ou jean.dupont@mail.fr');
  assert.deepEqual(c.telephones, ['0612345678']);
  assert.deepEqual(c.emails, ['jean.dupont@mail.fr']);
});

test('annonce trouvée par Google : PAC = écartée, fioul = confirmée', async () => {
  const pac = await postToLead({ source: 'web', title: 'Maison 120 m² Bron', text: 'Maison à vendre, chauffage pompe à chaleur, DPE C', forceListing: true });
  assert.equal(pac.verification.statut, 'exclu');
  const fioul = await postToLead({ source: 'web', title: 'Maison 130 m²', text: 'Maison 5 pièces, chauffage fioul, DPE F, 69440', forceListing: true });
  assert.equal(fioul.kind, 'bien');
  assert.equal(fioul.verification.statut, 'confirme');
});

const { computeTier } = await import('../src/tier.js');

test('classement : demande directe = prioritaire', () => {
  assert.equal(computeTier({ consent: true, kind: 'demande', score: 100 }).niveau, 'prioritaire');
});
test('classement : maison en vente au fioul classée G = sûr', () => {
  const t = computeTier({ kind: 'bien', data: { kind: 'maison', audit: true, etiquette_dpe: 'G', type_energie_principale_chauffage: 'Fioul domestique', type_generateur_chauffage_principal: 'Chaudière fioul classique 1976-1980' }, verification: { statut: 'confirme' } });
  assert.equal(t.niveau, 'sur', JSON.stringify(t));
});
test('classement : maison gaz classée D, chaudière récente = secondaire', () => {
  const t = computeTier({ kind: 'bien', data: { kind: 'maison', etiquette_dpe: 'D', type_energie_principale_chauffage: 'Gaz naturel', type_generateur_chauffage_principal: 'Chaudière gaz à condensation après 2015' } });
  assert.equal(t.niveau, 'secondaire');
});
test('classement : immeuble en copropriété = secondaire', () => {
  assert.equal(computeTier({ kind: 'bien', data: { kind: 'immeuble', etiquette_dpe: 'E', type_energie_principale_chauffage: 'Gaz naturel', numero_immatriculation_copropriete: 'AB123' } }).niveau, 'secondaire');
});
test('classement : PAC, refus, pas de place = impossible', () => {
  assert.equal(computeTier({ kind: 'bien', data: {}, verification: { statut: 'exclu', motif: 'PAC' } }).niveau, 'impossible');
  assert.equal(computeTier({ kind: 'bien', data: {}, qualif: { interet: 'non' } }).niveau, 'impossible');
  assert.equal(computeTier({ kind: 'bien', data: {}, qualif: { exterieur: 'non' } }).niveau, 'impossible');
  assert.equal(computeTier({ kind: 'demande', score: 80, title: 'PAC', text: "j'ai déjà une pompe à chaleur qui fait du bruit" }).niveau, 'impossible');
});
test('classement : la fiche client fait passer une piste secondaire en sûr', () => {
  const base = { kind: 'bien', data: { kind: 'maison', etiquette_dpe: 'D', type_energie_principale_chauffage: 'Gaz naturel' } };
  assert.equal(computeTier(base).niveau, 'secondaire');
  const t = computeTier({ ...base, qualif: { interet: 'tres', occupant: 'proprio', chaudiere: 'vieille' }, contact: { accord: true } });
  assert.equal(t.niveau, 'sur', JSON.stringify(t));
});
