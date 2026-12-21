import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  Download,
  Languages,
  LockKeyhole,
  Palette,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Settings2,
  UserRound,
  X,
} from 'lucide-react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { isTauri } from '@tauri-apps/api/core';
import PageHeading from '../../components/PageHeading';
import { getLocalPreferences, saveLocalPreferences } from '../../services/localPreferences';
import type { LocalPreferences } from '../../types';

type SectionId =
  | 'profil'
  | 'apparence'
  | 'notifications'
  | 'confidentialite'
  | 'preferences'
  | 'updates';

const TOC_ITEMS: Array<{
  id: SectionId;
  label: string;
  icon: typeof UserRound;
  keywords: string;
}> = [
  {
    id: 'profil',
    label: 'Profil local',
    icon: UserRound,
    keywords: 'profil nom affichage local utilisateur avatar',
  },
  {
    id: 'apparence',
    label: 'Apparence',
    icon: Palette,
    keywords: 'apparence theme sombre clair obsidienne mode nuit jour couleur',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    keywords: 'notifications alertes son systeme indisponible',
  },
  {
    id: 'confidentialite',
    label: 'Confidentialité',
    icon: LockKeyhole,
    keywords: 'confidentialite presence visibilite lecture photo indisponible',
  },
  {
    id: 'preferences',
    label: 'Préférences',
    icon: Languages,
    keywords: 'preferences langue francais mode compact densite entree envoyer',
  },
  {
    id: 'updates',
    label: 'Mises à jour',
    icon: Rocket,
    keywords: 'mise a jour update version github desktop installer verifier',
  },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState(getLocalPreferences);
  const [saved, setSaved] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<SectionId>('profil');
  const [updateStatus, setUpdateStatus] = useState('');
  const [updateVersion, setUpdateVersion] = useState('');
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<any>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  function update(next: LocalPreferences) {
    setSettings(next);
    const persisted = saveLocalPreferences(next);
    setSaved(
      persisted
        ? 'Enregistré localement'
        : 'Appliqué (stockage local indisponible)',
    );
  }

  function jumpTo(id: SectionId) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(''), 2600);
    return () => window.clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  const visibleIds = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('fr');
    if (!q) return new Set<SectionId>(TOC_ITEMS.map((item) => item.id));
    return new Set<SectionId>(
      TOC_ITEMS.filter((item) =>
        `${item.label} ${item.keywords}`.toLocaleLowerCase('fr').includes(q),
      ).map((item) => item.id),
    );
  }, [searchQuery]);

  async function checkForUpdates() {
    if (!isTauri()) {
      setUpdateStatus(
        'La recherche de mises à jour est disponible uniquement dans l’application de bureau.',
      );
      return;
    }

    setChecking(true);
    setUpdateStatus('Recherche des mises à jour…');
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
        `Impossible de vérifier les mises à jour : ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setChecking(false);
    }
  }

  async function installUpdate() {
    if (!availableUpdate) return;
    setInstalling(true);
    setUpdateStatus('Téléchargement et installation en cours…');

    try {
      await availableUpdate.downloadAndInstall();
      setUpdateStatus('Mise à jour installée. Redémarrage de WApp…');
      await relaunch();
    } catch (error) {
      setUpdateStatus(
        `Échec de l’installation : ${error instanceof Error ? error.message : String(error)}`,
      );
      setInstalling(false);
    }
  }

  return (
    <main className="section-page settings-page">
      <PageHeading
        eyebrow="PRÉFÉRENCES DE L’APPLICATION"
        title="Paramètres"
        description="Personnalisez les réglages d’interface réellement pris en charge sur cet appareil."
        icon={Settings2}
        action={
          saved ? (
            <span className="saved-indicator" role="status">
              <Check size={14} />
              {saved}
            </span>
          ) : (
            <span className="local-only-pill">
              <Save size={13} /> Enregistrement local
            </span>
          )
        }
      />

      <div className="settings-search">
        <Search size={17} />
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Rechercher un paramètre…"
          aria-label="Rechercher un paramètre"
        />
        {searchQuery ? (
          <button
            type="button"
            className="search-clear"
            aria-label="Effacer la recherche"
            onClick={() => setSearchQuery('')}
          >
            <X size={12} />
          </button>
        ) : (
          <span className="settings-kbd-group" aria-hidden="true">
            <kbd>Ctrl</kbd>
            <kbd>K</kbd>
          </span>
        )}
      </div>

      <div className="settings-layout">
        <nav className="settings-toc" aria-label="Rubriques des paramètres">
          {TOC_ITEMS.filter((item) => visibleIds.has(item.id)).map(
            ({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={activeSection === id ? 'active' : ''}
                onClick={() => jumpTo(id)}
              >
                <span className="settings-toc-icon" aria-hidden="true">
                  <Icon size={14} />
                </span>
                {label}
              </button>
            ),
          )}
        </nav>

        <div className="settings-sections">
          {visibleIds.size === 0 && (
            <div className="settings-card">
              <div className="empty-state" role="status">
                <span className="empty-state-icon">
                  <Search size={22} />
                </span>
                <strong>Aucun paramètre trouvé</strong>
                <span>
                  Aucun réglage ne correspond à « {searchQuery} ».
                </span>
              </div>
            </div>
          )}

          {visibleIds.has('profil') && (
            <section className="settings-card" id="profil">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <UserRound size={18} />
                </span>
                <div>
                  <h2>Nom d’affichage local</h2>
                  <p>
                    Ce nom apparaît uniquement dans l’interface et ne modifie pas
                    votre profil WhatsApp.
                  </p>
                </div>
              </div>
              <div className="profile-editor">
                <AvatarPreview name={settings.displayName} />
                <div className="settings-fields">
                  <label>
                    Nom affiché dans l’application
                    <input
                      value={settings.displayName}
                      maxLength={48}
                      placeholder="Utilisateur local"
                      onChange={(event) =>
                        update({ ...settings, displayName: event.target.value })
                      }
                    />
                  </label>
                </div>
              </div>
            </section>
          )}

          {visibleIds.has('apparence') && (
            <section className="settings-card" id="apparence">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <Palette size={18} />
                </span>
                <div>
                  <h2>Apparence</h2>
                  <p>
                    Ces réglages sont appliqués instantanément et conservés
                    localement.
                  </p>
                </div>
              </div>

              <div className="theme-choices">
                <button
                  type="button"
                  className={`theme-choice${settings.theme === 'dark' ? ' chosen' : ''}`}
                  aria-pressed={settings.theme === 'dark'}
                  onClick={() => update({ ...settings, theme: 'dark' })}
                >
                  <div className="theme-preview theme-preview-dark" aria-hidden="true">
                    <span className="tp-rail">
                      <i className="tp-dot" />
                      <i className="tp-dot-muted" />
                      <i className="tp-dot-muted" />
                    </span>
                    <span className="tp-pane">
                      <i className="tp-bubble tp-bubble-in" />
                      <i className="tp-bubble tp-bubble-out" />
                    </span>
                  </div>
                  <div className="theme-choice-meta">
                    <span>
                      <strong>Obsidienne sombre</strong>
                      <small>Contraste doux et reposant</small>
                    </span>
                    <span className="theme-check" aria-hidden="true">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`theme-choice${settings.theme === 'light' ? ' chosen' : ''}`}
                  aria-pressed={settings.theme === 'light'}
                  onClick={() => update({ ...settings, theme: 'light' })}
                >
                  <div className="theme-preview theme-preview-light" aria-hidden="true">
                    <span className="tp-rail">
                      <i className="tp-dot" />
                      <i className="tp-dot-muted" />
                      <i className="tp-dot-muted" />
                    </span>
                    <span className="tp-pane">
                      <i className="tp-bubble tp-bubble-in" />
                      <i className="tp-bubble tp-bubble-out" />
                    </span>
                  </div>
                  <div className="theme-choice-meta">
                    <span>
                      <strong>Albâtre clair</strong>
                      <small>Lumineux et épuré</small>
                    </span>
                    <span className="theme-check" aria-hidden="true">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  </div>
                </button>
              </div>
            </section>
          )}

          {visibleIds.has('notifications') && (
            <section className="settings-card" id="notifications">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <Bell size={18} />
                </span>
                <div>
                  <h2>Notifications</h2>
                  <p>Les notifications WhatsApp ne sont pas gérées par cette version.</p>
                </div>
              </div>
              <UnavailableNotice>
                Les alertes système et leurs préférences ne sont pas disponibles.
                Aucun réglage de notification n’est enregistré ni appliqué.
              </UnavailableNotice>
            </section>
          )}

          {visibleIds.has('confidentialite') && (
            <section className="settings-card" id="confidentialite">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <LockKeyhole size={18} />
                </span>
                <div>
                  <h2>Confidentialité</h2>
                  <p>Les contrôles de confidentialité du compte ne sont pas intégrés.</p>
                </div>
              </div>
              <UnavailableNotice>
                La présence, la visibilité du profil et les confirmations de
                lecture ne sont pas modifiées depuis WApp Client.
              </UnavailableNotice>
            </section>
          )}

          {visibleIds.has('preferences') && (
            <section className="settings-card" id="preferences">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <Languages size={18} />
                </span>
                <div>
                  <h2>Préférences</h2>
                  <p>Langue de l’interface et densité d’affichage.</p>
                </div>
              </div>

              <UnavailableNotice>
                L’option de personnalisation « Entrée pour envoyer » n’est pas
                encore configurable : Entrée envoie le message et Maj + Entrée
                ajoute une ligne.
              </UnavailableNotice>

              <ToggleRow
                title="Mode compact"
                detail="Réduit l’espacement des listes et des bulles de messages."
                checked={settings.compactMode}
                onChange={(value) => update({ ...settings, compactMode: value })}
              />

              <div className="preference-language">
                <span>
                  <strong>Langue</strong>
                  <small>L’interface de cette version est en français.</small>
                </span>
                <span className="language-value">Français</span>
              </div>
            </section>
          )}

          {visibleIds.has('updates') && (
            <section className="settings-card" id="updates">
              <div className="settings-card-heading">
                <span className="settings-section-icon">
                  <Rocket size={18} />
                </span>
                <div>
                  <h2>Mises à jour</h2>
                  <p>
                    Maintenez WApp à jour directement depuis GitHub, sans
                    télécharger manuellement chaque installateur.
                  </p>
                </div>
              </div>

              <div className="update-panel">
                <div className="update-panel-info">
                  <span className="update-icon">
                    <Rocket size={20} />
                  </span>
                  <div>
                    <strong>WApp Desktop</strong>
                    <small>Vérification des nouvelles versions disponibles.</small>
                  </div>
                </div>

                {updateStatus && (
                  <div className="update-status" role="status">
                    {checking || installing ? (
                      <RefreshCw size={15} className="update-spinner" />
                    ) : (
                      <AlertCircle size={15} />
                    )}
                    <span>{updateStatus}</span>
                  </div>
                )}

                {updateVersion && (
                  <p className="update-version">
                    Version disponible : <strong>{updateVersion}</strong>
                  </p>
                )}

                <div className="update-actions">
                  {!availableUpdate ? (
                    <button
                      type="button"
                      className="update-button"
                      onClick={checkForUpdates}
                      disabled={checking || installing}
                    >
                      <RefreshCw size={15} />
                      {checking ? 'Vérification…' : 'Vérifier les mises à jour'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="update-button"
                      onClick={installUpdate}
                      disabled={installing}
                    >
                      <Download size={15} />
                      {installing ? 'Installation…' : 'Télécharger et installer'}
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="settings-disclaimer">
            <LockKeyhole size={14} />
            Seuls le nom d’affichage, le thème et la densité sont stockés
            localement. Aucun identifiant WhatsApp n’est enregistré ici.
          </div>
        </div>
      </div>
    </main>
  );
}

function ToggleRow({
  title,
  detail,
  checked,
  onChange,
}: {
  title: string;
  detail: string;
  checked: boolean;
  onChange(value: boolean): void;
}) {
  return (
    <div className="toggle-row">
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <button
        type="button"
        className={`toggle${checked ? ' on' : ''}`}
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
      >
        <i aria-hidden="true" />
      </button>
    </div>
  );
}

function UnavailableNotice({ children }: { children: string }) {
  return (
    <div className="settings-unavailable" role="status">
      <AlertCircle size={16} />
      <span>
        <strong>Indisponible</strong>
        <small>{children}</small>
      </span>
    </div>
  );
}

function AvatarPreview({ name }: { name: string }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('') || 'UL';
  return <span className="settings-avatar">{initials.toUpperCase()}</span>;
}
