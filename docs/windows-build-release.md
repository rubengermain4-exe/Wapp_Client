# WApp — Build, Installation & Release Windows x64

WApp utilise **Tauri 2** pour empaqueter l’interface React/Vite et le backend local Baileys/Socket.IO en application desktop Windows 11 légère, avec deux artéfacts finaux propres et sans dossiers imbriqués :

1. **`WApp-Setup-x64.exe`** — Installateur NSIS (`currentUser`, sans UAC).
2. **`WApp-Portable-x64.zip`** — Archive portable plate contenant uniquement `WApp.exe` et `wapp-backend.exe` au même niveau.

---

## 1. Architecture desktop Windows

- **Exécutable principal (`WApp.exe`)** : Tauri 2 (`windows_subsystem = "windows"`, aucune fenêtre console) + WebView2 (natif sur Windows 11, bootstrapper automatique sur Windows 10 si absent).
- **Instance unique** : `tauri-plugin-single-instance` ramène la fenêtre existante au premier plan si l’utilisateur clique deux fois sur le raccourci, évitant tout conflit sur la session WhatsApp.
- **Raccourcis Windows** (`productName = "WApp"`) :
  - Un seul raccourci Bureau nommé **`WApp`**.
  - Une seule entrée Menu Démarrer nommée **`WApp`** (directement dans Programmes, sans sous-dossier inutile).
- **Thèmes clair / sombre** : les thèmes **Bleu nuit (`dark`)** et **Clair (`light`)** sont conservés et synchronisés avec la barre de titre native Windows 11 (`src/services/desktopWindow.ts`).
- **Sidecar interne silencieux (`wapp-backend.exe`)** : exécutable autonome Node.js 22 SEA intégrant `backend/src/index.ts`, `baileys-core` et ses modules WASM (`simd.wasm` / `nosimd.wasm`). Il est lancé silencieusement par `tauri-plugin-shell` (flag Win32 `CREATE_NO_WINDOW`, aucune fenêtre console) sur `127.0.0.1:3210` et s’arrête proprement à la fermeture de `WApp.exe` (arrêt explicite + watchdog `WAPP_PARENT_PID`).
- **Séparation stricte application / données utilisateur** :
  - Installation application (NSIS `currentUser`) : `%LOCALAPPDATA%\WApp\`
  - Session WhatsApp & données locales (`WAPP_DATA_DIR`) : `%LOCALAPPDATA%\WAppClient\auth\`
  - Les réinstallations, mises à jour ou lancements portables ne modifient ni n’effacent jamais la session WhatsApp.

---

## 2. Faisabilité d’un exécutable portable mono-fichier unique

Il est techniquement possible d’empaqueter `wapp-backend.exe` à l’intérieur de `WApp.exe` (via `include_bytes!` en Rust ou un lanceur auto-extractible 7-Zip/NSIS qui extrait vers `%TEMP%` au démarrage), **mais cette approche présente 3 compromis majeurs tant que Baileys tourne sur Node.js** :

1. **Performance au démarrage & disque** : `wapp-backend.exe` (runtime Node 22 + Baileys + WASM) pèse ~93 Mo. L’extraire dans `%TEMP%` ajoute 1 à 3 s de latence disque + analyse antivirus à froid, ou laisse ~93 Mo persistants dans `%TEMP%`.
2. **Sécurité & faux positifs SmartScreen / Windows Defender** : un `.exe` non signé qui écrit puis exécute un second `.exe` depuis `%TEMP%` déclenche fréquemment les heuristiques « dropper » de Windows Defender et des EDR d’entreprise.
3. **Fiabilité** : les politiques Windows `AppLocker` / `WDAC` bloquent souvent l’exécution depuis `%TEMP%`, et un fichier verrouillé après crash bloque le redémarrage suivant.

**Conclusion :** le format **installateur unique `WApp-Setup-x64.exe`** (recommandé pour les utilisateurs finaux) + **ZIP portable plat `WApp-Portable-x64.zip` (`WApp.exe` + `wapp-backend.exe`)** offre un démarrage instantané, zéro extraction temporaire et une fiabilité maximale (identique au modèle WhatsApp Desktop / Discord / VS Code). Un véritable binaire portable mono-fichier sans compromis ne deviendrait pertinent que si le protocole WhatsApp lui-même était réécrit nativement en Rust sans runtime Node.js.

---

## 3. Build automatique via GitHub Actions (`windows-latest`)

Le workflow [`.github/workflows/build-windows.yml`](../.github/workflows/build-windows.yml) compile, vérifie la structure exacte des artéfacts, exécute les smoke tests Windows et publie :

1. **Build manuel** : GitHub → **Actions** → **Build Windows x64 (.exe & NSIS Installer)** → **Run workflow**. Il produit des artefacts de test, mais ne publie pas de Release updater. Pour publier une mise à jour signée, utilise un tag `vX.Y.Z`.
2. **Déclenchement automatique sur tag** :
   ```bash
   git tag v0.1.1
   git push origin v0.1.1
   ```
   Un tag `v*` met à jour la version dans `src-tauri/tauri.conf.json`, génère les artefacts updater signés et publie une **GitHub Release** contenant :
   - `WApp-Setup-x64.exe` — installateur initial.
   - `WApp-Portable-x64.zip` — application portable.
   - `WApp-Setup-x64.nsis.zip` — archive utilisée par Tauri Updater.
   - `WApp-Setup-x64.nsis.zip.sig` — signature de l'archive updater.
   - `latest.json` — manifeste consulté par l'application.
3. **Artéfacts GitHub Actions** :
   - `WApp-Setup-x64` → `WApp-Setup-x64.exe`
   - `WApp-Portable-x64` → `WApp-Portable-x64.zip` (`WApp.exe` + `wapp-backend.exe` à la racine)

### Tests automatisés exécutés sur Windows (`scripts/smoke-test-windows.ps1`)
- `npm test` & `npm run build` (frontend) + `cd backend && npm run check && npm run build` (backend).
- **Phase `sidecar`** : vérifie l’en-tête PE, `GET /health`, l’acceptation Socket.IO pour `http://tauri.localhost`, le rejet `403` d’une origine externe, le rejet `403` d’un jeton `/__shutdown` invalide et l’arrêt propre code `0` avec jeton valide.
- **Phase `release`** : vérifie les deux artefacts standards et, sur une Release taguée, les trois fichiers updater signés (`.nsis.zip`, `.sig`, `latest.json`). Elle vérifie aussi que le ZIP portable contient strictement `WApp.exe` et `wapp-backend.exe` à plat, lance l'application extraite, confirme le démarrage du backend sur `127.0.0.1:3210/health`, puis vérifie l'arrêt du sidecar.

