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
    const intro = plain(it.description ?? it.summary ?? '');
    return {
      title: plain(it.title),
      // Sert à trouver le pourquoi, puis est jeté : on ne garde pas l'article.
      body: (full.length > intro.length ? full : intro).slice(0, 4000),
      excerpt: shorten((/(\.\.\.|…)$/.test(intro) && full.length > intro.length ? full : intro).replace(/\s*(The post .+ (appeared )?first (appeared )?on .+|L’article .+ est apparu en premier sur .+)$/i, '').replace(/\s*\S*&\w{0,8}(\.\.\.|…)$/, '…')),
      url,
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

export async function fetchFeed(source, fetchImpl = fetch) {
  const res = await fetchImpl(source.url, {
    headers: { 'user-agent': 'ActualiteFin/1.0 (lecteur RSS)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`réponse ${res.status}`);
  return parseFeed(decodeBody(await res.arrayBuffer(), res.headers.get('content-type') ?? ''));
}
