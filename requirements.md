# Exigences — WApp Client

## Produit

- Conserver React 18, TypeScript, Vite et l’interface responsive existante en français, dans l’identité visuelle bleu nuit, marine et cyan.
- Ne fournir ni conversations, messages, contacts, groupes, médias, sauvegardes, profils ou statuts WhatsApp fictifs.
- Ne remplacer aucune intégration absente par des mocks ou des réponses simulées. Les contrôles ne sont actifs que lorsqu’ils appellent une opération réelle et affichent explicitement les refus ou limites de WhatsApp.
- Réutiliser le service Node.js indépendant sous `backend/`, Baileys et Socket.IO pour les conversations, médias et événements avancés; vérifier l’API réellement installée avant de l’utiliser.

## Sections et interactions

- Conversations et contacts : afficher uniquement les éléments transmis par la session réelle. Prendre en charge texte, médias, reçus, citations, réactions, transfert, suppression, saisie et présence. Les vues groupes et sauvegardes non reliées à Baileys restent indisponibles; ne pas afficher de données inventées.
- Paramètres : ne garder actives que les options effectivement appliquées à l’interface (nom d’affichage local, thème et mode compact). Notifications, confidentialité et contrôles liés aux messages sont indisponibles tant qu’ils ne sont pas intégrés.
- Connexion : refléter uniquement les événements réels du backend Baileys, afficher le QR reçu du backend, restaurer la session locale et permettre une déconnexion réelle. Aucun état connecté ne peut être créé par simulation.

## Frontière de sécurité et de données

- Socket.IO transporte les états publics, le QR éphémère, les conversations/messages/contacts observés, les médias explicitement demandés et les opérations d’envoi locales. Les identifiants et clés Baileys restent dans le backend.
- La session est écrite sous le profil OS de l’utilisateur, jamais dans `localStorage`, `sessionStorage` ou un bundle frontend. Le QR reste en mémoire et expire rapidement.
- Le serveur écoute seulement sur `127.0.0.1`; Socket.IO refuse les origines inconnues. Le Preview hébergé ne tente pas d’accéder au service local.
- Le statut « connecté » décrit la session Baileys uniquement; il ne garantit ni la disponibilité/exhaustivité de l’historique, ni les droits d’effectuer une opération. Les pièces jointes sont limitées à 15 Mo et les médias entrants sont téléchargés à la demande.
- Les données du magasin de démonstration antérieur doivent être retirées; seuls le thème et le mode compact peuvent être migrés vers le nouveau magasin de préférences.
- Baileys est non officiel et non affilié à WhatsApp; le projet ne doit pas automatiser l’envoi en masse ni masquer cette dépendance.

## Qualité

- Typage strict du frontend et du backend, gestion d’erreurs sans logs de QR ni d’identifiants, reconnexion progressive et arrêt propre.
- Commandes indépendantes et documentées pour frontend et backend; fichiers/session exclus de Git.
- Les tests vérifient les préférences persistées, les erreurs explicites du backend déconnecté et les contrats Socket.IO; les envois/réceptions réels dépendent d’une session WhatsApp associée et d’appareils de test.
- `npm run build`, `npm test`, `cd backend && npm run build` et `npm run check` doivent terminer sans erreurs.
