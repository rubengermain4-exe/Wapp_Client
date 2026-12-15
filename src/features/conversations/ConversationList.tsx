import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, Plus, MessageCircle } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';
interface Props { items: ConversationSummary[]; activeId?: string; onOpen(id: string): void }
const filters = ['Toutes', 'Non lues', 'Groupes'] as const;
export default function ConversationList({ items, activeId, onOpen }: Props) {
 const [query,setQuery]=useState(''); const [filter,setFilter]=useState<(typeof filters)[number]>('Toutes'); const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.ctrlKey&&e.key.toLowerCase()==='f'){e.preventDefault();input.current?.focus();}};addEventListener('keydown',onKey);return()=>removeEventListener('keydown',onKey);},[]);
 const shown=items.filter(c=>c.name.toLowerCase().includes(query.trim().toLowerCase())&&(filter==='Toutes'||(filter==='Non lues'?c.unread>0:c.isGroup)));
 return <aside className="list"><div className="list-heading"><div><span className="eyebrow">VOTRE ESPACE</span><h1>Messages<span className="count">{items.length}</span></h1></div><button className="new-chat" title="Nouvelle discussion" aria-label="Nouvelle discussion"><Plus size={19}/></button></div>
 <label className="search"><Search size={17}/><input ref={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une discussion…"/><kbd>⌘ K</kbd></label>
 <div className="list-subheading"><span>DISCUSSIONS</span><button className="icon" aria-label="Filtres"><SlidersHorizontal size={16}/></button></div>
 <div className="filters">{filters.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>setFilter(f)}>{f}</button>)}</div>
 <ul className="conversation-items">{shown.map(c=><li key={c.id}><button className={`row ${c.id===activeId?'active':''}`} onClick={()=>onOpen(c.id)}><Avatar name={c.name}/><span className="text"><strong>{c.name}</strong><small>{c.last?.text||'Aucun message pour le moment'}</small></span><span className="meta">{c.last&&time(c.last.sentAt)}{c.unread>0&&<b>{c.unread}</b>}</span></button></li>)}</ul>
 {!shown.length&&<div className="no-conversations"><div className="no-conversations-icon"><MessageCircle size={23}/></div><strong>{query?'Aucun résultat':'Aucune conversation'}</strong><p>{query?'Essayez un autre nom.':'Vos discussions apparaîtront ici dès que vos contacts seront connectés.'}</p></div>}
 <div className="list-bottom"><span className="connection-dot"/> Espace personnel <span className="list-bottom-right">WAPP CLIENT</span></div>
 </aside>;
}
