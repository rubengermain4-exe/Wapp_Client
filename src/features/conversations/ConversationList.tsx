import { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversations: ConversationSummary[]; selectedId?: string; onSelect(id: string): void; connected: boolean }
export default function ConversationList({ conversations, selectedId, onSelect, connected }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const filtered = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    return conversations.filter((chat) => {
      const matchesQuery = !value || chat.name.toLocaleLowerCase().includes(value) || chat.id.toLocaleLowerCase().includes(value);
      const matchesFilter = filter === 'all' || (filter === 'unread' ? chat.unread > 0 : chat.isGroup);
      return matchesQuery && matchesFilter;
    });
  }, [conversations, query, filter]);
  return <aside className="list">
    <div className="list-heading"><div><span className="eyebrow">WAPP</span><h1>Discussions</h1></div><span className="list-heading-tools" aria-hidden="true">•••</span></div>
    <label className="search"><Search size={17}/><input aria-label="Rechercher une conversation" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une conversation"/></label>
    <div className="conversation-filters" role="group" aria-label="Filtrer les discussions">
      <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Toutes</button>
      <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Non lues</button>
      <button type="button" aria-pressed={filter === 'groups'} onClick={() => setFilter('groups')}>Groupes</button>
    </div>
    <div className="list-subheading"><span>MESSAGES</span><span className="list-subheading-count">{filtered.length} discussion{filtered.length > 1 ? 's' : ''}</span></div>
    <div className="conversation-items">
      {filtered.map((chat) => <button key={chat.id} type="button" className={`conversation-item ${selectedId === chat.id ? 'selected' : ''}`} onClick={() => onSelect(chat.id)}>
        <Avatar name={chat.name} src={chat.avatarUrl}/><span className="conversation-item-copy"><strong>{chat.name}</strong><small>{chat.last?.text || (chat.isGroup ? 'Groupe WhatsApp' : 'Aucune prévisualisation')}</small></span>
        <span className="conversation-item-meta">{chat.last?.sentAt ? time(chat.last.sentAt) : ''}{chat.unread > 0 && <i>{chat.unread}</i>}</span>
      </button>)}
      {!filtered.length && <div className="no-conversations" role="status"><div className="no-conversations-icon"><MessageCircle size={23}/></div><strong>{query ? 'Aucun résultat' : connected ? 'Aucune conversation reçue' : 'WhatsApp déconnecté'}</strong><p>{query ? 'Essayez un autre nom ou numéro.' : connected ? 'Les discussions apparaîtront ici lorsque WhatsApp transmettra leur historique ou de nouveaux messages.' : 'Connectez votre compte WhatsApp pour charger les discussions.'}</p></div>}
    </div>
    <div className="list-bottom"><span className={`connection-dot ${connected ? '' : 'is-offline'}`}/> {connected ? 'Synchronisation WhatsApp locale' : 'En attente de connexion WhatsApp'}</div>
  </aside>;
}
