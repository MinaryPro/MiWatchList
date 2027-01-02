# MiWatchList 4.0.6

## Mise à jour de ton site GitHub Pages

1. Dans MiWatchList, ouvre Réglages → Général → Sauvegarde et données → « Exporter mes titres et mon profil ». Garde le fichier JSON sur ton appareil, hors du dépôt.
2. Télécharge et décompresse le code de la version 4.0.6. Garde ton fichier site-config.js en place sur GitHub. Il contient la configuration publique du projet qui gère ton compte. Cette livraison l’exclut volontairement.
3. Dans le dossier GitHub où se trouve déjà index.html, choisis « Add file » puis « Upload files ». Glisse le contenu décompressé, y compris le dossier assets, en conservant son arborescence. Laisse les fichiers existants en place et valide l’ensemble en un seul commit. Garde la même adresse GitHub Pages et le même projet Firebase.
4. Après le déploiement, ouvre MiWatchList en ligne puis Réglages → App → Rechercher des mises à jour. Choisis « Mettre à jour ». Au besoin, ferme toutes les fenêtres et tous les onglets MiWatchList après téléchargement, puis rouvre l’application.
5. Vérifie que le numéro 4.0.6 est affiché, que ta bibliothèque est présente sur le bon compte et que le mode hors connexion est disponible. L’identifiant d’installation change en 4.0.4. Suis la procédure Edge ci-dessous pour remplacer l’ancien raccourci. Tu peux conserver la sauvegarde JSON sans la réimporter.

Si tu vois une bibliothèque vide après la mise à jour, vérifie d’abord ton compte, l’adresse du site et la présence de site-config.js à côté de index.html. Évite de remplacer les données avant d’avoir identifié la cause.

## Sauvegardes et sélecteurs en 4.0.6

Ouvre **Réglages → Général → Sauvegarde et données** pour importer un fichier JSON, coller son contenu ou choisir un export. Si ta bibliothèque est vide, « Restaurer une sauvegarde » sur l’accueil ouvre cette section. Le bouton « Importer » dans la bibliothèque vide ouvre directement le sélecteur de fichiers. Vérifie l’aperçu avant de fusionner ou remplacer tes titres.

Les menus suivent le thème de l’application et la couleur d’accent. Les navigateurs compatibles affichent une coche sur le choix actuel. Les autres gardent le menu du système. Dans une fiche, Échap referme d’abord le menu ouvert.

## Réglages en 4.0.5

Les onglets et le bouton de fermeture restent en place pendant le défilement. Sur les fenêtres très basses, toute la fenêtre de réglages peut défiler. Le fond est assombri sans flou. Enregistrer sans modifier les catégories ou les clés de services évite de recalculer la bibliothèque et les suggestions.

## Synchronisation en 4.0.3

La lecture demande la version Firebase (ETag). L’envoi utilise uniquement la condition If-Match, sans demander un deuxième ETag ni une réponse silencieuse. La réponse peut donc contenir la bibliothèque envoyée. Si la version manque, l’application suspend l’envoi. En cas de conflit, aucun envoi forcé ne remplace la version distante.

Si des modifications sont en attente sur plusieurs appareils, exporte une copie privée sur chacun avant la mise à jour. Synchronise un appareil à la fois et vérifie les différences avant de valider une fusion. Si une erreur persiste, copie le diagnostic avant de fermer l’application.

## Diagnostic des envois en 4.0.2

Avant une intervention, exporte une sauvegarde JSON sur chaque appareil ayant des modifications en attente. Garde ces fichiers privés.

Après un échec, ouvre Réglages → App → Diagnostic dans la même fenêtre. Choisis « Copier le diagnostic d’envoi ». Si la copie automatique est indisponible, sélectionne le résumé sous « Envoi vers Firebase ». Ne partage ni la sauvegarde, ni les règles du compte, ni une capture du reste du diagnostic.

Le résumé décrit le dernier envoi de bibliothèque de cette session. Il contient la version, le mode d’ouverture, l’heure UTC, le statut HTTP, une catégorie prédéfinie et, en cas d’échec, la taille du JSON si disponible. Une erreur 400 non reconnue reste indéterminée. Le texte brut du serveur est exclu. Le résumé disparaît au rechargement. Une simple lecture du cloud ne constitue pas un envoi. Le diagnostic ne déclenche aucune requête supplémentaire.

## Recommandations en 4.0.1

