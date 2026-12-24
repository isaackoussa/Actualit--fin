// Nouvelles et taux INVENTÉS, pour la démonstration et les tests seulement.
import { refresh } from '../../lib/snapshot.mjs';

const N = [
  ['a', 2, 'La Réserve fédérale abaisse son taux directeur de 0,25 point', "La banque centrale américaine juge que l'inflation ralentit assez pour desserrer un peu le crédit."],
  ['b', 3, "Côte d'Ivoire : le Trésor lève 80 milliards de FCFA sur le marché régional", "L'émission de bons du Trésor a été couverte par les banques de l'Union."],
  ['b', 5, 'La BCEAO maintient son taux directeur inchangé', "Le comité de politique monétaire estime que l'inflation reste dans la cible."],
  ['a', 6, "Un géant de la pharmacie rachète un laboratoire pour 12 milliards d'euros", 'Le rachat sera payé pour moitié par la dette.'],
  ['c', 7, 'Le cours du cacao recule à Londres', 'Les acheteurs attendent les chiffres de broyage du trimestre.'],
  ['c', 9, 'Assurances : la CIMA prépare une réforme du règlement des sinistres', "Le texte concernerait les compagnies de tous les États membres."],
  ['b', 11, 'BRVM : une banque sénégalaise propose un dividende plus élevé', "L'assemblée des actionnaires se prononcera le mois prochain."],
  ['a', 14, "Un fabricant de puces prépare une introduction en bourse à 5 milliards de dollars", "L'opération serait la plus importante de l'année à New York."],
  ['c', 20, 'Nigeria : une fintech lève 40 millions de dollars', 'La levée de fonds doit financer son arrivée au Ghana.'],
  ['b', 26, 'Bénin : un prêt de 60 milliards de FCFA pour les routes', 'La BOAD accorde le financement sur quinze ans.'],
  ['b', 8, 'Côte d’Ivoire : une banque boucle une titrisation de 45 milliards de FCFA', 'Le FCTC porte sur des crédits immobiliers, au taux de 7,25 % sur 7 ans. La banque arrangeuse a placé les parts auprès de huit investisseurs de la région.'],
  ['b', 12, 'Sénégal : un prêt syndiqué de 120 milliards de FCFA pour une centrale solaire', 'Six banques participent. La durée est de 12 ans et le taux de 6,9 %.'],
  ['b', 16, 'Notation : Bloomfield maintient la note A+ d’une compagnie d’assurance', 'L’agence garde une perspective stable et cite des fonds propres solides.'],
  ['c', 22, 'Ghana : Fitch relève la note du pays à B-', 'La perspective est stable après la restructuration de la dette.'],
  ['a', 30, 'Le pétrole recule après la réunion des producteurs', 'Le baril de Brent perd du terrain.'],
  ['c', 50, 'Togo : les crédits aux PME progressent', 'Les banques prêtent davantage au commerce et moins au bâtiment.'],
];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const SOURCES = [{ id: 'a', name: 'Exemple Monde', zone: 'monde' }, { id: 'b', name: 'Exemple Marchés', zone: 'uemoa' }, { id: 'c', name: 'Exemple Afrique', zone: 'afrique' }].map((s) => ({ ...s, site: 'https://exemple.test', about: 'Média inventé pour la démonstration.', urls: [`https://exemple.test/${s.id}`] }));

export async function demoSnapshot(now = Date.now()) {
  const eur = { USD: 1.1, GBP: 0.86, CNY: 7.8, NGN: 1650, GHS: 12.5 };
  const fetchImpl = async (url) => {
    if (url.includes('er-api')) return Response.json({ result: 'success', time_last_update_unix: now / 1000, rates: eur });
    const id = url.split('/').pop();
    return new Response(`<?xml version="1.0"?><rss><channel>${N.filter((n) => n[0] === id).map(([, h, t, d], i) => `<item><title>${esc(t)}</title><description><![CDATA[<p>${d}</p>]]></description><link>https://exemple.test/${id}/${i}</link><pubDate>${new Date(now - h * 36e5).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`);
  };
  const day = new Date(now - 864e5).toISOString().slice(0, 10);
  return { ...(await refresh({ history: [{ day, eur: { ...eur, USD: 1.092, NGN: 1641 } }] }, { now, fetchImpl, sources: SOURCES })), demo: true };
}
