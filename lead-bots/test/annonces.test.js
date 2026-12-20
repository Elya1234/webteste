import test from 'node:test';
import assert from 'node:assert/strict';
import { matchResult, queryFor } from '../src/sources/annonces.js';
import { extractContacts } from '../src/contacts.js';

const lead = { city: 'Limas', postcode: '69400', data: { surface_habitable_logement: 99.6, etiquette_dpe: 'G', type_energie_principale_chauffage: 'Fioul domestique', type_batiment: 'maison' } };

test('requête : type, surface, commune et sites d’annonces', () => {
  const q = queryFor(lead);
  assert.match(q, /^maison "100 m²" Limas vente \(site:leboncoin\.fr OR /);
});
test('rapproche une annonce de même surface et même commune', () => {
  const m = matchResult(lead, { url: 'https://www.leboncoin.fr/ad/ventes_immobilieres/123', title: 'Maison 5 pièces 100 m² Limas 69400', snippet: 'Vends maison, chauffage fioul, DPE G. Particulier. Tél 06 12 34 56 78' });
  assert.ok(m.score >= 80); assert.equal(m.particulier, true);
  assert.deepEqual(extractContacts('Tél 06 12 34 56 78').telephones, ['0612345678']);
});
test('refuse une autre surface, une autre commune, une location ou un autre site', () => {
  assert.equal(matchResult(lead, { url: 'https://www.leboncoin.fr/ad/1', title: 'Maison 130 m² Limas', snippet: '' }).score, 0);
  assert.equal(matchResult(lead, { url: 'https://www.leboncoin.fr/ad/1', title: 'Maison 100 m² Villefranche', snippet: '' }).score, 0);
  assert.equal(matchResult(lead, { url: 'https://www.leboncoin.fr/ad/locations/1', title: 'Maison 100 m² Limas à louer', snippet: '' }).score, 0);
  assert.equal(matchResult(lead, { url: 'https://exemple.fr/1', title: 'Maison 100 m² Limas', snippet: '' }).score, 0);
});
