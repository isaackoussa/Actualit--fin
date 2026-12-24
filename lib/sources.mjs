// Les flux lus par l'app. Pour ajouter une source : une ligne ici, puis `npm run sources`.
// general: true = média généraliste, on ne garde que les articles qui parlent de finance.
// zone = zone par défaut quand le texte ne cite aucun pays.
export const SOURCES = [
  { id: 'financialafrik', name: 'Financial Afrik', url: 'https://www.financialafrik.com/feed/', zone: 'afrique' },
  { id: 'ecofin', name: 'Agence Ecofin', url: 'https://www.agenceecofin.com/component/obrss/agence-large-rss', zone: 'afrique', general: true },
  { id: 'sika', name: 'Sika Finance', url: 'https://www.sikafinance.com/rss/actualites_bourse_brvm', zone: 'uemoa', general: true },
  { id: 'abidjan', name: 'Abidjan.net', url: 'https://news.abidjan.net/rss/economie.xml', zone: 'ci', general: true },
  { id: 'rfi', name: 'RFI Économie', url: 'https://www.rfi.fr/fr/%C3%A9conomie/rss', zone: 'monde', general: true },
  { id: 'lemonde', name: 'Le Monde Économie', url: 'https://www.lemonde.fr/economie/rss_full.xml', zone: 'monde', general: true },
  { id: 'france24', name: 'France 24 Éco', url: 'https://www.france24.com/fr/%C3%A9co-tech/rss', zone: 'monde', general: true },
];
