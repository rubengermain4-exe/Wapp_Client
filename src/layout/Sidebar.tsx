import { NavLink } from 'react-router-dom';
import { MessageSquare, UserRound, UsersRound, Images, DatabaseBackup, Settings2, QrCode } from 'lucide-react';

export const sections = [
  { path: '/', label: 'Conversations', icon: MessageSquare },
  { path: '/contacts', label: 'Contacts', icon: UserRound },
  { path: '/groupes', label: 'Groupes', icon: UsersRound },
  { path: '/mediatheque', label: 'Médiathèque', icon: Images },
  { path: '/sauvegardes', label: 'Sauvegardes', icon: DatabaseBackup },
  { path: '/parametres', label: 'Paramètres', icon: Settings2 },
  { path: '/connexion', label: 'Connexion', icon: QrCode },
];
export default function Sidebar() {
  return <nav className="sidebar" aria-label="Navigation principale">
    <NavLink className="brand-mark" to="/" aria-label="WApp Client — accueil"><img src="/logo.png" alt="" width={42} height={42}/></NavLink>
    <span className="sidebar-rule"/>
    <div className="sidebar-links">{sections.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} title={label} aria-label={label}><Icon size={19}/><span>{label}</span></NavLink>)}</div>
    <div className="sidebar-bottom"><span className="sidebar-version">LOCAL</span><span className="sidebar-help" title="Messages, contacts et médias non synchronisés" aria-label="Données métier en attente de synchronisation">i</span></div>
  </nav>;
}
