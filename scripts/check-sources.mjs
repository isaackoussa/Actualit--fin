// Teste chaque flux : npm run sources
import { SOURCES } from '../lib/sources.mjs';
import { fetchFeed } from '../lib/feed.mjs';
for (const s of SOURCES) {
  try {
    const items = await fetchFeed(s);
    // Un flux peut répondre sans être encore mis à jour : on regarde l'âge du dernier article.
    const days = Math.floor((Date.now() - Math.max(...items.map((a) => a.time ?? 0))) / 864e5);
    console.log(`${days > 7 ? 'VIEUX' : 'OK   '} ${s.name} : ${items.length} articles, le dernier a ${days} jour(s). ${items[0]?.title ?? ''}`);
  } catch (e) { console.log(`ÉCHEC ${s.name} : ${e.cause?.message ?? e.message}`); process.exitCode = 1; }
}
