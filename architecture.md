# Architecture — WApp Client

## Socle et structure

WApp Client conserve React 18, TypeScript strict, Vite 6, React Router et Lucide. Le frontend garde ses routes et écrans sous `src/features/`. Le serveur statique Vite ne démarre pas Baileys et ne sert aucun identifiant de session.

`src/services/connectionClient.ts` utilise Socket.IO pour recevoir l’état réel de session et le QR temporaire du backend local. Le statut de liaison reste en mémoire et n’est jamais persisté dans le navigateur. `src/services/localPreferences.ts` ne stocke que le nom d’affichage local, le thème et la densité de l’interface; il retire l’ancien magasin fictif, sans en restaurer les messages ou entités.

Le backend indépendant vit sous `backend/`, avec sa propre configuration et son lockfile npm. `backend/src/index.ts` crée le serveur HTTP et Socket.IO; `whatsappSession.ts` encapsule les événements Baileys, la création du QR, la persistance des clés, les reconnexions et le logout; `paths.ts` place les clés sous le profil utilisateur de l’OS. Le serveur est attaché uniquement à `127.0.0.1:3210`, vérifie les origines localhost/Tauri et n’expose que `/health` et des événements de session. Le PNG QR éphémère nécessaire au scan est la seule donnée d’association transmise au frontend; aucune clé, paire de credentials, message ou autre donnée de compte n’est émise.

## Frontière des fonctionnalités

La liaison d’appareil est la seule fonction WhatsApp réelle. Les écrans Conversations, Contacts, Groupes, Médiathèque et Sauvegardes restent visuellement présents et indiquent leur indisponibilité; aucun contenu ni résultat n’est inventé. Thème, densité et nom d’affichage sont des préférences locales effectivement appliquées. Notifications, confidentialité et préférences d’envoi ne sont pas actives.

Un statut de session « connecté » signifie uniquement que Baileys confirme la liaison; il ne signifie jamais que les messages, contacts, groupes ou médias ont été importés. Leur future intégration devra utiliser des sources réelles et des états d’erreur/attente explicites, sans réintroduire de données d’exemple.

## Direction visuelle

L’interface conserve la direction bleu nuit, marine et cyan : panneaux denses mais lisibles, Figtree, contours fins, surfaces dégradées et statuts discrets. La page Connexion affiche le QR réel uniquement lorsque le backend local le transmet. Un Preview hébergé indique la disponibilité locale et n’essaie pas d’accéder au loopback du poste ou du Sandbox.

## Tauri 2 et exécution

Le protocole Socket.IO et l’API de session sont séparés du build web pour pouvoir être pilotés ultérieurement par un sidecar Tauri 2. Le wrapper Tauri devra superviser le lancement/arrêt du backend, conserver une CSP ciblée et protéger le stockage de session par le profil OS; le coffre-fort système peut remplacer les fichiers avant distribution Windows.

Développement web local : `npm run dev -- --host 127.0.0.1 --port 3000`. Backend : `cd backend && npm ci && npm run dev`. Builds : `npm run build` pour les ressources statiques dans `dist/`; `cd backend && npm run build` pour le backend. Tests frontend : `npm test`. Le manifeste `public/manus-routes.json` reste le catalogue des routes web.

## Référence Baileys

Baileys 7.2.3 est épinglé selon sa release npm, avec Node.js >=20. La documentation officielle décrit `connection.update`, `useMultiFileAuthState` et `creds.update` : https://baileys.wiki/quickstart. Le projet reste non officiel et doit être utilisé conformément aux conditions WhatsApp applicables.
