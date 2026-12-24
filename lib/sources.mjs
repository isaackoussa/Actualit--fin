// Les médias lus par l'app. Pour en ajouter un : une entrée ici, puis `npm run sources`.
// general: true = on ne garde que les articles qui parlent de finance.
// strict: true = et seulement si le titre lui-même en parle.
// zone = zone par défaut quand le texte ne cite aucun pays.
// country = le flux ne parle que de ce pays. days = combien de jours on garde ses articles (10 sinon).
// about = ce que ce média apporte, affiché sur la page Médias.
const AA = (slug, country) => { const url = `https://fr.allafrica.com/tools/headlines/rdf/${slug}/headlines.rdf`; return country ? { url, country } : url; };

export const SOURCES = [
  { name: 'BCEAO', site: 'https://www.bceao.int/fr', zone: 'uemoa', days: 90, about: 'La banque centrale des huit pays de l’UMOA : communiqués, taux, appels d’offres. Source officielle.', urls: ['https://www.bceao.int/fr/rss.xml'] },
  { name: 'BRVM', site: 'https://www.brvm.org/fr', zone: 'uemoa', days: 90, about: 'La bourse commune de l’UMOA, à Abidjan : annonces et entrées en bourse. Source officielle.', urls: ['https://www.brvm.org/fr/rss.xml'] },
  { name: 'Sika Finance', site: 'https://www.sikafinance.com', zone: 'uemoa', general: true, about: 'La BRVM au quotidien, les résultats des sociétés cotées et la finance de l’UEMOA.', urls: ['https://www.sikafinance.com/rss/actualites_bourse_brvm'] },
  { name: 'Financial Afrik', site: 'https://www.financialafrik.com', zone: 'afrique', about: 'Banques, assurances, marchés, notations Bloomfield et montages financiers en Afrique.', urls: ['https://www.financialafrik.com/feed/', ...['bloomfield', 'titrisation', 'syndiqué', 'financement structuré'].map((q) => `https://www.financialafrik.com/?s=${encodeURIComponent(q)}&feed=rss2`)] },
  { name: 'Abidjan.net', site: 'https://news.abidjan.net', zone: 'ci', general: true, about: 'L’économie ivoirienne : gouvernement, filières, entreprises.', urls: ['https://news.abidjan.net/rss/economie.xml'] },
  { name: 'Agence Ecofin', site: 'https://www.agenceecofin.com', zone: 'afrique', general: true, about: 'Les secteurs africains en bref : finance, mines, énergie, agriculture, télécoms.', urls: ['https://www.agenceecofin.com/component/obrss/agence-large-rss'] },
  { name: 'Togo First', site: 'https://www.togofirst.com/fr', zone: 'uemoa', general: true, about: 'L’économie togolaise : finances publiques, projets, entreprises.', urls: ['https://www.togofirst.com/fr/rss-fr'] },
  { name: 'LeFaso.net', site: 'https://lefaso.net', zone: 'uemoa', general: true, about: 'L’économie du Burkina Faso : budget, Trésor, entreprises.', urls: ['https://lefaso.net/spip.php?page=backend&id_rubrique=3'] },
  { name: 'Lejecos', site: 'https://www.lejecos.com', zone: 'uemoa', general: true, about: 'Le Journal de l’économie sénégalaise : dette, titrisation, notations.', urls: ['https://www.lejecos.com/xml/syndication.rss'] },
  { name: 'Investir au Cameroun', site: 'https://www.investiraucameroun.com', zone: 'afrique', general: true, about: 'Banques, budget et entreprises au Cameroun et dans la Cemac.', urls: ['https://www.investiraucameroun.com/index.php/component/obrss/fullrss'] },
  { name: 'Jeune Afrique', site: 'https://www.jeuneafrique.com', zone: 'afrique', general: true, about: 'Politique et économie du continent, vues de haut.', urls: ['https://www.jeuneafrique.com/feed/'] },
  { name: 'allAfrica', site: 'https://fr.allafrica.com', zone: 'afrique', general: true, strict: true, about: 'Reprend des articles de nombreux journaux africains, pays par pays : les huit pays de l’UMOA et toutes les régions du continent.',
    urls: [...['business', 'banking', 'debt', 'investment', 'currencies', 'commodities', 'centralafrica', 'northafrica', 'eastafrica', 'southernafrica'].map((s) => AA(s)),
      ...[['cotedivoire', 'ci'], ['senegal', 'sn'], ['mali', 'ml'], ['burkinafaso', 'bf'], ['benin', 'bj'], ['togo', 'tg'], ['niger', 'ne'], ['guineabissau', 'gw'], ['nigeria', 'ng'], ['ghana', 'gh'], ['guinea', 'gn']].map(([s, c]) => AA(s, c))] },
  { name: 'Investing.com', site: 'https://fr.investing.com', zone: 'monde', general: true, about: 'Banques centrales, bourses mondiales et grandes entreprises.', urls: ['https://fr.investing.com/rss/news_14.rss', 'https://fr.investing.com/rss/news_25.rss'] },
  { name: 'France 24', site: 'https://www.france24.com/fr', zone: 'monde', general: true, about: 'L’économie mondiale expliquée au grand public.', urls: ['https://www.france24.com/fr/%C3%A9co-tech/rss'] },
  { name: 'RFI', site: 'https://www.rfi.fr', zone: 'monde', general: true, about: 'L’économie mondiale, avec un regard sur l’Afrique.', urls: ['https://www.rfi.fr/fr/%C3%A9conomie/rss'] },
  { name: 'Le Monde', site: 'https://www.lemonde.fr', zone: 'monde', general: true, about: 'Économie et grandes entreprises, surtout en France et en Europe.', urls: ['https://www.lemonde.fr/economie/rss_full.xml'] },
];
