# Architecture — WApp Client

## Socle et structure

WApp Client conserve React 18, TypeScript strict, Vite 6, React Router et Lucide. Le frontend garde `HashRouter`, les routes sont composées dans `src/app/App.tsx` et les écrans fonctionnels restent sous `src/features/`. Le serveur statique Vite ne démarre pas Baileys et ne sert aucun identifiant de session.

Les données fictives et réglages de démonstration restent sous `src/services/demoData.ts`, `demoService.ts`, `demoStore.ts` et `chatService.ts`. L’adaptateur de connexion distinct `src/services/connectionClient.ts` utilise un singleton Socket.IO client; l’état courant et l’image QR restent en mémoire. La connexion n’est jamais persistée dans le stockage navigateur.

Le backend indépendant vit sous `backend/`, avec sa propre configuration et son propre lockfile npm. `backend/src/index.ts` crée le serveur HTTP et Socket.IO; `whatsappSession.ts` encapsule les événements Baileys, la création du QR, la persistance des clés, les reconnexions et le logout; `paths.ts` place les clés sous le profil utilisateur de l’OS. Le serveur est attaché uniquement à `127.0.0.1:3210`, vérifie les origines localhost/Tauri et n’expose que `/health` et des événements de session. La seule donnée d’association destinée au frontend est le PNG QR éphémère nécessaire au scan; aucune clé, paire de credentials, message ou donnée de compte n’est émise.

## Frontière des fonctionnalités

À cette étape, seule la connexion d’appareil utilise WhatsApp Web via Baileys. Conversations, contacts, groupes, médias, sauvegardes et paramètres restent explicitement fictifs/locaux. Les futures données réelles devront passer par de nouveaux adaptateurs/contrats et ne seront pas ajoutées au canal de connexion.

## Direction visuelle

L’interface conserve la direction bleu nuit, marine et cyan : panneaux denses mais lisibles, Figtree, contours fins, surfaces dégradées et statuts discrets. La page Connexion réutilise les cartes et étapes visuelles existantes, avec le QR réel uniquement lorsque le backend local le transmet. Un Preview hébergé affiche la disponibilité locale et les commandes de démarrage; il ne se connecte pas au loopback du poste ni à celui du Sandbox.

## Tauri 2 et exécution

Le protocole Socket.IO et l’API de session sont séparés du build web pour pouvoir être pilotés ultérieurement par un sidecar Tauri 2. Le wrapper Tauri devra superviser le lancement/arrêt du backend, conserver une CSP ciblée et protéger le stockage de session par le profil OS; le coffre-fort système peut remplacer les fichiers avant distribution Windows.

Développement web local : `npm run dev -- --host 127.0.0.1 --port 3000`. Backend : `cd backend && npm ci && npm run dev`. Builds : `npm run build` pour les ressources statiques dans `dist/`; `cd backend && npm run build` pour le backend. Tests de services frontend : `npm test`. Le manifeste `public/manus-routes.json` reste le catalogue des routes web.

## Référence Baileys

Baileys 7.2.3 est épinglé selon sa release npm, avec Node.js >=20. La documentation officielle décrit `connection.update`, `useMultiFileAuthState` et `creds.update` : https://baileys.wiki/quickstart. Le projet reste non officiel et doit être utilisé conformément aux conditions WhatsApp applicables.
