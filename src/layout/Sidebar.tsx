import { NavLink } from 'react-router-dom';
import {
  MessageSquare,
  UserRound,
  UsersRound,
  Images,
  DatabaseBackup,
  Settings2,
  QrCode,
} from 'lucide-react';
import { useConnectionSnapshot } from '../services/connectionClient';

export const sections = [
  { path: '/', label: 'Conversations', icon: MessageSquare },
  { path: '/contacts', label: 'Contacts', icon: UserRound },
  { path: '/groupes', label: 'Groupes', icon: UsersRound },
  { path: '/mediatheque', label: 'Médiathèque', icon: Images },
  { path: '/sauvegardes', label: 'Sauvegardes', icon: DatabaseBackup },
];

const systemSections = [
  { path: '/connexion', label: 'Connexion', icon: QrCode },
  { path: '/parametres', label: 'Paramètres', icon: Settings2 },
];

export default function Sidebar() {
  const connection = useConnectionSnapshot();
  const dotClass =
    connection.status === 'connected'
      ? ''
      : connection.status === 'connecting'
        ? ' is-connecting'
        : ' is-offline';

  return (
    <nav className="sidebar" aria-label="Navigation principale">
      <NavLink className="brand-mark" to="/" aria-label="WApp Client — accueil">
        <img src="/logo.png" alt="WApp" width={44} height={44} />
      </NavLink>

      <div className="sidebar-links">
        {sections.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className="sidebar-link"
            aria-label={label}
          >
            <Icon />
            <span className="sidebar-tooltip" aria-hidden="true">
              {label}
            </span>
          </NavLink>
        ))}
      </div>

      <div className="sidebar-system">
        <span className="sidebar-rule" aria-hidden="true" />
        {systemSections.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className="sidebar-link"
            aria-label={label}
          >
            <Icon />
            {path === '/connexion' && (
              <i
                className={`sidebar-badge-dot${dotClass}`}
                aria-hidden="true"
              />
            )}
            <span className="sidebar-tooltip" aria-hidden="true">
              {label}
            </span>
          </NavLink>
        ))}
        <span className="sidebar-version" aria-hidden="true">
          LOCAL
        </span>
      </div>
    </nav>
  );
}
