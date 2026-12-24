// Construit data/archive.json : les quatre derniers mois, à partir des flux qui remontent assez loin.
// À lancer une seule fois avant la première mise en ligne ; ensuite la collecte complète l'archive.
//   npm run archive            (environ 3 minutes : une pause entre deux pages, pour ménager les sites)
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { decodeBody, parseFeed } from '../lib/feed.mjs';
import { build, fetchRates } from '../lib/snapshot.mjs';
import { DEEP, monthOf, monthsBack } from '../lib/archive.mjs';
import { SOURCES } from '../lib/sources.mjs';

const cache = path.resolve(process.env.CACHE ?? '.cache');
const FA = 'https://www.financialafrik.com/';
const DEPTH = Number(process.env.PAGES ?? 135);
const QUERIES = ['bloomfield', 'titrisation', 'syndiqué', 'financement structuré', 'emprunt obligataire', 'notation', 'sukuk', 'FCTC', 'financement de projet', 'garantie partielle', 'arrangeur', 'facilité de crédit', 'BOAD', 'refinancement'];
const jobs = [
  ...Array.from({ length: DEPTH }, (_, i) => ['Financial Afrik', `fa-${i + 1}`, `${FA}feed/?paged=${i + 1}`]),
  ...QUERIES.flatMap((q) => Array.from({ length: 6 }, (_, i) => ['Financial Afrik', `fq-${q.replace(/\W/g, '_')}-${i + 1}`, `${FA}?s=${encodeURIComponent(q)}&feed=rss2&paged=${i + 1}`])),
  ['Abidjan.net', 'xab', 'https://news.abidjan.net/rss/economie.xml'],
  ['Investir au Cameroun', 'xic', 'https://www.investiraucameroun.com/index.php/component/obrss/investir-au-cameroun-ugb'],
];
await mkdir(cache, { recursive: true }); await mkdir('data', { recursive: true });
const { eur } = await fetchRates();
const now = Date.now(), months = monthsBack(now, DEEP), recent = monthsBack(now), found = new Map();
let failed = 0;
const queue = [...jobs];
async function worker() {
  for (let job; (job = queue.shift());) {
    const [name, id, url] = job, file = path.join(cache, `${id}.xml`), source = SOURCES.find((s) => s.name === name);
    try {
      if (!(await access(file).then(() => true, () => false))) {
        const res = await fetch(url, { headers: { 'user-agent': 'ActualiteFin/1.0 (lecteur RSS)' }, signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error(res.status);
        await writeFile(file, Buffer.from(await res.arrayBuffer()));
        await new Promise((r) => setTimeout(r, 900));
      }
      for (const item of parseFeed(decodeBody(await readFile(file)))) {
        if (!item.time || !months.includes(monthOf(item.time))) continue;
        const a = build(item, source, eur, now);
        // Au-delà de cinq mois, seuls les financements et les notations restent utiles.
        if (a && (recent.includes(monthOf(a.time)) || a.fin || a.rating)) { const { titled, days, ...rest } = a; found.set(a.url, rest); }
      }
    } catch (e) { failed++; console.warn(`${id} : ${e.message}`); }
  }
}
await Promise.all([worker(), worker()]);
const out = Object.fromEntries(months.map((m) => [m, [...found.values()].filter((a) => monthOf(a.time) === m).sort((a, b) => b.time - a.time)]));
await writeFile('data/archive.json', JSON.stringify(out));
console.log(Object.entries(out).map(([m, l]) => `${m} : ${l.length}`).join(', '), `| ${failed} page(s) en échec`);
