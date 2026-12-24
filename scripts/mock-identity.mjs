// Faux service de connexion pour le serveur local : Netlify Identity ne répond que sur un site en ligne.
// Aucun e-mail ne part : le lien reçu normalement est écrit dans le terminal.
import { randomUUID } from 'node:crypto';

const users = new Map(), links = new Map(), refreshes = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const view = (u) => ({ id: u.id, email: u.email, confirmed_at: u.confirmed, created_at: u.created, app_metadata: { provider: 'email' }, user_metadata: {}, role: '' });
export const tokenOf = (cookie = '') => /(?:^|;\s*)nf_jwt=([^;]+)/.exec(cookie)?.[1] ?? null;
export function readToken(token) {
  try { const c = JSON.parse(Buffer.from(decodeURIComponent(token).split('.')[1], 'base64url')); return c.exp * 1000 > Date.now() ? users.get(c.email) ?? null : null; } catch { return null; }
}
function session(u, ttl = Number(process.env.JWT_TTL ?? 3600)) {
  const refresh_token = randomUUID(); refreshes.set(refresh_token, u.email);
  return { access_token: `${b64({ alg: 'none' })}.${b64({ sub: u.id, email: u.email, exp: Math.floor(Date.now() / 1000) + ttl })}.local`, token_type: 'bearer', expires_in: ttl, refresh_token };
}
function mail(kind, u) { const t = randomUUID(); links.set(t, { kind, email: u.email }); mail.last = `/#${kind}_token=${t}`; console.log(`[e-mail pour ${u.email}] ${mail.last}`); }
export const lastLink = () => mail.last;

export function identity(method, route, headers, text) {
  const say = (status, body = {}) => ({ status, body });
  const json = () => { try { return JSON.parse(text); } catch { return {}; } };
  if (route === '/settings') return say(200, { autoconfirm: false, disable_signup: false, external: { email: true } });
  if (route === '/signup') {
    const { email, password } = json();
    if (users.has(email)) return say(400, { msg: 'A user with this email address has already been registered' });
    const u = { id: randomUUID(), email, password, created: new Date().toISOString(), confirmed: null }; users.set(email, u); mail('confirmation', u);
    return say(200, view(u));
  }
  if (route === '/token') {
    const f = new URLSearchParams(text);
    if (f.get('grant_type') === 'refresh_token') { const u = users.get(refreshes.get(f.get('refresh_token'))); return u ? say(200, session(u)) : say(400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' }); }
    const u = users.get(f.get('username'));
    if (!u || u.password !== f.get('password')) return say(400, { error: 'invalid_grant', error_description: 'No user found with that email, or password invalid.' });
    return u.confirmed ? say(200, session(u)) : say(400, { error: 'invalid_grant', error_description: 'Email not confirmed' });
  }
  if (route === '/verify') {
    const { token } = json(), l = links.get(token);
    if (!l) return say(404, { msg: 'Token not found' });
    links.delete(token); const u = users.get(l.email); u.confirmed ??= new Date().toISOString();
    return say(200, session(u));
  }
  if (route === '/recover') { const u = users.get(json().email); if (u) mail('recovery', u); return say(200); }
  if (route === '/logout') return say(204);
  const u = readToken((headers.authorization ?? '').replace('Bearer ', ''));
  if (route === '/user') { if (!u) return say(401, { msg: 'Invalid token' }); if (method === 'PUT') { const { password } = json(); if (password) u.password = password; } return say(200, view(u)); }
  return say(404, { msg: 'Not found' });
}
