import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { items: ConversationSummary[]; activeId?: string; onOpen(id: string): void }
const filters = ['Toutes', 'Non lues', 'Groupes'] as const;

export default function ConversationList({ items, activeId, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]>('Toutes');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); input.current?.focus(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const shown = items.filter(c =>
    c.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (filter === 'Toutes' || (filter === 'Non lues' ? c.unread > 0 : c.isGroup)));

  return (
    <aside className="list">
      <h1>Conversations</h1>
      <label className="search"><Search size={16} />
        <input ref={input} value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher (Ctrl+F)" />
      </label>
      <div className="filters">
        {filters.map(f => <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>)}
      </div>
      <ul>
        {shown.map(c => (
          <li key={c.id}>
            <button className={c.id === activeId ? 'row active' : 'row'} onClick={() => onOpen(c.id)}>
              <Avatar name={c.name} />
              <span className="text"><strong>{c.name}</strong><small>{c.last?.text}</small></span>
              <span className="meta">{c.last && time(c.last.sentAt)}{c.unread > 0 && <b>{c.unread}</b>}</span>
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="none">Aucune discussion trouvée.</p>}
    </aside>
  );
}
