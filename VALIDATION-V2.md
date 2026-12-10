# Tester Cuisine V2

La branche cuisine-v2 contient une application statique. Depuis sa racine, lancer
`python -m http.server 8000` puis ouvrir `http://localhost:8000`. La recette
et les illustrations utilisent les chemins habituels de GitHub Pages.

## Vérification

- `node --test tests/cuisine.test.js` vérifie les calculs avec le catalogue du carnet.
- `python tests/mobile.py` lance le parcours à 360 px avec Playwright et Chromium installés. Le parcours couvre la reprise après rechargement, le transfert des menus, les courses et la navigation hors connexion.
- Le workflow Validation Cuisine V2 teste aussi le schéma familial dans un PostgreSQL temporaire. Le test utilise deux identités et deux foyers.
- Sur Android et iOS, ouvrir une préproduction HTTPS, installer sur l’écran d’accueil, ouvrir une recette puis relancer en mode avion. Vérifier la navigation, la persistance des courses et le partage natif. Les illustrations locales déjà consultées peuvent être disponibles hors ligne.
- Avant publication sur main, relire les résultats et valider sur appareils. Pour changer le contenu du site après publication, incrémenter la version de cache dans sw.js.

## Données et fonctionnement

La liste V1 est reprise au premier démarrage avec ses libellés, ses quantités affichées et ses coches. Les anciens articles sont libres car V1 ne conservait pas les portions. Les achats, les indispensables et le stock confirmé ont des états séparés. Le transfert des menus remplace la précédente sélection issue des menus. Les recettes ajoutées individuellement sont conservées.

Les menus utilisent les fiches suffisamment documentées. Le filtre végétarien se fonde sur une sélection revue du catalogue (003 et 006), à actualiser quand les fiches changent. Les exclusions sont des recherches dans les intitulés d’ingrédients et de plats. Le temps maximum écarte les durées inconnues. Le budget s’appuie sur les coûts par portion renseignés par le foyer. Le stock confirmé conserve la date et l’emplacement déclarés, sans prolonger les durées de conservation.

## Synchronisation familiale à valider avant activation

Le partage de courses envoie du texte. Les autres données restent dans le navigateur. Pour un futur service synchronisé, l’offre Free de Supabase fournit Postgres et Auth, avec des quotas et une possible mise en pause après inactivité. Voir [tarifs](https://supabase.com/pricing) et [accès par ligne](https://supabase.com/docs/guides/database/postgres/row-level-security).

Le prototype famille/schema.sql conserve les tables dans un schéma privé et active les politiques par ligne avec refus par défaut. Les fonctions publiques contrôlent l’identité et les droits. Le propriétaire crée un code aléatoire valable 24 h et à usage unique. Un membre peut lire et modifier son foyer. Chaque écriture indique la révision lue. Un conflit renvoie 40001 et demande une relecture avant de proposer la fusion à l’utilisateur.

Le mode familial reste masqué tant que famille/config.js est vide. En préproduction, appliquer famille/schema.sql sur un projet Supabase Free, activer les comptes e-mail confirmés et renseigner l’URL du projet et sa clé sb_publishable_. Le bouton Foyer permet de créer un compte, créer ou rejoindre un foyer et ouvrir son carnet. Dans le foyer, les modifications sont en mémoire jusqu’au bouton Synchroniser. Les jetons restent en mémoire, une nouvelle connexion renouvelle la session. Le carnet personnel conserve sa sauvegarde locale. Une relecture permet de réunir les rubriques indépendantes et de présenter les valeurs en conflit avant écriture. Tester le parcours complet avec deux comptes confirmés avant ouverture aux proches. Les clés d’administration restent côté serveur. Aucun projet distant n’est provisionné par ce dépôt.
