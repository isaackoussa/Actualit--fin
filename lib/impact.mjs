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
  { id: 'cima', on: /(?<![\p{L}])cima(?![\p{L}])/iu,
    any: { title: 'Le cadre commun des assureurs', effects: [watch('Assureurs', 'Une règle de la CIMA vaut dans tous ses États membres : capital, provisions, placements.'), watch('Assurés', "Regarde l'effet sur les tarifs et le délai de règlement des sinistres.")] } },
  { id: 'dividende', on: /(?<![\p{L}])dividendes?(?![\p{L}])/iu,
    any: { label: 'Comment le lire', title: 'Un dividende se lit avec le bénéfice', effects: [watch('Actionnaires', 'Compare le dividende au bénéfice par action. Au-delà de 100 %, la société puise dans ses réserves.'), watch('Cours', 'Il baisse en principe du montant du dividende le jour du détachement.')] } },
  { id: 'rachat', on: /(?<![\p{L}])(rachète|rachat|acquisition|acquiert|opa|fusion)(?![\p{L}])/iu, not: /rachat d['’](actions|obligations)/iu,
    any: { label: 'Comment le lire', title: 'Trois questions devant un rachat', effects: [watch('Le prix', 'Combien de fois le bénéfice annuel de la cible ?'), watch('Le financement', "S'il passe par la dette, l'effet de levier et le risque augmentent."), watch('La suite', 'Les économies promises sont-elles chiffrées et datées ?')] } },
];

export function findImpact(title, excerpt) {
  const text = `${title}. ${excerpt}`;
  for (const r of RULES) {
    if (!r.on.test(title) && !(r.any && r.on.test(excerpt))) continue;
    if (r.and && !r.and.test(text)) continue;
    if (r.not?.test(text)) continue;
    const hit = r.any ?? r[direction(title)];
    if (hit) return { id: r.id, ...hit };
  }
  return null;
}
