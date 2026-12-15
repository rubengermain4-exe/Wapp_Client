# Exigences — WApp Client

## Produit

- Conserver React 18, TypeScript, Vite et l’interface responsive existante en français, dans l’identité visuelle bleu nuit, marine et cyan.
- Ne fournir ni conversations, messages, contacts, groupes, médias, sauvegardes, profils ou statuts WhatsApp fictifs.
- Ne remplacer aucune intégration absente par des mocks ou des réponses simulées. Les écrans non implémentés affichent un état indisponible ou en attente, sans bouton actif qui prétend réaliser l’opération.
- Conserver le service Node.js indépendant déjà présent sous `backend/`, avec Baileys et Socket.IO. Cette tâche ne doit pas étendre cette intégration aux messages ou aux autres données du compte.

## Sections et interactions

- Conversations, contacts, groupes, médias et sauvegardes : conserver les écrans et leur design, mais présenter clairement l’absence de source/synchronisation; ne pas afficher de données inventées ni simuler recherche, envoi, réception, lecture, pièce jointe, création, export ou restauration.
- Paramètres : ne garder actives que les options effectivement appliquées à l’interface (nom d’affichage local, thème et mode compact). Notifications, confidentialité et contrôles liés aux messages sont indisponibles tant qu’ils ne sont pas intégrés.
- Connexion : refléter uniquement les événements réels du backend Baileys, afficher le QR reçu du backend, restaurer la session locale et permettre une déconnexion réelle. Aucun état connecté ne peut être créé par simulation.

## Frontière de sécurité et de données

- Socket.IO ne transporte que les états publics de connexion et, pendant l’association, l’image QR éphémère nécessaire au scan. Les identifiants et clés Baileys restent dans le backend.
- La session est écrite sous le profil OS de l’utilisateur, jamais dans `localStorage`, `sessionStorage` ou un bundle frontend. Le QR reste en mémoire et expire rapidement.
- Le serveur écoute seulement sur `127.0.0.1`; Socket.IO refuse les origines inconnues. Le Preview hébergé ne tente pas d’accéder au service local.
- Le statut « connecté » décrit la session Baileys uniquement; il ne signifie pas que des messages, contacts, groupes ou médias ont été synchronisés.
- Les données du magasin de démonstration antérieur doivent être retirées; seuls le thème et le mode compact peuvent être migrés vers le nouveau magasin de préférences.
- Baileys est non officiel et non affilié à WhatsApp; le projet ne doit pas automatiser l’envoi en masse ni masquer cette dépendance.

## Qualité

- Typage strict du frontend et du backend, gestion d’erreurs sans logs de QR ni d’identifiants, reconnexion progressive et arrêt propre.
- Commandes indépendantes et documentées pour frontend et backend; fichiers/session exclus de Git.
- Les tests vérifient les préférences réellement persistées, la suppression de l’ancien état simulé et l’absence de succès annoncés lors d’un échec d’écriture.
- `npm run build`, `npm test`, `cd backend && npm run build` et `npm run check` doivent terminer sans erreurs.
