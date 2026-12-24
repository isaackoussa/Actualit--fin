import test from 'node:test';
import assert from 'node:assert/strict';
import { financing, terms } from '../lib/structure.mjs';
import { rating } from '../lib/ratings.mjs';
import { DEEP, dossiers, merge, month, monthsBack, store } from '../lib/archive.mjs';
import { members } from '../lib/guard.mjs';
import { memoryDb } from '../lib/push.mjs';

const md = (n) => ({ amount: { xof: n * 1e9, value: n * 1e9, cur: 'XOF' }, deal: true });
const kind = (title, ctx = md(40), excerpt = '') => financing({ title, excerpt }, ctx)?.kind ?? null;

test('types de financement reconnus dans le titre', () => {
  assert.equal(kind('BSIC cherche à lever 45 milliards de FCFA par titrisation'), 'titrisation');
  assert.equal(kind('Guinée : BANK OF AFRICA arrange un financement syndiqué de 300 millions USD'), 'syndique');
  assert.equal(kind('Burkina Faso : le sukuk souverain de 75 milliards FCFA est lancé'), 'sukuk');
  assert.equal(kind('Gabon : un PPP de près de 72 millions USD pour le Backbone'), 'projet');
  assert.equal(kind('Le Groupe EDK lance un emprunt obligataire de 30 milliards de FCFA'), 'obligataire');
  assert.equal(kind('Le Mali lève 60 milliards FCFA sur le marché financier de l’UMOA'), 'public');
  assert.equal(kind('RDC : le FMI débloque 755 millions de dollars'), 'pret');
});
test('statistiques, débats et portraits ne sont pas des opérations', () => {
  assert.equal(kind('CEMAC : la dette extérieure atteint 38 milliards de dollars'), null);
  assert.equal(kind('Tunisie : hausse de 62% du bénéfice de BH Leasing'), null);
  assert.equal(kind('Oumou Diom, nommée directrice générale de TAIBA TITRISATION', {}), null);
  assert.equal(kind('Le FMI accorde des prêts', md(30000)), null);
});
test('taux et durée', () => {
  assert.deepEqual(terms('FCTC BSIC C-1 7,25% 2026-2033'), { rate: 7.25, years: 7 });
  assert.deepEqual(terms('un prêt à 5,61 % sur 15 ans'), { rate: 5.61, years: 15 });
  assert.deepEqual(terms('Hausse de 12 % des ventes'), {});
});
test('notations : agence, note, sens, perspective', () => {
  assert.deepEqual(rating({ title: 'Ecobank Côte d’Ivoire : Bloomfield maintient la note AA, avec une perspective stable' }), { agency: 'Bloomfield', grades: ['AA'], outlook: 'stable', move: 'hold' });
  const n = rating({ title: 'Namibie : Moody’s ramène les perspectives de crédit de positives à stables et maintient la note B1' });
  assert.equal(n.outlook, 'stable'); assert.deepEqual(n.grades, ['B1']);
  assert.equal(rating({ title: 'Mike Bloomberg note un article' }), null);
});
test('archives : rangées par mois, sans doublon, une opération par ligne', async () => {
  const db = memoryDb(), now = Date.UTC(2026, 11, 24);
  const a = { url: 'https://x.test/1', title: 'La banque Alpha boucle une titrisation de 45 milliards', source: 'A', time: now - 2 * 864e5, fin: { kind: 'titrisation' }, amount: { xof: 45e9 } };
  const b = { ...a, url: 'https://y.test/2', source: 'B', title: 'Titrisation : la banque Alpha boucle 45 milliards', fin: { kind: 'titrisation', rate: 7 } };
  const old = { ...a, url: 'https://x.test/3', time: Date.UTC(2026, 8, 3), title: 'Sukuk du Togo', fin: { kind: 'sukuk' }, amount: null };
  await store(db, [a, old]); await store(db, [a, b]);
  assert.equal((await month(db, {}, '2026-12')).length, 2);
  assert.equal((await month(db, { '2026-12': [a] }, '2026-12')).length, 2);
  const { financings } = await dossiers(db, {}, now);
  assert.equal(financings.length, 2);
  assert.equal(financings[0].also.length, 1); assert.equal(financings[0].fin.rate, 7);
  assert.equal(monthsBack(now, DEEP).at(-1), '2025-07');
  assert.equal(merge([]).length, 0);
});
test('sans compte, le serveur refuse', async () => {
  let called = false;
  const res = await members(() => { called = true; return new Response('secret'); })(new Request('https://x.test/api/news'), {});
  assert.equal(res.status, 401); assert.equal(called, false);
});
