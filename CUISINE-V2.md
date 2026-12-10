# Cuisine V2 — spécification de lancement

Branche de développement isolée : cuisine-v2. Ne pas modifier recipes.json ni les illustrations dans cette refonte.
- Courses : portions modifiables, agrégation prudente par ingrédient et unité, rayons, articles libres, état acheté distinct du stock.
- Indispensables : sel et poivre par défaut, personnalisables, précochage, masquage, persistance locale.
- Menus : 3/5/7 jours, déjeuner/dîner, portions par repas, verrouillage des choix, optimisation des ingrédients communs et conditionnements configurables. Ne pas annoncer de prix réels sans données.
- Stock : quantités confirmées, dates et emplacement; ne pas transformer automatiquement une prévision en stock réel. Respect des dates et de la chaîne du froid.
- Famille : modèle foyer/membre, invitations, séparation des données, droits par foyer, synchronisation et gestion des conflits. Les données locales ne sont pas synchronisées. Étudier un backend gratuit avec authentification et politiques d'accès côté serveur avant activation. Aucune clé secrète dans GitHub Pages.
- PWA : installation et hors connexion à tester sur Android/iOS.
- Validation : tests des conversions, ingrédients composites, portions, sauvegarde, isolation des foyers, régression du carnet et affichage mobile. Pas de fusion en production avant validation.
- Budget supplémentaire : 0 €. Ne pas activer de service payant.
