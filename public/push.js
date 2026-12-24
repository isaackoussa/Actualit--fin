// Notifications côté navigateur.
const post = async (action, extra = {}) => {
  const subscription = await current();
  if (!subscription) throw new Error('Notifications éteintes');
  const res = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, subscription, ...extra }) });
  if (!res.ok) throw Object.assign(new Error((await res.json().catch(() => ({}))).error ?? 'Le serveur ne répond pas'), { status: res.status });
};
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("L'application n'est pas encore prête. Recharge la page.")), 6000))]);
const iOS = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const support = () => ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? (Notification.permission === 'denied' ? 'denied' : 'ok') : iOS() ? 'install' : 'none');
export const current = async () => (support() === 'ok' ? (await ready()).pushManager.getSubscription() : null);
export const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function turnOn(prefs) {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error("Tu n'as pas autorisé les notifications.");
  const reg = await ready();
  if (!(await reg.pushManager.getSubscription())) {
    const res = await fetch('/api/push');
    if (!res.ok) throw new Error('Le serveur ne répond pas. Recharge la page.');
    const { publicKey } = await res.json();
    const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
  }
  await post('save', { prefs });
}
export const savePrefs = (prefs) => post('save', { prefs });
export async function turnOff() {
  const s = await current();
  if (!s) return;
  await post('stop');
  await s.unsubscribe();
}
export const test = () => post('test');
export const remind = (a, at) => post('remind', { reminder: { url: a.url, title: a.title, at } });
