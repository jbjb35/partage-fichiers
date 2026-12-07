# Partage de fichiers — V2

Application web statique, sans dépendance, compatible GitHub Pages et téléphone. Les fichiers sont stockés dans un bucket Cloudflare R2 privé. Les destinataires n'ont pas besoin de compte. Le lien comporte un identifiant aléatoire de cinq caractères et se termine par le nom du fichier.

## Mise à jour depuis la V1

Remplacez `index.html`, `app.js` et `style.css` dans GitHub, puis remplacez le code du Worker par `worker.mjs` et déployez-le. Conservez le même bucket R2, les bindings, les secrets et le domaine. Les liens V1 à 16 caractères restent utilisables et révocables. Les nouveaux liens utilisent exactement cinq caractères, hors domaine et nom de fichier. En cas de collision sur une URL complète, le Worker tente automatiquement un autre identifiant sans écraser le fichier existant.

## Installation depuis les interfaces web (sans terminal)

### 1. GitHub

1. Créez un dépôt public, par exemple `partage-fichiers`.
2. Décompressez l'archive et importez son contenu à la racine du dépôt (au minimum `index.html`, `style.css`, `app.js`, `.nojekyll`).
3. Dans Settings > Pages, choisissez Deploy from a branch, `main`, `/ (root)`, puis Save.
4. Notez l'adresse du site, par exemple `https://moncompte.github.io/partage-fichiers/`.

### 2. Cloudflare R2

1. Ouvrez https://dash.cloudflare.com/ puis R2 Object Storage. Activez R2 si nécessaire (Cloudflare peut demander un moyen de paiement).
2. Créez un bucket nommé `partage-fichiers`, en classe Standard. Laissez l'accès public désactivé. Ne créez pas de domaine public R2.

### 3. Cloudflare Worker

1. Dans Workers & Pages, créez un Worker nommé `partage-fichiers` (modèle de départ Hello World ou équivalent), puis ouvrez son éditeur.
2. Remplacez intégralement le code par le contenu de `worker.mjs`, puis déployez.
3. Dans les réglages du Worker, rubrique Bindings, ajoutez un binding de type R2 bucket : nom de variable `FILES`, bucket `partage-fichiers`.
4. Dans Settings > Variables and Secrets, ajoutez :
   - `ALLOWED_ORIGIN` (texte) : `https://moncompte.github.io` (sans chemin ni slash final ; remplacez par votre origine exacte, ou celle de votre domaine personnalisé GitHub Pages).
   - `UPLOAD_KEY` (Secret) : une clé aléatoire d'au moins 32 caractères ASCII, par exemple générée par un gestionnaire de mots de passe. Ne publiez jamais cette clé sur GitHub.
5. Enregistrez/déployez les modifications. Notez l'URL HTTPS du Worker, par exemple `https://partage-fichiers.moncompte.workers.dev`.

### 4. Utiliser l'application

1. Ouvrez votre site GitHub Pages.
2. Dans Configuration et gestion, collez l'URL du Worker et cliquez sur Enregistrer l'adresse. L'adresse est mémorisée dans le navigateur, pas la clé.
3. Saisissez votre clé de dépôt, sélectionnez un fichier, puis cliquez sur Créer le lien.
4. Copiez le lien et testez-le dans une fenêtre privée ou sur un autre appareil.
5. Pour supprimer un fichier : dans Configuration et gestion, collez son lien, saisissez la clé de dépôt et cliquez sur Révoquer le lien.

## Variante : déploiement via Wrangler

Depuis le dossier extrait, avec Node.js et un compte Cloudflare :

```sh
npx wrangler login
npx wrangler r2 bucket create partage-fichiers
# Modifier ALLOWED_ORIGIN dans wrangler.toml avant le déploiement.
npx wrangler deploy
npx wrangler secret put UPLOAD_KEY
```

Ne placez aucun secret dans `wrangler.toml`. Pour une URL plus courte, ajoutez un Custom Domain au Worker dans Cloudflare (par exemple `f.mondomaine.fr`) et utilisez cette adresse comme endpoint dans l'application. Un domaine personnel peut être payant.

## Fonctionnement et limites

- Exemple fictif : `https://f.mondomaine.fr/a7K2m/guide.epub`.
- Taille maximale : 25 Mo (25 000 000 octets), un fichier non vide par envoi. Le serveur vérifie la limite et le nom du fichier. Les espaces et accents sont encodés dans l'URL. Les doublons de noms ont des liens distincts.
- Téléchargement direct forcé, sans page intermédiaire. Pas d'aperçu intégré ni de reprise de téléchargement HTTP Range dans cette version.
- La clé protège l'envoi et la suppression, pas le téléchargement. Toute personne ayant le lien peut le transmettre. L'identifiant de cinq caractères représente 30 bits (64^5 possibilités). Il est nettement plus facile à deviner que celui de la V1, notamment si le nom du fichier est connu. Ce lien ne constitue pas une protection suffisante pour les fichiers confidentiels. Ne pas utiliser pour des données sensibles ou professionnelles sans validation de la politique de sécurité applicable.
- Les fichiers restent stockés jusqu'à suppression manuelle ou règle de cycle de vie R2. Pour une expiration automatique globale, configurez une Object Lifecycle Rule dans R2. Aucun antivirus intégré, ni quota cumulatif applicatif, ni historique de liens. Conservez les liens si vous souhaitez révoquer des fichiers ultérieurement.
- Les tarifs et quotas Cloudflare dépendent de votre compte. Contrôlez la consommation R2 et Workers. Un bucket privé n'implique pas que les liens de partage soient privés.
- La version est testée localement avec un stockage simulé ; un test de bout en bout sur votre compte Cloudflare reste nécessaire.

## Références officielles

- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://developers.cloudflare.com/r2/get-started/workers-api/
- https://developers.cloudflare.com/workers/platform/limits/
