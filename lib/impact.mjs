import { WHY } from './why.mjs';

// « Ce que ça change ici » : des mécanismes économiques connus, écrits à l'avance.
// Une règle ne se déclenche que si le sujet est là et que le sens (hausse ou baisse) est sans ambiguïté.
const UP = /(?<![\p{L}])(hausses?|augment\p{L}*|relèv\p{L}*|relev(?:er|é|ée|és)|rel[eè]vement|mont(?:e|ent|er|é|ée)|grimp\p{L}*|bondi\p{L}*|bond|flamb\p{L}*|progress\p{L}*|remont\p{L}*|s['’]envol\p{L}*|envolée|record)(?![\p{L}])/iu;
const DOWN = /(?<![\p{L}])(baiss\p{L}*|recul\p{L}*|chut\p{L}*|abaiss\p{L}*|repli\p{L}*|réduit|réduction|dégringol\p{L}*|plong\p{L}*|plus bas|assoupli\p{L}*)(?![\p{L}])/iu;
const HOLD = /(?<![\p{L}])(inchangés?|maint(?:ient|enu|enus|ien)|statu quo|stables?|pause)(?![\p{L}])/iu;
const NEG = /(?<![\p{L}])(ne|n['’]\p{L}+)\s?[^.]{0,20}\s(pas|plus|guère)(?![\p{L}])|\?|pourrait|pourraient|devrait|devraient/iu;

export function direction(text) {
  if (NEG.test(text)) return null;
  const hits = [UP.test(text) && 'up', DOWN.test(text) && 'down', HOLD.test(text) && 'hold'].filter(Boolean);
  return hits.length === 1 ? hits[0] : null;
}

const good = (who, why) => ({ sign: 'plus', who, why });
const bad = (who, why) => ({ sign: 'moins', who, why });
const watch = (who, why) => ({ sign: 'suivre', who, why });
const RATE = /taux/iu;

export const RULES = [
  { id: 'fed', on: /(?<![\p{L}])(fed|réserve fédérale|banque centrale américaine)(?![\p{L}])/iu, and: RATE,
    down: { title: 'Un taux américain plus bas', effects: [good("Dette de l'État", "Si le dollar recule face à l'euro, les eurobonds en dollars coûtent moins en FCFA."), bad('Exportateurs payés en dollars', 'Chaque dollar encaissé rapporte alors moins de FCFA.'), watch('Prochains eurobonds', 'Emprunter à New York ou à Londres peut devenir moins cher.')] },
    up: { title: 'Un taux américain plus haut', effects: [bad("Dette de l'État", 'Les nouveaux eurobonds se paient plus cher, et un dollar fort alourdit les anciens.'), good('Exportateurs payés en dollars', 'Si le dollar monte, chaque dollar encaissé rapporte plus de FCFA.')] } },
  { id: 'bceao', on: /(?<![\p{L}])bceao(?![\p{L}])/iu, and: RATE,
    down: { title: 'La BCEAO desserre le crédit', effects: [good('Emprunteurs', 'Les banques se refinancent moins cher. La baisse arrive avec retard sur les crédits.'), bad('Épargnants', 'Les nouveaux placements à taux fixe rapportent moins.'), good('Obligations déjà émises', 'Leur prix monte quand les taux baissent.')] },
    up: { title: 'La BCEAO resserre le crédit', effects: [bad('Emprunteurs', 'Les banques se refinancent plus cher et peuvent le répercuter.'), good('Épargnants', 'Les nouveaux placements à taux fixe rapportent plus.'), bad('Obligations déjà émises', 'Leur prix baisse quand les taux montent.')] },
    hold: { title: 'La BCEAO ne bouge pas', effects: [watch('Banques et emprunteurs', "Le coût de refinancement reste le même. Regarde plutôt le discours sur l'inflation.")] } },
  { id: 'bce', on: /(?<![\p{L}])(bce|banque centrale européenne)(?![\p{L}])/iu, and: RATE,
    down: { title: 'Un taux européen plus bas', effects: [watch('BCEAO', "Le FCFA est arrimé à l'euro : l'écart de taux avec Francfort compte pour les réserves de change."), good('Emprunts en euros', "S'endetter en euros coûte moins, sans risque de change tant que la parité tient.")] },
    up: { title: 'Un taux européen plus haut', effects: [watch('BCEAO', "Si l'écart de taux se réduit, garder des capitaux dans l'Union devient plus difficile."), bad('Emprunts en euros', "S'endetter en euros coûte plus cher.")] },
    hold: { title: 'Francfort ne bouge pas', effects: [watch('BCEAO', "L'écart de taux avec la zone euro ne change pas.")] } },
  { id: 'cacao', on: /(?<![\p{L}])cacao(?![\p{L}])/iu, and: /prix|cours|marché|tonne|londres|new york/iu,
    up: { title: 'Un cacao plus cher', effects: [good("Recettes de l'État", "Le cacao pèse lourd dans les exportations ivoiriennes et l'impôt qui en découle."), watch('Planteurs', "Le prix bord champ est fixé par campagne : la hausse n'arrive pas tout de suite."), bad('Broyeurs locaux', 'Leur matière première et leur besoin de trésorerie augmentent.')] },
    down: { title: 'Un cacao moins cher', effects: [bad("Recettes de l'État", "Moins de recettes d'exportation si la baisse dure."), watch('Planteurs', 'Le prix de la prochaine campagne peut en souffrir.'), bad('Banques', 'Les crédits de campagne aux exportateurs deviennent plus risqués.')] } },
  { id: 'petrole', on: /(?<![\p{L}])(pétrole|brent|baril)(?![\p{L}])/iu,
    up: { title: 'Un pétrole plus cher', effects: [bad('Pays importateurs', 'La facture des carburants et le coût du transport montent.'), watch("Côte d'Ivoire", "Elle importe du brut mais en produit aussi : l'effet est partagé."), good('Nigeria', 'Ses recettes dépendent beaucoup du brut.')] },
    down: { title: 'Un pétrole moins cher', effects: [good('Pays importateurs', 'Transport et énergie peuvent coûter moins cher.'), bad('Nigeria', 'Ses recettes en devises baissent, ce qui pèse sur le naira.')] } },
  { id: 'note', on: /(?<![\p{L}])(moody['’]s|fitch|s&p|bloomfield|gcr|notation|note souveraine)(?![\p{L}])/iu, and: /note|notation|perspective/iu,
    up: { title: 'Une meilleure note de crédit', effects: [good("L'emprunteur", 'Un risque jugé plus faible, donc des emprunts futurs moins chers.'), good('Ceux qui détiennent sa dette', 'Le prix de ses obligations tend à monter.')] },
    down: { title: 'Une note de crédit dégradée', effects: [bad("L'emprunteur", 'Il devra offrir un taux plus élevé pour emprunter.'), bad('Banques et assureurs', 'Ceux qui détiennent sa dette portent plus de risque.')] } },
  { id: 'eurobond', on: /(?<![\p{L}])eurobonds?(?![\p{L}])/iu,
    any: { title: "Emprunter à l'international", effects: [good('Trésor', 'Des montants élevés et des durées plus longues que sur le marché régional.'), watch('Risque de change', "En euros il est faible grâce à la parité fixe. En dollars, l'État est exposé.")] } },
  { id: 'titres', on: /(?<![\p{L}])(umoa-titres|bons? du trésor|adjudication|obligations? du trésor|marché (?:financier )?régional|emprunt obligataire)(?![\p{L}])/iu,
    any: { title: 'Un appel au marché régional', effects: [good('Banques et assureurs', 'Un placement en FCFA, sans risque de change.'), watch('Entreprises', "Plus les banques prêtent aux États, moins il reste d'argent pour le crédit privé.")] } },
  { id: 'bailleur', on: /(?<![\p{L}])(banque mondiale|bad|boad|bidc|bid|badea|itfc|afreximbank|afd|sfi|banque islamique de développement|banque africaine de développement)(?![\p{L}])/iu, and: /prêt|financement|millions?|milliards?|accord|décaisse|appu/iu,
    any: { title: 'Un financement de bailleur', effects: [good("L'emprunteur", 'Souvent un taux plus doux et une durée plus longue que sur les marchés.'), watch('Dette', "Si c'est un prêt, il s'ajoute à la dette. En dollars, il apporte aussi un risque de change."), watch('Exécution', "Un montant annoncé n'est pas un montant décaissé.")] } },
  { id: 'fmi', on: /(?<![\p{L}])(fmi|fonds monétaire international)(?![\p{L}])/iu,
    any: { title: 'Ce que pèse un accord avec le FMI', effects: [good("Crédibilité de l'État", 'Un programme suivi rassure les autres prêteurs et peut débloquer leurs financements.'), watch('Ménages et entreprises', 'Les conditions touchent souvent les impôts, les subventions et les dépenses publiques.')] } },
  { id: 'cima', on: /(?<![\p{L}])cima(?![\p{L}])/iu,
    any: { title: 'Le cadre commun des assureurs', effects: [watch('Assureurs', 'Une règle de la CIMA vaut dans tous ses États membres : capital, provisions, placements.'), watch('Assurés', "Regarde l'effet sur les tarifs et le délai de règlement des sinistres.")] } },
  { id: 'dividende', on: /(?<![\p{L}])dividendes?(?![\p{L}])/iu,
    any: { label: 'Comment le lire', title: 'Un dividende se lit avec le bénéfice', effects: [watch('Actionnaires', 'Compare le dividende au bénéfice par action. Au-delà de 100 %, la société puise dans ses réserves.'), watch('Cours', 'Il baisse en principe du montant du dividende le jour du détachement.')] } },
  { id: 'resultats', on: /(?<![\p{L}])(résultat net|bénéfices? nets?|chiffre d['’]affaires|marges?|ventes)(?![\p{L}])/iu,
    any: { label: 'Comment le lire', title: "Des résultats d'entreprise", effects: [watch('Activité et bénéfice', 'Si le bénéfice monte moins vite que les ventes, les coûts mangent la marge.'), watch('Trésorerie', "Un bénéfice n'est pas du cash : regarde les créances clients et la dette.")] } },
  { id: 'seance', on: /(?<![\p{L}])brvm(?![\p{L}])/iu, and: /séance|composite|indice|capitalisation|semaine/iu,
    any: { label: 'Comment le lire', title: 'Une séance à la BRVM', effects: [watch('Les volumes', "Sur un marché peu liquide, peu d'échanges suffisent à faire bouger un cours."), watch('Les indices', 'Une ou deux grosses capitalisations peuvent tirer tout l’indice.')] } },
  { id: 'primes', on: /(?<![\p{L}])(primes? d['’]assurances?|assurances?|assureurs?)(?![\p{L}])/iu, and: /primes?|marché|chiffre d['’]affaires/iu,
    any: { label: 'Comment le lire', title: "Un marché d'assurance", effects: [watch('Primes', 'Elles mesurent la taille du marché, pas sa rentabilité.'), watch('Sinistralité', 'Compare les sinistres et les frais aux primes : au-delà de 100 %, l’assurance pure perd de l’argent.')] } },
  { id: 'pme', on: /(?<![\p{L}])(pme|tpe|microfinance|sfd|inclusion financière|entrepreneures?)(?![\p{L}])/iu, and: /financ|crédit|prêt|fonds|garantie|milliards?|millions?/iu,
    any: { title: 'Du crédit pour les petites entreprises', effects: [good('Petites entreprises', "Plus d'argent disponible pour le stock, l'équipement et l'embauche."), watch('Coût du crédit', 'Dans la microfinance, le taux est souvent plus élevé qu’en banque : petits montants, suivi coûteux.'), watch('Prêteurs', 'Prêter vite à beaucoup de monde peut faire monter les impayés.')] } },
  { id: 'inflation', on: /(?<![\p{L}])(inflation|pouvoir d['’]achat|vie chère)(?![\p{L}])/iu,
    any: { title: 'Des prix qui bougent', effects: [bad('Ménages', 'Quand les prix montent plus vite que les revenus, le même salaire achète moins.'), watch('Banques centrales', 'Une inflation qui dure pousse à relever les taux, donc à renchérir le crédit.'), watch('Épargne', 'Un placement qui rapporte moins que l’inflation perd de la valeur.')] } },
  { id: 'transformation', on: /(?<![\p{L}])(transformation locale|usine de (?:broyage|transformation)|broyage|raffinage)(?![\p{L}])/iu,
    any: { title: 'Transformer sur place', effects: [good('Valeur ajoutée', 'Vendre un produit transformé rapporte plus que la matière brute, avec des emplois ici.'), watch('Rentabilité', "Elle dépend du prix de l'énergie, du crédit de campagne et de l'accès à la matière première.")] } },
  { id: 'douane', on: /droits de douane|guerre commerciale|trêve commerciale/iu,
    any: { title: 'Des droits de douane en jeu', effects: [watch('Exportateurs', 'Une taxe à l’entrée d’un grand marché réduit la demande ou la marge.'), watch('Matières premières', 'Moins de commerce mondial pèse souvent sur les cours.')] } },
  { id: 'rachat', on: /(?<![\p{L}])(rachète|rachat|acquisition|acquiert|opa|fusion)(?![\p{L}])/iu, not: /rachat d['’](actions|obligations)/iu,
    any: { label: 'Comment le lire', title: 'Trois questions devant un rachat', effects: [watch('Le prix', 'Combien de fois le bénéfice annuel de la cible ?'), watch('Le financement', "S'il passe par la dette, l'effet de levier et le risque augmentent."), watch('La suite', 'Les économies promises sont-elles chiffrées et datées ?')] } },
];

export function findImpact(title, excerpt) {
  const text = `${title}. ${excerpt}`;
  for (const r of RULES) {
    if (!r.on.test(title) && !(r.any && r.on.test(excerpt))) continue;
    if (r.and && !r.and.test(text)) continue;
    if (r.not?.test(text)) continue;
    const dir = r.any ? 'any' : direction(title);
    if (!r[dir]) continue;
    const { why, next, ref } = WHY[r.id];
    return { id: r.id, ...r[dir], why: typeof why === 'string' ? why : why[dir], next, ref };
  }
  return null;
}

// La raison et la suite données par l'article lui-même, citées mot pour mot.
const CAUSE = /(?<!\p{L})(en raison d|à cause d|grâce à|afin d|vis(?:e|ent|ant) à|dans le but d|s['’]expliqu|face (?:à (?:la |l['’]|une )|au |aux )(?:hausse|remontée|baisse|recul|crise|pénurie|manque|besoins?|inflation|explosion|ralentissement|concurrence)|dans un contexte|pour (?:financer|soutenir|réduire|renforcer|faciliter|éviter|accroître|améliorer|moderniser|sécuriser|relancer)|l['’]objectif)/iu;
const RESULT = /(?<!\p{L})(permettra|permettrait|devrait|devraient|pourrait|pourraient|entraîn|conséquence|se tradui|d['’]ici (?:à )?20\d\d|va (?:permettre|créer|réduire))/iu;
export function quotes(body, title = '') {
  // On ne coupe pas après « M. », « Dr. » ou une initiale.
  // La raison se trouve presque toujours dans les premières phrases ; plus loin, on cite à côté du sujet.
  const sentences = body.slice(0, 1300).split(/(?<=\p{Ll}{2}[.!?]|\d[.!?]|[»)][.!?]|[.!?]\s?»)\s+(?=[«"\p{Lu}])/u).map((s) => s.trim());
  const usable = sentences.filter((s) => s.length >= 45 && s.length <= 330 && /[.!?»]$/.test(s) && !/(\.\.\.|…)$/.test(s) && s !== title && !/(?:\p{Lu}{2,}\s+){3}/u.test(s));
  const why = usable.find((s) => CAUSE.test(s)) ?? null;
  const then = usable.find((s) => s !== why && RESULT.test(s)) ?? null;
  return why || then ? { why, then } : null;
}
