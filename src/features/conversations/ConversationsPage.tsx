import { useCallback, useEffect, useState } from 'react';
import { PanelRightClose, PanelRightOpen, ShieldCheck, Sparkles, Image as ImageIcon } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import { chatService, demoService } from '../../services';
import ConversationList from './ConversationList';
import ChatView from './ChatView';
import Avatar from '../../components/Avatar';

export default function ConversationsPage() {
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string>();
  const [details, setDetails] = useState(true);
  const refresh = useCallback(async () => setItems(await chatService.listConversations()), []);
  useEffect(() => { const pending = sessionStorage.getItem('wapp-open-conversation'); if (pending) { setActiveId(pending); sessionStorage.removeItem('wapp-open-conversation'); } void refresh(); }, [refresh]);
  async function open(id: string) { setActiveId(id); await chatService.markRead(id); await refresh(); }
  async function markUnread(id: string) { await chatService.markUnread(id); setActiveId(undefined); await refresh(); }
  const active = items.find((conversation) => conversation.id === activeId);
  const group = active?.groupId ? demoService.listGroups().find((item) => item.id === active.groupId) : undefined;
  const contact = active?.contactId ? demoService.listContacts().find((item) => item.id === active.contactId) : undefined;
  const shared = demoService.listMedia().filter((item) => item.kind === 'image').slice(0, 3);
  return <main className={`chats ${active ? 'open' : ''} ${details ? 'details-open' : ''}`}>
    <ConversationList items={items} activeId={activeId} onOpen={open}/>
    {active ? <ChatView key={active.id} conversation={active} onSent={refresh} onBack={() => setActiveId(undefined)} onToggleDetails={() => setDetails((value) => !value)} onMarkUnread={() => markUnread(active.id)}/> : <section className="chat welcome">
      <div className="welcome-top"><span className="secure"><ShieldCheck size={14}/> Espace de démonstration</span><span className="welcome-safe"><i/> Fonctionnement local</span></div>
      <div className="welcome-content"><div className="logo-orbit"><img src="/logo.png" alt="WApp Client"/></div><span className="eyebrow"><Sparkles size={14}/> VOTRE ESPACE DE CONVERSATION</span><h2>Tout commence<br/><span>par une discussion.</span></h2><p>Sélectionnez un échange pour consulter ses messages, rédiger une réponse ou ajouter une pièce jointe de démonstration.</p><div className="welcome-stats"><div><strong>{items.length.toString().padStart(2, '0')}</strong><small>Discussions</small></div><i/><div><strong>Local</strong><small>Mode démo</small></div></div></div>
      <div className="welcome-footer">WAPP CLIENT <span>•</span> MESSAGERIE DE DÉMONSTRATION</div>
    </section>}
    {active && details && <aside className="details-panel"><div className="details-heading"><span>INFORMATIONS</span><button className="icon" onClick={() => setDetails(false)} aria-label="Masquer les informations"><PanelRightClose size={18}/></button></div><div className="profile-card"><Avatar name={active.name}/><h3>{active.name}</h3><p>{active.isGroup ? `${group?.members.length ?? 0} membres · groupe démo` : contact?.lastSeen ?? 'Contact de démonstration'}</p><span className="profile-status"><i/> {active.isGroup ? 'Espace fictif' : active.online ? 'En ligne · démo' : 'Hors ligne · démo'}</span></div><div className="detail-section"><h4>À PROPOS</h4><p>{group?.description ?? contact?.about ?? active.about ?? 'Informations fictives de démonstration.'}</p></div>{group && <div className="detail-section"><h4>MEMBRES · {group.members.length}</h4><div className="mini-members">{group.members.slice(0, 4).map((id) => { const person = demoService.listContacts().find((item) => item.id === id); return person ? <span key={id}><Avatar name={person.name}/><small>{person.name.split(' ')[0]}</small></span> : null; })}</div></div>}<div className="detail-section"><h4>CONTENU EXEMPLE</h4><div className="shared-thumbs">{shared.map((item) => <img src={item.src} key={item.id} alt={item.name}/>)}</div><span className="shared-caption"><ImageIcon size={13}/> Exemples locaux — aucune pièce reçue</span></div><p className="detail-demo-note">Aucun compte réel n’est connecté. Les messages et profils visibles sont fictifs.</p>{active.unread === 0 && <button className="detail-action" onClick={() => markUnread(active.id)}><PanelRightOpen size={14}/> Marquer comme non lu</button>}</aside>}
  </main>;
}
