import { XMLParser } from 'fast-xml-parser';
import { decodeHTML } from 'entities';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: false, parseTagValue: false, trimValues: true });
const list = (x) => (x === undefined || x === null || x === '' ? [] : Array.isArray(x) ? x : [x]);
const raw = (x) => (x && typeof x === 'object' ? x['#text'] ?? '' : x ?? '');

// Texte lisible : les balises sautent, y compris celles qui étaient encodées (&lt;p&gt;).
export function plain(x) {
  let s = String(raw(x));
  for (let i = 0; i < 2; i++) s = decodeHTML(s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?[a-z!][^>]*>/gi, ' '));
  return s.replace(/<\/?[a-z!][^>]*>/gi, ' ').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
}

export function shorten(s, max = 240) {
  if (s.length <= max) return s;
  return s.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '') + '…';
}

export function cleanUrl(u) {
  try {
    const url = new URL(decodeHTML(String(u).trim()));
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|at_|xtor|fbclid)/i.test(k)) url.searchParams.delete(k);
    return url.href;
  } catch { return null; }
}

// La photo que le flux fournit lui-même pour illustrer l'article.
function picture(it) {
  const files = [...list(it['media:content']), ...list(it['media:thumbnail']), ...list(it['media:group']?.['media:content']), ...list(it.enclosure)];
  const html = decodeHTML(String(raw(it.description)) + String(raw(it['content:encoded'])));
  const found = files.find((f) => f?.['@url'] && !/^(video|audio)/.test(f['@type'] ?? ''))?.['@url'] ?? /<img[^>]+src=["']([^"']+)/i.exec(html)?.[1];
  const url = found && cleanUrl(found);
  return url?.startsWith('https:') && !/(pixel|spacer|gravatar|emoji|1x1)/i.test(url) ? url : null;
}

// Les sites Drupal (BCEAO) recopient en tête de l'extrait le titre, l'auteur de la mise en ligne et la date.
function withoutHeader(text, title) {
  return text.startsWith(title) ? text.slice(title.length).replace(/^\s*\S*\s+(mon|tue|wed|thu|fri|sat|sun), \d\d\/\d\d\/\d{4} - \d\d:\d\d\s*/i, '').trim() : text;
}

export function parseFeed(xml) {
  const doc = parser.parse(xml);
  const items = list(doc.rss?.channel?.item ?? doc['rdf:RDF']?.item ?? doc.feed?.entry);
  if (!doc.rss && !doc['rdf:RDF'] && !doc.feed) throw new Error("ce n'est pas un flux RSS");
  return items.map((it) => {
    const links = list(it.link);
    const atom = links.find((l) => typeof l === 'object' && (!l['@rel'] || l['@rel'] === 'alternate'));
    const url = cleanUrl(atom?.['@href'] ?? (raw(links[0]) || raw(it.guid)));
    const time = Date.parse(raw(it.pubDate ?? it.published ?? it.updated ?? it['dc:date']));
    const full = plain(it['content:encoded'] ?? it.content ?? '');
    const intro = withoutHeader(plain(it.description ?? it.summary ?? ''), plain(it.title));
    const title = plain(it.title);
    return {
      title,
      // Sert à trouver le pourquoi, puis est jeté : on ne garde pas l'article.
      body: (full.length > intro.length ? full : intro).slice(0, 4000),
      excerpt: shorten((/(\.\.\.|…)$/.test(intro) && full.length > intro.length ? full : intro).replace(/\s*(The post .+ (appeared )?first (appeared )?on .+|L’article .+ est apparu en premier sur .+)$/i, '').replace(/\s*\S*&\w{0,8}(\.\.\.|…)$/, '…')),
      url,
      image: picture(it),
      time: Number.isNaN(time) ? null : time,
    };
  }).filter((a) => a.title && a.url);
}

// Certains sites publient encore en ISO-8859-1.
export function decodeBody(buffer, contentType = '') {
  const head = new TextDecoder('latin1').decode(buffer.slice(0, 200));
  const charset = /encoding=["']([\w-]+)/i.exec(head)?.[1] ?? /charset=([\w-]+)/i.exec(contentType)?.[1] ?? 'utf-8';
  try { return new TextDecoder(charset).decode(buffer); } catch { return new TextDecoder().decode(buffer); }
}

// Un média peut avoir plusieurs flux : il suffit qu'un seul réponde.
export async function fetchSource(source, fetchImpl = fetch) {
  const results = await Promise.allSettled(source.urls.map(async (u) => (u.url ? (await fetchFeed(u.url, fetchImpl)).map((a) => ({ ...a, country: u.country })) : fetchFeed(u, fetchImpl))));
  const ok = results.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw results[0].reason;
  const seen = new Map();
  // En double, on garde le premier : les flux par thème nomment le pays dans le titre.
  for (const a of ok.flatMap((r) => r.value)) if (!seen.has(a.url)) seen.set(a.url, a);
  return [...seen.values()];
}

export async function fetchFeed(address, fetchImpl = fetch) {
  const res = await fetchImpl(address, {
    headers: { 'user-agent': 'ActualiteFin/1.0 (lecteur RSS)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`réponse ${res.status}`);
  return parseFeed(decodeBody(await res.arrayBuffer(), res.headers.get('content-type') ?? ''));
}
