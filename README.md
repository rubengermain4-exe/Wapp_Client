# WApp Client

Application locale responsive en React 18, TypeScript et Vite. Le design et les écrans Conversations, Contacts, Groupes, Médiathèque, Sauvegardes et Paramètres sont conservés. Aucune conversation ou pièce jointe fictive n’est préchargée; les chats, contacts et messages présentés viennent uniquement des événements Baileys reçus.

La liaison Baileys/Socket.IO fournit l’association QR/code, synchronise les conversations, contacts et messages que WhatsApp transmet, et prend en charge les messages texte, pièces jointes, accusés, citations, réactions, transfert, suppression, présence et saisie. Les fichiers sont limités à 15 Mo; les médias reçus sont téléchargés à la demande et les données restent en mémoire du backend.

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

Ouvrir `http://127.0.0.1:3000`, puis **Connexion → Connecter WhatsApp**. Le scan s’effectue dans WhatsApp → Appareils connectés → Lier un appareil. Après la première association, le backend restaure la session locale. Le Preview hébergé ne peut pas accéder au backend local et ne peut pas afficher le QR du compte. Les envois, reçus, codecs de message vocal et permissions de suppression/transfert doivent être vérifiés avec un appareil WhatsApp associé; sans session liée, le backend retourne explicitement une erreur.

Build/tests frontend : `npm run build` et `npm test`. Build/typecheck backend : `cd backend && npm run build` ou `npm run check`.

## Version desktop Windows (.exe / NSIS)

L’application desktop Windows x64 (Tauri 2 + sidecar backend autonome + installateur NSIS `setup.exe`) est configurée sous `src-tauri/` et compilée automatiquement sur `windows-latest` via GitHub Actions (`.github/workflows/build-windows.yml`). Consulter [le guide de build, installation et release Windows](docs/windows-build-release.md).

## Données et limites

La session Baileys est conservée sous le profil utilisateur du système d’exploitation, jamais dans le navigateur. L’interface reçoit l’état et le QR temporaire, ainsi que les entités/message/media explicitement demandés. Les médias transitent localement via Socket.IO; un téléchargement s’appuie sur les données du message conservées en mémoire du backend et peut échouer si ce message n’est plus en cache ou si WhatsApp ne fournit plus le fichier.

Le nom d’affichage, le thème et la densité sont des préférences d’interface conservées localement. Les anciens messages, contacts, médias et historiques fictifs du magasin navigateur antérieur sont supprimés au prochain chargement; seuls le thème et le mode compact peuvent être repris. Les opérations de messagerie sont disponibles uniquement lorsque le backend local rapporte une session Baileys connectée.

Baileys est un projet non officiel qui utilise le protocole WhatsApp Web et n’est pas affilié à WhatsApp/Meta. Son utilisation dépend des conditions applicables au compte. Consulter [les instructions du backend local](backend/README.md), [l’architecture](architecture.md) et les [exigences](requirements.md).
