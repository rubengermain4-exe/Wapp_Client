import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, FileText, Image, MoreHorizontal, Paperclip, Phone, Search, Send, Smile, Video, X, PanelRightOpen } from 'lucide-react';
import type { ConversationSummary, Message } from '../../types';
import { chatService, demoService } from '../../services';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversation: ConversationSummary; onSent(): void; onBack(): void; onToggleDetails(): void; onMarkUnread(): void }
const sizeLabel = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
export default function ChatView({ conversation: c, onSent, onBack, onToggleDetails, onMarkUnread }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [settings] = useState(demoService.getSettings());
  const end = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const load = async () => setMessages(await chatService.listMessages(c.id));
  useEffect(() => { void load(); }, [c.id]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3500); return () => window.clearTimeout(timer); }, [notice]);
  const visibleMessages = useMemo(() => messages.filter((message) => !searchQuery.trim() || `${message.text} ${message.attachment?.name ?? ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase())), [messages, searchQuery]);
  async function send(event: FormEvent) { event.preventDefault(); const message = draft.trim(); if (!message) return; await chatService.sendMessage(c.id, message); setDraft(''); await load(); onSent(); }
  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setNotice('Fichier trop volumineux pour cette démo (limite locale : 20 Mo).'); return; }
    await chatService.attachFile(c.id, { name: file.name, mimeType: file.type || 'application/octet-stream', size: file.size });
    await load(); onSent(); setNotice(`« ${file.name} » référencé dans le fil. Son contenu n’a pas été téléversé ni conservé.`);
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === 'Enter' && !event.shiftKey && settings.preferences.enterToSend) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }
  const unavailable = (feature: string) => setNotice(`${feature} n’est pas disponible dans ce client de démonstration.`);
  return <section className="chat conversation-chat">
    <header className="chat-header"><button className="icon back" onClick={onBack} aria-label="Retour à la liste"><ArrowLeft/></button><Avatar name={c.name}/><span className="text"><strong>{c.name}</strong><small><i className={c.online ? 'online-dot' : 'offline-dot'}/>{c.isGroup ? 'Groupe fictif' : c.online ? 'En ligne · démo' : 'Hors ligne · démo'}</small></span><div className="header-actions"><button className="icon" onClick={() => { setShowSearch((value) => !value); setSearchQuery(''); }} aria-label="Rechercher dans la conversation" title="Rechercher"><Search size={17}/></button><button className="icon" onClick={() => unavailable('Les appels vocaux')} aria-label="Appel vocal indisponible en démo" title="Appels non disponibles"><Phone size={17}/></button><button className="icon" onClick={() => unavailable('Les appels vidéo')} aria-label="Appel vidéo indisponible en démo" title="Appels non disponibles"><Video size={17}/></button><button className="icon" onClick={onToggleDetails} aria-label="Afficher les informations"><PanelRightOpen size={17}/></button><button className="icon" onClick={() => setMenuOpen((value) => !value)} aria-label="Plus d’options" title="Plus d’options"><MoreHorizontal size={18}/></button>{menuOpen && <div className="chat-menu"><button onClick={() => { setMenuOpen(false); onMarkUnread(); }}>Marquer comme non lu</button><button onClick={() => { setMenuOpen(false); onToggleDetails(); }}>Afficher les informations</button></div>}</div></header>
    {showSearch && <div className="thread-search"><Search size={15}/><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Rechercher dans cette conversation…"/><span>{searchQuery ? `${visibleMessages.length} résultat(s)` : ''}</span><button className="icon" aria-label="Fermer la recherche" onClick={() => { setShowSearch(false); setSearchQuery(''); }}><X size={16}/></button></div>}
    <div className="messages">{visibleMessages.length ? visibleMessages.map((message) => <div key={message.id} className={`message-line ${message.mine ? 'outgoing' : ''}`}><div className={`bubble ${message.mine ? 'mine' : ''}`}>{message.author && <em>{message.author}</em>}{message.attachment && <div className="attachment-card"><span>{message.attachment.mimeType.startsWith('image/') ? <Image size={17}/> : <FileText size={17}/>}</span><div><strong>{message.attachment.name}</strong><small>{message.attachment.mimeType} · {sizeLabel(message.attachment.size)}</small></div></div>}{message.text && !message.attachment && <span>{message.text}</span>}<time>{time(message.sentAt)}{message.mine && <span className="local-delivery"> · local</span>}</time></div></div>) : <div className="empty-thread"><div className="thread-icon"><Avatar name={c.name}/></div><strong>{searchQuery ? 'Aucun message correspondant' : 'Votre conversation commence ici'}</strong><p>{searchQuery ? 'Essayez un autre terme.' : 'Écrivez un message pour enrichir ce fil de démonstration.'}</p></div>}<div ref={end}/></div>
    {notice && <div className="toast" role="status">{notice}</div>}
    <form className="composer" onSubmit={send}><button type="button" className="icon" onClick={() => setDraft((value) => `${value}🙂`)} aria-label="Ajouter un émoji" title="Ajouter 🙂"><Smile size={18}/></button><button type="button" className="icon" onClick={() => fileInput.current?.click()} aria-label="Joindre un fichier de démo" title="Joindre un fichier"><Paperclip size={18}/></button><input ref={fileInput} type="file" className="visually-hidden" onChange={attach} aria-label="Choisir une pièce jointe"/><textarea rows={1} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={keyDown} placeholder="Écrire un message…" aria-label="Votre message"/><span className="composer-hint">{settings.preferences.enterToSend ? 'Entrée pour envoyer' : 'Maj + Entrée pour une ligne'}</span><button className="send" disabled={!draft.trim()} aria-label="Envoyer le message" title="Envoi local"><Send size={17}/></button></form>
  </section>;
}
