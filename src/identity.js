// Connexion par e-mail (Netlify Identity), assemblée dans public/identity.js par `npm run build`.
import { AuthError, acceptInvite, handleAuthCallback, login, logout, onAuthChange, refreshSession, requestPasswordRecovery, signup, updateUser } from '@netlify/identity';

const DAYS_30 = 30 * 86400;
const stored = () => { try { return JSON.parse(localStorage.getItem('gotrue.user'))?.token ?? null; } catch { return null; } };
// La bibliothèque pose des cookies qui disparaissent quand on ferme le navigateur : on les garde trente jours.
function keepCookies() {
  const t = stored();
  if (!t) return false;
  const set = (name, value) => { document.cookie = `${name}=${encodeURIComponent(value)}; path=/; secure; samesite=lax; max-age=${DAYS_30}`; };
  set('nf_jwt', t.access_token); if (t.refresh_token) set('nf_refresh', t.refresh_token);
  return true;
}
onAuthChange((event, user) => { if (user) keepCookies(); });

// Au démarrage : traite le lien reçu par e-mail, sinon reprend la session gardée sur l'appareil.
export async function start() {
  const back = await handleAuthCallback();
  if (back) return back;
  if (keepCookies()) { await refreshSession(); keepCookies(); }
  return null;
}
export async function renew() { const ok = Boolean(await refreshSession()); if (ok) keepCookies(); return ok; }
export const enter = async (email, password) => { await login(email, password); keepCookies(); };
export async function register(email, password) { const u = await signup(email, password); return Boolean(u.confirmedAt) && keepCookies(); }
export const forgot = (email) => requestPasswordRecovery(email);
export const newPassword = async (password) => { await updateUser({ password }); keepCookies(); };
export const acceptWith = async (token, password) => { await acceptInvite(token, password); keepCookies(); };
export const leave = () => logout();
export { AuthError };
