const L = '(?<![\\p{L}\\d])', R = '(?![\\p{L}\\d])';
const re = (words) => new RegExp(`${L}(?:${words})${R}`, 'iu');

const PLACES = [
  ['ci', re("c[ôo]te d['’]ivoire|ivoirien(?:ne)?s?|abidjan|yamoussoukro|san[- ]pedro|bouak[ée]")],
  ['uemoa', re("uemoa|umoa|bceao|brvm|amf-umoa|crepmf|s[ée]n[ée]gal|s[ée]n[ée]galais(?:es?)?|dakar|mali|maliens?|malienne|bamako|burkina(?: faso)?|burkinab[èée]s?|ouagadougou|b[ée]nin|b[ée]ninois(?:es?)?|cotonou|togo|togolais(?:es?)?|lom[ée]|niger|nig[ée]rien(?:ne)?s?|niamey|guin[ée]e[- ]bissau|bissau|boad")],
  ['ao', re("cedeao|afrique de l['’]ouest|ouest[- ]africain(?:e?s?)|nig[ée]ria|nig[ée]rian(?:e?s?)|lagos|abuja|naira|ghana|ghan[ée]en(?:ne)?s?|accra|c[ée]di|guin[ée]e(?![- ](?:[ée]quatoriale|bissau))|guin[ée]en(?:ne)?s?|conakry|lib[ée]ria|sierra leone|gambie|cap[- ]vert")],
  ['afrique', re("afrique|africain(?:e?s?)|afreximbank|bad|cemac|beac|maroc|marocain(?:e?s?)|cameroun|gabon(?:ais(?:es?)?)?|congo(?:lais(?:es?)?)?|rdc|madagascar|mozambique|kenya|[ée]gypte|tunisie|alg[ée]rie|[ée]thiopie|rwanda|tanzanie|ouganda|angola|zambie|johannesburg|nairobi|casablanca")],
];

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

export function classify({ title, excerpt }, source) {
  const both = `${title} . ${excerpt}`;
  const zone = PLACES.find(([, r]) => r.test(title))?.[0] ?? PLACES.find(([, r]) => r.test(excerpt))?.[0] ?? source.zone;
  const inTitle = THEMES.filter(([, r]) => r.test(title)).map(([k]) => k);
  const all = THEMES.filter(([, r]) => r.test(both)).map(([k]) => k);
  return { zone, themes: [...new Set([...inTitle, ...all])], titled: inTitle.length > 0, relevant: !source.general || all.length > 0 };
}
