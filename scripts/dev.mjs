// Serveur local. `npm run dev` lit les vrais flux, `npm run demo` des nouvelles inventées.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { refresh } from '../lib/snapshot.mjs';
import { handlePush, memoryDb } from '../lib/push.mjs';

const root = path.resolve(import.meta.dirname, '../public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const port = Number(process.env.PORT ?? 8888);
const db = memoryDb();
let snapshot = null;

async function news() {
  if (process.env.DEMO) return (await import('../tests/fixtures/demo.mjs')).demoSnapshot();
  if (!snapshot || Date.now() - snapshot.checkedAt > 10 * 6e4) snapshot = await refresh(snapshot);
  return snapshot;
}
http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (pathname === '/api/news') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(await news())); }
    if (pathname === '/api/push') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await handlePush(new Request('http://localhost/api/push', { method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), { db });
      res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(await r.text());
    }
    const file = path.join(root, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) throw new Error();
    const body = await readFile(file);
    res.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
    res.end(body);
  } catch { res.statusCode = 404; res.end('Introuvable'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