« À découvrir », y compris « Pour toi », exclut tous les titres de ta bibliothèque, même hors connexion. Si la sélection est épuisée, la rubrique peut rester vide.

Dans **Mon profil → Accueil**, coche **Inclure les titres déjà vus** puis enregistre pour autoriser les titres terminés dans « Ce soir », les suggestions similaires et « À la une » en mode « Pour moi ». Les titres abandonnés restent exclus de ces recommandations. Ce réglage est désactivé par défaut et reste propre à chaque compte sur ce navigateur. Les tendances générales de « À la une » restent indépendantes de cette préférence.

La comparaison utilise les identifiants par service et par catégorie. À défaut, elle compare les titres normalisés et les variantes disponibles en tenant compte des années connues. Sans référence commune ni variante de titre partagée, certaines traductions peuvent rester indétectables. Le filtrage utilise les données déjà disponibles sur l’appareil.

## Nouveautés de la version 4.0

- Sur l’accueil et dans la bibliothèque sans filtre, « À suivre » regroupe les titres en cours, les séries à jour et les sorties des sept prochains jours, aujourd’hui inclus. Les dates proviennent du calendrier. La flèche à côté d’une sortie ouvre le jour correspondant. « Tout voir » affiche la liste complète du statut choisi.
- Utilise le bouton de progression pour avancer directement. Si les saisons et le total d’épisodes vus divergent, ouvre la fiche et vérifie les chiffres. Confirme le recalcul uniquement si le détail des saisons est correct. Si les données de diffusion sont en retard, tu peux confirmer que tu as vu l’épisode suivant.
- Quand tu ouvres un résultat de ta bibliothèque depuis la loupe, « Retour aux résultats » retrouve la recherche en cours. Sur petit écran, utilise le sélecteur de catégories. Dans une fiche, tu peux maintenant faire défiler le contenu depuis l’image et fermer la fiche en tirant la poignée. « Fermer » enregistre les modifications valides. Le statut « Terminé » reste un choix séparé.
- Lors d’une fusion, les homonymes portant des références distinctes du même catalogue restent séparés. Une sauvegarde de la collection peut aussi contenir uniquement des listes vides. Si une note est hors limites, corrige une copie du JSON puis relance l’import.
- La mise à jour conserve le format des sauvegardes. Une vérification automatique peut éviter de télécharger à nouveau tous les titres. Lorsqu’une modification est envoyée au cloud, la bibliothèque complète est encore transmise.

## Suivi et synchronisation

### Garder son suivi sur plusieurs appareils

Ouvre d’abord la version 4.0.3 sur ton appareil principal connecté. Vérifie le compte, le nombre de titres et la dernière synchronisation. Ferme les autres onglets de l’ancienne version. Avant de modifier quoi que ce soit sur un autre appareil, mets-le à jour et laisse-le aussi se synchroniser. Un ancien appareil peut encore utiliser le comportement de la version précédente.

- **Cloud** — L’application conserve une copie locale du dernier état commun. Si la bibliothèque a changé des deux côtés, utilise « Comparer » dans la notification ou Réglages → Cloud → Synchroniser maintenant. Les notes et la progression peuvent se combiner. Si deux valeurs d’un même groupe divergent, choisis « Cet appareil » ou « Cloud » pour chaque différence. Statut, saisons et compteurs forment un groupe pour garder un suivi cohérent.
- **Suppressions** — Une suppression d’un côté et une modification de l’autre demandent un choix. Une suppression face à une fiche inchangée est reprise dans la fusion. Sans copie commune, les fiches présentes d’un seul côté sont conservées. Si deux fiches partagent le même identifiant de synchronisation, la comparaison s’arrête pour éviter d’en écraser une. Vérifie les doublons.
- **Sauvegardes** — Ouvre une fiche puis « Versions de cette fiche ». Choisis une copie et confirme. Les sept dernières sauvegardes locales de la bibliothèque peuvent servir à restaurer une fiche identifiable. Une nouvelle sauvegarde précède la restauration. Le changement sera synchronisé si tu es connecté.
- **Fermeture imprévue** — Quand une écriture est encore en cours à la fermeture ou au passage en arrière-plan, le navigateur essaie de conserver un brouillon pendant sept jours. Au prochain chargement, l’application peut proposer de le récupérer. Cette aide dépend de l’espace local, de la taille de la fiche et du signal de fermeture. Les brouillons de 1,2 million de caractères ou plus sont exclus. Attends « Enregistré » avant de fermer.

