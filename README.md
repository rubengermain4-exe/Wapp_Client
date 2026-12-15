# WApp Client

Client local de messagerie avec interface React 18, TypeScript et Vite. Les conversations, contacts, groupes, médias, sauvegardes et paramètres restent des données de démonstration. L’étape 2 ajoute une connexion locale réelle par Baileys; elle ne synchronise pas encore les messages, contacts ou médias WhatsApp.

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

Ouvrir `http://127.0.0.1:3000`, puis **Connexion → Connecter WhatsApp**. Le scan s’effectue dans WhatsApp → Appareils connectés → Lier un appareil. Après la première association, le backend restaure la session locale. Le Preview hébergé n’accède volontairement pas au backend local et ne peut pas afficher un QR de compte.

Build/tests frontend : `npm run build` et `npm test`. Build/typecheck backend : `cd backend && npm run build` ou `npm run check`.

## Données et limites

La session Baileys est conservée sous le profil utilisateur du système d’exploitation, jamais dans le navigateur. L’interface reçoit seulement l’état de connexion et le QR temporaire en mémoire. Les autres écrans conservent leurs données de démonstration; aucun échange réel n’est encore importé ou envoyé.

Baileys est un projet non officiel qui utilise le protocole WhatsApp Web et n’est pas affilié à WhatsApp/Meta. Son utilisation dépend des conditions applicables au compte. Consulter [les instructions du backend local](backend/README.md), [l’architecture](architecture.md), [les exigences](requirements.md) et les [sources des visuels](MEDIA_SOURCES.md).
