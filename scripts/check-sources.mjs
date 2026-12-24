// Teste chaque flux : npm run sources
import { SOURCES } from '../lib/sources.mjs';
import { fetchFeed } from '../lib/feed.mjs';
for (const s of SOURCES) {
  try {
    const items = await fetchFeed(s);
    console.log(`OK    ${s.name} : ${items.length} articles. ${items[0]?.title ?? ''}`);
  } catch (e) { console.log(`ÉCHEC ${s.name} : ${e.cause?.message ?? e.message}`); process.exitCode = 1; }
}
