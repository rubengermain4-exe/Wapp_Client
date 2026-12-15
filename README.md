# WApp Client

Interface de messagerie desktop/web avec une identité visuelle bleu nuit, marine et cyan.

## Lancer le projet

```bash
npm install
npm run dev
```

Créer une version de production :

```bash
npm run build
npm run preview
```

## À propos des données

Les contacts et messages fictifs de démonstration ont été retirés. Le projet affiche un état vide tant qu'une vraie source de contacts et de messages n'est pas connectée.

Le service actuel est un adaptateur mémoire vide (`src/services/chatService.ts`). Il faudra le relier à la source réelle de l'application (API, SQLite/Tauri ou autre) pour retrouver les contacts, charger l'historique et envoyer des messages. Aucune donnée réelle n'était présente dans l'archive fournie.
