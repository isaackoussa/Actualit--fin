import { createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { fcfa } from '../public/format.js';
import { KINDS } from '../public/kinds.js';
import { essential } from '../public/tri.js';

const HOUR = 36e5;
export const ONE_BY_ONE = 6; // au-delà, dans un même envoi, le reste est regroupé en un seul message
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|([\w-]+\.)+(push\.apple\.com|notify\.windows\.com))$/;

export const idOf = (s) => createHash('sha256').update(s).digest('hex').slice(0, 40);

// ---------- Entrées venues du navigateur ----------
export function cleanSubscription(s) {
  let host;
  try { const u = new URL(s?.endpoint); if (u.protocol !== 'https:' || u.port) return null; host = u.hostname; } catch { return null; }
  const { p256dh, auth } = s.keys ?? {};
  // On n'envoie qu'aux services de notification des navigateurs, jamais à une adresse quelconque.
  if (!PUSH_HOSTS.test(host) || s.endpoint.length > 1000 || !/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{20,30}=*$/.test(auth)) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}
export function cleanReminder(r, now) {
  const at = Number(r?.at);
  if (!/^https?:\/\//.test(r?.url) || r.url.length > 1000 || typeof r.title !== 'string' || !(at > now - 6e4 && at < now + 60 * 24 * HOUR)) return null;
  return { url: r.url, title: r.title.slice(0, 200), at };
}

// ---------- Décider quoi envoyer ----------
const headline = (a) => (a.rating ? `Notation ${a.rating.agency}` : a.fin && a.amount ? `${KINDS[a.fin.kind].name} : ${fcfa(a.amount.xof)}` : a.deal ? `Gros montant : ${fcfa(a.amount.xof)}` : a.source);

// Une notification par nouvelle importante (tri.js), de la plus ancienne à la plus récente. Renvoie les messages à envoyer ;
// `since` avance seulement avec le dernier, pour que rien ne se perde si un envoi échoue.
export function plan({ state, reminders = [], snapshot, now }) {
  const out = reminders.filter((r) => r.at <= now).map((r) => ({ message: { title: 'Tu voulais lire ceci', body: r.title, url: r.url, tag: idOf(r.url) }, reminder: r.key }));
  const fresh = essential(snapshot?.articles ?? []).filter((a) => a.seen > state.since && now - a.time < 24 * HOUR).sort((a, b) => a.time - b.time);
  if (!fresh.length) return out;
  const extra = fresh.length > ONE_BY_ONE ? fresh.slice(0, fresh.length - ONE_BY_ONE + 1) : [], single = fresh.slice(extra.length);
  const news = single.map((a) => ({ news: true, message: { title: headline(a), body: a.title, url: a.url, tag: idOf(a.url) } }));
  if (extra.length) news.unshift({ news: true, message: { title: `${extra.length} autres nouvelles`, body: extra.slice(-4).map((x) => `• ${x.title}`).join('\n'), url: '/#fil', tag: `lot-${Math.max(...extra.map((x) => x.seen))}` } });
  news.at(-1).state = { since: Math.max(...fresh.map((x) => x.seen)) };
  return [...out, ...news];
}

// ---------- Envoi et stockage (db : get, set, setNew, delete, list) ----------
export async function vapid(db) {
  let keys = await db.get('vapid');
  if (!keys) { await db.setNew('vapid', webpush.generateVAPIDKeys()); keys = await db.get('vapid'); }
  return keys;
}
export async function sender(db, siteUrl) {
  const keys = await vapid(db);
  const subject = /^https:/.test(siteUrl ?? '') ? siteUrl : 'https://example.com';
  return (sub, message, ttl = 6 * 3600) => webpush.sendNotification(sub, JSON.stringify(message), { TTL: ttl, urgency: 'normal', timeout: 8000, vapidDetails: { subject, ...keys } });
}
async function forget(db, id) {
  const rs = await db.list(`rappel/${id}/`);
  await Promise.all([`abonne/${id}`, `etat/${id}`, ...rs].map((k) => db.delete(k)));
}

export async function notifyAll({ db, snapshot, send, now = Date.now() }) {
  const keys = await db.list('abonne/');
  const tally = { sent: 0, failed: 0, removed: 0 };
  const one = async (key) => {
    const id = key.split('/')[1];
    const rec = await db.get(key);
    if (!rec) return;
    let state = (await db.get(`etat/${id}`)) ?? { since: now };
    const reminders = (await Promise.all((await db.list(`rappel/${id}/`)).map(async (k) => ({ ...(await db.get(k)), key: k })))).filter((r) => r.url);
    for (const job of plan({ state, reminders, snapshot, now })) {
      try {
        await send(rec.sub, job.message);
        tally.sent++;
        if (job.reminder) await db.delete(job.reminder);
        else if (job.state) { state = { ...state, ...job.state }; await db.set(`etat/${id}`, state); }
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await forget(db, id); tally.removed++; return; }
        tally.failed++; // on réessaiera au prochain passage
        if (job.news) break;
      }
    }
  };
  for (let i = 0; i < keys.length; i += 20) {
    const done = await Promise.allSettled(keys.slice(i, i + 20).map(one));
    tally.failed += done.filter((d) => d.status === 'rejected').length;
  }
  return tally;
}

