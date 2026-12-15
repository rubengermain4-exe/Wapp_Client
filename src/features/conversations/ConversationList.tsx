import { Link } from 'react-router-dom';
import { MessageCircle, Search } from 'lucide-react';

export default function ConversationList() {
  return <aside className="list"><div className="list-heading"><div><span className="eyebrow">ESPACE WHATSAPP</span><h1>Messages<span className="count">—</span></h1></div></div>
    <label className="search unavailable-search"><Search size={17}/><input aria-label="Recherche de messages indisponible" disabled placeholder="Recherche indisponible"/></label>
    <div className="list-subheading"><span>CONVERSATIONS</span><span className="list-subheading-count">Non synchronisées</span></div>
    <div className="no-conversations" role="status"><div className="no-conversations-icon"><MessageCircle size={23}/></div><strong>Messages indisponibles</strong><p>Cette version ne synchronise pas encore les conversations WhatsApp.</p><Link className="connection-inline-link" to="/connexion">Consulter la connexion</Link></div>
    <div className="list-bottom"><span className="connection-dot"/> Aucune donnée de conversation chargée</div>
  </aside>;
}
