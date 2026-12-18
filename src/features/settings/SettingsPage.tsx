
import { useEffect, useState } from 'react';
import {
  AlertCircle, Bell, Check, Languages, LockKeyhole,
  Palette, Save, Search, Settings2, UserRound,
  RefreshCw, Download, Rocket
} from 'lucide-react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { isTauri, invoke } from '@tauri-apps/api/core';
import PageHeading from '../../components/PageHeading';
import { getLocalPreferences, saveLocalPreferences } from '../../services/localPreferences';
import type { LocalPreferences } from '../../types';

export default function SettingsPage() {
  const [settings, setSettings] = useState(getLocalPreferences);
  const [saved, setSaved] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [updateStatus, setUpdateStatus] = useState('');
  const [updateVersion, setUpdateVersion] = useState('');
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<any>(null);
  const [storage, setStorage] = useState<StorageStats | null>(null);
  const [storageError, setStorageError] = useState('');
  const [clearingCache, setClearingCache] = useState(false);

  function update(next: LocalPreferences) {
    setSettings(next);
    const persisted = saveLocalPreferences(next);
    setSaved(persisted
      ? 'Préférences locales enregistrées.'
      : 'Préférence appliquée à l’écran, mais le stockage local est indisponible.');
  }

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  useEffect(() => {
    if (!isTauri()) return;
    void refreshStorage();
  }, []);

  async function refreshStorage() {
    try {
      const result = await invoke<StorageStats>('storage_get_stats');
      setStorage(result);
      setStorageError('');
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : String(error));
    }
  }

  async function clearStorageCache() {
    setClearingCache(true);
    try {
      await invoke('storage_clear_cache');
      await refreshStorage();
      setSaved('Cache local supprimé.');
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : String(error));
    } finally {
      setClearingCache(false);
    }
  }

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
  }

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(''), 2800);
    return () => window.clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    const query = searchQuery.trim().toLocaleLowerCase('fr');
    document.querySelectorAll<HTMLElement>('.settings-card').forEach((card) => {
      card.hidden = Boolean(query) && !card.innerText.toLocaleLowerCase('fr').includes(query);
    });
    document.querySelectorAll<HTMLButtonElement>('.settings-toc button').forEach((button) => {
      button.hidden = Boolean(query) && !button.innerText.toLocaleLowerCase('fr').includes(query);
    });
  }, [searchQuery]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('.settings-search input')?.focus();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  async function checkForUpdates() {
    if (!isTauri()) {
      setUpdateStatus('La recherche de mises à jour est disponible uniquement dans l’application de bureau.');
      return;
    }

    setChecking(true);
    setUpdateStatus('Recherche des mises à jour...');
    setAvailableUpdate(null);
    setUpdateVersion('');

    try {
      const result = await check();

      if (result) {
        setAvailableUpdate(result);
        setUpdateVersion(result.version);
        setUpdateStatus(`Une nouvelle version (${result.version}) est disponible.`);
      } else {
        setUpdateStatus('WApp est déjà à jour.');
      }
    } catch (error) {
      setUpdateStatus(
        `Impossible de vérifier les mises à jour : ${error instanceof Error ? error.message : String(error)}`
      );
    } finally {
      setChecking(false);
    }
  }

  async function installUpdate() {
    if (!availableUpdate) return;

    setInstalling(true);
    setUpdateStatus('Téléchargement et installation en cours...');

    try {
      await availableUpdate.downloadAndInstall();
      setUpdateStatus('Mise à jour installée. Redémarrage de WApp...');
      await relaunch();
    } catch (error) {
      setUpdateStatus(
        `Échec de l'installation : ${error instanceof Error ? error.message : String(error)}`
      );
      setInstalling(false);
    }
  }

  return (
    <main className="section-page settings-page">
      <PageHeading
        eyebrow="PRÉFÉRENCES DE L’APPLICATION"
        title="Paramètres"
        description="Personnalisez les éléments d’interface réellement pris en charge sur cet appareil."
        icon={Settings2}
        action={saved
          ? <span className="saved-indicator" role="status"><Check size={15}/>{saved}</span>
          : <span className="local-only-pill"><Save size={14}/> Enregistrement local</span>}
      />

      <div className="settings-search">
        <Search size={18}/>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Rechercher un paramètre..."
          aria-label="Rechercher un paramètre"
        />
        <kbd>Ctrl</kbd><kbd>K</kbd>
      </div>

      <div className="settings-layout">
        <nav className="settings-toc" aria-label="Rubriques des paramètres">
          <button type="button" onClick={() => jumpTo('profil')}><UserRound size={16}/>Profil local</button>
          <button type="button" onClick={() => jumpTo('apparence')}><Palette size={16}/>Apparence</button>
          <button type="button" onClick={() => jumpTo('notifications')}><Bell size={16}/>Notifications</button>
          <button type="button" onClick={() => jumpTo('confidentialite')}><LockKeyhole size={16}/>Confidentialité</button>
          <button type="button" onClick={() => jumpTo('preferences')}><Languages size={16}/>Préférences</button>
          <button type="button" onClick={() => jumpTo('stockage')}><LockKeyhole size={16}/>Stockage local</button>
          <button type="button" onClick={() => jumpTo('updates')}><Rocket size={16}/>Mises à jour</button>
        </nav>

        <div className="settings-sections">
          <section className="settings-card" id="profil">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><UserRound size={18}/></span>
              <div><h2>Nom d’affichage local</h2><p>Ce nom apparaît uniquement dans l’interface et ne modifie pas le profil WhatsApp.</p></div>
            </div>
            <div className="profile-editor">
              <AvatarPreview name={settings.displayName}/>
              <div className="settings-fields">
                <label>Nom affiché dans l’application
                  <input value={settings.displayName} maxLength={48} placeholder="Utilisateur local" onChange={(event) => update({ ...settings, displayName: event.target.value })}/>
                </label>
              </div>
            </div>
          </section>

          <section className="settings-card" id="apparence">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><Palette size={18}/></span>
              <div><h2>Apparence</h2><p>Ces réglages sont appliqués à l’interface et conservés localement.</p></div>
            </div>
            <div className="theme-choices">
              <button type="button" className={`theme-choice dark-choice ${settings.theme === 'dark' ? 'chosen' : ''}`} aria-pressed={settings.theme === 'dark'} onClick={() => update({ ...settings, theme: 'dark' })}>
                <span className="theme-swatch dark-swatch"/><span><strong>Vert profond</strong><small>Interface sombre</small></span>
              </button>
              <button type="button" className={`theme-choice light-choice ${settings.theme === 'light' ? 'chosen' : ''}`} aria-pressed={settings.theme === 'light'} onClick={() => update({ ...settings, theme: 'light' })}>
                <span className="theme-swatch light-swatch"/><span><strong>Clair</strong><small>Interface claire</small></span>
              </button>
            </div>
          </section>

          <section className="settings-card" id="notifications">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><Bell size={18}/></span>
              <div><h2>Notifications</h2><p>Les notifications WhatsApp ne sont pas gérées par cette version.</p></div>
            </div>
            <UnavailableNotice>Les alertes système et leurs préférences ne sont pas disponibles. Aucun réglage de notification n’est enregistré ni appliqué.</UnavailableNotice>
          </section>

          <section className="settings-card" id="confidentialite">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><LockKeyhole size={18}/></span>
              <div><h2>Confidentialité</h2><p>Les contrôles de confidentialité du compte ne sont pas intégrés.</p></div>
            </div>
            <UnavailableNotice>La présence, la visibilité du profil et les confirmations de lecture ne sont pas modifiées depuis WApp Client.</UnavailableNotice>
          </section>

          <section className="settings-card" id="preferences">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><Languages size={18}/></span>
              <div><h2>Préférences</h2><p>Langue de l’interface et densité d’affichage.</p></div>
            </div>
            <UnavailableNotice>Le réglage « Entrée pour envoyer » sera disponible avec la messagerie. Aucun compositeur de message n’est actif pour le moment.</UnavailableNotice>
            <ToggleRow title="Mode compact" detail="Réduit l’espacement de l’interface sur cet appareil." checked={settings.compactMode} onChange={(value) => update({ ...settings, compactMode: value })}/>
            <div className="preference-language">
              <span><strong>Langue</strong><small>L’interface de cette version est en français.</small></span>
              <span className="language-value">Français</span>
            </div>
          </section>

          <section className="settings-card" id="stockage">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><LockKeyhole size={18}/></span>
              <div><h2>Stockage local WApp</h2><p>Espace de données local de l’application sur cet ordinateur.</p></div>
            </div>
            {!isTauri() ? (
              <UnavailableNotice>Le gestionnaire de stockage est disponible dans l’application WApp Desktop.</UnavailableNotice>
            ) : storage ? (
              <>
                <div className="storage-overview">
                  <div className="storage-overview-top"><strong>{formatBytes(storage.usedBytes)}</strong><span>sur {formatBytes(storage.limitBytes)}</span></div>
                  <div className="storage-meter"><i style={{ width: `${Math.min(100, storage.usedBytes / storage.limitBytes * 100)}%` }}/></div>
                  <small>{Math.max(0, 100 - storage.usedBytes / storage.limitBytes * 100).toFixed(1)} % disponibles · {storage.files} fichiers</small>
                </div>
                <div className="storage-breakdown">
                  <div><span>Photos, vidéos, audio et documents</span><strong>{formatBytes(storage.mediaBytes)}</strong></div>
                  <div><span>Base de données</span><strong>{formatBytes(storage.databaseBytes)}</strong></div>
                  <div><span>Cache système</span><strong>{formatBytes(storage.cacheBytes)}</strong></div>
                </div>
                <div className="storage-path"><small>Emplacement du stockage</small><code>{storage.root}</code></div>
                <div className="update-actions">
                  <button type="button" className="update-button" onClick={() => void refreshStorage()}><RefreshCw size={15}/>Actualiser</button>
                  <button type="button" className="update-button secondary" onClick={() => void clearStorageCache()} disabled={clearingCache}><Download size={15}/>{clearingCache ? 'Nettoyage...' : 'Vider le cache'}</button>
                </div>
              </>
            ) : (
              <div className="settings-unavailable"><AlertCircle size={16}/><span><strong>{storageError ? 'Erreur de stockage' : 'Initialisation'}</strong><small>{storageError || 'Initialisation du dossier local...'}</small></span></div>
            )}
            {storageError && storage && <div className="settings-unavailable"><AlertCircle size={16}/><span><strong>Attention</strong><small>{storageError}</small></span></div>}
            <div className="storage-security-note"><LockKeyhole size={15}/><span>Cette première intégration prépare les dossiers et le quota local. Le chiffrement persistant des messages et contacts ainsi que le téléchargement automatique en arrière-plan ne sont pas encore activés.</span></div>
          </section>

          <section className="settings-card" id="updates">
            <div className="settings-card-heading">
              <span className="settings-section-icon"><Rocket size={18}/></span>
              <div>
                <h2>Mises à jour</h2>
                <p>Maintenez WApp à jour directement depuis GitHub, sans télécharger manuellement chaque installateur.</p>
              </div>
            </div>

            <div className="update-panel">
              <div className="update-panel-info">
                <span className="update-icon"><Rocket size={22}/></span>
                <div>
                  <strong>WApp Desktop</strong>
                  <small>Vérification des nouvelles versions disponibles.</small>
                </div>
              </div>

              {updateStatus && (
                <div className="update-status" role="status">
                  {checking || installing
                    ? <RefreshCw size={16} className="update-spinner"/>
                    : <AlertCircle size={16}/>}
                  <span>{updateStatus}</span>
                </div>
              )}

              {updateVersion && (
                <p className="update-version">Version disponible : <strong>{updateVersion}</strong></p>
              )}

              <div className="update-actions">
                {!availableUpdate ? (
                  <button type="button" className="update-button" onClick={checkForUpdates} disabled={checking || installing}>
                    <RefreshCw size={16}/>
                    {checking ? 'Vérification...' : 'Vérifier les mises à jour'}
                  </button>
                ) : (
                  <button type="button" className="update-button" onClick={installUpdate} disabled={installing}>
                    <Download size={16}/>
                    {installing ? 'Installation...' : 'Télécharger et installer'}
                  </button>
                )}
              </div>
            </div>
          </section>

          <div className="settings-disclaimer">
            <LockKeyhole size={15}/> Seuls le nom d’affichage, le thème et la densité sont stockés localement. Aucun identifiant WhatsApp n’est enregistré ici.
          </div>
        </div>
      </div>
    </main>
  );
}

function ToggleRow({ title, detail, checked, onChange }: { title: string; detail: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <div className="toggle-row">
      <span><strong>{title}</strong><small>{detail}</small></span>
      <button type="button" className={`toggle ${checked ? 'on' : ''}`} role="switch" aria-checked={checked} aria-label={title} onClick={() => onChange(!checked)}><i/></button>
    </div>
  );
}

function UnavailableNotice({ children }: { children: string }) {
  return <div className="settings-unavailable" role="status"><AlertCircle size={16}/><span><strong>Indisponible</strong><small>{children}</small></span></div>;
}

function AvatarPreview({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('') || 'UL';
  return <span className="settings-avatar">{initials.toUpperCase()}</span>;
}

 type StorageStats = { root: string; limitBytes: number; usedBytes: number; mediaBytes: number; databaseBytes: number; cacheBytes: number; files: number };
