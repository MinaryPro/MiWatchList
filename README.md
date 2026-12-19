# MiWatchList 3.0

## Publier sur GitHub Pages

1. Dans la version actuelle, ouvre Réglages → Général et exporte une sauvegarde JSON. Conserve-la sur ton appareil, hors du dépôt.
2. Si tu as utilisé l’assistant de configuration, copie le fichier public site-config.js généré à la place du fichier vide fourni. Place tous les fichiers de cette archive et le dossier assets dans le dossier déjà publié sur GitHub Pages. Garde index.html au même emplacement et publie le tout dans un seul commit.
3. Ouvre MiWatchList en ligne après publication. Accepte la mise à jour ou ouvre Réglages → App → Rechercher des mises à jour. Si besoin, ferme toutes les fenêtres et tous les onglets MiWatchList après téléchargement, puis rouvre l’application.
4. Dans Réglages → App, vérifie que la version est 3.0 et que le mode hors connexion est disponible. L’installation existante reste valable.

## Comptes et services en 3.0

Sur un site configuré, ouvre Mon profil → Se connecter ou créer un compte, ou Réglages → Cloud. Utilise ton e-mail, ou Google si le site le propose. Un lien de vérification est envoyé pour les nouveaux comptes par e-mail. Pour les services partagés, ouvre ce lien et confirme avec « J’ai vérifié mon adresse ». Le bouton « Mot de passe oublié ? » envoie un lien de réinitialisation.

Tu as déjà un compte par e-mail ? Conserve le même projet Firebase et connecte-toi comme d’habitude. Vérifie ta bibliothèque, puis ouvre Réglages → Cloud → Associer Google. Confirme ton mot de passe avant de choisir le compte Google. L’association conserve l’identifiant du compte. Deux comptes déjà distincts ne fusionnent pas automatiquement.

Le mode local et chaque compte ont des bibliothèques séparées. Exporte ta bibliothèque locale avant la connexion si tu souhaites la transférer. Importe le fichier sur le compte de destination et vérifie l’aperçu. Choisis « Fusionner » pour conserver les titres existants. La déconnexion conserve une copie sur l’appareil pour le mode hors connexion. Sur un ordinateur partagé, privilégie un profil de navigateur personnel.

Dans Réglages → Services, consulte les services inclus pour les comptes vérifiés. Les autres services peuvent utiliser des clés personnelles sur chaque navigateur. Si aucun service partagé n’est activé, cet onglet porte le nom « Clés API ». Les livres et les animés sont accessibles sans clé personnelle. Les recherches, identifiants de fiches et paramètres nécessaires passent par le serveur pour les services partagés. Une limite atteinte ou une interruption de service peut temporairement réduire les résultats.

### Si tu gères le site

Le fichier site-config.js fourni est volontairement vide. Sans configuration commune, le site garde le fonctionnement individuel des versions précédentes. Pour activer les comptes d’un même projet et Google, ouvre Configurer.html dans l’archive d’administration après lecture de LIRE-EN-PREMIER.txt. Conserve une copie de ton site-config.js public et réutilise-la à chaque mise à jour. Il ne doit contenir aucune clé TMDB, RAWG ou YouTube.

Chaque compte doit avoir accès uniquement à ses propres chemins users/<uid>/library et users/<uid>/profile. Les règles de Realtime Database et le serveur facultatif sont fournis séparément. N’ajoute au dépôt public ni l’archive d’administration, ni des sauvegardes, ni des secrets. L’activation de la fonction de partage de clés nécessite un projet Firebase sur le forfait Blaze, avec frais possibles. Ne change pas de projet ou d’adresse du site sans préparer une migration.

### Sauvegardes

Réglages → Général → « Exporter mes titres et mon profil » crée un fichier JSON version 3 avec les titres, les listes, le profil, sa photo éventuelle et les préférences d’interface. Les clés API, le mot de passe, les jetons de connexion, les rappels locaux, les historiques de restauration et la corbeille restent exclus. Garde ce fichier privé. Son import conserve le profil actuel par défaut. Coche « Restaurer aussi le profil et les préférences du fichier » pour les remplacer. Si la synchronisation du profil est active, ces changements sont aussi envoyés au compte.

Les exports historiques, les sauvegardes automatiques de titres et l’import par collage restent disponibles. L’export avec images tente de conserver les affiches dans le fichier, indépendamment de celui du profil.

## Que regarder ce soir ?

Depuis l’accueil, clique sur « Que regarder ce soir ? ». Tu peux déplacer ou masquer cette rubrique dans Mon profil → Accueil. Dans la bibliothèque, l’icône de lune ouvre la même sélection limitée à tes titres. Sur les petits écrans, ouvre d’abord le menu à trois points.

