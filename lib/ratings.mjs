// Notations financières : quelle agence, quelle note, dans quel sens.
const AGENCIES = [
  ['Bloomfield', /(?<!\p{L})bloo?mm?field(?! review)/iu], ['WARA', /(?<!\p{L})wara(?!\p{L})/iu], ['GCR', /(?<!\p{L})(gcr|global credit rating)/iu],
  ["Moody's", /moody['’]?s/iu], ['Fitch', /(?<!\p{L})fitch(?!\p{L})/iu], ['S&P', /(?<!\p{L})(s ?& ?p|standard (?:and|&|et) poor)/iu], ['Agusto', /(?<!\p{L})agusto(?!\p{L})/iu],
];
const TOPIC = /(?<!\p{L})(notation|notes?|noté[es]*|perspective|rating|dégrad\p{L}*|agences?)(?!\p{L})/iu;
// Une note seule (« A ») n'est retenue qu'avec un signe, un chiffre ou des guillemets : « A » est aussi un mot.
const GRADE = /(?<![\p{L}\d.])(AAA|AA[+-]?|BBB[+-]?|BB[+-]?|CCC[+-]?|CC|A[+-]|B[+-]|Aaa|Aa[123]|Baa[123]|Ba[123]|Caa[123]|A[123]|B[123]|(?<=[«"“(]\s?)[AB](?=\s?[»"”)]))(?:\((?:ci|sn|bj|tg|ml|bf|ne)\))?(?![\p{L}\d])/gu;
const MOVES = [
  ['down', /(?<!\p{L})(abaiss\p{L}*|dégrad\p{L}*|rétrograd\p{L}*|baisse de la note|négative)(?!\p{L})/iu],
  ['up', /(?<!\p{L})(relèv\p{L}*|relev\p{L}*|rehauss\p{L}*|améliore\p{L}*|hisse|passe à)(?!\p{L})/iu],
  ['new', /(?<!\p{L})(attribue\p{L}*|première note|obtient|décroche)(?!\p{L})/iu],
  ['hold', /(?<!\p{L})(maint\p{L}*|confirm\p{L}*|inchangé\p{L}*|affirm\p{L}*|réitère|à nouveau)(?!\p{L})/iu],
];
export const agencyIn = (text) => AGENCIES.find(([, r]) => r.test(text))?.[0] ?? null;

export function rating({ title, excerpt = '', body = '' }) {
  const agency = agencyIn(title) ?? (TOPIC.test(title) ? agencyIn(`${excerpt} ${body.slice(0, 700)}`) : null);
  if (!agency || !(TOPIC.test(title) || /bloomfield|moody|fitch/i.test(title))) return null;
  const text = `${title}. ${body || excerpt}`.replace(/[\u00a0\u202f]/g, ' ').slice(0, 1500);
  const grades = [...new Set([...text.matchAll(GRADE)].map((m) => m[1]))].slice(0, 2);
  const outlook = /perspective[^.]{0,60}?(?:(?:stable|positive|négative)s? à )?(stable|positive|négative)/iu.exec(text)?.[1]?.toLowerCase();
  // Le titre dit le sens ; « à nouveau » passe avant « attribue ».
  const holds = MOVES[3][1].test(title);
  const move = holds ? 'hold' : MOVES.find(([, r]) => r.test(title))?.[0] ?? null;
  return { agency, ...(grades.length ? { grades } : {}), ...(outlook ? { outlook } : {}), ...(move ? { move } : {}) };
}
