import { ArrowUpRight, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import ConversationList from './ConversationList';

export default function ConversationsPage() {
  return <main className="chats"><ConversationList/><section className="chat welcome">
    <div className="welcome-top"><span className="secure"><ShieldCheck size={14}/> ESPACE LOCAL</span><span className="welcome-safe"><i/> Messages non synchronisés</span></div>
    <div className="welcome-content"><div className="logo-orbit"><img src="/logo.png" alt="WApp Client"/></div><span className="eyebrow"><MessageCircle size={14}/> MESSAGERIE WHATSAPP</span><h2>Les conversations ne sont pas encore disponibles.</h2><p>Cette version peut établir une liaison WhatsApp locale, mais elle ne lit ni n’importe les messages, les contacts ou les médias du compte.</p><div className="message-sync-note" role="status"><strong>La liaison et la synchronisation sont deux fonctions distinctes.</strong><span>Un état « connecté » confirme uniquement la session locale; il ne signifie pas que les messages ont été chargés.</span></div><Link className="primary-button connection-cta" to="/connexion">Consulter l’état de connexion <ArrowUpRight size={16}/></Link></div>
    <div className="welcome-footer">WAPP CLIENT <span>•</span> MESSAGES EN ATTENTE D’INTÉGRATION</div>
  </section></main>;
}