Choisis où chercher, le format, la durée maximale et éventuellement un abonnement. La sélection propose jusqu’à trois idées. Ouvre une fiche pour consulter le résumé et suivre le titre, ou utilise « Choisis pour moi » pour tirer au sort une idée parmi celles affichées. « Autres idées » poursuit la recherche. Les titres terminés, abandonnés et les séries déjà à jour sont écartés. Le classement tient compte des favoris, des genres, des notes et de la progression.

La limite de temps porte sur le film ou un épisode, selon la fiche. Une série peut avoir des épisodes de durées différentes. Avec une limite active, les durées inconnues ne sont pas retenues. Tu peux saisir ou rectifier la durée dans une fiche de la bibliothèque. Les durées manquantes peuvent être recherchées sur AniList ou TMDB lorsque tu filtres les résultats.

### Disponibilité en France

Les filtres Netflix, Prime Video, Canal+ et Apple TV+ utilisent les offres par abonnement indiquées pour la France par JustWatch via TMDB. Ils nécessitent un identifiant TMDB de film ou de série et un accès TMDB, via le service partagé ou une clé TMDB v3 personnelle. Le filtre ne contrôle pas les droits de ton compte, les saisons exactes ni les options de ton forfait. L’absence de résultat ne prouve pas une indisponibilité. Les titres saisis manuellement et ceux associés uniquement à AniList restent accessibles sans filtre de plateforme.

Dans une fiche compatible, clique sur « Où regarder en France ? » pour distinguer abonnement, location et achat. Le lien fourni par TMDB ouvre le détail des offres quand il est disponible. Les résultats sont conservés jusqu’à douze heures sur cet appareil. La recherche interroge au maximum douze fiches TMDB par lot, avec au plus trois demandes simultanées. Les requêtes transmettent les identifiants nécessaires, sans envoyer tes favoris, tes notes ni ton historique. Sans Internet, les suggestions s’appuient sur les données locales et les informations encore en cache.

## Accueil dynamique

Au premier affichage de l’accueil, MiWatchList affiche immédiatement la sélection intégrée, puis consulte les tendances publiques. L’application interroge AniList pour les animés sans clé personnelle. Pour les films et séries de la semaine, utilise le service TMDB partagé avec un compte vérifié ou ajoute une clé personnelle dans les réglages. La clé personnelle reste dans ton navigateur et sert aux requêtes adressées à TMDB. Garde-la privée.

Les visuels de « À la une » mettent en avant jusqu’à cinq titres. « À découvrir » privilégie les autres titres, en alternant les catégories et en donnant la priorité à ceux qui ne sont pas dans ta bibliothèque. La sélection peut rester identique si les tendances n’ont pas changé. Les résumés TMDB sont demandés en français. Les textes AniList peuvent être en anglais.

La flèche circulaire à droite de « À découvrir » relance les deux sélections. MiWatchList conserve les résultats publics dans le navigateur pendant six heures avant de les demander de nouveau lorsque l’accueil est consulté. Si un service échoue, l’application réutilise ses derniers résultats disponibles ou la sélection intégrée. Sans clé TMDB, les films et séries restent issus de la sélection intégrée. Hors ligne, les deux rubriques utilisent les titres et affiches fournis avec l’application.

### Choisir le mode de sélection

Clique sur ton avatar puis sur Accueil. Dans « À la une et À découvrir », choisis un mode et enregistre.

- **Tendances** utilise les classements des services disponibles. C’est le réglage initial.
- **Pour moi** classe les titres de chaque catégorie en fonction des genres de tes favoris, de tes notes et de tes titres terminés ou abandonnés. Le classement se fait dans le navigateur. Les requêtes de tendances ne contiennent ni ta bibliothèque ni tes notes. Sans historique ou sans genres renseignés, le résultat peut ressembler aux tendances.
- **Intégrée** conserve la sélection fournie avec MiWatchList. Ces rubriques ne sollicitent alors aucune API.

Pour publier cette version, conserve notamment les fichiers discovery.js et tonight.js à côté de index.html.

## Calendrier des sorties

Ouvre Calendrier dans la barre de navigation. Choisis Mois ou Semaine, puis les flèches pour changer de période. Les points indiquent les jours avec des sorties. Un clic sur une date filtre les résultats. Un second clic réaffiche toute la période. Tu peux filtrer les sorties par catégorie ou par favoris et ouvrir les fiches directement.

### Remplir le calendrier

