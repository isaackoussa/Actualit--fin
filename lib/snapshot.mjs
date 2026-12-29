import { KINDS } from '../public/kinds.js';
import { essential } from '../public/tri.js';
import { SOURCES } from './sources.mjs';
import { fetchSource } from './feed.mjs';
import { classify } from './classify.mjs';
import { mainAmount, toXof } from './money.mjs';
import { findImpact, quotes } from './impact.mjs';
import { financing } from './structure.mjs';
import { rating } from './ratings.mjs';

const DAY = 864e5;
const KEEP_DAYS = 10, MAX = 600;
// Une institution publie peu : ses communiqués restent plus longtemps.
const alive = (a, now) => now - a.time < (a.days ?? KEEP_DAYS) * DAY;
export const BIG_DEAL = 5e9; // un gros coup commence à 5 milliards de FCFA
const CURRENCIES = ['USD', 'GBP', 'CNY', 'NGN', 'GHS'];
const DEAL = /(?<!\p{L})(lève|lèvent|lever|mobilise(?:r|nt)?|émet|émission|eurobonds?|emprunt|financement|finance|prêt|accorde|investi(?:t|r|ssements?)|injecte(?:r|nt)?|signent?|accord|contrat|obtient|obtiennent|d[ée]caisse(?:nt)?|approuve|débloque|mobilis[ée]e?s?|souscrit|fait pleuvoir|enveloppe)(?!\p{L})/iu;

const ZONE_WEIGHT = { ci: 5, uemoa: 4, ao: 2.6, afrique: 1.6, monde: 1.2 };