---

## 4. Build local sur un PC Windows 10 / 11

### Prérequis Windows
- **Node.js 22 LTS** (installateur officiel `nodejs.org`, requis pour Node SEA)
- **Rust (`rustup`)** avec la cible `x86_64-pc-windows-msvc`
- **Visual Studio Build Tools 2022** (*Desktop development with C++*)
- **Microsoft Edge WebView2** (préinstallé sur Windows 11)

### Commandes
```powershell
npm ci
cd backend; npm ci; npm run build:sidecar; cd ..
pwsh -File scripts/smoke-test-windows.ps1 -Phase sidecar
npx tauri build --target x86_64-pc-windows-msvc --bundles nsis
```

---

## 5. Installation utilisateur sur Windows 11

1. Télécharger **`WApp-Setup-x64.exe`** (ou décompresser **`WApp-Portable-x64.zip`** dans un dossier et lancer **`WApp.exe`**).
2. Avec `WApp-Setup-x64.exe`, l’installation se fait en français dans `%LOCALAPPDATA%\WApp` sans droits administrateur et crée un seul raccourci **WApp** (Bureau + Menu Démarrer).
3. Ouvrir **WApp**, aller dans **Connexion → Connecter WhatsApp**, puis scanner le QR code depuis WhatsApp sur téléphone.
4. Après l'installation initiale d'une version compatible avec Tauri Updater, ouvrir **Paramètres → Mises à jour** puis cliquer sur **Vérifier les mises à jour**. Les nouvelles versions signées sont téléchargées depuis la GitHub Release et installées sans supprimer la session dans `%LOCALAPPDATA%\WAppClient\auth`.
