// Serveur local. `npm run dev` lit les vrais flux, `npm run demo` des nouvelles inventées.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { refresh } from '../lib/snapshot.mjs';
import { handlePush, memoryDb } from '../lib/push.mjs';
import { dossiers, month, store } from '../lib/archive.mjs';
import { identity, lastLink, readToken, tokenOf } from './mock-identity.mjs';

const root = path.resolve(import.meta.dirname, '../public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const port = Number(process.env.PORT ?? 8888);
const db = memoryDb(), archives = memoryDb();
// En démonstration, pas d'archive réelle mélangée aux nouvelles inventées.
const seed = process.env.DEMO ? {} : await readFile(path.resolve(root, '../data/archive.json'), 'utf8').then(JSON.parse, () => ({}));
let snapshot = null;

async function news() {
  if (process.env.DEMO) { const demo = await (await import('../tests/fixtures/demo.mjs')).demoSnapshot(); await store(archives, demo.articles); return demo; }
  if (!snapshot || Date.now() - snapshot.checkedAt > 10 * 6e4) { snapshot = await refresh(snapshot); await store(archives, snapshot.articles); }
  return snapshot;
}
http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  const body = async () => { const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks); };
  const json = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(status === 204 ? '' : JSON.stringify(data)); };
  try {
    if (pathname.startsWith('/.netlify/identity')) { const r = identity(req.method, pathname.slice(18), req.headers, String(await body())); return json(r.body, r.status); }
    if (process.env.DEMO && pathname === '/dernier-lien') return json(lastLink());
    if (pathname.startsWith('/api/') && !readToken(tokenOf(req.headers.cookie))) return json({ error: 'Connexion requise' }, 401);
    if (pathname === '/api/archive') { await news(); const m = searchParams.get('mois'); return json(m ? { articles: await month(archives, seed, m) } : await dossiers(archives, seed, Date.now())); }
    if (pathname === '/api/news') return json(await news());
    if (pathname === '/api/push') {
      const r = await handlePush(new Request('http://localhost/api/push', { method: req.method, body: req.method === 'POST' ? await body() : undefined }), { db });
      res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(await r.text());
    }
    const file = path.join(root, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) throw new Error();
    const content = await readFile(file);
    res.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
    res.end(content);
  } catch { res.statusCode = 404; res.end('Introuvable'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
