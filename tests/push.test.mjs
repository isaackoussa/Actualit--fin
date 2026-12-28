import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import * as webpush from 'web-push';
import { cleanSubscription, plan, notifyAll, handlePush, memoryDb, vapid, ONE_BY_ONE } from '../lib/push.mjs';

const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
const at = (h, m = 0, d = 24) => Date.UTC(2026, 11, d, h, m);
const art = (n, x = {}) => ({ url: `https://x.test/${n}`, title: `Article ${n}`, excerpt: '', source: 'X', themes: ['banque'], zone: 'ci', impact: { id: 'bailleur' }, time: at(9), seen: at(9), deal: false, amount: null, ...x });
const snap = (articles) => ({ articles, briefing: articles.map((a) => a.url) });

test('abonnement : seulement les vrais services de notification', () => {
  assert.ok(cleanSubscription(sub));
  for (const endpoint of ['https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?t=1', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(cleanSubscription({ ...sub, endpoint }), endpoint);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.test/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.test/', 'https://169.254.169.254/', 'https://fcm.googleapis.com:8443/x']) assert.equal(cleanSubscription({ ...sub, endpoint }), null, endpoint);
  assert.equal(cleanSubscription(null), null);
});
test('une notification par nouvelle, à toute heure, une seule fois', () => {
  const snapshot = snap([art(1, { time: at(9, 5) }), art(2), art(3, { time: at(9, 0, 22) })]);
  for (const now of [at(10), at(23)]) {
    const jobs = plan({ state: { since: at(8) }, snapshot, now });
    assert.deepEqual(jobs.map((j) => j.message.body), ['Article 2', 'Article 1']);
    assert.deepEqual(jobs.map((j) => j.state?.since), [undefined, at(9)]);
  }
  assert.equal(plan({ state: { since: at(9) }, snapshot, now: at(10) }).length, 0);
});
test('une nouvelle sans intérêt ne sonne pas', () => {
  const dull = art(1, { title: 'Noël : le « chocolat sans cacao » s’invite sous le sapin', zone: 'afrique', impact: null });
  assert.deepEqual(plan({ state: { since: at(8) }, snapshot: snap([dull, art(2)]), now: at(10) }).map((j) => j.message.body), ['Article 2']);
});
test('beaucoup de nouvelles d’un coup : les plus anciennes sont regroupées', () => {
  const jobs = plan({ state: { since: at(8) }, snapshot: snap(Array.from({ length: 20 }, (_, i) => art(i, { time: at(9, i) }))), now: at(10) });
  assert.equal(jobs.length, ONE_BY_ONE); assert.equal(jobs[0].message.title, '15 autres nouvelles'); assert.equal(jobs.at(-1).message.body, 'Article 19');
});
test('un ancien abonnement avec réglages reçoit tout ; un échec ne perd rien', async () => {
  const db = memoryDb(), snapshot = snap([art(1), art(2)]), got = [];
  await db.set('abonne/x', { sub, prefs: { themes: [], words: ['cima'] } }); await db.set('etat/x', { since: at(8) });
  let n = 0;
  await notifyAll({ db, snapshot, now: at(10), send: async () => { if (++n === 2) throw Object.assign(new Error(), { statusCode: 500 }); } });
  await notifyAll({ db, snapshot, now: at(10), send: async (_, m) => { got.push(m.body); } });
  assert.deepEqual(got, ['Article 1', 'Article 2']);
  assert.equal((await notifyAll({ db, snapshot, now: at(10), send: async () => {} })).sent, 0);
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
