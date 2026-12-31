# Validation du 31 décembre 2026

Serveur Linux x64 12.4.0, SQLite, Debian 13, boucle locale, chemin /jellyfin. Comptes fictifs, clips générés et métadonnées NFO locales. Aucune intervention sur un serveur de production. Les résultats décrivent les scénarios exécutés et ne certifient pas une protection universelle.

## Révision 0.2.0.0

* Tests de recommandations avec Turbo actif sur treize fiches fictives aux classifications françaises et américaines. Âges successifs de 4, 8, 11, 14 et 17 ans. Résultats distincts selon les tranches. Avant 9 ans, un dessin animé FR-TP dont seul le résumé mentionne la guerre est écarté. À 11 ans, la fiche préscolaire disparaît. Vérification des exclusions pour les fiches non classées, les titres déjà vus, les favoris et les thèmes horreur et guerre. Un nouveau favori modifie le signal de proximité d’une autre suggestion. Aucun test de pertinence éditoriale sur le catalogue de production.
* Web Chromium, bureau et téléphone simulé. Sélecteur dès le premier compte, bouton près de l’avatar, création et passage en Kids, rechargement du profil enfant, fiche et retour au responsable. Aucune validation sur Safari ou sur un thème personnalisé.
* Régression des comptes, du verrouillage, du filtrage de films et d’épisodes et de la désinstallation simulée. Contrôle du ZIP lors de l’installation par catalogue local.

* Depuis le catalogue local, installation de la 0.1.0.0, création du foyer, exécution de la tâche de mise à jour et redémarrage en 0.2.0.0. Identifiant, nom et âge du profil, activation et fonctionnement du PIN conservés. Une DLL simplement copiée dans le dossier des extensions peut avoir la mise à jour automatique désactivée.

## Référence initiale 0.1.0.0

Les mesures de performance et les résultats détaillés ci-dessous concernent cette première préversion.

| Essai | Résultat observé |
| --- | --- |
| Compilation Release, SDK 10.0.405 | Aucune erreur ni alerte. ZIP mono-DLL, JS et script du tableau de bord vérifiés avec Node. |
| Catalogue temporaire puis manifeste GitHub public | Détection, installation via l’API officielle, DLL identique à l’archive, redémarrage, options initialement désactivées, page d’administration servie et index web enrichi après activation. |
| Administration dans Chromium | Activation de Family et des enfants enregistrée dans le tableau de bord. Suspension par API, ancien jeton refusé et réactivation du foyer vérifiées. |
| Comptes et Turbo 4.0.0.0 | Création de quatre profils supplémentaires, limite de cinq, refus d’un accès depuis un autre foyer et de l’administration pour un compte standard, changement de profil, renommage, modification d’âge et retrait. |
| Session et PIN | Ancien jeton refusé, changement adulte sans PIN refusé, retour au propriétaire sans mot de passe refusé, verrouillage après cinq erreurs conservé au redémarrage, récupération par mot de passe. |
| Trois films, classification US | L’enfant de 6 à 9 ans voit le titre G. Le titre R et le film sans classement sont absents. Pour le titre R, fiche, illustration authentifiée, informations de lecture et flux direct renvoient 403. Lecture autorisée du clip G. L’illustration anonyme est restée accessible dans le test initial. |
| Série G et trois épisodes, Turbo actif | Saison et épisode G visibles. Épisode R et épisode sans classement masqués dans les listes et refusés en lecture directe. Lecture de l’épisode G réussie. |
| Historique et favoris | Marquage du titre vu, date et nom dans l’historique parental, favoris parent et enfant distincts, favori enfant retrouvé après redémarrage. Sur un clip de 480 secondes, un arrêt déclaré à 120 secondes a été conservé pour l’enfant. La position du responsable est restée à zéro. Position enfant retrouvée après deux changements de profil, même une fois l’interface désactivée. Événements envoyés via API. |
| Concurrence avec Turbo | 12 recherches réparties sur 4 travailleurs avec sessions parent et enfant. Chaque liste correspondait au profil. Pas de test de charge en lecture vidéo simultanée. |
| Désinstallation simulée | Retrait des fichiers plugin à l’arrêt et redémarrage. La liste des films reste filtrée et le script disparaît. Les contrôles supplémentaires de lecture directe ne sont plus garantis. |

