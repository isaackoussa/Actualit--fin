// Le tri : ce qui compte pour quelqu'un de la finance à Abidjan. Lu par l'app et par les notifications.
// Une nouvelle passe si elle a au moins SEUIL points ; les autres restent visibles dans « Tout ».
export const SEUIL = 3;
const w = (words) => new RegExp(`(?<![\\p{L}\\d])(?:${words})(?![\\p{L}\\d])`, 'iu');

// Le cœur du sujet, dans le titre.
const CORE = w("bceao|bce|beac|fed|réserve fédérale|banques? centrales?|taux (?:directeurs?|d['’]intérêt)|politique monétaire|refinance(?:r|ment)|réserves? de change|franc cfa|dévaluation|inflation|dettes?|eurobonds?|obligations?|obligataires?|bons du trésor|marché secondaire|points de base|umoa-titres|fmi|restructuration|bloomfield|moody['’]?s|fitch|brvm|crepmf|amf-umoa|introductions? en bourse|ipo|dividendes?|recapitalis\\p{L}*|assurances?|assureurs?|réassurance|cima|bancaires?|banques?|boad|bidc|badea|\\bbad\\b|afreximbank|prêts?|crédits?|emprunte?(?:nt)?|emprunts?|titrisation|sukuk|syndiqué|microfinance|sfd|pools? bancaires?|levée de fonds|lève|mobilisent?|rachats?|rachète(?:nt)?|acquisition|acquiert|cession|fonds pme|cdc-ci|pib|croissance économique|chiffre d['’]affaires|résultat net|ventes|code général des impôts|balance commerciale|trêve commerciale|droits de douane|récession|finances publiques");
const BUDGET = /budget (?:de l['’]état |national |général )?\d{4}|loi de finances|recettes budgétaires/iu;
// Matières premières qui pèsent dans l'UMOA : leur marché, pas toute la vie du secteur.
const RAW = w("cacao|café|coton|anacarde|cajou|hévéa|caoutchouc|pétrole|brent|cours de l['’]or|huile de palme");
const MARKET = w("prix|cours|campagne|exportations?|baisse|hausse|chute|bondit|recettes|contrats?|production|suspend\\p{L}*|usd|fcfa");

// Ce qui parle d'argent sans être une nouvelle de finance : avis, cérémonies, communication, faits divers, politique.
const NOISE = [
  /^\s*(?:\[|[«"“'‘])|\s[-–:]\s?[«"“'‘]|éditorial|tribune|interview|entretien|hommage|portrait|infographies?|reportages?|podcast|vidéo|les \d+ infos|revue de presse|ring the bell/iu,
  w("top employer|certification|journées? (?:nationales?|promotionnelles?|portes ouvertes)|\\d+\\p{L}* édition|séminaire|atelier|colloque|forum|webinaire|academy|formation|campagne pour promouvoir|a pris part|mémorandum d['’]entente|sensibilis\\p{L}*|prix de l['’]excellence|trophées?|awards?"),
  w("incarcér\\p{L}*|arrêté pour|tribunal|procès|jihad|milices?|guerre|contrebande|ebola|visas|élections?|rapprochement|cyberattaques?|cybersécurité|cybermenaces|piratées?"),
  w("noël|fusée|starship|recherche scientifique|contraventions|bitcoin|gènes|déficit hydrique|personnes affectées"),
  w("salue(?:nt)?|plaident|rassure|appelle à|se félicite|vent debout|quels? secteurs?|explore(?:nt)? (?:les |des )?opportunités|opportunités d['’]investissement|coopération|faire de l['’]\\p{L}+|leçons|repenser|à l['’]épreuve|défis?|une opportunité|nouveau souffle|soixante ans|contre développement|selon l['’]\\p{L}+|deals qui"),
];
const PEOPLE = w("nommée?s?|succède|à la présidence|aux commandes|premier cercle|premier secrétaire|agrée officiellement|démissionne\\p{L}*");
const LOCAL = w("budget régional|conseil régional|région (?:centrale|des \\p{L}+|maritime)|communa(?:l|les|ux)|mairie|commune");
const SECURITY = /(?:boad|bceao|brvm|banque centrale|banque ouest-africaine).*(?:cyberattaque|rançongiciel|attaque informatique)|(?:cyberattaque|rançongiciel|attaque informatique).*(?:boad|bceao|brvm|banque ouest-africaine)/iu;

// Un emprunt déjà en place qui paie ses intérêts ou se rembourse : ce n'est pas une nouvelle opération.
const PAYBACK = w("paiement (?:de (?:plus|près) de|d['’]intérêts|des intérêts|du coupon|de l['’]échéance)|rembourse(?:nt|ments?)?|tombée d['’]échéance|paie(?:nt)?|versement des intérêts");
export const payback = (title) => PAYBACK.test(title);

export function weight(a) {
  const t = a.title, xof = a.amount?.xof ?? 0;
  let n = { ci: 2, uemoa: 2, ao: 1 }[a.zone] ?? 0;
  if (a.fin) n += 3;
  if (a.rating) n += 3;
  if (a.deal) n += 2;
  if (CORE.test(t) || BUDGET.test(t)) n += 2; else if (RAW.test(t) && MARKET.test(t)) n += 1;
  if (a.impact) n += 1;
  const size = a.zone === 'monde' ? xof / 10 : xof; // hors d'Afrique, il faut un montant dix fois plus gros
  if (size >= 1e11) n += 3; else if (size >= 5e9) n += 1; else if (xof && xof < 2e9 && a.impact?.id !== 'resultats') n -= 2;
  if (NOISE.some((r) => r.test(t))) n -= a.fin || a.rating ? 2 : 5;
  if (PEOPLE.test(t)) n -= a.zone === 'ci' || a.zone === 'uemoa' ? 1 : 4;
  if (/^(?:BCEAO|BRVM)$/.test(a.source)) n += 1;
  if (LOCAL.test(t) || payback(t)) n -= 4;
  if (SECURITY.test(t)) n += 5;
  return n;
}

// Mots trop courants pour prouver que deux titres parlent du même événement.
const COMMON = new Set('banque mondiale africaine afrique ouest cote ivoire senegal togo benin mali niger burkina faso guinee nigeria ghana cameroun maroc tunisie milliards millions francs dollars euros fcfa societe resultat trimestre troisieme deuxieme premier semestre annonce baisse hausse progresse chiffre affaires pays pour dans avec plus dette financement accord'.split(' '));
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length > 3 && !/^\d+$/.test(x) && !COMMON.has(x));
const HOUR = 36e5;
// Même événement raconté par un autre média : titres proches, ou même pays et même montant à quelques jours près.
function same(a, b) {
  if (Math.abs(a.time - b.time) > 96 * HOUR) return false;
  if (a.amount?.xof >= 2e9 && b.amount && a.zone === b.zone && Math.abs(a.amount.xof / b.amount.xof - 1) < 0.03 && (!a.countries?.[0] || !b.countries?.[0] || a.countries.some((c) => b.countries.includes(c)))) return true;
  if (SECURITY.test(a.title) && SECURITY.test(b.title)) return true;
  const common = a.words.filter((x) => b.set.has(x)).length, short = Math.min(a.set.size, b.set.size);
  return common >= 3 && common / short >= 0.6;
}

// L'essentiel, dans l'ordre reçu. De chaque événement, on garde le premier article vu (jamais deux alertes) ;
// et sur un même feuilleton (un pays et le FMI, une loi fiscale), deux articles par jour au plus.
const SAGAS = [w('fmi'), w('code général des impôts')];
const done = new WeakMap();
export function essential(articles) {
  if (done.has(articles)) return done.get(articles);
  const kept = [];
  for (const a of articles.filter((x) => weight(x) >= SEUIL).sort((x, y) => (x.seen ?? 0) - (y.seen ?? 0) || x.time - y.time || (x.url < y.url ? -1 : 1))) {
    const words = [...new Set(plain(a.title))], b = { ...a, words, set: new Set(words), url: a.url };
    if (kept.some((k) => same(k, b))) continue;
    const saga = SAGAS.find((r) => r.test(a.title));
    if (saga && kept.filter((k) => saga.test(k.title) && k.countries?.[0] === a.countries?.[0] && Math.abs(a.time - k.time) < 24 * HOUR).length >= 2) continue;
    kept.push(b);
  }
  const urls = new Set(kept.map((k) => k.url));
  const out = articles.filter((a) => urls.has(a.url));
  done.set(articles, out);
  return out;
}
