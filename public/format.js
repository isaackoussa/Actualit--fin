export const PEG = 655.957;
const nf = (d) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d });
const CUR = { XOF: 'FCFA', EUR: '€', USD: '$', GBP: '£', CNY: 'yuans', NGN: 'nairas', GHS: 'cedis' };

export function short(value) {
  // L'arrondi passe avant le choix de l'unité : 999,99 millions s'écrit 1 milliard.
  const units = [[1e9, 'milliard'], [1e6, 'million']];
  for (const [n, word] of units) {
    const v = value / n, digits = v < 10 ? 2 : v < 100 ? 1 : 0, r = Number(v.toFixed(digits));
    if (r >= 1) return `${nf(digits).format(r)} ${word}${r >= 2 ? 's' : ''}`;
  }
  return nf(value < 100 ? 2 : 0).format(value);
}
export const fcfa = (v) => { const s = short(v); return /million|milliard/.test(s) ? `${s} de\u00a0FCFA` : `${s} FCFA`; };
export const inCurrency = (v, cur) => { const s = short(v), unit = CUR[cur]; return /million|milliard/.test(s) && cur !== 'XOF' ? `${s} ${unit === '€' ? "d'euros" : unit === '$' ? 'de dollars' : unit === '£' ? 'de livres sterling' : 'de ' + unit}` : `${s} ${unit}`; };
export const exact = (v, d = 2) => nf(d).format(v);

export function ago(time, now = Date.now()) {
  const m = Math.max(0, Math.round((now - time) / 6e4));
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 60 * 24) return `il y a ${Math.floor(m / 60)} h`;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', ...(new Date(time).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) }).format(time);
}
export const day = (t) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(t);
export const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'");
export const parseNumber = (s) => { const v = Number(String(s).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return String(s).trim() && Number.isFinite(v) && v >= 0 ? v : null; };
