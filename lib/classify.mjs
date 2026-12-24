import { COUNTRIES } from '../public/countries.js';

const L = '(?<![\\p{L}\\d])', R = '(?![\\p{L}\\d])';
const re = (words) => new RegExp(`${L}(?:${words})${R}`, 'iu');

// Mots qui désignent une zone sans nommer un pays.
const AREAS = [
  ['uemoa', re("uemoa|umoa|bceao|brvm|amf-umoa|umoa-titres|crepmf|boad|franc cfa ouest")],
  ['ao', re("cedeao|bidc|afrique de l['’]ouest|ouest[- ]africain(?:e?s?)|aes")],
  ['afrique', re("afrique|africain(?:e?s?)|afreximbank|bad|cemac|beac|bdeac|bvmac")],
];
const PLACES = COUNTRIES.map(([code, , region, words]) => [code, region, re(words)]);
const zoneOf = (region, code) => (code === 'ci' ? 'ci' : region === 'umoa' ? 'uemoa' : region === 'ouest' ? 'ao' : 'afrique');
const ORDER = ['ci', 'uemoa', 'ao', 'afrique'];

// Pays et zone d'un texte. Si plusieurs pays sont cités, la zone la plus proche d'Abidjan l'emporte.
function locate(text) {
  const found = PLACES.filter(([, , r]) => r.test(text));
  const zones = [...found.map(([code, region]) => zoneOf(region, code)), ...AREAS.filter(([, r]) => r.test(text)).map(([z]) => z)];
  return { countries: found.map(([code]) => code).slice(0, 4), zone: ORDER.find((z) => zones.includes(z)) ?? null };
}

export const THEMES = [
  ['gros-coup', re("rach[èe]te(?:r|nt)?|rachat|acquiert|acqu[ée]rir|acquisition|fusion(?:ne|ner)?|opa|introduction en bourse|entr[ée]e en bourse|ipo|lev[ée]es? de fonds|prise de participation|c[èe]de sa|cession")],
  ['assurance', re("assurances?|assureurs?|r[ée]assurances?|r[ée]assureurs?|cima|cica-re|sinistres?|mutuelles?")],
  ['bourse', re("brvm|bourse|boursi[èe]re?s?|dividendes?|actionnaires?|wall street|cac 40|nasdaq|dow jones|capitalisation|amf-umoa|opcvm|sgi")],
  ['dette', re("eurobonds?|obligations?|obligataires?|bons? du tr[ée]sor|tr[ée]sor public|adjudication|dette|emprunts?|umoa-titres|fmi|notation|moody['’]s|fitch|bloomfield|d[ée]ficit")],
  ['monnaie', re("bceao|bce|fed|r[ée]serve f[ée]d[ée]rale|banques? centrales?|taux directeurs?|taux d['’]int[ée]r[êe]t|inflation|franc cfa|dollar|euro|naira|c[ée]di|devises?|eco")],
  ['banque', re("banques?|bancaires?|cr[ée]dits?|microfinance|sfd|inclusion financi[èe]re|fintechs?|mobile money|paiements?|boad|bad|afreximbank|ecobank|pr[êe]ts?|bancarisation")],
  ['matieres', re("cacao|caf[ée]|coton|anacarde|cajou|h[ée]v[ée]a|caoutchouc|p[ée]trole|p[ée]troli[eè]re?s?|brent|gaz|(?:l['’]|d['’]|en )or|cobalt|cuivre|mines?|mini[èe]re?s?|lithium|huile de palme|mati[èe]res premi[èe]res")],
  ['entreprises', re("chiffre d['’]affaires|b[ée]n[ée]fices?|r[ée]sultat net|ventes|marges?|investi(?:t|r|ssements?|sseurs?)|entreprises?|pme|start-?ups?|croissance|pib|budget|fiscalit[ée]|imp[ôo]ts?|commerce|exportations?|douanes?")],
];

const DIGEST = /^(?:.{0,40}: )?revue de presse/iu;

export function classify({ title, excerpt, country }, source) {
  const both = `${title} . ${excerpt}`;
  // Le flux d'un pays ne répète pas toujours son nom dans le titre : on se fie alors au flux.
  const feed = COUNTRIES.find(([code]) => code === country);
  const place = [locate(title), feed && { countries: [country], zone: zoneOf(feed[2], country) }, locate(excerpt)].find((p) => p?.zone) ?? { countries: [], zone: source.zone };
  const inTitle = THEMES.filter(([, r]) => r.test(title)).map(([k]) => k);
  const all = THEMES.filter(([, r]) => r.test(both)).map(([k]) => k);
  // Les flux d'un pays entier (ou d'un média « strict ») parlent de tout : là, c'est le titre qui doit parler de finance.
  const relevant = !DIGEST.test(title) && (!source.general || (source.strict || country ? inTitle : all).length > 0);
  return { zone: place.zone, countries: place.countries, themes: [...new Set([...inTitle, ...all])], titled: inTitle.length > 0, relevant };
}
