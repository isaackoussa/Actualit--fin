import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import * as webpush from 'web-push';
import { cleanSubscription, cleanPrefs, plan, notifyAll, handlePush, memoryDb, vapid, MAX_ALERTS } from '../lib/push.mjs';

const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
const at = (h, m = 0, d = 24) => Date.UTC(2026, 11, d, h, m);
const art = (n, x = {}) => ({ url: `https://x.test/${n}`, title: `Article ${n}`, excerpt: '', source: 'X', themes: ['banque'], time: at(9), seen: at(9), deal: false, amount: null, ...x });
const snap = (articles) => ({ articles, briefing: articles.map((a) => a.url) });
const P = (x) => cleanPrefs({ tz: 'Africa/Abidjan', ...x });

test('abonnement : seulement les vrais services de notification', () => {
  assert.ok(cleanSubscription(sub));
  for (const endpoint of ['https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?t=1', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(cleanSubscription({ ...sub, endpoint }), endpoint);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.test/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.test/', 'https://169.254.169.254/', 'https://fcm.googleapis.com:8443/x']) assert.equal(cleanSubscription({ ...sub, endpoint }), null, endpoint);
  assert.equal(cleanSubscription(null), null);
});
test('briefing : à l’heure, une fois, dans le fuseau choisi', () => {
  const prefs = P({ daily: true, time: '07:00' }), snapshot = snap([art(1)]);
  const go = (now, state = { since: now }, p = prefs) => plan({ prefs: p, state, snapshot, now }).length;
  assert.equal(go(at(6, 59)), 0); assert.equal(go(at(7, 2)), 1); assert.equal(go(at(12)), 0);
  assert.equal(go(at(7, 17), { since: 0, daily: '2026-12-24' }), 0);
  assert.equal(go(at(6, 2), undefined, P({ daily: true, time: '07:00', tz: 'Europe/Paris' })), 1);
});
test('alertes : nouveau, suivi, regroupé, jamais la nuit, plafonné', () => {
  const prefs = P({ themes: ['banque'] }), now = at(10), snapshot = snap([art(1), art(2), art(3, { themes: ['bourse'] })]);
  const [job, ...others] = plan({ prefs, state: { since: at(8) }, snapshot, now });
  assert.equal(others.length, 0); assert.equal(job.message.title, '2 nouvelles que tu suis'); assert.equal(job.state.since, at(9));
  assert.equal(plan({ prefs, state: { since: at(9) }, snapshot, now }).length, 0);
  assert.equal(plan({ prefs, state: { since: at(8) }, snapshot, now: at(22) }).length, 0);
  assert.equal(plan({ prefs, state: { since: at(8) }, snapshot, now: at(7, 2, 25) }).length, 1);
  assert.equal(plan({ prefs, state: { since: 0, count: { day: '2026-12-24', n: MAX_ALERTS } }, snapshot, now }).length, 0);
});
test('mots suivis : accents ignorés, mot entier', () => {
  const n = (word, title) => plan({ prefs: P({ words: [word] }), state: { since: 0 }, snapshot: snap([art(1, { title })]), now: at(10) }).length;
  assert.equal(n('hevea', "L'hévéa se vend mieux"), 1); assert.equal(n('or', 'Le port est ouvert'), 0); assert.equal(n('c++ (x', 'Rien'), 0);
});
test('envoi : un rappel part une fois, un appareil mort est retiré, un échec est réessayé', async () => {
  const db = memoryDb(), now = at(12);
  const call = (body) => handlePush(new Request('https://a.test/api/push', { method: 'POST', body: JSON.stringify({ subscription: sub, ...body }) }), { db, now, send: async () => {} });
  assert.equal((await call({ action: 'remind', reminder: { url: 'https://x.test/1', title: 'T', at: now } })).status, 404);
  assert.equal((await call({ action: 'save', prefs: { daily: false } })).status, 200);
  assert.equal((await call({ action: 'remind', reminder: { url: 'javascript:1', title: 'T', at: now } })).status, 400);
  assert.equal((await call({ action: 'remind', reminder: { url: 'https://x.test/1', title: 'T', at: now } })).status, 200);
  assert.equal((await call({ action: 'test' })).status, 200); assert.equal((await call({ action: 'test' })).status, 429);
  const fail = (statusCode) => async () => { throw Object.assign(new Error(), { statusCode }); };
  assert.equal((await notifyAll({ db, snapshot: null, now, send: fail(500) })).failed, 1);
  assert.equal((await notifyAll({ db, snapshot: null, now, send: async () => {} })).sent, 1);
  assert.equal((await notifyAll({ db, snapshot: null, now, send: async () => {} })).sent, 0);
  await call({ action: 'remind', reminder: { url: 'https://x.test/2', title: 'T', at: now } });
  assert.equal((await notifyAll({ db, snapshot: null, now, send: fail(410) })).removed, 1);
  assert.deepEqual([await db.list('abonne/'), await db.list('rappel/'), await db.list('etat/')], [[], [], []]);
});
test('clés : créées une fois, et le message se chiffre', async () => {
  const db = memoryDb(), keys = await vapid(db);
  assert.deepEqual(await vapid(db), keys);
  const r = webpush.generateRequestDetails(sub, '{"title":"é"}', { vapidDetails: { subject: 'https://a.test', ...keys } });
  assert.equal(r.headers['Content-Encoding'], 'aes128gcm'); assert.ok(r.body.length > 20);
});