### Suivre les épisodes

1. Dans Calendrier → Sources et rappels, coche « Mettre à jour les saisons et les épisodes des fiches ». Pour une vérification régulière, coche également « Actualiser automatiquement ». Enregistre puis clique sur la flèche circulaire.
2. Les données disponibles sur TMDB et AniList peuvent augmenter les compteurs. Une série terminée peut être surveillée séparément avec l’option dédiée. La mise à jour ne diminue pas le nombre d’épisodes vus. Si tu as seulement un compteur global, les saisons déjà vues ne sont pas déduites arbitrairement.
3. Sélectionne « À jour » quand tu attends la suite. Le bouton +1 peut aussi appliquer ce statut si la diffusion est connue comme en cours et que tu as rattrapé les épisodes disponibles. Une actualisation qui confirme de nouveaux épisodes déjà diffusés peut ramener la fiche dans « En cours ». Le statut « Terminé » reste manuel pour les titres déjà classés comme tels.
4. Dans « Spéciaux, OAV et films », saisis un titre ou un numéro. Coche les compléments vus. Leur compteur reste séparé. Pour un film avec une fiche complète, ajoute-le aussi dans la bibliothèque si tu le souhaites.
5. Pour corriger une référence de film, série ou animé, ouvre « Actualiser la fiche », saisis le numéro TMDB ou AniList puis « Vérifier ». Vérifie le nom, l’année et le découpage des saisons avant de confirmer. L’opération peut modifier résumé, genres, durée, affiche du catalogue et compteurs. Les saisons existantes restent associées par numéro. Des éditions différentes peuvent demander une vérification manuelle.

### Parcourir la bibliothèque

Le clic droit, un appui long ou Maj + F10 sur une carte ouvrent les raccourcis. Sur écran tactile, fais glisser vers le bas la poignée en haut de la fiche pour la fermer. Les modifications valides sont enregistrées. Les onglets mémorisent la position verticale pendant la session. Le réglage système de réduction des animations reste pris en compte.

Au-delà de 320 résultats, les commandes de pagination apparaissent sous la grille. Recherche et filtres portent sur toute la bibliothèque. Vérifie le nombre de titres sélectionnés avant une action groupée sur plusieurs pages.

### Diagnostic et compte personnel

Dans Réglages → App → Diagnostic, vérifie les compteurs, les doublons possibles, les sauvegardes, le cloud, les estimations de stockage et les derniers résultats des services dans cet onglet. Le diagnostic utilise les requêtes déjà effectuées. Une réponse HTTP réussie ne valide pas toutes les données d’un fournisseur. Le journal en mémoire indique des catégories d’incidents sans recopier les URL, les clés ou les titres. Le cache de l’application est mesuré séparément et fait partie du stockage du site.

Réglages → Cloud permet de fermer la session de ce navigateur. Si Firebase confirme un compte par mot de passe, tu peux y demander un lien de réinitialisation. La liste et la révocation des autres sessions ne sont pas disponibles ici.

### Réserver la base à ton seul compte, en option

Aucune modification de Firebase n’est nécessaire pour mettre à jour le site. Cette section concerne uniquement un projet Firebase dédié à ton usage personnel.

