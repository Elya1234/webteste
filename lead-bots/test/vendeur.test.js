import test from 'node:test';
import assert from 'node:assert/strict';
import { typeVendeur } from '../src/vendeur.js';

const T = (texte, host = 'leboncoin.fr', nom = '') => typeVendeur({ texte, host, nom }).type;

test('particulier : preuves claires', () => {
  assert.equal(T('Particulier vend maison 92 m², pas d’agence'), 'particulier');
  assert.equal(T('Maison 100 m², agences s’abstenir'), 'particulier');
  assert.equal(T('Vente maison 92 m² Lyon 4e', 'pap.fr'), 'particulier');
  assert.equal(T('Maison 92 m², 4 chambres', 'leboncoin.fr', 'Philippe M.'), 'particulier');
});
test('pro : agence, mandataire, société, honoraires', () => {
  assert.equal(T('Maison 92 m². Honoraires à la charge de l’acquéreur. Réf. 12345'), 'pro');
  assert.equal(T('Belle maison - iad France - Philippe Martin conseiller immobilier'), 'pro');
  assert.equal(T('Maison 92 m², SARL Durand Habitat'), 'pro');
  assert.equal(T('Maison 92 m²', 'leboncoin.fr', 'Limas Immobilier'), 'pro');
  assert.equal(T('Particulier ? Non : agence Orpi Limas'), 'pro');
});
test('dans le doute : à vérifier', () => {
  assert.equal(T('Maison 92 m² Limas, 4 chambres, jardin'), 'inconnu');
  assert.equal(T('Maison avec PAC 8 kW, sa maison idéale'), 'inconnu');
});

import { trier } from '../src/sources/particuliers.js';
test('chasseur : garde les particuliers, rejette agences / appartements / PAC', () => {
  const R = (title, snippet, url = 'https://www.leboncoin.fr/ad/ventes_immobilieres/123') => trier({ title, snippet, url });
  assert.equal(R('Maison 100 m² Limas', 'Particulier vend maison, chauffage fioul').ok, true);
  assert.equal(R('Maison 100 m² Limas', 'Honoraires à la charge de l’acquéreur').ok, false);
  assert.equal(R('Appartement T3 Lyon', 'particulier vend').ok, false);
  assert.equal(R('Maison 100 m²', 'particulier, pompe à chaleur récente').ok, false);
});

import { verifChauffage } from '../src/sources/particuliers.js';
test('chauffage : confirmé seulement si écrit ou diagnostic récent', () => {
  const now = Date.parse('2026-12-22');
  assert.equal(verifChauffage({ chauffage: 'Gaz' }, { statut: 'aucun' }, now).statut, 'confirme');
  assert.equal(verifChauffage({ chauffage: 'PAC' }, { statut: 'aucun' }, now).statut, 'exclu');
  assert.equal(verifChauffage({}, { statut: 'trouve', candidats: [{ chauffage: 'Gaz', date: '2025-06-01' }] }, now).statut, 'confirme');
  assert.equal(verifChauffage({}, { statut: 'trouve', candidats: [{ chauffage: 'Gaz', date: '2019-06-01' }] }, now).statut, 'a_verifier');
  assert.equal(verifChauffage({}, { statut: 'trop', nombre: 20 }, now).statut, 'a_verifier');
});
