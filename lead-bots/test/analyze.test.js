import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DB_PATH = ':memory:';
const { scoreProperty, scorePost, findLocation, scoreListing, looksLikeListing, inZone, recommendProperty } = await import('../src/analyze.js');
const { parseFeed } = await import('../src/sources/rss.js');
const { buildQuery } = await import('../src/sources/dpe.js');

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

test('requête DPE', () => {
  const q = buildQuery({ etiquettes: ['F', 'G'], typesBatiment: ['maison'], energies: ['Fioul domestique'], joursRecents: 30 }, { departements: ['69'], codesPostaux: [] });
  assert.match(q, /code_departement_ban:"69"/);
  assert.match(q, /etiquette_dpe:\(F OR G\)/);
});
