import { useEffect, useRef, useState } from 'react';
import { Search, Plus, MessageCircle, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ConversationSummary } from '../../types';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';
interface Props { items: ConversationSummary[]; activeId?: string; onOpen(id: string): void }
const filters = ['Toutes', 'Non lues', 'Groupes'] as const;
export default function ConversationList({ items, activeId, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]>('Toutes');
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); input.current?.focus(); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, []);
  const shown = items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()) && (filter === 'Toutes' || (filter === 'Non lues' ? item.unread > 0 : item.isGroup)));
  return <aside className="list"><div className="list-heading"><div><span className="eyebrow">VOTRE ESPACE</span><h1>Messages<span className="count">{items.length}</span></h1></div><button className="new-chat" title="Choisir un contact de démonstration" aria-label="Nouvelle discussion" onClick={() => navigate('/contacts')}><Plus size={19}/></button></div>
    <label className="search"><Search size={17}/><input ref={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une discussion…"/><kbd>⌘ F</kbd></label>
    <div className="list-subheading"><span>DISCUSSIONS</span><span className="list-subheading-count">{shown.length} résultats</span></div>
    <div className="filters" role="group" aria-label="Filtrer les conversations">{filters.map((item) => <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>{item}</button>)}</div>
    <ul className="conversation-items">{shown.map((item) => <li key={item.id}><button className={`row ${item.id === activeId ? 'active' : ''}`} onClick={() => onOpen(item.id)}><Avatar name={item.name}/><span className="text"><strong>{item.name}</strong><small>{item.last?.attachment ? `Pièce jointe · ${item.last.attachment.name}` : item.last?.text || 'Démarrer la conversation'}</small></span><span className="meta">{item.last && time(item.last.sentAt)}{item.unread > 0 && <b>{item.unread}</b>}{item.isGroup && <UsersRound size={12}/>}</span></button></li>)}</ul>
    {!shown.length && <div className="no-conversations"><div className="no-conversations-icon"><MessageCircle size={23}/></div><strong>{query ? 'Aucun résultat' : 'Aucune conversation'}</strong><p>{query ? 'Essayez un autre nom.' : filter === 'Non lues' ? 'Aucun message non lu pour le moment.' : 'Choisissez un contact pour créer une discussion de démo.'}</p></div>}
    <div className="list-bottom"><span className="connection-dot"/> Données locales <span className="list-bottom-right">DÉMO</span></div>
  </aside>;
}
