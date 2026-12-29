import { payback } from '../public/tri.js';

// Reconnaît le type de financement d'une nouvelle et relève taux, durée et arrangeur dans le texte.
const w = (s) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'iu');
const RULES = [
  ['titrisation', w("titrisations?|titrisante?s?|titrise(?:r|nt)?|titrisées?|fctc|fonds communs? de (?:titrisation|créances)|créances titrisées")],
  ['sukuk', w('sukuks?')],
  ['syndique', w("syndiqu[ée]e?s?|syndication bancaire|club deal|(?:pool|consortium|syndicat) (?:de |bancaire)(?:banques|prêteurs)?|co-?financement bancaire")],
  ['projet', w("financements? de projets?|bouclages? financiers?|closing financier|clôture financière|project finance|partenariats? public[- ]privé|ppp|bot|financements? sans recours|structuré le financement|ipp|producteurs? indépendants? d['’](?:électricité|énergie)")],
  ['dette', w("(?:rachat|échange|conversion|reprofilage|restructuration|refinancement|swap) (?:de |d['’]une partie de |de sa |de la |partielle? de )?(?:la |sa )?(?:dettes?|eurobonds?|obligations)|swaps? de dette|échange dette|debt[- ]for")],
  ['garantie', w("garanties? (?:partielles?|de crédit|de portefeuille|financières?|souveraines?|de la banque mondiale|de prêts?)|rehaussement de crédit|partage (?:de|des) risques?|contre-garanties?|guarantco|africa guarantee fund|african guarantee fund|atidi|miga|fsa|fonds de garantie|réassurance de crédit")],
  ['commerce', w("financements? du commerce|trade finance|affacturage|factoring|préfinancements?|crédit-bail|leasing|itfc|financement (?:de la campagne|des importations|des exportations)|crédits? documentaires?|warrantage")],
  ['ligne', w("lignes? de (?:crédit|financement|refinancement)|facilités? (?:de crédit|de financement|de trésorerie|senior|renouvelable)|prêts? subordonnés?|dettes? (?:subordonnées?|mezzanine|senior|privées?)|mezzanine|refinancements?|financements? structurés?|dfi|berd|proparco|bio|fmo|deg|afreximbank|afc|bidc|ebid|boad|dfc|british international investment|bii|oeeb|banque autrichienne de développement|deutsche bank")],
  ['obligataire', w("obligataires?|covered bonds?|certificats? de dépôt|obligations? (?:vertes?|durables?|sociales?|bleues?|liées?|sécurisées?|hypothécaires?|subordonnées?|perpétuelles?|convertibles?)|eurobonds?|euro-?obligations?|green bonds?|placements? privés?|(?:social|sustainability|blue) bonds?|obligations de (?:la |l['’])?[\\p{L}]+|marché financier (?:régional )?de l['’](?:uemoa|umoa)")],
];
// Statistiques, bilans et débats : un montant, mais pas une opération.
const NOISE = w("dette (?:extérieure|publique|intérieure)|encours|portefeuille|bilan|bénéfices?|résultats?|chiffre d['’]affaires|pertes?|recettes|budget|privées de|investissements? directs|coûts?|détournement|audit|condamnation|amendes?|pourquoi|comment|entretien|tribune|livre|enquête|profil|nommée?|préside|clôture du|salon|forum|depuis janvier|à fin|croissance|hausse|recul|baisse|décroche|boudent|restent|rebondit|annuel|potentiel|conformes?|visés?|perspectives?|facture|débat|devance|éviction|convention minière|prévoit|marchés? (?:financiers? )?africains?|quotidienne|guide|en retard|impasse|association|présente|annule|absence|régies|beac|en 2025|droits de douane|inaugure|cap sur|engagements|regards croisés|édition|awards|prix des");
const IMF = w('fmi|fonds monétaire international');
const CAPITAL = w("capital-investissement|private equity|ipo|introduction en bourse|entrée en bourse|augmentation de capital|recapitalisation|rachat|rachète|acqui(?:ert|sition)|levée de fonds|fonds d['’]investissement|prise de participation|au capital");
const PUBLIC = w("bons? (?:assimilables )?du trésor|obligations? (?:assimilables )?du trésor|bat|oat|adjudications?|marché (?:régional )?(?:des titres publics|financier (?:régional )?de l['’](?:uemoa|umoa))|umoa-titres|appel public à l['’]épargne|ape(?: \\d)?");
const STATE = w("côte d['’]ivoire|sénégal|mali|burkina(?: faso)?|bénin|togo|niger|guinée[- ]bissau|trésor|[ée]tat|pays|cameroun|gabon|congo");
const VERB = w("lèven?t?|lever|levé|mobilisen?t?|mobiliser?|mobilisées?|émet(?:tent)?|émettre|signen?t?|signé|boucle(?:nt|r)?|obtient|obtiennent|obtenu|accorden?t?|accordé|octroie(?:nt)?|approuve(?:nt)?|clôture(?:nt)?|clôturé|lance(?:nt|r)?|initien?t?|structure(?:nt)?|arrange(?:nt)?|finance(?:nt)?|cotation|cotée?s?|souscri(?:t|vent|re)|souscrite?s?|injecten?t?|refinance|refinancer|sollicite|rembourse(?:nt)?|démultiplie|débloque|garantit|opération|émission|prêt|accord|facilité");

