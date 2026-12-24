# Actualité Fin

L'actualité financière de Côte d'Ivoire, d'Afrique de l'Ouest et du monde. Pour chaque nouvelle importante : pourquoi, les conséquences possibles, la suite à surveiller, les sources et le montant en FCFA.

## Rubriques

- **À la une** : cinq nouvelles choisies chaque jour, l'Afrique de l'Ouest d'abord.
- **Le fil** : dix jours d'articles, filtrés par zone, pays, thème, média ou mot.
- **Médias** : la liste des médias lus, leur apport et leur dernier article.
- **Gros coups** : les opérations de plus de 5 milliards de FCFA, classées par taille.
- **FCFA** : convertisseur et taux du jour.
- **Gardés** : les articles mis de côté, lisibles hors connexion (titre et extrait), avec « Me le rappeler ».
- **Alertes** : briefing quotidien à l'heure choisie, très gros coups, thèmes et mots suivis.

## Mise en ligne sur GitHub Pages (gratuit, sans notifications)

1. Dans ce dépôt : **Settings → Pages → Source → GitHub Actions**.
2. **Actions → Actualités → Run workflow** pour la première publication.

Ensuite `.github/workflows/site.yml` relit les médias environ toutes les 30 minutes et republie le site. GitHub arrête ce robot après 60 jours sans activité dans le dépôt : il se réactive dans l'onglet Actions.

## Mise en ligne sur Netlify (avec notifications)

1. Netlify → **Add new project → Import an existing project → GitHub**, choisir ce dépôt.
2. Garder les réglages proposés (ils viennent de `netlify.toml`) et déployer.

Aucune clé à fournir : celles des notifications sont créées au premier usage et rangées dans Netlify Blobs. Ne pas effacer l'espace `notifications`, sinon les appareils devront être réabonnés. Les tâches programmées (collecte toutes les 30 minutes, notifications tous les quarts d'heure) ne tournent que sur le site en production, pas sur les aperçus.

**iPhone et iPad** : les notifications demandent d'ajouter d'abord l'app à l'écran d'accueil.

## Travailler dessus

```
npm install
npm run demo      # nouvelles inventées, sans réseau
npm run dev       # vrais flux
npm run sources   # teste chaque source
npm test
npm run build     # version sans serveur, dans dist/
```

## Fichiers

- `lib/sources.mjs` : les flux lus. **Ajouter un média = ajouter une entrée.**
- `lib/feed.mjs` : lecture des flux RSS et Atom
- `lib/classify.mjs` : zones et thèmes, par mots-clés
- `lib/money.mjs` : montants repérés et convertis
- `lib/impact.mjs` : quelle explication pour quelle nouvelle, et les phrases citées de l'article
- `lib/why.mjs` : le pourquoi, la suite à surveiller et la référence officielle
- `lib/snapshot.mjs` : collecte, choix de la une
- `lib/push.mjs` : qui reçoit quelle notification, et quand
- `netlify/functions/` : `news` et `push` (API), `collect` et `notify` (tâches programmées)
- `public/` : l'interface

## Limites connues

- Le tri, les montants et les explications suivent des règles écrites à l'avance, sans IA. Ils peuvent se tromper : l'article d'origine fait foi.
- L'app reprend le titre et un court extrait du flux public de chaque média, avec le lien. Avant une ouverture au grand public, vérifier leurs conditions d'usage.
- Les cours de la BRVM n'y sont pas, faute de licence de réutilisation libre identifiée.
- Taux de change : [Exchange Rate API](https://www.exchangerate-api.com), indicatifs. L'euro suit la parité fixe de 655,957 FCFA.
