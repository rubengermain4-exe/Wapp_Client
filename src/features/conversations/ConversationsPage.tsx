import { useCallback, useEffect, useState } from 'react';
import { PanelRightClose, PanelRightOpen, ShieldCheck, Sparkles } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import { chatService } from '../../services';
import ConversationList from './ConversationList';
import ChatView from './ChatView';
import Avatar from '../../components/Avatar';

export default function ConversationsPage() {
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string>();
  const [details, setDetails] = useState(true);
  const refresh = useCallback(async () => setItems(await chatService.listConversations()), []);
  useEffect(() => { refresh(); }, [refresh]);
  async function open(id: string) { setActiveId(id); await chatService.markRead(id); await refresh(); }
  const active = items.find(c => c.id === activeId);

  return <main className={`chats ${active ? 'open' : ''} ${details ? 'details-open' : ''}`}>
    <ConversationList items={items} activeId={activeId} onOpen={open} />
    {active ? <ChatView key={active.id} conversation={active} onSent={refresh} onBack={() => setActiveId(undefined)} onToggleDetails={() => setDetails(v => !v)} />
      : <section className="chat welcome">
        <div className="welcome-top"><span className="secure"><ShieldCheck size={14}/> Messagerie privée</span><button className="icon" onClick={() => setDetails(v => !v)} aria-label="Afficher les détails">{details ? <PanelRightClose/> : <PanelRightOpen/>}</button></div>
        <div className="welcome-content"><div className="logo-orbit"><img src="/logo.png" alt="WApp Client"/></div><span className="eyebrow"><Sparkles size={14}/> VOTRE ESPACE DE CONVERSATION</span><h2>Tout commence<br/><span>par une discussion.</span></h2><p>Sélectionnez une conversation pour reprendre le fil, partager des fichiers et rester connecté.</p><div className="welcome-stats"><div><strong>{items.length.toString().padStart(2,'0')}</strong><small>Discussions</small></div><i/><div><strong>Privé</strong><small>Votre espace</small></div></div></div>
        <div className="welcome-footer">WAPP CLIENT <span>•</span> COMMUNICATION SIMPLIFIÉE</div>
      </section>}
    {active && details && <aside className="details-panel"><div className="details-heading"><span>INFORMATIONS</span><button className="icon" onClick={() => setDetails(false)}><PanelRightClose size={18}/></button></div><div className="profile-card"><Avatar name={active.name}/><h3>{active.name}</h3><p>{active.isGroup ? 'Conversation de groupe' : active.online ? 'En ligne' : 'Contact'}</p><span className="profile-status"><i/> Disponible</span></div><div className="detail-section"><h4>À PROPOS</h4><p>Les informations du contact seront affichées ici lorsqu'un profil réel sera connecté.</p></div><div className="detail-section"><h4>CONTENU PARTAGÉ</h4><div className="empty-shared"><Sparkles size={18}/><span>Aucun fichier partagé</span></div></div></aside>}
  </main>;
}
