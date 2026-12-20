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

import { isBusinessPage } from '../src/analyze.js';
import { estUneAnnonce } from '../src/sources/annonces.js';
test('page d’installateur ≠ demande de particulier', () => {
  assert.equal(isBusinessPage('Devis pompe à chaleur à Sainte-Foy-lès-Lyon', 'https://www.exemple-energies.fr/actualites/devis-pac'), true);
  assert.equal(isBusinessPage('Installateur PAC Lyon, devis gratuit, intervention rapide', 'https://exemple.fr/lyon.html'), true);
  assert.equal(isBusinessPage('Bonjour, je cherche un installateur pour remplacer ma chaudière fioul', 'https://www.forumconstruire.com/construire/topic-1.php'), false);
});
test('seules les pages d’une annonce sont gardées', () => {
  assert.equal(estUneAnnonce('https://www.seloger.com/recherche/achat/maison/cours-69470/x'), false);
  assert.equal(estUneAnnonce('https://www.leboncoin.fr/ad/ventes_immobilieres/2912345678'), true);
});

test('Lyon : le bon arrondissement et le bon type de bien sont obligatoires', () => {
  const L = { city: 'Lyon', postcode: '69004', data: { type_batiment: 'maison', surface_habitable_logement: 92 } };
  assert.equal(matchResult(L, { title: 'Vente appartement 4 pièces 92 m² Lyon 6E', snippet: 'Lyon 6e (69006). 92 m²', url: 'https://www.pap.fr/annonces/appartement-lyon-6e-r466200421' }).score, 0);
  assert.ok(matchResult(L, { title: 'Vente maison 92 m² Lyon 4E', snippet: 'Lyon 4e (69004). Maison 92 m²', url: 'https://www.pap.fr/annonces/maison-lyon-4e-r466200421' }).score >= 60);
});
