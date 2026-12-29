import { payback } from '../public/tri.js';

// Quatre mois d'historique, rangés par mois. db : { get, set } (Netlify Blobs, ou mémoire en local).
export const MONTHS = 5; // tous les articles : le mois en cours et les quatre précédents
export const DEEP = 18; // financements et notations : un an et demi
export const monthOf = (t) => new Date(t).toISOString().slice(0, 7);
export const monthsBack = (now, n = MONTHS) => { const d = new Date(now); return Array.from({ length: n }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7)); };
const key = (m) => `mois/${m}`;
const slim = ({ seen, days, titled, ...a }) => a;

// À chaque collecte : ajoute au bon mois les articles qui n'y sont pas encore.
export async function store(db, articles) {
  const groups = Map.groupBy(articles, (a) => monthOf(a.time));
  await Promise.all([...groups].map(async ([m, list]) => {
    const old = (await db.get(key(m))) ?? [], known = new Set(old.map((a) => a.url));
    const added = list.filter((a) => !known.has(a.url)).map(slim);
    if (added.length) await db.set(key(m), [...added, ...old]);
  }));
}
export async function month(db, seed, m) {
  const all = new Map([...(seed[m] ?? []), ...((await db.get(key(m))) ?? [])].map((a) => [a.url, a]));
  return [...all.values()].sort((a, b) => b.time - a.time);
}

// La même opération racontée par plusieurs médias devient une seule ligne, avec tous les liens.
const words = (t) => new Set(t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x.length > 3));
function sameStory(a, b) {
  if (Math.abs(a.time - b.time) > 12 * 864e5) return false;
  const x = words(a.title), y = words(b.title), common = [...x].filter((v) => y.has(v)).length / Math.max(1, Math.min(x.size, y.size));
  const near = a.amount && b.amount && Math.abs(a.amount.xof / b.amount.xof - 1) < 0.03;
  return common >= 0.75 || (near && common >= 0.25 && a.countries?.[0] === b.countries?.[0]);
}
export function merge(list) {
  const out = [];
  for (const a of list) {
    const twin = out.find((b) => sameStory(a, b) && a.fin?.kind === b.fin?.kind);
    if (!twin) { out.push({ ...a, also: [] }); continue; }
    if (twin.source !== a.source && !twin.also.some((x) => x.source === a.source)) twin.also.push({ source: a.source, url: a.url, title: a.title });
    // On complète la fiche avec ce que l'autre média précise.
    twin.fin = twin.fin && { ...a.fin, ...twin.fin }; twin.amount ??= a.amount;
  }
  return out;
}
export async function dossiers(db, seed, now) {
  const all = (await Promise.all(monthsBack(now, DEEP).map((m) => month(db, seed, m)))).flat();
  return { financings: merge(all.filter((a) => a.fin && !payback(a.title))), ratings: merge(all.filter((a) => a.rating)) };
}
