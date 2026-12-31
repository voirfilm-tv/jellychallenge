![Jellyfin Family](family-catalog-v1.jpg)

# Jellyfin Family

**0.1.0.0 • Préversion pour serveur de test • Jellyfin Server et Web 12.4.0 • Debian 13 x64**

Un compte existant peut créer un foyer. Chaque membre supplémentaire dispose d’un véritable utilisateur Jellyfin, de ses propres favoris et de son historique. L’interface Kids reprend le nom du serveur. Le lecteur reste celui de Jellyfin.

**Ne déployez pas cette préversion pour protéger de vrais enfants.** Les appareils partagés, les illustrations accessibles sans session et les clients tiers nécessitent encore des validations. Lisez [les limites](SECURITY.md) et [les essais](docs/VALIDATION.md) avant l’installation. Family et les profils enfants sont désactivés à l’installation.

[Préversion GitHub](https://github.com/voirfilm-tv/jellychallenge/releases/tag/family-v0.1.0.0) · [Critères de publication](docs/ACCEPTATION.md) · [Tests automatisés](https://github.com/voirfilm-tv/jellychallenge/actions/runs/52961490217)

## Installation sur une instance isolée

1. Vérifiez la version **12.4.0** dans le tableau de bord. Sauvegardez les données du serveur de test. Utilisez des comptes et des médias fictifs.
2. Dans **Tableau de bord → Extensions → Dépôts**, ajoutez un dépôt nommé **Family Test**. Gardez le dépôt Turbo existant.
3. Copiez cette adresse dans le champ URL.

```text
https://raw.githubusercontent.com/voirfilm-tv/jellychallenge/refs/heads/jellyfin-family/manifest.json
```

4. Dans **Catalogue**, sélectionnez **Jellyfin Family 0.1.0.0**, installez et redémarrez Jellyfin. La DLL est à la racine du ZIP. Aucun port, service, changement de proxy ou fichier web à modifier.
5. Ouvrez **Mes extensions → Jellyfin Family**, activez Family puis, uniquement pour les essais, les profils enfants. Laissez les titres non classés bloqués. Enregistrez et rechargez Jellyfin Web.
6. Connectez un utilisateur local standard disposant d’un mot de passe. Le compte administrateur reste réservé à l’administration. Une fenêtre privée distincte évite de laisser sa session ouverte.

## Utilisation

Le bouton **Profils** ouvre « Qui regarde ? ». Vous pouvez aussi passer par le menu utilisateur lorsque Jellyfin Web affiche ce menu. Le compte seul continue directement vers l’accueil.

* Choisissez **Ajouter**, un prénom et un avatar. Cochez **Profil enfant** pour choisir la tranche d’âge. Les seuils 3, 6, 10, 13 ou 16 sont des repères. Family choisit le score disponible le plus élevé inférieur ou égal au seuil, avec un sous-score prudent.
* Au premier ajout, même adulte, définissez un code parental à six chiffres et confirmez le mot de passe. Par défaut, le foyer compte au plus cinq profils, responsable compris.
* Sélectionnez un enfant pour découvrir les films, séries, favoris et recherches. Touchez une affiche pour ouvrir la fiche et le lecteur Jellyfin. Utilisez **Accueil Kids** pour revenir. L’écran de choix reste un outil de navigation. Un adulte doit ouvrir le profil enfant avant de remettre l’appareil.
* Le passage à un profil adulte secondaire demande le code. Le retour au responsable exige également son mot de passe. Seul le responsable peut modifier les profils et consulter l’historique des enfants.
* Dans **Gérer les profils**, choisissez **Modifier** pour changer l’avatar, le prénom, l’âge ou les règles. Une modification déconnecte le profil. Le retrait désactive l’utilisateur et conserve son historique. Aucun fichier vidéo n’est supprimé.
* Si le code est oublié, reconnectez le compte principal puis choisissez **Changer le code** et confirmez son mot de passe. Les sessions secondaires seront révoquées. Cinq erreurs de code imposent quinze minutes d’attente.

## Administration et retour arrière

L’administration affiche l’ABI, les foyers, la taille des données, les tentatives de PIN du cycle en cours, les pages enrichies et la version de Turbo détectée. Un administrateur peut suspendre un foyer et révoquer ses sessions secondaires. Couper l’affichage Kids laisse les contrôles serveur actifs. Couper Family bloque les requêtes des comptes gérés tant que le module est chargé. Les comptes existants ne sont pas migrés.

**Avant un retrait**, suspendez chaque foyer, arrêtez les lectures et désactivez les comptes techniques concernés dans Utilisateurs. Vérifiez la fin des sessions. Désinstallez ensuite l’extension et redémarrez. Retirez uniquement le dépôt Family. Les restrictions natives restent en base, le contrôle complémentaire de Family disparaît. Il n’existe aucune version antérieure à cette première préversion. Pour une restauration, reprenez ensemble la sauvegarde Jellyfin et les données Family correspondantes, puis vérifiez les droits avant toute réactivation.

[Architecture et compilation](docs/TECHNIQUE.md) · [Compatibilité et mesures](docs/VALIDATION.md) · [Sécurité](SECURITY.md) · [Changements](CHANGELOG.md) · [Licence GPL-3.0-only](LICENSE)
