# Actualité Fin

L'actualité financière de Côte d'Ivoire, d'Afrique de l'Ouest et du monde. Pour chaque nouvelle importante : pourquoi, les conséquences possibles, la suite à surveiller, les sources et le montant en FCFA.

## Rubriques

- **À la une** : cinq nouvelles choisies chaque jour, l'Afrique de l'Ouest d'abord, avec les derniers montages et les dernières notations.
- **Montages** : titrisations, prêts syndiqués, sukuk, financements de projet, garanties, obligations… avec montant en FCFA, taux et durée quand l'article les donne, et le mode d'emploi de chaque type. Dix-huit mois.
- **Notations** : Bloomfield, Moody's, Fitch, S&P, GCR, Agusto. Dix-huit mois.
- **Le fil** : les dix derniers jours, ou un mois entier (le mois en cours et les quatre précédents).
- **Tri** (`public/tri.js`) : chaque nouvelle reçoit des points ; l'essentiel commence à 3. Il décide de la une, du fil et des notifications. Le reste se lit dans « Tout ».
- **Alertes** : une notification à chaque nouvelle importante, sans réglage. Au-delà de six d'un coup, les plus anciennes sont regroupées.
- **Plus** : plus gros montants, convertisseur FCFA, articles gardés, alertes, médias lus, compte.

## Mise en ligne sur Netlify

1. Netlify → **Add new project → Import an existing project → GitHub**, choisir ce dépôt.
2. Garder les réglages proposés (ils viennent de `netlify.toml`) et déployer.

3. **Activer l'entrée par e-mail, sinon personne ne peut entrer** : projet → **Identity** → **Enable Identity**. Dans *Registration*, choisir *Open* (tout le monde peut s'inscrire avec un e-mail confirmé) ou *Invite only* (seulement les adresses que tu invites). La liste des comptes est au même endroit.

Aucune clé à fournir : celles des notifications sont créées au premier usage et rangées dans Netlify Blobs. Ne pas effacer l'espace `notifications`, sinon les appareils devront être réabonnés. Les tâches programmées (collecte toutes les 30 minutes, notifications tous les quarts d'heure) ne tournent que sur le site en production, pas sur les aperçus.

**iPhone et iPad** : les notifications demandent d'ajouter d'abord l'app à l'écran d'accueil.

## Travailler dessus

```
npm install
npm run demo      # nouvelles inventées, sans réseau
npm run dev       # vrais flux
npm run sources   # teste chaque source
npm run archive   # reconstruit data/archive.json (à faire une fois)
npm test
```

## Fichiers

- `lib/sources.mjs` : les flux lus. **Ajouter un média = ajouter une entrée.**
- `lib/feed.mjs` : lecture des flux RSS et Atom
- `lib/classify.mjs` : zones et thèmes, par mots-clés
- `lib/money.mjs` : montants repérés et convertis
- `lib/impact.mjs` : quelle explication pour quelle nouvelle, et les phrases citées de l'article
- `lib/why.mjs` : le pourquoi, la suite à surveiller et la référence officielle
- `lib/structure.mjs`, `public/kinds.js` : types de financement, taux, durée, explications
- `lib/ratings.mjs` : agence, note, sens et perspective
- `lib/archive.mjs`, `data/archive.json` : l'historique, complété à chaque collecte
- `lib/guard.mjs` : refuse toute demande sans compte
- `src/identity.js` : connexion, assemblée dans `public/identity.js` par `npm run build`
- `public/motion.js` : les mouvements (coupés si l'appareil demande moins d'animations)
- `scripts/mock-identity.mjs` : faux service de connexion en local, le lien de l'e-mail s'affiche dans le terminal
- `lib/snapshot.mjs` : collecte, choix de la une
- `lib/push.mjs` : qui reçoit quelle notification, et quand
- `netlify/functions/` : `news` et `push` (API), `collect` et `notify` (tâches programmées)
- `public/` : l'interface

## Limites connues

- L'entrée protège l'app et ses données en ligne. Ce dépôt est public : `data/archive.json` (titres, extraits, liens) y reste lisible.
- Le flux du site de Bloomfield contenait en décembre 2026 des articles publicitaires de casino : il n'est pas lu. Ses notations viennent de la presse.
- Le tri, les montants et les explications suivent des règles écrites à l'avance, sans IA. Ils peuvent se tromper : l'article d'origine fait foi.
- L'app reprend le titre et un court extrait du flux public de chaque média, avec le lien. Avant une ouverture au grand public, vérifier leurs conditions d'usage.
- Les cours de la BRVM n'y sont pas, faute de licence de réutilisation libre identifiée.
- Taux de change : [Exchange Rate API](https://www.exchangerate-api.com), indicatifs. L'euro suit la parité fixe de 655,957 FCFA.
