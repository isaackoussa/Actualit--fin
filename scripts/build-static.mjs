// Construit dans dist/ une version sans serveur : l'interface + news.json. Utilisée par GitHub Pages.
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { refresh } from '../lib/snapshot.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

// Les nouvelles déjà en ligne servent de mémoire : si un média est en panne, ses articles restent.
async function previous() {
  if (!process.env.SITE_URL) return null;
  try {
    const res = await fetch(new URL('news.json', process.env.SITE_URL), { signal: AbortSignal.timeout(10000) });
    const old = res.ok ? await res.json() : null;
    return Array.isArray(old?.articles) ? old : null;
  } catch { return null; }
}

const snapshot = process.env.DEMO ? await (await import('../tests/fixtures/demo.mjs')).demoSnapshot() : await refresh(await previous());
for (const s of snapshot.sources) console.log(s.ok ? `OK     ${s.name} : ${s.count} articles` : `ÉCHEC  ${s.name} : ${s.error}`);
// Mieux vaut laisser l'ancien site en place que publier une page vide.
if (!snapshot.articles.length) { console.error('Aucun article : rien à publier.'); process.exit(1); }

await rm(dist, { recursive: true, force: true });
await cp(path.join(root, 'public'), dist, { recursive: true });
await writeFile(path.join(dist, 'news.json'), JSON.stringify(snapshot));
const html = await readFile(path.join(dist, 'index.html'), 'utf8');
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'">`;
await writeFile(path.join(dist, 'index.html'), html.replace('<html lang="fr">', '<html lang="fr" data-static>').replace('<meta charset="utf-8">', `<meta charset="utf-8">\n${csp}`));
console.log(`${snapshot.articles.length} articles dans dist/`);