- Dans [Firebase Authentication](https://console.firebase.google.com/), vérifie d’abord que ton compte existant fonctionne avec le bon projet. Dans les paramètres d’Authentication, la section des actions utilisateur permet de désactiver la création de comptes par les utilisateurs lorsqu’elle est disponible. Consulte le [guide des utilisateurs Firebase](https://firebase.google.com/docs/auth/users).
- Tu peux aussi masquer le bouton d’inscription en ajoutant la ligne `window.MIWATCHLIST_SITE.solo = true;` à la fin de ton fichier site-config.js déjà configuré. Cette option ne modifie que l’interface.
- Si tu veux aussi limiter les données de Realtime Database à ton identifiant, connecte-toi au bon compte. Ouvre Réglages → App → Diagnostic → « Exporter les règles pour mon compte ». Le fichier contient ton identifiant et reste privé. Ne le dépose pas sur GitHub.
- Ces règles couvrent la bibliothèque et le profil d’un seul utilisateur dans une base MiWatchList dédiée. Elles excluent les autres utilisateurs et les autres chemins. Elles ne protègent ni la page GitHub Pages elle-même ni les services partagés. Si tu utilises déjà des règles personnalisées ou une base commune à plusieurs projets, évite de les remplacer.
- Avant publication éventuelle, sauvegarde les règles actuelles, compare les deux versions et vérifie l’accès avec le simulateur Firebase pour ton identifiant, un autre compte et un visiteur déconnecté. Après publication, vérifie la synchronisation sur chaque appareil. Conserve les anciennes règles pour revenir en arrière si nécessaire. [Conditions de sécurité Realtime Database](https://firebase.google.com/docs/database/security/rules-conditions)

## Les autres fonctions de MiWatchList

- **Fiches** — Ouvre un film, une série ou un animé. Clique sur la distribution pour découvrir les rôles ou les voix. Le bouton de bande-annonce ou de teaser ouvre YouTube dans un nouvel onglet. Le visuel large, les noms et la vidéo dépendent des données disponibles. Pour ces compléments, il faut une fiche avec identifiant AniList pour les animés, ou un identifiant TMDB et une clé TMDB personnelle pour les films et séries. Le serveur partagé de la version 3.0 ne fournit pas ces compléments. Les fiches manuelles restent modifiables.
- **Accueil → À découvrir → Pour toi** — Les favoris, notes, genres et statuts servent à classer les idées sur ton appareil. « Autres idées » fait tourner la sélection. Selon tes services, l’application peut demander des suggestions similaires à partir des identifiants de deux titres à la fois. Elle garde tes notes personnelles sur l’appareil pour ce calcul. Le mode « Intégrée » limite la sélection de l’accueil aux titres fournis avec l’application.
- **Calendrier** — Actualise les sorties puis choisis « À venir sur 90 jours ». Tu peux filtrer les épisodes et les nouvelles saisons. Pour suivre le retour de séries terminées, ouvre « Sources et rappels », coche l’option correspondante, enregistre puis actualise les sorties. Leur statut reste inchangé.
- **Recherche** — Clique sur la loupe ou utilise Ctrl + K sur PC et ⌘ + K sur Mac. La saisie filtre ta bibliothèque. À partir de deux caractères, Entrée ou « Rechercher partout » envoie ta recherche aux services disponibles pour les films, séries, animés, jeux, musiques et livres. Choisis une catégorie pour affiner les résultats. Si un service échoue, les autres résultats restent utilisables.
- **Bibliothèque** — « Filtres avancés » combine genre, source, note personnelle, années et état de la fiche. Les tris incluent la modification, la progression, la durée et la note publique. « Comparer les doublons » signale les identifiants identiques et les titres proches après normalisation dans une même catégorie. Vérifie l’année, l’auteur et la progression avant d’agir. Cette comparaison ne supprime rien.
- **Navigation** — Les transitions entre vues respectent le réglage de réduction des animations de ton appareil. Les commandes de suivi passent avant les suggestions qui peuvent arriver plus tard.
- **Grandes collections** — La grille charge les images progressivement. Le filtrage réutilise les informations des fiches inchangées. Un changement de progression peut déplacer un titre lorsque le tri ou le filtre dépend de cette valeur.

## Comptes et services

Sur un site configuré, ouvre Mon profil → Se connecter ou créer un compte, ou Réglages → Cloud. Utilise ton e-mail, ou Google si le site le propose. Un lien de vérification est envoyé pour les nouveaux comptes par e-mail. Pour les services partagés, ouvre ce lien et confirme avec « J’ai vérifié mon adresse ». Le bouton « Mot de passe oublié ? » envoie un lien de réinitialisation.

Tu as déjà un compte par e-mail ? Conserve le même projet Firebase et connecte-toi comme d’habitude. Vérifie ta bibliothèque, puis ouvre Réglages → Cloud → Associer Google. Confirme ton mot de passe avant de choisir le compte Google. L’association conserve l’identifiant du compte. Deux comptes déjà distincts ne fusionnent pas automatiquement.

Le mode local et chaque compte ont des bibliothèques séparées. Exporte ta bibliothèque locale avant la connexion si tu souhaites la transférer. Importe le fichier sur le compte de destination et vérifie l’aperçu. Choisis « Fusionner » pour conserver les titres existants. La déconnexion conserve une copie sur l’appareil pour le mode hors connexion. Sur un ordinateur partagé, privilégie un profil de navigateur personnel.

Dans Réglages → Services, consulte les services inclus pour les comptes vérifiés. Les autres services peuvent utiliser des clés personnelles sur chaque navigateur. Si aucun service partagé n’est activé, cet onglet porte le nom « Clés API ». Les livres et les animés sont accessibles sans clé personnelle. Les recherches, identifiants de fiches et paramètres nécessaires passent par le serveur pour les services partagés. Une limite atteinte ou une interruption de service peut temporairement réduire les résultats.

### Si tu gères le site

Cette mise à jour utilise le fichier site-config.js déjà présent sur ton site. Sans configuration commune, le site garde le fonctionnement individuel des versions précédentes. Pour activer les comptes d’un même projet et Google, ouvre Configurer.html dans l’archive d’administration après lecture de LIRE-EN-PREMIER.txt. Conserve une copie de ton site-config.js public et réutilise-la à chaque mise à jour. Il ne doit contenir aucune clé TMDB, RAWG ou YouTube.

Chaque compte doit avoir accès uniquement à ses propres chemins users/<uid>/library et users/<uid>/profile. Les règles de Realtime Database et le serveur facultatif sont fournis séparément. N’ajoute au dépôt public ni l’archive d’administration, ni des sauvegardes, ni des secrets. L’activation de la fonction de partage de clés nécessite un projet Firebase sur le forfait Blaze, avec frais possibles. Ne change pas de projet ou d’adresse du site sans préparer une migration.

### Sauvegardes

Réglages → Général → Sauvegarde et données → « Exporter mes titres et mon profil » crée un fichier JSON version 3 avec les titres, les listes, le profil, sa photo éventuelle et les préférences d’interface. Les clés API, le mot de passe, les jetons de connexion, les rappels locaux, les historiques de restauration et la corbeille restent exclus. Garde ce fichier privé. Son import conserve le profil actuel par défaut. Coche « Restaurer aussi le profil et les préférences du fichier » pour les remplacer. Si la synchronisation du profil est active, ces changements sont aussi envoyés au compte.

Les exports historiques, les sauvegardes automatiques de titres et l’import par collage restent disponibles. L’export avec images tente de conserver les affiches dans le fichier, indépendamment de celui du profil.

## Que regarder ce soir ?

Depuis l’accueil, clique sur « Que regarder ce soir ? ». Tu peux déplacer ou masquer cette rubrique dans Mon profil → Accueil. Dans la bibliothèque, l’icône de lune ouvre la même sélection limitée à tes titres. Sur les petits écrans, ouvre d’abord le menu à trois points.

Choisis où chercher, le format, la durée maximale et éventuellement un abonnement. La sélection propose jusqu’à trois idées. Ouvre une fiche pour consulter le résumé et suivre le titre, ou utilise « Choisis pour moi » pour tirer au sort une idée parmi celles affichées. « Autres idées » poursuit la recherche. Par défaut, les titres terminés, abandonnés et les séries déjà à jour sont écartés. Le classement tient compte des favoris, des genres, des notes et de la progression.

La limite de temps porte sur le film ou un épisode, selon la fiche. Une série peut avoir des épisodes de durées différentes. Avec une limite active, les durées inconnues ne sont pas retenues. Tu peux saisir ou rectifier la durée dans une fiche de la bibliothèque. Les durées manquantes peuvent être recherchées sur AniList ou TMDB lorsque tu filtres les résultats.

### Disponibilité en France

Les filtres Netflix, Prime Video, Canal+ et Apple TV+ utilisent les offres par abonnement indiquées pour la France par JustWatch via TMDB. Ils nécessitent un identifiant TMDB de film ou de série et un accès TMDB, via le service partagé ou une clé TMDB v3 personnelle. Le filtre ne contrôle pas les droits de ton compte, les saisons exactes ni les options de ton forfait. L’absence de résultat ne prouve pas une indisponibilité. Les titres saisis manuellement et ceux associés uniquement à AniList restent accessibles sans filtre de plateforme.

Dans une fiche compatible, clique sur « Où regarder en France ? » pour distinguer abonnement, location et achat. Le lien fourni par TMDB ouvre le détail des offres quand il est disponible. Les résultats sont conservés jusqu’à douze heures sur cet appareil. La recherche interroge au maximum douze fiches TMDB par lot, avec au plus trois demandes simultanées. Les requêtes transmettent les identifiants nécessaires, sans envoyer tes favoris, tes notes ni ton historique. Sans Internet, les suggestions s’appuient sur les données locales et les informations encore en cache.

## Accueil dynamique

Au premier affichage de l’accueil, MiWatchList affiche immédiatement la sélection intégrée, puis consulte les tendances publiques. L’application interroge AniList pour les animés sans clé personnelle. Pour les films et séries de la semaine, utilise le service TMDB partagé avec un compte vérifié ou ajoute une clé personnelle dans les réglages. La clé personnelle reste dans ton navigateur et sert aux requêtes adressées à TMDB. Garde-la privée.

Les visuels de « À la une » mettent en avant jusqu’à cinq titres. « À découvrir » privilégie les autres titres, en alternant les catégories et en excluant ceux de ta bibliothèque. La sélection peut rester identique si les tendances n’ont pas changé. Les résumés TMDB sont demandés en français. Les textes AniList peuvent être en anglais.

La flèche circulaire à droite de « À découvrir » relance les deux sélections. MiWatchList conserve les résultats publics dans le navigateur pendant six heures avant de les demander de nouveau lorsque l’accueil est consulté. Si un service échoue, l’application réutilise ses derniers résultats disponibles ou la sélection intégrée. Sans accès TMDB, les films et séries restent issus de la sélection intégrée. Hors ligne, les deux rubriques utilisent les titres et affiches fournis avec l’application.

### Choisir le mode de sélection

Clique sur ton avatar puis sur Accueil. Dans « À la une et À découvrir », choisis un mode et enregistre.

- **Tendances** utilise les classements des services disponibles. C’est le réglage initial.
- **Pour moi** classe les titres de chaque catégorie en fonction des genres de tes favoris, de tes notes et de tes titres terminés ou abandonnés. Le classement se fait dans le navigateur. Les requêtes de tendances ne contiennent ni ta bibliothèque ni tes notes. Sans historique ou sans genres renseignés, le résultat peut ressembler aux tendances.
- **Intégrée** conserve la sélection fournie avec MiWatchList. Ces rubriques ne sollicitent alors aucune API.

Conserve les fichiers JavaScript de cette livraison à côté de index.html et laisse le dossier assets à son emplacement actuel.

## Calendrier des sorties

Ouvre Calendrier dans la barre de navigation. Choisis Mois ou Semaine, puis les flèches pour changer de période. Les points indiquent les jours avec des sorties. Un clic sur une date filtre les résultats. Un second clic réaffiche toute la période. Tu peux filtrer les sorties par catégorie ou par favoris et ouvrir les fiches directement.

### Remplir le calendrier

- Clique sur la flèche circulaire pour actualiser les sorties. La cloche ouvre Sources et rappels. Tu peux y activer une vérification automatique des données de plus de douze heures au démarrage ou lorsque l’application est visible.
- Pour les animés associés à un identifiant AniList, MiWatchList récupère jusqu’à huit diffusions annoncées par titre et peut se limiter au prochain épisode selon les données disponibles. Aucune clé personnelle n’est nécessaire. Les horaires sont convertis dans le fuseau horaire de ton appareil.
- MiWatchList recherche le prochain épisode, les débuts de saison et les sorties de films sur TMDB. Avec une clé personnelle, la dernière saison connue de la fiche peut fournir plusieurs dates supplémentaires. Utilise le service partagé ou une clé personnelle dans les réglages. Ces dates ne garantissent pas la disponibilité en France ou sur une plateforme précise.
- L’actualisation concerne les titres à voir, en cours, à jour ou en pause. L’option de suivi des séries terminées ajoute leurs débuts de saison. Le service correspondant reçoit les identifiants des titres compatibles. Une absence de date annoncée ne crée aucun événement. Les données récupérées sont conservées sur cet appareil, séparément par compte. Une erreur de réseau conserve les anciennes dates.
- Pour toute catégorie, clique sur le + du calendrier ou sur « Ajouter une date » dans une fiche. Saisis la date et, si tu le souhaites, une précision. Le crayon permet de la modifier ou de la supprimer. Les dates manuelles suivent le titre dans l’export JSON et dans la synchronisation cloud. Si tu ajoutes aussi une date manuelle à une sortie automatique, les deux restent visibles.

### Rappels et agenda externe

La cloche permet de choisir les rappels dans MiWatchList ou les notifications de l’appareil, avec une heure locale, un délai et une option réservée aux favoris. Les notifications nécessitent l’autorisation du navigateur. Les préférences sont locales. Par défaut, les rappels et l’actualisation automatique sont désactivés.

MiWatchList vérifie les rappels quand la page est visible. Si tu veux être prévenu même après fermeture, affiche les sorties voulues puis clique sur « Exporter en .ics » et importe le fichier dans ton agenda. L’export reprend la période et les filtres visibles. Les alertes futures utilisent le délai et l’heure enregistrés, même si les notifications MiWatchList sont désactivées. Selon ton agenda, tu devras peut-être activer ou recréer ces alertes. L’export est ponctuel et ne se met pas à jour si une date change.

## Personnalisation

Clique sur l’avatar en haut à droite et choisis ton nom, tes initiales, un pictogramme ou une photo. Les photos JPEG, PNG et WebP jusqu’à 12 Mo sont recadrées au centre. Seule une miniature carrée de 256 pixels est conservée dans ce navigateur. Clique sur Enregistrer pour valider ou sur Annuler pour revenir aux réglages précédents.

Les thèmes Auto, Clair, Sombre et OLED sont également accessibles dans Réglages → Général. La taille des affiches s’applique à la grille de la bibliothèque et à la rubrique « À découvrir ». En affichage par lignes, repasse en grille pour profiter des grandes affiches.

Dans Mon profil → Accueil, choisis la page de démarrage et modifie l’ordre des rubriques. Les interrupteurs permettent de les masquer. La rubrique « À suivre » apparaît si tu as des titres en cours, à jour ou une sortie dans les sept prochains jours.

En mode local, le profil et les préférences restent dans le navigateur. Avec un compte, ouvre Réglages → Cloud → Synchroniser mon profil pour activer ou suspendre le partage du nom, de la photo, de l’apparence, des rubriques et des catégories. Pour un profil existant avant la mise à jour, active cette option sur ton appareil principal. Sur un appareil neuf relié au site préconfiguré, elle est active par défaut. Les paramètres de notifications restent propres à chaque appareil. Si deux versions d’un profil sont en conflit, choisis celle à garder dans l’onglet Cloud. Désactiver l’option ne supprime pas la copie déjà synchronisée.

## Utilisation

Le site et l’application installée peuvent coexister. Dans un autre navigateur ou profil, connecte ton compte cloud pour retrouver ta collection. Si deux appareils ont modifié la bibliothèque, vérifie la fusion proposée avant de la valider.

Ouvre au moins une fois l’application en ligne sur chaque appareil avant une utilisation hors connexion. Les titres et la progression sont enregistrés localement. Le cloud reprend quand la connexion revient et que l’application est ouverte. Les recherches en ligne et les affiches absentes du cache nécessitent Internet. Le cache des affiches publiques est limité à 350 images admissibles de 1 Mo maximum chacune. Le navigateur peut libérer du stockage. Conserve des sauvegardes JSON.

Pour renouveler les fichiers de l’application, utilise le bouton de Réglages → App. Évite de supprimer les données du site dans le navigateur, qui comprennent aussi les titres locaux et la session.

## Versions suivantes

Publie la nouvelle livraison complète à la même adresse. L’application vérifie les mises à jour à l’ouverture. Choisis « Mettre à jour » ou ferme toutes les fenêtres et tous les onglets MiWatchList après téléchargement. L’option « Plus tard » laisse la version en cours ouverte. Les autres fenêtres déjà ouvertes ne sont pas rechargées de force.

Si tu modifies toi-même le code, attribue à chaque livraison un numéro inédit dans la constante VERSION de sw.js, le titre, le champ appVersion et les paramètres ?v= de index.html. Ajoute les nouveaux fichiers nécessaires hors ligne à files dans sw.js et actualise l’historique dans index.html. Conserve le même chemin, le même identifiant de manifeste et les noms de stockage existants.

L’ouverture directe de index.html depuis un disque ne permet pas d’activer le service worker. Utilise GitHub Pages en HTTPS ou un serveur de développement sur localhost.

## Installer les deux applications dans Edge

MiWatchList et MiSetupTracker ont des identifiants d’installation distincts. Pour remplacer un ancien raccourci partagé, exporte d’abord les données, puis retire le raccourci depuis `edge://apps` en laissant décochée toute option de suppression des données. Ouvre ensuite [la page de MiWatchList](https://minarypro.github.io/MiWatchList/) dans Edge et utilise le bouton d’installation de la barre d’adresse. Répète l’opération depuis la page de MiSetupTracker.