- Clique sur la flèche circulaire pour actualiser les sorties. La cloche ouvre Sources et rappels. Tu peux y activer une vérification automatique des données de plus de douze heures au démarrage ou lorsque l’application est visible.
- AniList fournit le prochain épisode annoncé des animés associés à un identifiant AniList. Aucune clé personnelle n’est nécessaire. Les horaires sont convertis dans le fuseau horaire de ton appareil.
- TMDB fournit le prochain épisode annoncé des séries et la date de sortie des films associés à un identifiant TMDB. Utilise le service partagé ou une clé personnelle dans les réglages. Ces dates ne garantissent pas la disponibilité en France ou sur une plateforme précise.
- L’actualisation concerne les titres à voir, en cours ou en pause. Le service correspondant reçoit les identifiants des titres compatibles. Une absence de date annoncée ne crée aucun événement. Les données récupérées sont conservées sur cet appareil, séparément par compte. Une erreur de réseau conserve les anciennes dates.
- Pour toute catégorie, clique sur le + du calendrier ou sur « Ajouter une date » dans une fiche. Saisis la date et, si tu le souhaites, une précision. Le crayon permet de la modifier ou de la supprimer. Les dates manuelles suivent le titre dans l’export JSON et dans la synchronisation cloud. Si tu ajoutes aussi une date manuelle à une sortie automatique, les deux restent visibles.

### Rappels et agenda externe

La cloche permet de choisir les rappels dans MiWatchList ou les notifications de l’appareil, avec une heure locale, un délai et une option réservée aux favoris. Les notifications nécessitent l’autorisation du navigateur. Les préférences sont locales. Par défaut, les rappels et l’actualisation automatique sont désactivés.

MiWatchList vérifie les rappels quand la page est visible. Si tu veux être prévenu même après fermeture, affiche les sorties voulues puis clique sur « Exporter en .ics » et importe le fichier dans ton agenda. L’export reprend la période et les filtres visibles. Les alertes futures utilisent le délai et l’heure enregistrés, même si les notifications MiWatchList sont désactivées. Selon ton agenda, tu devras peut-être activer ou recréer ces alertes. L’export est ponctuel et ne se met pas à jour si une date change.

## Personnalisation

Clique sur l’avatar en haut à droite et choisis ton nom, tes initiales, un pictogramme ou une photo. Les photos JPEG, PNG et WebP jusqu’à 12 Mo sont recadrées au centre. Seule une miniature carrée de 256 pixels est conservée dans ce navigateur. Clique sur Enregistrer pour valider ou sur Annuler pour revenir aux réglages précédents.

Les thèmes Auto, Clair, Sombre et OLED sont également accessibles dans Réglages → Général. La taille des affiches s’applique à la grille de la bibliothèque et à la rubrique « À découvrir ». En affichage par lignes, repasse en grille pour profiter des grandes affiches.

Dans Mon profil → Accueil, choisis la page de démarrage et modifie l’ordre des rubriques. Les interrupteurs permettent de les masquer. La rubrique « Reprendre » est affichée uniquement si des titres sont en cours.

En mode local, le profil et les préférences restent dans le navigateur. Avec un compte, ouvre Réglages → Cloud → Synchroniser mon profil pour activer ou suspendre le partage du nom, de la photo, de l’apparence, des rubriques et des catégories. Pour un profil existant avant la mise à jour, active cette option sur ton appareil principal. Sur un appareil neuf relié au site préconfiguré, elle est active par défaut. Les paramètres de notifications restent propres à chaque appareil. Si deux versions d’un profil sont en conflit, choisis celle à garder dans l’onglet Cloud. Désactiver l’option ne supprime pas la copie déjà synchronisée.

## Utilisation

Le site et l’application installée peuvent coexister. Dans un autre navigateur ou profil, connecte ton compte cloud pour retrouver ta collection. Si deux appareils ont modifié la bibliothèque, vérifie la fusion proposée avant de la valider.

Ouvre au moins une fois l’application en ligne sur chaque appareil avant une utilisation hors connexion. Les titres et la progression sont enregistrés localement. Le cloud reprend quand la connexion revient et que l’application est ouverte. Les recherches en ligne et les affiches absentes du cache nécessitent Internet. Le cache des affiches publiques est limité à 350 images admissibles de 1 Mo maximum chacune. Le navigateur peut libérer du stockage. Conserve des sauvegardes JSON.

Pour renouveler les fichiers de l’application, utilise le bouton de Réglages → App. Évite de supprimer les données du site dans le navigateur, qui comprennent aussi les titres locaux et la session.

## Versions suivantes

Publie la nouvelle livraison complète à la même adresse. L’application vérifie les mises à jour à l’ouverture. Choisis « Mettre à jour » ou ferme toutes les fenêtres et tous les onglets MiWatchList après téléchargement. L’option « Plus tard » laisse la version en cours ouverte. Les autres fenêtres déjà ouvertes ne sont pas rechargées de force.

Si tu modifies toi-même le code, attribue à chaque livraison un numéro inédit dans la constante VERSION de sw.js, le titre, le champ appVersion et les paramètres ?v= de index.html. Ajoute les nouveaux fichiers nécessaires hors ligne à files dans sw.js et actualise l’historique dans index.html. Conserve le même chemin, le même identifiant de manifeste et les noms de stockage existants.

L’ouverture directe de index.html depuis un disque ne permet pas d’activer le service worker. Utilise GitHub Pages en HTTPS ou un serveur de développement sur localhost.
