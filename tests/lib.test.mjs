import test from 'node:test';
import assert from 'node:assert/strict';
import { findAmounts, toXof, mainAmount } from '../lib/money.mjs';
import { classify } from '../lib/classify.mjs';
import { direction, findImpact, RULES, quotes } from '../lib/impact.mjs';
import { WHY } from '../lib/why.mjs';
import { inZone } from '../public/countries.js';
import { fetchSource, parseFeed, plain, cleanUrl, decodeBody } from '../lib/feed.mjs';
import { refresh, similar } from '../lib/snapshot.mjs';
import { demoSnapshot } from './fixtures/demo.mjs';
import { fcfa, inCurrency, ago, parseNumber } from '../public/format.js';

test('montants : devises et unités courantes', () => {
  const cases = [
    ["rachat pour 12 milliards d'euros", 12e9, 'EUR'], ['lève 80 milliards de FCFA', 80e9, 'XOF'], ['110 milliards FCFA', 110e9, 'XOF'],
    ['1 200 milliards de francs CFA', 1.2e12, 'XOF'], ['1,5 milliard de dollars', 1.5e9, 'USD'], ['85 M$ levés', 85e6, 'USD'],
    ['2,5 Mds € de dette', 2.5e9, 'EUR'], ['500 millions $', 500e6, 'USD'], ['50 milliards F CFA', 50e9, 'XOF'],
    ['en 2026 110 milliards de FCFA', 110e9, 'XOF'], ['1\u202f200 millions de nairas', 1.2e9, 'NGN'], ['3 milliards de dollars américains', 3e9, 'USD'],
    ['mille 2 milliers de milliards de dollars', 2e12, 'USD'],
  ];
  for (const [t, value, cur] of cases) assert.deepEqual(findAmounts(t)[0], { value, cur }, t);
});
test('montants : rien à tort', () => {
  for (const t of ['12 millions de tonnes', 'une hausse de 12 %', '3 milliards de dollars canadiens', '12 milliards de personnes', '40 millions de Ghanéens']) assert.deepEqual(findAmounts(t), [], t);
  assert.deepEqual(mainAmount('Sans chiffre', "puis 4 millions d'euros"), { value: 4e6, cur: 'EUR' });
});
test('conversion : parité fixe, et rien sans taux connu', () => {
  assert.equal(toXof(1, 'EUR'), 655.957);
  assert.equal(Math.round(toXof(11, 'USD', { USD: 1.1 })), 6560);
  assert.equal(toXof(1, 'USD', {}), null);
});
test('zones : Niger et Nigeria, Guinée-Bissau et Guinée équatoriale', () => {
  const z = (title, zone = 'monde') => classify({ title, excerpt: '' }, { zone }).zone;
  assert.equal(z('Niger : la banque agricole prête plus'), 'uemoa');
  assert.equal(z('Nigeria : le naira recule'), 'ao');
  assert.equal(z('Guinée-Bissau : nouveau budget'), 'uemoa');
  assert.equal(z('Guinée équatoriale : la dette', 'afrique'), 'afrique');
  assert.equal(z("L’économie ivoirienne accélère"), 'ci');
  assert.equal(z('RDC : une usine de cobalt', 'uemoa'), 'afrique');
  assert.equal(z('Wall Street termine en hausse'), 'monde');
});
test('un média généraliste ne passe que pour la finance', () => {
  const g = { zone: 'ci', general: true };
  assert.equal(classify({ title: 'Football : victoire des Éléphants', excerpt: '' }, g).relevant, false);
  assert.equal(classify({ title: 'Une banque ouvre à Bouaké', excerpt: '' }, g).relevant, true);
});
test('sens : ambiguïté, négation et conditionnel ne donnent rien', () => {
  assert.equal(direction('Le cacao recule'), 'down');
  assert.equal(direction('Le pétrole grimpe'), 'up');
  for (const t of ['La baisse du pétrole fait monter la bourse', 'La Fed ne baisse pas son taux', 'La BCE pourrait relever son taux', 'Vers une baisse des taux ?']) assert.equal(direction(t), null, t);
});
test('impact : la bonne règle', () => {
  assert.equal(findImpact('La Fed abaisse ses taux', '').title, 'Un taux américain plus bas');
  assert.equal(findImpact('La BCEAO maintient son taux directeur', '').id, 'bceao');
  assert.equal(findImpact('La Fed nomme un porte-parole', ''), null);
  assert.equal(findImpact('Une usine de cacao ouvre à San Pedro', ''), null);
});
test('chaque règle explique son pourquoi et la suite', () => {
  for (const r of RULES) for (const d of ['any', 'up', 'down', 'hold']) if (r[d]) {
    const w = WHY[r.id]; assert.ok(w?.next, r.id);
    assert.ok(typeof w.why === 'string' ? w.why : w.why[d], `${r.id} ${d}`);
    if (w.ref) assert.match(w.ref[1], /^https:/);
  }
});
test('citations : la raison et la suite, mot pour mot, sans phrase coupée', () => {
  const body = "Le ministre M. Koné a signé jeudi. L'accord vise à réduire les coupures de courant dans les villes du nord. Les travaux devraient commencer au premier trimestre de l'année prochaine. Il a ajouté que...";
  assert.deepEqual(quotes(body), { why: "L'accord vise à réduire les coupures de courant dans les villes du nord.", then: "Les travaux devraient commencer au premier trimestre de l'année prochaine." });
  assert.equal(quotes('Une séance calme, afin de mieux préparer la rentrée des classes et...'), null);
});
test('flux : CDATA, entités, Atom, adresses dangereuses', () => {
  const [a] = parseFeed('<rss><channel><item><title><![CDATA[L&rsquo;or &amp; le <b>FCFA</b>]]></title><link>https://x.test/a?utm_source=rss&amp;id=2</link><description>&lt;p&gt;Bon&amp;nbsp;jour&lt;/p&gt;</description></item><item><title>Piège</title><link>javascript:alert(1)</link></item></channel></rss>');
  assert.equal(a.title, 'L’or & le FCFA'); assert.equal(a.url, 'https://x.test/a?id=2'); assert.equal(a.excerpt, 'Bon jour'); assert.equal(a.time, null);
  assert.equal(parseFeed('<rss><channel><item><title>Piège</title><link>javascript:alert(1)</link></item></channel></rss>').length, 0);
  const [b] = parseFeed('<feed><entry><title>Atom</title><link rel="self" href="https://x.test/s"/><link href="https://x.test/b"/><updated>2026-12-01T00:00:00Z</updated></entry></feed>');
  assert.equal(b.url, 'https://x.test/b');
  // Certains flux coupent leur extrait au milieu d'une entité HTML.
  assert.equal(parseFeed('<rss><channel><item><title>T</title><link>https://x.test</link><description>une clientèle exigeante, ma&amp;i...</description></item></channel></rss>')[0].excerpt, 'une clientèle exigeante,…');
  assert.throws(() => parseFeed('<html><body>Accès refusé</body></html>'));
  assert.equal(plain('taux < 3 % et > 1 %'), 'taux < 3 % et > 1 %');
  assert.equal(cleanUrl('ftp://x'), null);
  assert.match(decodeBody(new Uint8Array(Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><t>é</t>', 'latin1')).buffer), /é/);
});
test('collecte : une panne garde les anciennes nouvelles et leur heure', async () => {
  const now = Date.now(), first = await demoSnapshot(now);
  const down = async () => { throw new Error('panne'); };
  const next = await refresh(first, { now: now + 36e5, fetchImpl: down, sources: [{ id: 'a', name: 'A', urls: ['https://x.test'], zone: 'monde' }] });
  assert.equal(next.articles.length, first.articles.length);
  assert.equal(next.updatedAt, now); assert.equal(next.sources[0].ok, false); assert.deepEqual(next.rates, first.rates);
});
test('un média à plusieurs flux : un en panne ne bloque pas, les doublons sautent', async () => {
  const xml = '<rss><channel><item><title>A</title><link>https://x.test/a</link></item></channel></rss>';
  const get = async (u) => { if (u.endsWith('ko')) throw new Error('panne'); return new Response(xml); };
  assert.equal((await fetchSource({ urls: ['https://x.test/ko', 'https://x.test/1', 'https://x.test/2'] }, get)).length, 1);
  await assert.rejects(fetchSource({ urls: ['https://x.test/ko'] }, get));
});
test('briefing : cinq nouvelles variées, dont une du monde', async () => {
  const s = await demoSnapshot();
  assert.equal(s.briefing.length, 5);
  const ids = s.briefing.map((u) => s.articles.find((a) => a.url === u).impact?.id).filter(Boolean); assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(s.briefing).size, 5);
  assert.ok(s.briefing.some((u) => s.articles.find((a) => a.url === u).zone === 'monde'));
  assert.ok(similar('La BCEAO maintient son taux directeur', 'BCEAO : le taux directeur est maintenu, maintient la banque'));
});
test('gros coups : seuil et conversion', async () => {
  const deals = (await demoSnapshot()).articles.filter((a) => a.deal);
  // Cinq opérations classiques, plus la titrisation et le prêt syndiqué de la démonstration.
  assert.equal(deals.length, 7);
  assert.ok(deals.every((d) => d.amount.xof >= 5e9));
});
test('gros coups : une opération racontée par deux médias ne compte qu\'une fois', async () => {
  const xml = (t) => `<rss><channel><item><title>${t}</title><link>https://x.test/${t.length}</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  const fetchImpl = async (u) => new Response(xml(u.endsWith('a') ? "Sénégal : la BAD décaisse 300 millions d'euros" : "Sénégal : la BAD fait pleuvoir 300 millions d'euros sur l'énergie"));
  const s = await refresh(null, { fetchImpl, sources: ['a', 'b'].map((id) => ({ id, name: id, zone: 'afrique', urls: [`https://x.test/${id}`] })) });
  assert.equal(s.articles.length, 2); assert.equal(s.articles.filter((a) => a.deal).length, 1); assert.equal(s.articles[0].impact.id, 'bailleur');
});
test('affichage des montants et des dates', () => {
  const n = (s) => s.replace(/[\u202f\u00a0]/g, ' ');
  assert.equal(n(fcfa(12e9 * 655.957)), '7 871 milliards de FCFA');
  assert.equal(n(fcfa(999.999e6)), '1 milliard de FCFA');
  assert.equal(n(fcfa(1500)), '1 500 FCFA');
  assert.equal(n(inCurrency(1.5e9, 'USD')), '1,5 milliard de dollars');
  assert.equal(ago(0, 90 * 6e4), 'il y a 1 h');
  assert.equal(parseNumber('1 200,5'), 1200.5); assert.equal(parseNumber('abc'), null); assert.equal(parseNumber(''), null);
});

test('pays : le titre prime, puis le flux, et les zones s’emboîtent', () => {
  const src = { zone: 'afrique', general: true };
  assert.deepEqual(classify({ title: 'Le Mali lève 22 milliards sur le marché', excerpt: '' }, src).countries, ['ml']);
  const fromFeed = classify({ title: 'Le budget 2027 adopté', excerpt: '', country: 'gw' }, src);
  assert.deepEqual([fromFeed.countries, fromFeed.zone], [['gw'], 'uemoa']);
  assert.equal(classify({ title: 'Une fusillade fait deux morts', excerpt: 'Selon la banque', country: 'ng' }, src).relevant, false);
  assert.deepEqual(classify({ title: 'Congo-Kinshasa: la dette recule', excerpt: '' }, src).countries, ['cd']);
  assert.deepEqual(classify({ title: 'Guinée équatoriale : accord avec le FMI', excerpt: '' }, src).countries, ['gq']);
  assert.deepEqual(classify({ title: 'Nigeria : la dette monte', excerpt: 'Le Niger aussi' }, src).countries, ['ng']);
  assert.ok(inZone('ci', 'uemoa') && inZone('uemoa', 'afrique') && !inZone('afrique', 'uemoa') && !inZone('monde', 'afrique'));
});
test('BCEAO : le nom de la personne qui met en ligne ne passe pas dans l’extrait', () => {
  const [a] = parseFeed('<rss><channel><item><title>Avis n°1</title><link>https://x.test/1</link><description>Avis n°1 webmestre Fri, 08/21/2026 - 13:14 La Banque Centrale informe.</description></item></channel></rss>');
  assert.equal(a.excerpt, 'La Banque Centrale informe.');
});
