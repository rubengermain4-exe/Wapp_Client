# Architecture — WApp Client

## Socle et structure

WApp Client conserve React 18, TypeScript strict, Vite 6, React Router et Lucide. Le frontend garde ses routes et écrans sous `src/features/`. Le serveur statique Vite ne démarre pas Baileys et ne sert aucun identifiant de session.

`src/services/connectionClient.ts` utilise Socket.IO pour recevoir l’état réel de session et le QR temporaire du backend local. Le statut de liaison reste en mémoire et n’est jamais persisté dans le navigateur. `src/services/localPreferences.ts` ne stocke que le nom d’affichage local, le thème et la densité de l’interface; il retire l’ancien magasin fictif, sans en restaurer les messages ou entités.

Le backend indépendant vit sous `backend/`, avec sa propre configuration et son lockfile npm. `backend/src/index.ts` crée le serveur HTTP et Socket.IO; `whatsappSession.ts` encapsule les événements Baileys, la création du QR, la persistance des clés, les reconnexions, les messages et les actions; `paths.ts` place les clés sous le profil utilisateur de l’OS. Le serveur est attaché uniquement à `127.0.0.1:3210` et vérifie les origines localhost/Tauri. La session/authentification reste au backend; les messages et médias transmis à l’interface ne sont gardés qu’en mémoire du processus.

## Frontière des fonctionnalités

La liaison d’appareil, les conversations/messages/contacts transmis par Baileys et les opérations de messagerie implémentées sont des fonctions WhatsApp réelles. Aucun message d’exemple n’est injecté dans la session active. Les groupes, sauvegardes, notifications, confidentialité et paramètres métier non reliés à Baileys restent indisponibles. Thème, densité et nom d’affichage sont des préférences locales effectivement appliquées.

Un statut « connecté » signifie que Baileys a confirmé la liaison; il ne garantit pas que WhatsApp a transmis un historique, une présence, un média ou les droits d’effectuer une opération particulière. La quantité et l’exhaustivité de l’historique dépendent de WhatsApp. Les médias sont récupérés à la demande depuis les messages conservés temporairement en mémoire (15 Mo maximum) et les refus WhatsApp remontent comme erreurs explicites.

## Direction visuelle

L’interface conserve la direction bleu nuit, marine et cyan : panneaux denses mais lisibles, Figtree, contours fins, surfaces dégradées et statuts discrets. La page Connexion affiche le QR réel uniquement lorsque le backend local le transmet. Un Preview hébergé indique la disponibilité locale et n’essaie pas d’accéder au loopback du poste ou du Sandbox.

## Tauri 2 et exécution

Le protocole Socket.IO et l’API de session sont séparés du build web pour pouvoir être pilotés ultérieurement par un sidecar Tauri 2. Le wrapper Tauri devra superviser le lancement/arrêt du backend, conserver une CSP ciblée et protéger le stockage de session par le profil OS; le coffre-fort système peut remplacer les fichiers avant distribution Windows.

Développement web local : `npm run dev -- --host 127.0.0.1 --port 3000`. Backend : `cd backend && npm ci && npm run dev`. Builds : `npm run build` pour les ressources statiques dans `dist/`; `cd backend && npm run build` pour le backend. Tests frontend : `npm test`. Le manifeste `public/manus-routes.json` reste le catalogue des routes web.

## Référence Baileys

Baileys 7.2.3 est épinglé selon sa release npm, avec Node.js >=20. La documentation officielle décrit `connection.update`, `useMultiFileAuthState` et `creds.update` : https://baileys.wiki/quickstart. Le projet reste non officiel et doit être utilisé conformément aux conditions WhatsApp applicables.