export async function handlePush(req, { db, siteUrl, send, now = Date.now() }) {
  const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
  if (req.method === 'GET') return reply({ publicKey: (await vapid(db)).publicKey });
  if (req.method !== 'POST') return reply({ error: 'Méthode refusée' }, 405);
  const text = await req.text();
  let body; try { body = text.length < 8000 ? JSON.parse(text) : null; } catch { body = null; }
  const sub = cleanSubscription(body?.subscription);
  if (!sub) return reply({ error: 'Abonnement invalide' }, 400);
  const id = idOf(sub.endpoint), known = await db.get(`abonne/${id}`);

  if (body.action === 'save') {
    await db.set(`abonne/${id}`, { sub });
    // On ne prévient que de ce qui arrive après l'abonnement.
    if (!known) await db.set(`etat/${id}`, { since: now });
    return reply({ ok: true });
  }
  if (body.action === 'stop') { await forget(db, id); return reply({ ok: true }); }
  if (!known) return reply({ error: 'Appareil inconnu' }, 404);
  if (body.action === 'remind') {
    const r = cleanReminder(body.reminder, now);
    if (!r) return reply({ error: 'Rappel invalide' }, 400);
    if ((await db.list(`rappel/${id}/`)).length >= 50) return reply({ error: 'Déjà 50 rappels en attente' }, 409);
    await db.set(`rappel/${id}/${idOf(r.url)}`, r);
    return reply({ ok: true });
  }
  if (body.action === 'test') {
    const state = (await db.get(`etat/${id}`)) ?? { since: now };
    if (now - (state.test ?? 0) < 20e3) return reply({ error: 'Un essai vient déjà de partir. Attends 20 secondes avant le suivant.' }, 429);
    await db.set(`etat/${id}`, { ...state, test: now });
    try { await (send ?? (await sender(db, siteUrl)))(sub, { title: 'Les notifications marchent', body: 'Tu recevras ici chaque nouvelle.', url: '/#alertes', tag: 'essai' }, 60); }
    catch { return reply({ error: "L'envoi a échoué" }, 502); }
    return reply({ ok: true });
  }
  return reply({ error: 'Action inconnue' }, 400);
}

// Même interface que Netlify Blobs, en mémoire : tests et serveur local.
export function memoryDb() {
  const m = new Map();
  return {
    get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: async (k, v) => void m.set(k, JSON.stringify(v)),
    setNew: async (k, v) => void (m.has(k) || m.set(k, JSON.stringify(v))), delete: async (k) => void m.delete(k),
    list: async (p) => [...m.keys()].filter((k) => k.startsWith(p)),
  };
}
