# WApp Client — Build, Installation & Release Windows x64 (.exe / NSIS)

WApp Client utilise **Tauri 2** pour empaqueter l’interface React/Vite et le backend local Baileys/Socket.IO en application desktop Windows 11 légère, avec un installateur **NSIS (`setup.exe`)** et un binaire sidecar autonome (`wapp-backend.exe`, zéro prérequis Node.js pour l’utilisateur final).

---

## 1. Architecture desktop Windows

- **Fenêtre principale (`wapp-client.exe`)** : Tauri 2 + WebView2 (natif sur Windows 11, bootstrapper automatique sur Windows 10 si absent).
- **Instance unique** : `tauri-plugin-single-instance` ramène la fenêtre existante au premier plan si l’utilisateur clique deux fois sur le raccourci, évitant tout conflit sur la session WhatsApp.
- **Thèmes clair / sombre** : les thèmes **Bleu nuit (`dark`)** et **Clair (`light`)** sont conservés et synchronisés avec la barre de titre native Windows 11 (`src/services/desktopWindow.ts`).
- **Sidecar local (`wapp-backend.exe`)** : exécutable Node.js 22 SEA intégrant `backend/src/index.ts`, `baileys-core` et ses modules WASM (`simd.wasm` / `nosimd.wasm`). Il démarre automatiquement sur `127.0.0.1:3210` et s’arrête proprement à la fermeture de la fenêtre (`WAPP_SUPERVISED=1`).
- **Séparation des données utilisateur** :
  - Binaires installés : `%LOCALAPPDATA%\WApp Client\` (installation `currentUser`, sans élévation administrateur UAC).
  - Session WhatsApp (`auth/`) : `%LOCALAPPDATA%\WAppClient\auth\` (passé explicitement via `WAPP_DATA_DIR`). Les réinstallations et mises à jour n’effacent jamais la session WhatsApp.

---

## 2. Build automatique via GitHub Actions (`windows-latest`)

Le workflow [`.github/workflows/build-windows.yml`](../.github/workflows/build-windows.yml) compile, teste et publie automatiquement la version Windows x64 :

1. **Déclenchement manuel** : GitHub → **Actions** → **Build Windows x64 (.exe & NSIS Installer)** → **Run workflow** (avec version optionnelle `X.Y.Z`).
2. **Déclenchement automatique sur tag** :
   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```
   Un tag `v*` met à jour la version dans `src-tauri/tauri.conf.json`, génère le `setup.exe` + archive portable `.zip` et crée automatiquement la **GitHub Release**.
3. **Artéfacts disponibles après chaque run** :
   - `wapp-client-windows-x64-nsis-installer` : `WApp Client_<version>_x64-setup.exe`
   - `wapp-client-windows-x64-portable` : `WApp-Client_<version>_x64-portable.zip`, `wapp-client.exe` et `wapp-backend.exe`

### Tests automatisés exécutés sur Windows
- `npm test` & `npm run build` (frontend React/Vite)
- `cd backend && npm run check && npm run build` (TypeScript strict backend)
- `scripts/smoke-test-windows.ps1 -Phase sidecar` : valide l’en-tête PE de `wapp-backend-x86_64-pc-windows-msvc.exe`, démarre le binaire sur port isolé, vérifie `GET /health`, l’acceptation de `http://tauri.localhost`, le rejet `403` d’une origine externe et l’arrêt propre code `0` à la fermeture de `stdin`.
- `scripts/smoke-test-windows.ps1 -Phase bundle` : valide `wapp-client.exe`, `wapp-backend.exe` et `*-setup.exe`, lance `wapp-client.exe` sur Windows, vérifie que le sidecar répond sur `http://127.0.0.1:3210/health`, puis ferme l’application et vérifie qu’aucun processus `wapp-backend.exe` orphelin ne subsiste.

---

## 3. Build local sur un PC Windows 10 / 11

### Prérequis Windows
- **Node.js 22 LTS** (installateur officiel `nodejs.org`, requis pour Node SEA)
- **Rust (`rustup`)** avec la cible `x86_64-pc-windows-msvc`
- **Visual Studio Build Tools 2022** (charge de travail *Desktop development with C++*)
- **Microsoft Edge WebView2** (préinstallé sur Windows 11)

### Commandes
```powershell
# 1. Dépendances
npm ci
cd backend
npm ci
cd ..

# 2. Construire le sidecar Windows (.exe)
cd backend
npm run build:sidecar
cd ..

# 3. Smoke-test du sidecar
pwsh -File scripts/smoke-test-windows.ps1 -Phase sidecar

# 4. Construire wapp-client.exe et l'installateur NSIS setup.exe
npx tauri build --target x86_64-pc-windows-msvc --bundles nsis

# 5. Smoke-test du bundle complet
pwsh -File scripts/smoke-test-windows.ps1 -Phase bundle
```

Sorties générées :
- Exécutable : `src-tauri\target\x86_64-pc-windows-msvc\release\wapp-client.exe`
- Sidecar : `src-tauri\target\x86_64-pc-windows-msvc\release\wapp-backend.exe`
- Installateur NSIS : `src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\WApp Client_<version>_x64-setup.exe`

---

## 4. Installation utilisateur sur Windows 11

1. Télécharger `WApp Client_<version>_x64-setup.exe` depuis les Releases ou artéfacts GitHub Actions.
2. Lancer le fichier (si Windows SmartScreen affiche un avertissement sur un build non signé Authenticode : *Informations complémentaires → Exécuter quand même*).
3. L’installation s’effectue en français dans le profil utilisateur courant sans droits administrateur.
4. Ouvrir **WApp Client**, aller dans **Connexion → Connecter WhatsApp**, puis scanner le QR code depuis WhatsApp sur téléphone.
5. Lors d’une mise à jour future, relancer simplement le nouveau `setup.exe` : la session stockée dans `%LOCALAPPDATA%\WAppClient\auth` reste intacte.
