# Décision de publication

**Préversion de test admise. Version 1.0.0.0 refusée.** Le contrôle parental sur tous les clients, les illustrations publiques et les appareils partagés constituent les premiers sujets à résoudre. L’exposition de la commande de changement de profil sur un écran adulte ne suffit pas à verrouiller une session déjà ouverte.

| Critère | État au 31 décembre 2026 |
| --- | --- |
| 1. Compilation | Validée sur la distribution Linux x64 officielle 12.4.0.0 et reproduite par GitHub avec .NET 10.0.405. |
| 2. ZIP installable | Validé, une seule DLL à la racine. |
| 3. Installation sans accès système | Installation par l’API du catalogue, redémarrage du laboratoire. Parcours Ultra.cc non testé. |
| 4. Détection | Manifeste public accepté par le serveur de test. |
| 5. Comptes existants | Comptes de test maintenus. Les comptes non admissibles restent utilisables dans Jellyfin sans gestion de foyer. |
| 6. Profils | Cinq profils dont le responsable, plafond vérifié. |
| 7. Transition | Vérifiée sur Web et par API, retour au propriétaire avec mot de passe et PIN. |
| 8. Contrôle serveur | Partiel. Cas films et épisodes vérifiés. Les affiches anonymes demeurent un obstacle. |
| 9. Cloisonnement | Requêtes interfoyers refusées dans les cas testés. Aucun audit indépendant exhaustif. |
| 10. Kids | Sélecteur et parcours Chromium bureau et mobile simulé. Recommandations sur treize fiches de test. Fiche et lecteur natifs. |
| 11. Simplicité | Parcours automatisé fonctionnel. Pas de mesure des trente secondes par un utilisateur novice. |
| 12. Indépendance des droits face à l’interface | Politiques natives et vérifications serveur. Couverture incomplète des clients, des illustrations et des anciennes sessions sur d’autres appareils. |
| 13. Redémarrage | Mesures exploratoires disponibles. Aucune conclusion sur une bibliothèque de production. |
| 14. Turbo 4 | Même processus, recherches simultanées et permissions dans le laboratoire. Parcours complets du cache à grande échelle à vérifier. |
| 15. Applications natives | Limites documentées. Aucune adaptation des applications TV. |
| 16. Sécurité | Plusieurs scénarios critiques réussis, validation exhaustive en attente. |
| 17. Retrait | Procédure documentée, désinstallation simulée. Passage de la 0.1.0.0 à la 0.2.0.0 testé depuis le catalogue local. |
| 18. Distribution | [Première préversion](https://github.com/voirfilm-tv/jellychallenge/releases/tag/family-v0.1.0.0), fichiers téléchargés et comparés, [exécution GitHub](https://github.com/voirfilm-tv/jellychallenge/actions/runs/52961490217) réussie. [Suivi de la nouvelle préversion](https://github.com/voirfilm-tv/jellychallenge/actions/workflows/family.yml?query=branch%3Ajellyfin-family). |

## Prochaines validations par ordre de priorité

1. Définir les conditions d’utilisation d’un appareil partagé et tester la déconnexion des autres sessions, les anciennes pages, les affiches sans session et les caches. Si un client ne peut pas offrir cette garantie, bloquer ce parcours enfant.
2. Tester les variantes de lecture, les séries imbriquées, les recommandations, les affiches et les changements de règles pendant une lecture sur un serveur de préproduction avec le proxy cible.
3. Vérifier la reprise après interruption de création, la suppression d’un utilisateur, les changements administratifs de permissions et la restauration d’un ensemble cohérent de données.
4. Mesurer les redémarrages et les lectures simultanées sur un catalogue comparable à la production, puis faire tester le parcours de création par des familles. Les quotas de temps et les exceptions par titre restent secondaires tant que les validations de sécurité ne sont pas terminées.
