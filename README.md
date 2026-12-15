# WApp Client

Application locale responsive en React 18, TypeScript et Vite. Le design et les écrans Conversations, Contacts, Groupes, Médiathèque, Sauvegardes et Paramètres sont conservés, mais aucun contenu WhatsApp fictif n’est préchargé. Les messages, contacts, groupes, médias et sauvegardes restent indisponibles tant qu’une intégration correspondante n’existe pas.

La liaison locale Baileys/Socket.IO déjà présente fournit un QR réel, des états de session réels, une session persistante côté backend et la déconnexion. Elle ne synchronise pas les messages, contacts, groupes ou médias.

## Démarrer en local

Node.js 20+ est requis pour le backend. Dans deux terminaux, depuis la racine du projet :

```bash
# Terminal 1 — frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 3000

# Terminal 2 — backend (premier lancement : npm ci)
cd backend
npm ci
npm run dev
```

Ouvrir `http://127.0.0.1:3000`, puis **Connexion → Connecter WhatsApp**. Le scan s’effectue dans WhatsApp → Appareils connectés → Lier un appareil. Après la première association, le backend restaure la session locale. Le Preview hébergé ne peut pas accéder au backend local et ne peut pas afficher le QR du compte.

Build/tests frontend : `npm run build` et `npm test`. Build/typecheck backend : `cd backend && npm run build` ou `npm run check`.

## Données et limites

La session Baileys est conservée sous le profil utilisateur du système d’exploitation, jamais dans le navigateur. L’interface reçoit seulement l’état de connexion et le QR temporaire en mémoire. Les états des sections métier restent explicitement non synchronisés; un état de connexion WhatsApp ne signifie pas que des messages ont été chargés.

Le nom d’affichage, le thème et la densité sont des préférences d’interface conservées localement. Les anciens messages, contacts, médias et historiques fictifs du magasin navigateur antérieur sont supprimés au prochain chargement; seuls le thème et le mode compact peuvent être repris.

Baileys est un projet non officiel qui utilise le protocole WhatsApp Web et n’est pas affilié à WhatsApp/Meta. Son utilisation dépend des conditions applicables au compte. Consulter [les instructions du backend local](backend/README.md), [l’architecture](architecture.md) et les [exigences](requirements.md).
