import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from '../layout/Sidebar';
import ConversationsPage from '../features/conversations/ConversationsPage';
import ContactsPage from '../features/contacts/ContactsPage';
import GroupsPage from '../features/groups/GroupsPage';
import MediaPage from '../features/media/MediaPage';
import BackupsPage from '../features/backups/BackupsPage';
import SettingsPage from '../features/settings/SettingsPage';
import ConnectionPage from '../features/connection/ConnectionPage';
import { getLocalPreferences } from '../services/localPreferences';
import { useConnectionSnapshot } from '../services/connectionClient';
import { syncDesktopWindowTheme } from '../services/desktopWindow';

const pageNames: Record<string, string> = {
  '/': 'Conversations',
  '/contacts': 'Contacts',
  '/groupes': 'Groupes',
  '/mediatheque': 'Médiathèque',
  '/sauvegardes': 'Sauvegardes',
  '/parametres': 'Paramètres',
  '/connexion': 'Connexion',
};

function connectionLabel(status: string, available: boolean) {
  if (status === 'connected') return 'Connecté';
  if (status === 'connecting') return 'Connexion…';
  if (status === 'disconnecting') return 'Déconnexion…';
  return available ? 'Déconnecté' : 'Backend hors ligne';
}

function Workspace() {
  const location = useLocation();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState(getLocalPreferences);
  const connection = useConnectionSnapshot();

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.compact = String(preferences.compactMode);
    void syncDesktopWindowTheme(preferences.theme);
  }, [preferences]);

  useEffect(() => {
    const refresh = () => setPreferences(getLocalPreferences());
    window.addEventListener('wapp-preferences-change', refresh);
    return () => window.removeEventListener('wapp-preferences-change', refresh);
  }, []);

  const page = pageNames[location.pathname] ?? 'WApp Client';
  const connectionText = connectionLabel(connection.status, connection.backendAvailable);
  const isConnected = connection.status === 'connected';
  const isConnecting = connection.status === 'connecting';
  const displayName = preferences.displayName.trim() || 'Utilisateur local';
  const initials =
    displayName
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'UL';

  return (
    <div className="shell">
      <Sidebar />
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span className="breadcrumb-root">WAPP</span>
            <span className="breadcrumb-sep" aria-hidden="true">
              /
            </span>
            <strong>{page}</strong>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className={`topbar-connection${isConnected ? ' is-connected' : isConnecting ? ' is-connecting' : ''}`}
              title="État fourni par le backend Baileys local"
              aria-label={`État WhatsApp : ${connectionText}`}
              onClick={() => navigate('/connexion')}
            >
              <i
                className={`status-dot${isConnected ? ' is-online' : isConnecting ? ' is-connecting' : ''}`}
                aria-hidden="true"
              />
              <span className="topbar-connection-text">{connectionText}</span>
            </button>

            <button
              type="button"
              className="user-chip"
              onClick={() => navigate('/parametres')}
              title="Ouvrir les préférences locales"
              aria-label={`${displayName} — ouvrir les paramètres`}
            >
              <span className="user-monogram">{initials}</span>
              <span className="user-chip-name">{displayName}</span>
            </button>
          </div>
        </header>

        <div className="route-host">
          <Routes>
            <Route path="/" element={<ConversationsPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/groupes" element={<GroupsPage />} />
            <Route path="/mediatheque" element={<MediaPage />} />
            <Route path="/sauvegardes" element={<BackupsPage />} />
            <Route path="/parametres" element={<SettingsPage />} />
            <Route path="/connexion" element={<ConnectionPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return <Workspace />;
}
