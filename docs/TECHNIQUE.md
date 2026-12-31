# Choix techniques et reproductibilité

## Audit du 31 décembre 2026

* [Jellyfin Server v12.4](https://github.com/jellyfin/jellyfin/tree/v12.4). SharedVersion.cs définit 12.4.0 et le projet MediaBrowser.Controller cible net10.0. Les binaires Linux x64 ont été contrôlés par MSBuild et le serveur de test a annoncé 12.4.0.0. L’ABI est contrôlée à la compilation et à l’enregistrement des services. L’instance de production n’a pas été interrogée.
* [Bonfire](https://github.com/AHouseOfBards/Bonfire), version déclarée 2.1.4, copyright 2026 AHouseOfBards, [licence MIT](https://github.com/AHouseOfBards/Bonfire/blob/HEAD/LICENSE). L’étude du projet et de ses contrôleurs confirme les comptes natifs, les plafonds hérités, le hachage du code et la gestion du changement de session. ProxySwitcher et ProxyWebSocket adaptent certains clients sans interface web. ViewingTimer inspecte les sessions toutes les trente secondes. Ces techniques imposent une surface de maintenance supplémentaire et des tests par client. Family se limite aux sessions natives, aux événements et aux actions demandées. Aucun fichier, script ou graphisme de Bonfire n’est redistribué.
* [JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector). Étude de ScriptInjectionStartupFilter. Un IStartupFilter peut entourer la réponse de l’index sans modifier le disque. Family implémente son propre filtre sur les GET de l’index web. Les réponses partielles ou non HTML restent intactes. Les styles sont isolés dans un Shadow DOM. L’interface dépend des méthodes ApiClient de [Jellyfin Web v12.4](https://github.com/jellyfin/jellyfin-web/tree/v12.4), notamment onAuthenticated. Le commutateur Web désactive l’injection. Aucun script tiers à installer.
* [Turbo 4.0.0.0](https://github.com/voirfilm-tv/jellychallenge/tree/jellyfin-turbo). La branche contient des ZIP et un manifeste, sans workflow. Les sources 4.0 ont été étudiées séparément. Home.cs exclut entre autres les profils plafonnés. Sync.cs invalide le cache à la mise à jour utilisateur. Search.cs revalide les candidats avec les droits du demandeur. Family conserve les identifiants utilisateurs natifs et ne partage ni les réponses ni les index de Turbo. Le cache de décisions Family est plafonné à 256 entrées, expire après 15 secondes et change de génération lors des événements utilisateur. Une suppression de compte ou un changement hors des événements peut laisser un délai. Les changements de politique incompatibles entraînent un refus d’accès.

## Architecture

Le plugin ne crée ni serveur, ni tâche de fond, ni base de titres. Il charge un fichier de foyer à la demande. Les verrous sont répartis sur 32 emplacements. Deux commandes coûteuses peuvent s’exécuter en parallèle. La création d’utilisateurs est sérialisée dans Family. Un répertoire Family est créé dans DataPath. Les fichiers JSON de schéma 1 sont remplacés atomiquement avec une sauvegarde de la révision précédente. Un schéma inconnu ou illisible bloque les actions. Aucune migration historique n’existe encore.

La création native ordinaire enregistre un utilisateur avant la définition de son mot de passe. Pour éviter cet intervalle, Accounts.Provision emploie les entités et la fabrique de contexte EF fournies par Jellyfin 12.4. La première écriture insère un compte masqué, désactivé et muni d’un mot de passe aléatoire inconnu. Les modifications suivantes utilisent IUserManager. Cette dépendance interne doit être revalidée à chaque ABI. Une interruption peut laisser un compte désactivé à examiner manuellement. La création initiale ne déclenche pas l’événement natif UserCreated. Éviter les créations administratives simultanées pendant cette opération.

Le responsable doit utiliser l’authentification locale avec mot de passe, pouvoir accéder au serveur à distance et à ses préférences, sans plafond d’âge ou de sessions, restriction d’appareil, exclusion native de dossiers ni grille horaire. Les autres cas et les administrateurs sont refusés. Les autorisations de lecture et les listes de bibliothèques et d’étiquettes viennent du responsable. Les privilèges de suppression, partage, administration, télévision en direct et contrôle à distance sont retirés. Les téléchargements sont facultatifs dans la limite des droits du responsable. Les horaires, budgets de temps et exceptions par titre ne sont pas implémentés.

Les administrateurs disposent des routes Family/Admin et Family/Pause sous RequiresElevation. Les requêtes Family/Me et Family/Profiles exigent une session utilisateur. Family ne stocke aucun jeton. L’échange utilise les informations de l’appareil obtenues côté serveur. Les vérifications précèdent la fermeture de session et la création du nouveau jeton. Un échec de transition peut exiger une reconnexion. La session parent n’est jamais mise de côté pour un retour automatique.

## Parcours et suggestions en 0.2.0.0

Le sélecteur Web apparaît au chargement d’une session admissible. Après un changement explicite, un indicateur à usage unique limité à vingt secondes évite une double demande sur le rechargement de transition. Cet indicateur ne contient aucun jeton et ne confère aucun droit. Choisir la session déjà active ne requiert aucune nouvelle authentification.

GET Family/Discover ne prend ni âge ni identifiant en paramètre. Le serveur vérifie la session, l’appareil, le foyer, la politique du profil enfant et l’activation de Kids. Il interroge le catalogue avec cet utilisateur. Les résultats des deux requêtes de découverte sont limités à 36 éléments chacune. Douze favoris au plus donnent des indications de genres. Aucun index supplémentaire ni traitement périodique.

Le classement applique des préférences pour 3 à 5 ans, 6 à 8 ans, 9 à 11 ans, 12 à 14 ans et 15 à 17 ans. Les fiches sans classement reconnu, les genres sensibles identifiés, les favoris et les titres déjà vus ou en cours identifiés sont écartés. Avant 9 ans, quelques termes sensibles en français et anglais dans le résumé déclenchent une exclusion supplémentaire. Au plus 18 suggestions et 6 par thème. Ces heuristiques ne remplacent ni les autorisations Jellyfin ni une validation humaine. Le choix de l’âge est manuel, sans date de naissance.

## Construction sur un poste de développement

Prévoir Python 3, Node, le SDK .NET 10.0.405, FFmpeg et les distributions Linux x64 Server et Web 12.4. Le SDK est fixé par global.json. Le fichier du workflow fournit les URL et les empreintes des dépendances de test. Utiliser uniquement des données fictives. Les tests lancent des serveurs temporaires sur l’interface de boucle locale. Ces dépendances et ports concernent uniquement le laboratoire.

```sh
export JELLYFIN_DIR=/chemin/absolu/jf/jellyfin
export WEB_DIR=/chemin/absolu/web/usr/share/jellyfin/web
python3 build.py
sha256sum -c SHA256SUMS
python3 tests/catalog.py
UPGRADE=1 python3 tests/catalog.py
python3 tests/discovery.py
python3 tests/integration.py
python3 tests/series.py
python3 tests/resume.py
python3 tests/benchmark.py
```

Pour la cohabitation, définir TURBO_ZIP avec le chemin absolu du paquet Turbo vérifié avant les tests. Pour le parcours web, installer Playwright Python et définir CHROME vers Chromium puis lancer python3 tests/web.py et python3 tests/admin.py. PUBLIC=1 sélectionne le manifeste GitHub dans tests/catalog.py. Les tests ne se connectent jamais à un serveur personnel.

La branche jellyfin-family utilise son propre GUID **18a34374-8495-4669-9f95-070948fd9088**. Chaque nouvelle version doit créer un ZIP distinct, préserver le GUID et les anciennes entrées compatibles du manifeste, puis refaire les tests avant mise en ligne. Le MD5 est exigé par le catalogue, SHA256SUMS vérifie le ZIP séparément. Le workflow vise exclusivement une préversion, sans changer la dernière release stable du dépôt. La branche de distribution doit être protégée contre les écritures non autorisées.
