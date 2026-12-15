import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, Settings2 } from 'lucide-react';
import Sidebar from '../layout/Sidebar';
import ConversationsPage from '../features/conversations/ConversationsPage';
import ContactsPage from '../features/contacts/ContactsPage';
import GroupsPage from '../features/groups/GroupsPage';
import MediaPage from '../features/media/MediaPage';
import BackupsPage from '../features/backups/BackupsPage';
import SettingsPage from '../features/settings/SettingsPage';
import ConnectionPage from '../features/connection/ConnectionPage';
import { demoService } from '../services';
import { useConnectionSnapshot } from '../services/connectionClient';

const pageNames: Record<string, string> = { '/': 'Conversations', '/contacts': 'Contacts', '/groupes': 'Groupes', '/mediatheque': 'Médiathèque', '/sauvegardes': 'Sauvegardes', '/parametres': 'Paramètres', '/connexion': 'Connexion' };
function connectionLabel(status: string, available: boolean) {
  if (status === 'connected') return 'Connecté';
  if (status === 'connecting') return 'Connexion…';
  if (status === 'disconnecting') return 'Déconnexion…';
  return available ? 'Déconnecté' : 'Backend local indisponible';
}

function Workspace() {
  const location = useLocation();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(demoService.getSettings());
  const connection = useConnectionSnapshot();
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.compact = String(settings.preferences.compactMode);
  }, [settings]);
  useEffect(() => {
    const refresh = () => setSettings(demoService.getSettings());
    window.addEventListener('wapp-settings-change', refresh);
    return () => window.removeEventListener('wapp-settings-change', refresh);
  }, []);
  const page = pageNames[location.pathname] ?? 'WApp Client';
  const connectionText = connectionLabel(connection.status, connection.backendAvailable);
  return <div className="shell"><Sidebar/><div className="workspace"><header className="topbar"><div className="breadcrumb"><span className="breadcrumb-root">WAPP</span><span className="breadcrumb-sep">/</span><strong>{page}</strong></div><div className="topbar-actions"><span className="demo-mode-chip"><i/> DONNÉES DÉMO</span><button className="topbar-connection" title="État fourni par le backend Baileys local" aria-label={`État WhatsApp : ${connectionText}`} onClick={() => navigate('/connexion')}><i className={`status-dot ${connection.status === 'connected' ? 'is-online' : ''}`}/>{connectionText}<ChevronDown size={14}/></button><span className="topbar-separator"/><span className="icon topbar-icon" title="Notifications système non activées dans la démo" aria-label="Notifications non activées"><Bell size={17}/><i/></span><span className="user-chip"><span className="user-monogram">{settings.profile.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'W'}</span><span><strong>{settings.profile.name}</strong><small>Profil local</small></span><Settings2 size={15}/></span></div></header><div className="route-host"><Routes><Route path="/" element={<ConversationsPage/>}/><Route path="/contacts" element={<ContactsPage/>}/><Route path="/groupes" element={<GroupsPage/>}/><Route path="/mediatheque" element={<MediaPage/>}/><Route path="/sauvegardes" element={<BackupsPage/>}/><Route path="/parametres" element={<SettingsPage/>}/><Route path="/connexion" element={<ConnectionPage/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></div></div></div>;
}
export default function App() { return <Workspace/>; }
