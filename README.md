# WApp Client

Client de messagerie web de démonstration en React 18, TypeScript strict et Vite, dans l’identité visuelle bleu nuit, marine et cyan du projet. L’application couvre les conversations, contacts, groupes, médiathèque, sauvegardes, paramètres et le parcours de connexion simulé.

## Lancer le projet

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3000
```

Créer une version de production et exécuter les tests des services :

```bash
npm run build
npm test
```

## Mode de démonstration

Les jeux de données fictifs sont centralisés dans `src/services/demoData.ts`. Les services sous `src/services/` fournissent des adaptateurs locaux et enregistrent les actions modifiables dans le stockage local du navigateur. Aucun compte WhatsApp ni service externe n’est contacté.

Les messages envoyés sont conservés localement. Une pièce jointe n’enregistre que son nom, son type et sa taille; le fichier n’est ni téléversé ni conservé. Les trois images affichées sont des visuels locaux; les éléments vidéo, audio, documents, sauvegardes et le code QR qui n’ont pas de source réelle sont signalés comme exemples d’interface ou simulations. Aucune archive n’est exportée ou restaurée.

Aucune intégration Baileys ni backend Node.js/WhatsApp n’est incluse. Les contrats de services permettent de remplacer le mode local plus tard sans présenter les simulations actuelles comme des échanges réels.
