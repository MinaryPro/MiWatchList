# Tests de MiWatchList

Les essais sont exécutés par défaut avec Chromium, sans compte utilisateur ni connexion à Firebase. Les catalogues et la synchronisation sont simulés ou bloqués. Aucun appel n'est effectué vers la base personnelle.

## Exécuter les tests

Installer Python 3, Node.js et Git. Depuis la racine du dépôt, exécuter :

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/run.py
```

Sous Linux, `python -m playwright install --with-deps chromium` installe également les bibliothèques nécessaires. Le script renvoie un code non nul à la première erreur. Il est compatible avec un navigateur Chromium déjà disponible via la variable d'environnement MW_CHROMIUM.

Le scénario de migration utilise le commit 3.0 présent dans l'historique Git. Un clone complet est nécessaire (sans historique superficiel), ou une copie locale de cette version fournie par MW_LEGACY_DIR. Le scénario remplace la configuration par une configuration fictive dans un répertoire temporaire.

Les tests vérifient la syntaxe JavaScript, le manifeste PWA, les références et versions, les imports, l'export, le compteur de saison, les listes, les conflits simulés, les tailles d’écran, la stabilité des onglets des réglages avec 300 titres, la sauvegarde des préférences et le passage de la V3.0 à la version testée avec 300 titres, puis la lecture et l'écriture hors connexion.

Le parcours `python tests/controls.py` vérifie les sauvegardes JSON, les menus créés à la demande, le clavier et le tactile. Pour le rejouer, ainsi que `python tests/settings.py`, définir `MW_BROWSER=msedge` avec Edge installé ou `MW_BROWSER=webkit` après `python -m playwright install --with-deps webkit`. Utiliser un navigateur récent compatible avec `appearance: base-select`.

Les formats mobiles sont simulés. Un contrôle sur Safari et sur appareils physiques reste utile. Ne pas utiliser les données personnelles dans les tests.

Sur GitHub, le workflow de tests est prévu pour les demandes de fusion et les déclenchements manuels. Il ne contient aucune étape de déploiement.
