# Architecture — WApp Client

## Socle et structure

WApp Client conserve le socle fourni : React 18, TypeScript strict, Vite 6, React Router et Lucide. React Router a été mis à jour vers une version corrigée tout en conservant l’API de routes SPA du projet. L’application utilise `HashRouter`; elle ne déclare ni serveur ni base de données. Le point d’entrée reste `src/main.tsx`, les routes sont composées dans `src/app/App.tsx` et les zones fonctionnelles sont séparées sous `src/features/`.

Les contrats métier communs sont dans `src/types/index.ts`. Les données de démonstration centralisées et typées sont dans `src/services/demoData.ts`. `src/services/chatService.ts` fournit l’adaptateur local de conversations; `src/services/demoService.ts` expose les contacts, groupes, médias, sauvegardes, préférences et états de connexion; `src/services/demoStore.ts` persiste seulement les états modifiables dans `localStorage`. Les composants React consomment les services, pas le stockage directement. Une future intégration Node.js/Baileys pourra remplacer ces adaptateurs sans être simulée par l’interface actuelle.

Les écrans réutilisables sont dans `src/components/`, la navigation dans `src/layout/`, et les styles partagés dans `src/styles/global.css` avec un petit complément pour la navigation des paramètres. Les exemples média réellement fournis sont de petits fichiers locaux sous `public/media/`; les entrées vidéo, audio, documents et de sauvegarde qui n’ont pas de fichier source sont présentées explicitement comme exemples.

## Direction visuelle

La direction validée reprend le client de messagerie bleu nuit, marine et cyan de la base : une interface de travail dense mais aérée, à panneaux, avec Figtree, contrastes soignés, contours fins, surfaces en dégradé marin et accents cyan. Les motifs distinctifs sont l’icône de marque lumineuse, les cartes à coins doux et les statuts de connexion discrets. Les interactions restent directes et réversibles; les actions simulées sont nommées comme telles et n’impliquent jamais une connexion réelle.

## Exécution

Développement : `npm run dev -- --host 0.0.0.0 --port 3000`. Production : `npm run build` produit les ressources statiques Vite dans `dist/`. Les tests ciblés des services se lancent avec `npm test`. Le fichier `public/manus-routes.json` décrit les routes fonctionnelles.
