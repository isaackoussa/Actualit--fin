import { createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { fcfa } from '../public/format.js';
import { KINDS } from '../public/kinds.js';

const HOUR = 36e5;
export const BIG_ALERT = 100e9; // une alerte « gros coup » part à partir de 100 milliards de FCFA
export const MAX_ALERTS = 5;     // par jour et par appareil, rappels et briefing non compris
const THEMES = ['gros-coup', 'assurance', 'bourse', 'dette', 'monnaie', 'banque', 'matieres', 'entreprises'];
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|([\w-]+\.)+(push\.apple\.com|notify\.windows\.com))$/;

export const idOf = (s) => createHash('sha256').update(s).digest('hex').slice(0, 40);
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'");

// ---------- Entrées venues du navigateur ----------
export function cleanSubscription(s) {
  let host;
  try { const u = new URL(s?.endpoint); if (u.protocol !== 'https:' || u.port) return null; host = u.hostname; } catch { return null; }
  const { p256dh, auth } = s.keys ?? {};
  // On n'envoie qu'aux services de notification des navigateurs, jamais à une adresse quelconque.
  if (!PUSH_HOSTS.test(host) || s.endpoint.length > 1000 || !/^[\w-]{80,100}=*$/.test(p256dh) || !/^[\w-]{20,30}=*$/.test(auth)) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}
export function cleanPrefs(p = {}) {
  let tz = 'Africa/Abidjan';
  try { new Intl.DateTimeFormat('fr', { timeZone: p.tz }); if (p.tz) tz = String(p.tz); } catch { /* fuseau inconnu */ }
  return {
    daily: p.daily === true,
    time: /^([01]\d|2[0-3]):[03]0$/.test(p.time) ? p.time : '07:00',
    tz,
    deals: p.deals === true,
    struct: p.struct === true,
    notes: p.notes === true,
    themes: THEMES.filter((t) => Array.isArray(p.themes) && p.themes.includes(t)),
    words: [...new Set((Array.isArray(p.words) ? p.words : []).filter((w) => typeof w === 'string').map((w) => w.trim().slice(0, 40)).filter((w) => w.length > 1))].slice(0, 10),
  };
}
export function cleanReminder(r, now) {
  const at = Number(r?.at);
  if (!/^https?:\/\//.test(r?.url) || r.url.length > 1000 || typeof r.title !== 'string' || !(at > now - 6e4 && at < now + 60 * 24 * HOUR)) return null;
  return { url: r.url, title: r.title.slice(0, 200), at };
}

// ---------- Décider quoi envoyer ----------
export function local(now, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const wordHit = (words, a) => {
  const t = fold(`${a.title} ${a.excerpt}`);
  return words.some((w) => new RegExp(`(?<![\\p{L}\\d])${fold(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(t));
};
export const matches = (prefs, a) => (prefs.deals && a.deal && a.amount.xof >= BIG_ALERT) || (prefs.struct && a.fin && KINDS[a.fin.kind].structured !== false) || (prefs.notes && a.rating) || prefs.themes.includes(a.themes[0]) || wordHit(prefs.words, a);

// Renvoie les messages à envoyer, chacun avec l'état à enregistrer si l'envoi réussit.
export function plan({ prefs, state, reminders = [], snapshot, now }) {
  const out = [];
  const { day, minutes } = local(now, prefs.tz);
  const byUrl = new Map((snapshot?.articles ?? []).map((a) => [a.url, a]));

  const [h, m] = prefs.time.split(':').map(Number);
  const late = minutes - (h * 60 + m);
  const top = (snapshot?.briefing ?? []).map((u) => byUrl.get(u)).filter(Boolean);
  if (prefs.daily && state.daily !== day && late >= 0 && late < 120 && top.length) {
    out.push({ message: { title: 'Ton briefing est prêt', body: top.slice(0, 3).map((a) => `• ${a.title}`).join('\n'), url: '/#une', tag: 'briefing' }, state: { daily: day } });
  }

  // La nuit, les alertes attendent 7 h et partent regroupées.
  const quiet = minutes < 7 * 60 || minutes >= 21 * 60;
  const sent = state.count?.day === day ? state.count.n : 0;
  if (!quiet && sent < MAX_ALERTS) {
    const hits = (snapshot?.articles ?? []).filter((a) => a.seen > state.since && now - a.time < 24 * HOUR && matches(prefs, a));
    if (hits.length) {
      const [a] = hits;
      const message = hits.length === 1
        ? { title: a.rating ? `Notation ${a.rating.agency}` : a.fin && a.amount ? `${KINDS[a.fin.kind].name} : ${fcfa(a.amount.xof)}` : a.deal ? `Gros coup : ${fcfa(a.amount.xof)}` : `Alerte ${a.source}`, body: a.title, url: a.url, tag: idOf(a.url) }
        : { title: `${hits.length} nouvelles que tu suis`, body: hits.slice(0, 4).map((x) => `• ${x.title}`).join('\n'), url: '/#fil', tag: `alertes-${now}` };
      out.push({ message, state: { since: Math.max(...hits.map((x) => x.seen)), count: { day, n: sent + 1 } } });
    }
  }
  for (const r of reminders) if (r.at <= now) out.push({ message: { title: 'Tu voulais lire ceci', body: r.title, url: r.url, tag: idOf(r.url) }, reminder: r.key });
  return out;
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
    for (const job of plan({ prefs: rec.prefs, state, reminders, snapshot, now })) {
      try {
        await send(rec.sub, job.message);
        tally.sent++;
        if (job.reminder) await db.delete(job.reminder);
        else { state = { ...state, ...job.state }; await db.set(`etat/${id}`, state); }
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await forget(db, id); tally.removed++; return; }
        tally.failed++; // on réessaiera au prochain passage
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
    await db.set(`abonne/${id}`, { sub, prefs: cleanPrefs(body.prefs) });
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
    if (now - (state.test ?? 0) < 20e3) return reply({ error: 'Attends 20 secondes avant un nouvel essai' }, 429);
    await db.set(`etat/${id}`, { ...state, test: now });
    try { await (send ?? (await sender(db, siteUrl)))(sub, { title: 'Les notifications marchent', body: 'Tu recevras ici ce que tu as choisi.', url: '/#alertes', tag: 'essai' }, 60); }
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
