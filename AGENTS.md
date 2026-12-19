# MiWatchList

Application web personnelle et PWA, en français. Dépôt MinaryPro/MiWatchList. GitHub Pages publie la racine de main. Le propriétaire utilise le cloud Firebase sur plusieurs appareils avec environ 300 titres.

## Avant de modifier

- Lire README.md, les modules concernés et les tests existants.
- Préserver les six catégories, les titres et les listes, les exports JSON historiques, le calendrier, le profil, la recherche, les recommandations dynamiques, les raccourcis et les réglages.
- Conserver la sobriété visuelle inspirée d’Apple, les thèmes, les tailles d’affiches, la navigation tactile et clavier, et les préférences.
- Vérifier les écrans iPhone, iPad en portrait et paysage, Mac et PC. Respecter prefers-reduced-motion. Éviter les rendus complets en réponse à un changement de fiche.
- Préserver site-config.js à l'identique sauf demande explicite. Ne pas modifier le projet ou les règles Firebase, les identifiants de stockage, le format cloud ou l’adresse du site sans migration testée et accord du propriétaire.
- Ne jamais publier de secrets, de sauvegardes personnelles, de jetons, ni de clés privées de catalogues. Les tests utilisent uniquement des données fictives et des réponses réseau simulées.
- Toute modification de données doit préserver les sauvegardes, les conflits de synchronisation, les compteurs d’épisodes et la corbeille. Ne pas réduire silencieusement une progression.

## Tests

- Exécuter `python tests/run.py` après installation des dépendances de tests indiquées dans tests/README.md. Les tests vérifient la syntaxe, les références de fichiers, les écrans, les données, le cloud simulé et la migration PWA depuis la version 3.0.
- Ajouter ou mettre à jour les tests portant sur chaque correction. Indiquer clairement les vérifications non effectuées. Les mesures en navigateur automatisé ne garantissent pas la fluidité sur un appareil physique.
- Ne jamais utiliser un compte Firebase réel pendant les tests.

## Livraison

- Pour une nouvelle livraison de l'application, incrémenter ensemble la version dans index.html (titre, appVersion, paramètres de cache) et sw.js. Mettre à jour l'historique et README.md. Vérifier la liste de précache.
- Travailler sur une branche de développement, créer une Pull Request avec le résumé des modifications et résultats des tests. La fusion dans main déclenche la publication. Ne pas fusionner ni publier sans demande explicite du propriétaire.
- Conserver les changements du propriétaire et ne supprimer aucun fichier étranger à la demande.
