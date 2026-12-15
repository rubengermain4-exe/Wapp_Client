# Exigences — WApp Client

## Produit

- Conserver React 18, TypeScript, Vite et l’architecture du dépôt fourni; améliorer les sections existantes plutôt que reconstruire le projet.
- Fournir une application responsive de démonstration en français, dans l’identité visuelle bleu nuit, marine et cyan déjà présente.
- Centraliser les jeux de données et accéder aux fonctions par des services typés, avec une frontière remplaçable pour un futur backend Node.js + Baileys.
- Ne pas intégrer Baileys, de backend WhatsApp, d’authentification ou d’accès à un compte réel.

## Sections et interactions

- Conversations : lister, rechercher et filtrer les discussions, lire l’historique, rédiger/envoyer des messages dans le magasin de démonstration, marquer lu/non lu et joindre un fichier en ne conservant que ses métadonnées dans le navigateur.
- Contacts : lister, rechercher, consulter les fiches et démarrer une discussion locale de démonstration.
- Groupes : lister, consulter descriptions et membres issus des contacts de démonstration.
- Médiathèque : filtrer/rechercher images, vidéos, documents et audio; les fichiers sans source réelle doivent être signalés comme exemples non lisibles.
- Sauvegardes : afficher un historique et permettre d’ajouter une entrée simulée, sans exporter, téléverser ou restaurer de données.
- Paramètres : modifier profil, thème, notifications, options de confidentialité et préférences; conserver les réglages locaux et indiquer explicitement leurs limites.
- Connexion : présenter un motif QR non scannable et des états déconnecté/en attente/connecté modifiables localement, sans ouvrir de session externe.

## Données et transparence

- Les données initiales sont des exemples fictifs centralisés sous `src/services/`.
- Les interactions locales modifiables sont enregistrées dans `localStorage`; aucun envoi externe n’a lieu.
- Les actions non disponibles (appels réels, lecture d’un média absent, sauvegarde réelle, liaison WhatsApp) ne doivent pas être présentées comme exécutées.
- Les contrôles affichés doivent produire une action observable et cohérente ou expliquer clairement leur indisponibilité.

## Qualité

- Typage TypeScript strict et composants fonctionnels modulaires.
- Responsive desktop/tablette/mobile, navigation identifiable et contrôles accessibles au clavier.
- `npm run build` doit terminer sans erreurs.
