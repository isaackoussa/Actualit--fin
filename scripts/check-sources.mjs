// Teste chaque flux de chaque média : npm run sources
import { SOURCES } from '../lib/sources.mjs';
import { fetchFeed } from '../lib/feed.mjs';

const lines = await Promise.all(SOURCES.flatMap((s) => s.urls.map(async (u) => {
  const url = u.url ?? u;
  try {
    const items = await fetchFeed(url);
    // Un flux peut répondre sans être encore mis à jour : on regarde l'âge du dernier article.
    const days = Math.floor((Date.now() - Math.max(...items.map((a) => a.time ?? 0))) / 864e5);
    if (days > (s.days ?? 7)) process.exitCode = 1;
    return `${days > (s.days ?? 7) ? 'VIEUX' : 'OK   '} ${s.name} : ${items.length} articles, le dernier a ${days} jour(s). ${url}`;
  } catch (e) { process.exitCode = 1; return `ÉCHEC ${s.name} : ${e.cause?.message ?? e.message}. ${url}`; }
})));
console.log(lines.join('\n'));