export async function fetchRates(fetchImpl = fetch) {
  const res = await fetchImpl('https://open.er-api.com/v6/latest/EUR', { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`réponse ${res.status}`);
  const data = await res.json();
  if (data.result !== 'success') throw new Error('taux indisponibles');
  return { at: data.time_last_update_unix * 1000, eur: Object.fromEntries(CURRENCIES.filter((c) => data.rates[c] > 0).map((c) => [c, data.rates[c]])) };
}

// Vidéos, hommages, tribunes : à lire, mais pas à mettre en une.
const LIGHT = /^\s*\[|(?<!\p{L})(vidéo|podcast|tribune|éditorial|interview|hommage|nécrologie|portrait|nomm[ée]e?|prend la présidence)(?!\p{L})/iu;

const key = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter((w) => w.length > 3);
export function similar(a, b) {
  const x = new Set(key(a)), y = new Set(key(b));
  const common = [...x].filter((w) => y.has(w)).length;
  return Math.min(x.size, y.size) >= 3 && common / Math.min(x.size, y.size) >= 0.7;
}

// « ECONOMIE- SENEGAL 2026 : La croissance… » : la rubrique du média n'apprend rien, on garde la phrase.
export const headline = (t) => t.replace(/^(?:[ÉE]CONOMIE|[ÉE]conomie|FINANCES?|Finances?|ACTUALIT[ÉE]S?|Actualités?)[\p{Lu}\d\s\-–/]*:\s*(\S)/u, (_, c) => c.toUpperCase());

export function build(item, source, rates, now) {
  const c = classify(item, source);
  if (!c.relevant) return null;
  const amount = mainAmount(item.title, item.excerpt);
  const xof = amount ? toXof(amount.value, amount.cur, rates) : null;
  const impact = findImpact(item.title, item.excerpt);
  const deal = xof >= BIG_DEAL && (impact?.id === 'bailleur' || c.themes.includes('gros-coup') || DEAL.test(item.title));
  const money = amount && xof ? { ...amount, xof } : null;
  const fin = financing(item, { amount: money, themes: c.themes, impact, deal });
  const note = rating(item);
  // Un montage structuré de plus de 5 milliards compte aussi parmi les gros montants.
  const big = deal || Boolean(fin && xof >= BIG_DEAL && KINDS[fin.kind].structured !== false);
  return {
    title: headline(item.title), excerpt: item.excerpt, url: item.url,
    time: Math.min(item.time ?? now, now), source: source.name,
    zone: c.zone, countries: c.countries, themes: c.themes, titled: c.titled,
    amount: money, deal: big, ...(fin ? { fin } : {}), ...(note ? { rating: note } : {}), ...(item.image ? { image: item.image } : {}),
    ...(source.days ? { days: source.days } : {}), impact, said: quotes(item.body ?? '', item.title),
  };
}

export function score(a, now) {
  const hours = (now - a.time) / 36e5;
  const size = a.amount ? Math.max(0, Math.log10(a.amount.xof) - 9) : 0;
  return (ZONE_WEIGHT[a.zone] + (a.titled ? 1.5 : 0) + (a.fin && KINDS[a.fin.kind].structured !== false ? 2 : 0) + (a.rating ? 1 : 0) - (a.impact?.id === 'seance' ? 3 : 0) + (a.impact ? 1.5 : 0) + Math.min(size, 4) * 0.6) * Math.pow(0.5, hours / 30) * (LIGHT.test(a.title) ? 0.4 : 1);
}

// Cinq nouvelles, sans laisser une source, un thème ou une même explication tout occuper, et au moins une du monde.
export function pickBriefing(articles, now, n = 5) {
  const ranked = essential(articles).filter((a) => now - a.time < 3 * DAY).map((a) => [score(a, now), a]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
  const out = [];
  const count = (f) => out.filter(f).length;
  const fits = (a) => count((b) => b.source === a.source) < 2 && count((b) => b.themes[0] === a.themes[0]) < 2 && !(a.impact && out.some((b) => b.impact?.id === a.impact.id)) && !out.some((b) => similar(a.title, b.title));
  for (const a of ranked) if (out.length < n && fits(a)) out.push(a);
  const world = ranked.find((a) => a.zone === 'monde');
  if (world && out.length === n && !out.some((a) => a.zone === 'monde') && !out.some((b) => similar(world.title, b.title))) out[n - 1] = world;
  for (const a of ranked) if (out.length < n && !out.includes(a) && !out.some((b) => similar(a.title, b.title))) out.push(a);
  return out.map((a) => a.url);
}

export async function refresh(previous, { now = Date.now(), fetchImpl = fetch, sources = SOURCES } = {}) {
  let rates = previous?.rates ?? null;
  let history = previous?.history ?? [];
  const [ratesResult, ...feeds] = await Promise.allSettled([fetchRates(fetchImpl), ...sources.map((s) => fetchSource(s, fetchImpl))]);
  if (ratesResult.status === 'fulfilled') {
    rates = ratesResult.value;
    const day = new Date(rates.at).toISOString().slice(0, 10);
    history = [...history.filter((h) => h.day !== day), { day, eur: rates.eur }].slice(-30);
  }
  const fresh = [];
  const status = sources.map((s, i) => {
    const r = feeds[i];
    if (r.status === 'rejected') return { name: s.name, site: s.site, about: s.about, ok: false, error: String(r.reason?.message ?? r.reason) };
    const built = r.value.map((it) => build(it, s, rates?.eur, now)).filter(Boolean);
    // Un article sans date garde l'heure de sa première collecte.
    for (const a of built) fresh.push(a);
    const recent = built.filter((a) => alive(a, now)).length;
    return { name: s.name, site: s.site, about: s.about, ok: true, count: recent };
  });
  const undated = new Set(feeds.flatMap((r) => (r.status === 'fulfilled' ? r.value.filter((a) => !a.time).map((a) => a.url) : [])));
  const old = new Map((previous?.articles ?? []).map((a) => [a.url, a]));
  const byUrl = new Map(old);
  // seen = première fois que l'app a vu l'article : c'est ce qui déclenche (une seule fois) une alerte.
  for (const a of fresh) {
    const was = old.get(a.url);
    byUrl.set(a.url, { ...a, seen: was?.seen ?? now, time: undated.has(a.url) && was ? was.time : a.time });
  }
  const articles = [...byUrl.values()].filter((a) => alive(a, now)).sort((a, b) => b.time - a.time).slice(0, MAX);
  // Deux médias, une seule opération : même zone et même montant à 2 % près, on ne la classe qu'une fois.
  const deals = [];
  for (const a of articles) {
    if (!a.deal) continue;
    if (deals.some((d) => d.zone === a.zone && Math.abs(d.amount.xof / a.amount.xof - 1) < 0.02)) a.deal = false; else deals.push(a);
  }
  // L'heure affichée est celle de la dernière collecte réussie, pas celle d'un échec.
  const updatedAt = status.some((s) => s.ok) ? now : previous?.updatedAt ?? null;
  return { updatedAt, checkedAt: now, articles, briefing: pickBriefing(articles, now), rates, history, sources: status };
}
