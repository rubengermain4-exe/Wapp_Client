# Backend local WApp Client

Service Node.js indépendant du frontend React. Il utilise Baileys 7.2.3 et Socket.IO; il doit rester sur le même ordinateur que l’application. Baileys est une bibliothèque non officielle qui communique avec le protocole WhatsApp Web; ce projet n’est ni affilié à WhatsApp ni approuvé par Meta. Utilisez-la selon les conditions applicables à votre compte.

## Prérequis et démarrage

Node.js 20 ou supérieur (Node 22 recommandé). Dans deux terminaux, depuis la racine du projet :

```bash
# Terminal 1 — interface locale
npm ci
npm run dev -- --host 127.0.0.1 --port 3000

# Terminal 2 — service local
cd backend
npm ci
npm run dev
```

Pour une compilation du backend : `cd backend && npm run build`. Pour démarrer sa version compilée : `cd backend && npm start`. Le service écoute exclusivement sur `127.0.0.1:3210`; `/health` fournit un contrôle local sans données de compte.

Dans l’application ouverte sur `http://127.0.0.1:3000`, ouvrir **Connexion**, puis **Connecter WhatsApp**. Scannez le QR temporaire depuis WhatsApp → Appareils connectés → Lier un appareil. Le service restaure ensuite automatiquement la session au prochain démarrage. Le bouton de déconnexion révoque la connexion Baileys et supprime les fichiers locaux d’authentification.

Le backend relaie par Socket.IO les conversations, contacts et messages observés dans `messaging-history.set` et `messages.upsert`. Il suit aussi `messages.update`, `message-receipt.update`, `messages.reaction`, `messages.delete` et `presence.update`. Il utilise les APIs Baileys 7.2.3 vérifiées : `sendMessage` (texte, médias, citation, réaction, transfert et révocation), `downloadMediaMessage`, `readMessages` et `sendPresenceUpdate`.

Photos, vidéos, audio et documents sont envoyés en blocs Socket.IO (256 Ko) avec progression d’upload; la limite est 15 Mo par fichier. Les médias entrants sont téléchargés à la demande depuis leur message Baileys encore en mémoire, puis retournés au client local; ils ne sont pas conservés dans un répertoire permanent. Les métadonnées, messages et événements restent en mémoire pendant l’exécution. Une session connectée, l’historique réellement transmis par WhatsApp, les contraintes de délai/permissions WhatsApp et le format audio accepté par le client destinataire conditionnent les actions. Le backend retourne une erreur lorsque Bailey/WhatsApp refuse ou que le message source n’est plus en cache.

## Protection locale

- Les identifiants Baileys ne quittent pas le backend. Les contacts transmis au frontend restent sur la machine locale et sont conservés uniquement en mémoire par le backend. Le frontend reçoit uniquement les quatre états de connexion et, pendant l’association, l’image QR temporaire nécessaire au scan. Le QR reste en mémoire vive, expire après 20 secondes et n’est jamais écrit dans `localStorage`.
- L’authentification persistante est stockée sous le profil système : `%LOCALAPPDATA%\\WAppClient\\auth` sous Windows, `~/Library/Application Support/WAppClient/auth` sous macOS, et `$XDG_DATA_HOME/wapp-client/auth` (ou `~/.local/share/wapp-client/auth`) sous Linux. Le répertoire est créé avec des permissions restreintes lorsque l’OS le permet. `WAPP_DATA_DIR` peut définir un autre répertoire parent local.
- Le listener est lié uniquement à `127.0.0.1`; Socket.IO refuse les origines autres que les origines localhost/Tauri prévues. N’ajoutez jamais un wildcard à `WAPP_ALLOWED_ORIGINS`.
- Le Preview hébergé n’essaie volontairement pas d’accéder au service loopback : l’association et le QR réel ne sont disponibles que depuis le frontend local/Tauri.

## Architecture Tauri 2

Le backend n’est pas lancé par le serveur de build statique et n’est pas inclus dans les bundles Web. Le futur wrapper Tauri pourra lancer ce service comme sidecar local, conserver la même API Socket.IO et fournir un mécanisme de démarrage/arrêt supervisé. Avant une distribution Windows, signer/protéger le sidecar, définir une règle CSP ciblée et envisager le stockage des clés via le coffre-fort système. Ne publiez pas le dossier d’authentification.

## Sources et versions

- Baileys 7.2.3 (Node >=20) : https://github.com/WhiskeySockets/Baileys et https://baileys.wiki/quickstart
- API Socket.IO : https://socket.io/docs/v4/
- Le projet Baileys recommande d’utiliser une release npm plutôt que la branche `master`; les versions 7.1.1 à 7.2.1 ont fait l’objet d’un avis de sécurité, d’où le pin sur 7.2.3.