const number = (s) => Number(s.replace(',', '.'));
export function terms(text) {
  const t = text.replace(/[\u00a0\u202f]/g, ' ');
  const rate = /(\d{1,2}(?:[.,]\d{1,3})?)\s?%\s+(?:20\d\d\s?[-–]\s?20\d\d|sur \d{1,2} ans|net|brut|l['’]an|par an)/iu.exec(t) ?? /(?:taux|coupon|rendement|rémunér\p{L}+|intérêts?)(?: d['’]intérêt| nominal| annuel| fixe| net| brut)*[^.%\d]{0,40}?(\d{1,2}(?:[.,]\d{1,3})?)\s?%/iu.exec(t) ?? /obligataire[^.]{0,60}à (\d{1,2}(?:[.,]\d{1,3})?)\s?%/iu.exec(t);
  const years = /(?:sur|durée (?:totale )?(?:de|est de)|maturité (?:de|est de)|échéance de|remboursables? (?:sur|en)|à)\s(?:une (?:durée|période|maturité) de\s)?(\d{1,2})\sans/iu.exec(t);
  const span = /%[^.]{0,12}(20\d\d)\s?[-–]\s?(20\d\d)/.exec(t);
  const out = {};
  if (rate && number(rate[1]) > 0 && number(rate[1]) < 25) out.rate = number(rate[1]);
  const tenor = years ? Number(years[1]) : span ? span[2] - span[1] : 0;
  if (tenor > 0 && tenor <= 40) out.years = tenor;
  const lead = t.split(/(?<=\p{Ll}{2}[.!?])\s+(?=[«"\p{Lu}])/u).find((s) => /(?<!\p{L})(arrangeu(?:r|se)|co-?arrangeu|chefs? de file|arrangée? par|structurée? par|conseil financier)/iu.test(s) && s.length > 40 && s.length < 320 && /[.!?»]$/.test(s));
  if (lead) out.lead = lead.trim();
  return out;
}

export function financing({ title, excerpt = '', body = '' }, { amount, themes = [], impact, deal } = {}) {
  if (payback(title)) return null;
  const op = VERB.test(title) && !NOISE.test(title) && !/: «/.test(title);
  const inTitle = RULES.find(([, r]) => r.test(title))?.[0];
  // Dans le texte, on ne retient que les montages nommés, pas une simple allusion à une institution.
  const inText = RULES.filter(([k]) => !['ligne', 'garantie', 'commerce'].includes(k)).find(([, r]) => r.test(`${excerpt} ${body.slice(0, 900)}`))?.[0];
  const isPublic = PUBLIC.test(title) && !/titrisation|sukuk/i.test(title) && STATE.test(title);
  // Dans le titre, le type suffit. Dans l'extrait, il faut aussi un montant et une vraie opération.
  const strong = ['titrisation', 'sukuk', 'syndique', 'projet'].includes(inTitle);
  let kind = null;
  if (isPublic) kind = amount && !NOISE.test(title) ? 'public' : null;
  else if (IMF.test(title)) kind = amount && op ? 'pret' : null;
  else if (strong) kind = amount || op || /\d\s?%/.test(title) ? inTitle : null;
  else if (CAPITAL.test(title)) kind = deal && op ? 'capital' : null;
  else if (inTitle) kind = !NOISE.test(title) && (amount || (op && inTitle !== 'ligne')) ? inTitle : null;
  else if (amount && op) kind = inText ?? (deal ? (impact?.id === 'bailleur' ? 'pret' : themes.includes('gros-coup') ? 'capital' : 'autre') : null);
  // Au-delà de 20 000 milliards de FCFA, c'est une statistique, pas une transaction.
  if (amount?.xof > 2e13 && kind !== 'capital') kind = null;
  return kind ? { kind, ...terms(`${title}. ${body || excerpt}`) } : null;
}
