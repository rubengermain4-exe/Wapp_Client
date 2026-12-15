import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, MoreHorizontal, Paperclip, Phone, Send, Smile, Video, Search, PanelRightOpen } from 'lucide-react';
import type { ConversationSummary, Message } from '../../types';
import { chatService } from '../../services';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversation: ConversationSummary; onSent(): void; onBack(): void; onToggleDetails(): void }
export default function ChatView({ conversation: c, onSent, onBack, onToggleDetails }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const load = () => chatService.listMessages(c.id).then(setMessages);
  useEffect(() => { load(); }, [c.id]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 2400); return () => clearTimeout(t); }, [notice]);
  async function send(e: FormEvent) { e.preventDefault(); if (!draft.trim()) return; try { await chatService.sendMessage(c.id, draft.trim()); setDraft(''); await load(); onSent(); } catch { setNotice('La messagerie réelle doit être connectée pour envoyer des messages.'); } }
  const later = (what: string) => () => setNotice(`${what} sera disponible lorsque le service sera connecté.`);
  return <section className="chat conversation-chat">
    <header className="chat-header"><button className="icon back" onClick={onBack}><ArrowLeft/></button><Avatar name={c.name}/><span className="text"><strong>{c.name}</strong><small><i className={c.online ? 'online-dot' : 'offline-dot'}/>{c.isGroup ? 'Groupe' : c.online ? 'En ligne' : 'Hors ligne'}</small></span><div className="header-actions"><button className="icon" onClick={later('Recherche')}><Search/></button><button className="icon" onClick={later('Appel vocal')}><Phone/></button><button className="icon" onClick={later('Appel vidéo')}><Video/></button><button className="icon" onClick={onToggleDetails}><PanelRightOpen/></button><button className="icon" onClick={later('Options')}><MoreHorizontal/></button></div></header>
    <div className="messages">{messages.length ? messages.map(m => <div key={m.id} className={`message-line ${m.mine ? 'outgoing' : ''}`}><div className={`bubble ${m.mine ? 'mine' : ''}`}>{m.author && <em>{m.author}</em>}<span>{m.text}</span><time>{time(m.sentAt)}</time></div></div>) : <div className="empty-thread"><div className="thread-icon"><Avatar name={c.name}/></div><strong>Votre conversation commence ici</strong><p>Les messages réels apparaîtront dans cet espace.</p></div>}<div ref={end}/></div>
    {notice && <div className="toast" role="status">{notice}</div>}
    <form className="composer" onSubmit={send}><button type="button" className="icon" onClick={() => setDraft(d => d + '🙂')} aria-label="Émoji"><Smile/></button><button type="button" className="icon" onClick={later('Pièces jointes')} aria-label="Joindre"><Paperclip/></button><input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Écrire un message…" /><button className="send" disabled={!draft.trim()} aria-label="Envoyer"><Send size={18}/></button></form>
  </section>;
}
