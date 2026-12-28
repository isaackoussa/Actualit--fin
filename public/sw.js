// Garde l'interface pour l'ouvrir hors connexion. Les nouvelles, elles, sont gardées par app.js.
const CACHE = 'actualite-fin-8';
const SHELL = ['./', 'styles.css', 'app.js', 'format.js', 'tri.js', 'countries.js', 'push.js', 'kinds.js', 'gate.js', 'motion.js', 'identity.js', 'fonts/bricolage.woff2', 'fonts/source-sans.woff2', 'icons/icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('actualite-fin-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\/(api|\.netlify)\//.test(url.pathname)) return;
  // Réseau d'abord, pour recevoir les mises à jour ; copie locale si le réseau manque.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request)) ?? (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});

self.addEventListener('push', (e) => {
  let m; try { m = e.data.json(); } catch { m = {}; }
  e.waitUntil(self.registration.showNotification(m.title ?? 'Actualité Fin', { body: m.body ?? '', tag: m.tag, icon: 'icons/icon-192.png', lang: 'fr', data: { url: m.url ?? '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url ?? '/', location.origin);
  if (!/^https?:$/.test(url.protocol)) return;
  e.waitUntil((async () => {
    if (url.origin === location.origin) {
      const [open] = await self.clients.matchAll({ type: 'window' });
      if (open) { await open.navigate(url.href).catch(() => {}); return open.focus(); }
    }
    return self.clients.openWindow(url.href);
  })());
});
