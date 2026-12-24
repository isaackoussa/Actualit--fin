// Repère les montants dans un texte français et les convertit en FCFA.
export const PEG = 655.957; // parité fixe : 1 euro = 655,957 FCFA

const NUM = String.raw`\d{1,3}(?:[ .]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?`;
const UNIT = String.raw`mille milliards|milliards?|milliers? de milliards|mds?|millions?|mio|m(?=\s?(?:€|\$|fcfa))`;
const CUR = String.raw`f\.? ?cfa|xof|xaf|euros?|eur|€|(?:dollars?|\$|usd)(?: (?:américains?|us))?|nairas?|ngn|cedis?|ghs|livres sterling|£|gbp|yuans?|cny`;
const AFTER = new RegExp(String.raw`(?<![\d.,])(${NUM})\s?(?:(${UNIT})\.?\s?)(?:de |d['’])?(?:francs cfa|(${CUR}))(?![a-zà-ÿ])`, 'gi');
const BEFORE = new RegExp(String.raw`([€$£])\s?(${NUM})\s?(${UNIT})(?![a-zà-ÿ])`, 'gi');
const OTHER_DOLLAR = /^\s?(?:canadien|australien|de hong|hongkong|taïwan|singapour)/i;

function currency(s) {
  if (!s) return 'XOF';
  s = s.toLowerCase();
  if (/cfa|xof|xaf/.test(s)) return 'XOF';
  if (/€|eur/.test(s)) return 'EUR';
  if (/\$|dollar|usd/.test(s)) return 'USD';
  if (/naira|ngn/.test(s)) return 'NGN';
  if (/cedi|ghs/.test(s)) return 'GHS';
  if (/livre|£|gbp/.test(s)) return 'GBP';
  return 'CNY';
}
const number = (s) => Number(/^\d{1,3}([ .]\d{3})+(,\d+)?$/.test(s) ? s.replace(/[ .]/g, '').replace(',', '.') : s.replace(',', '.'));
const scale = (u) => (/mille|milliers/i.test(u) ? 1e12 : /^(milliard|md)/i.test(u) ? 1e9 : 1e6);

// rates : unités de devise pour 1 euro (USD, GBP…). Sans taux connu, pas de conversion inventée.
export function toXof(value, cur, rates = {}) {
  if (cur === 'XOF') return value;
  if (cur === 'EUR') return value * PEG;
  return rates[cur] > 0 ? (value / rates[cur]) * PEG : null;
}

export function findAmounts(text) {
  const t = text.replace(/[\u00a0\u202f]/g, ' ');
  const out = [];
  for (const m of t.matchAll(AFTER)) {
    if (/dollar/i.test(m[3] ?? '') && OTHER_DOLLAR.test(t.slice(m.index + m[0].length))) continue;
    out.push({ value: number(m[1]) * scale(m[2]), cur: currency(m[3]), at: m.index });
  }
  for (const m of t.matchAll(BEFORE)) out.push({ value: number(m[2]) * scale(m[3]), cur: currency(m[1]), at: m.index });
  return out.sort((a, b) => a.at - b.at).map(({ value, cur }) => ({ value, cur }));
}

// Le montant du titre passe avant ceux du résumé, qui parlent souvent d'autre chose.
export function mainAmount(title, excerpt) {
  const top = (xs) => xs[0] ?? null;
  return top(findAmounts(title)) ?? top(findAmounts(excerpt));
}