## Clients

| Client | Validation |
| --- | --- |
| Jellyfin Web 12.4, Chromium 158, 1366 × 820 | Création depuis le formulaire, bascule, écran Kids et titre autorisé. |
| Même navigateur, 375 × 812 | Recherche au clavier, une seule affiche autorisée, absence de débordement horizontal du dialogue, ouverture de la route native et retour au responsable par PIN et mot de passe. Taille simulée. |
| Safari, Firefox, Android et iOS encapsulant Web, clients bureau | Non testés. Dépendent de la présence du script et de l’API web compatible sur la même origine. |
| Android TV, Google TV, Swiftfin, Apple TV, Roku, WebOS | Aucun sélecteur natif ni interface Kids revendiqués. Les mots de passe techniques ne sont pas distribués. Le parcours de connexion aux profils secondaires sur ces clients reste indisponible. |

## Performances du paquet publié

Reprise du protocole avec la DLL vérifiée de la release, la distribution portable Jellyfin FFmpeg 8.1.4 et ses outils. Base vide déjà initialisée, sans Turbo. Le premier lancement de préparation a été écarté. La durée va du démarrage du processus à la première réponse de version. Les relevés du processus Jellyfin entier couvrent une période de six secondes entre la sixième et la douzième seconde après cette réponse.

| Ordre | Family | Délai en secondes | RSS en Mio | CPU du processus |
| --- | --- | ---: | ---: | ---: |
| 1 | absent | 7,900 | 253,40 | 8,50 % |
| 2 | actif | 12,343 | 268,23 | 6,83 % |
| 3 | actif | 8,179 | 263,47 | 9,33 % |
| 4 | absent | 10,327 | 260,04 | 11,67 % |
| 5 | absent | 10,266 | 254,33 | 11,50 % |
| 6 | actif | 11,526 | 264,87 | 4,33 % |

La médiane passe de 10,266 à 11,526 secondes et de 254,33 à 264,87 Mio de mémoire résidente. Les écarts observés sont de 1,260 seconde et de 10,54 Mio. Les tâches de maintenance de Jellyfin sont encore en cours sur cette fenêtre. Ces six observations sur machine partagée ne mesurent ni le CPU au repos stabilisé, ni le coût propre de Family, ni les performances du serveur cible.

## Première série exploratoire, avant publication

Trois redémarrages par condition dans un laboratoire partagé, sur base vide déjà initialisée, sans Turbo. Mesures exploratoires sur la révision de développement précédant les dernières modifications de révocation et de filtrage des épisodes. Mesure du lancement jusqu’à la première réponse publique de version, puis RSS du processus et utilisation CPU sur une fenêtre de six secondes après six secondes d’attente. D’autres travaux de test ont partagé la machine. Les écarts ne peuvent pas être attribués avec précision au plugin.

| Indicateur | Sans Family | Avec Family |
| --- | ---: | ---: |
| Démarrages, secondes | 12,574 / 10,810 / 11,685 | 14,493 / 10,639 / 12,529 |
| Médiane, secondes | 11,685 | 12,529 |
| RSS médiane du processus, Mio | 256,95 | 273,22 |
| CPU médian du processus | 0,17 % | 0,17 % |

Une transition parent vers enfant mesurée sur le binaire final avec Turbo a pris 92 ms côté API sur la boucle locale, sans rendu du navigateur. Une seule observation. Les objectifs de 20 Mio propres au plugin et de création en 30 secondes par un nouvel utilisateur ne sont pas établis. La durée d’enregistrement des services affichée dans le diagnostic ne mesure pas le redémarrage complet.

## Travaux avant une version stable

Vérifier sur une instance isolée comparable à l’hébergement cible le proxy HTTPS, le classement français, 21 000 fiches, les longues lectures, le transcodage et les sous-titres. Élargir les tests de collections, suggestions, pages imbriquées et révocation sur plusieurs appareils. Résoudre le cas des illustrations publiques. Éprouver la restauration, les politiques modifiées hors Family, les pannes de disque et les mises à niveau de schéma. Tester l’ergonomie avec des utilisateurs et des appareils réels. Aucun quota de temps, horaire, dérogation par titre ou total de minutes n’est annoncé.
