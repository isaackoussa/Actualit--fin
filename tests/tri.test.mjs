import test from 'node:test';
import assert from 'node:assert/strict';
import { essential } from '../public/tri.js';
import { build, headline } from '../lib/snapshot.mjs';

const now = Date.UTC(2026, 11, 28, 12), rates = { USD: 1.17, GBP: 0.87 };
const src = (zone, name = 'X') => ({ name, zone });
let n = 0;
const make = (title, zone, hours = 1) => build({ title, excerpt: '', url: `https://x.test/${n++}`, time: now - hours * 36e5 }, src(zone), rates, now);
const kept = (...list) => essential(list).map((a) => a.title);

test('le tri garde la finance qui compte', () => {
  for (const [t, z] of [
    ["Côte d’Ivoire : Bloomfield confirme la note AA- de NSIA Banque", 'ci'],
    ['UMOA : à cinq ans, 149 points de base séparent le Sénégal du Burkina Faso', 'uemoa'],
    ['Cameroun : AFG Bank mobilise 42,6 milliards de FCFA pour les PME', 'afrique'],
    ["RDC : 475 millions USD pour relancer deux mines de cuivre et de cobalt avec l'appui de Washington", 'afrique'],
    ['Togo : le budget 2027 adopté à 2684 milliards FCFA, en baisse de 2,2 %', 'uemoa'],
    ['La BOAD confirme une cyberattaque par rançongiciel et ouvre des investigations', 'uemoa'],
  ]) assert.equal(kept(make(t, z)).length, 1, t);
});
test('le tri écarte le reste', () => {
  for (const [t, z] of [
    ['Maroc : la Banque Populaire obtient la certification Top Employer 2026', 'afrique'],
    ['SpaceX rattrape le deuxième étage de sa fusée Starship, une double récupération historique', 'monde'],
    ['JNPPME 2026 : le CEPICI a pris part à la 12ᵉ édition des Journées Nationales Promotionnelles des PME', 'ci'],
    ['Togo : Solidarité Climat Kloto adopte son budget 2027 avec 3 millions FCFA de contributions communales', 'uemoa'],
    ["Tunisie: Quels secteurs tunisiens intéressent les investisseurs japonais ?", 'afrique'],
    ["L'homme d'affaires Michel Moumini Bictogo incarcéré dans une affaire de mine d'or clandestine", 'ci'],
  ]) assert.equal(kept(make(t, z)).length, 0, t);
});
test('un événement, un article ; deux résultats de sociétés restent deux nouvelles', () => {
  assert.equal(kept(make('Sénégal : La BAD décaisse 300 millions d’euros pour les secteurs de l’énergie et l’agriculture', 'uemoa', 5), make('Sénégal: Énergie et agriculture - La BAD accorde un prêt de 196,7 milliards de francs CFA au pays', 'uemoa', 2)).length, 1);
  assert.equal(kept(make('La société Sicable annonce une baisse de 1,187 milliard FCFA de son résultat net au 3ème trimestre 2026', 'ci'), make('Baisse de 94% du résultat net de la société NEI-CEDA au troisième trimestre 2026', 'ci')).length, 2);
});
test('titre : la rubrique criée en tête disparaît, un sigle ou un pays reste', () => {
  assert.equal(headline('ECONOMIE- SENEGAL 2026 : La croissance a plafonné'), 'La croissance a plafonné');
  for (const t of ['UMOA : à cinq ans, 149 points de base', 'RDC : 15 millions USD du FPI', 'Économie numérique : le Togo accélère', 'iX rachète Y']) assert.equal(headline(t), t);
});
test('payer les intérêts d’un emprunt n’est pas un nouvel emprunt', () => {
  assert.equal(make('Emprunt obligataire « Etat du Sénégal 6,40 % 2025-2028 » : Paiement de plus de 2 milliards de FCFA le 11 janvier prochain', 'uemoa').fin, undefined);
  assert.equal(kept(make('Emprunt obligataire «Tpbf 6,50 % 2020 - 2028 B » du Burkina Faso : Le paiement des intérêts semestriels prévu le 9 janvier prochain', 'uemoa')).length, 0);
  assert.equal(make('Maroc : OCP boucle une nouvelle émission obligataire hybride de 5 milliards de dirhams', 'afrique').fin.kind, 'obligataire');
});
