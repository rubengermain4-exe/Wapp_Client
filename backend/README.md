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

Dans l’application ouverte sur `http://127.0.0.1:3000`, ouvrir **Connexion**, puis **Connecter WhatsApp**. Scannez le QR temporaire depuis WhatsApp → Appareils connectés → Lier un appareil. Le service restaure ensuite automatiquement la session au prochain démarrage. Le bouton de déconnexion révoque la connexion Baileys et supprime les fichiers locaux d’authentification. Le backend écoute les événements de contacts transmis par Baileys (`contacts.upsert`, `contacts.update` et les contacts inclus dans `messaging-history.set`) et les transmet au carnet d’adresses React via Socket.IO. La liste est conservée en mémoire pendant l’exécution du backend et reconstruite à partir des événements reçus; elle n’est pas exportée ni écrite dans un fichier séparé. La disponibilité et l’exhaustivité des contacts dépendent des données que WhatsApp transmet à l’appareil lié. Les messages et médias ne sont pas encore synchronisés.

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
