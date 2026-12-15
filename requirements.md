# Exigences — WApp Client

## Produit

- Conserver React 18, TypeScript et Vite, ainsi que l’interface existante; faire évoluer le projet par étapes plutôt que le reconstruire.
- Garder une application responsive en français, dans l’identité visuelle bleu nuit, marine et cyan.
- Garder les données de démonstration et les adaptateurs métier sous `src/services/`; le frontend ne doit dépendre ni des clés Baileys ni des fichiers de session.
- Fournir un service Node.js indépendant sous `backend/`, avec Baileys et Socket.IO, préparé pour être lancé comme sidecar local sous Tauri 2.

## Sections et interactions

- Conversations : lister, rechercher et filtrer les discussions de démo, lire l’historique, rédiger/envoyer dans le magasin local, marquer lu/non lu et joindre un fichier en ne conservant que ses métadonnées.
- Contacts : lister, rechercher, consulter les fiches fictives et démarrer une discussion locale.
- Groupes : lister, consulter descriptions et membres de démonstration.
- Médiathèque : filtrer/rechercher images, vidéos, documents et audio; signaler les médias sans fichier source comme exemples non lisibles.
- Sauvegardes : afficher l’historique démo et ajouter une entrée simulée, sans exporter, téléverser ou restaurer des données.
- Paramètres : modifier profil, thème, notifications, options de confidentialité et préférences; conserver les réglages navigateur et expliciter leurs limites.
- Connexion : utiliser les événements réels Baileys `disconnected`, `connecting`, `connected` et `disconnecting`; afficher le QR reçu du backend, lancer/restaurer une session persistante locale et permettre une déconnexion propre. Aucun état connecté ne peut être créé par simulation.

## Frontière de sécurité et de données

- Socket.IO ne transporte que des états publics de connexion et, pendant l’association, l’image QR éphémère nécessaire au scan. Les identifiants et clés Baileys restent dans le backend.
- La session est écrite sous le profil OS de l’utilisateur, jamais dans `localStorage`, `sessionStorage` ou un bundle frontend. Le QR reste en mémoire et expire rapidement.
- Le serveur écoute seulement sur `127.0.0.1`; Socket.IO refuse les origines inconnues. Le Preview hébergé ne tente pas d’accéder au service local.
- Cette étape n’importe, ne lit et n’envoie aucun message, contact, groupe, statut ou média WhatsApp réel. Les autres écrans demeurent en mode démo.
- Baileys est non officiel et non affilié à WhatsApp; le projet ne doit pas automatiser l’envoi en masse ni masquer cette dépendance.

## Qualité

- Typage strict du frontend et du backend, gestion d’erreurs sans logs de QR ni d’identifiants, reconnexion progressive et arrêt propre.
- Commandes indépendantes et documentées pour frontend et backend; fichiers/session exclus de Git.
- `npm run build` et `cd backend && npm run build` doivent terminer sans erreurs; `npm test` conserve les tests des services de démonstration.
