import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, FileText, Image as ImageIcon, MoreHorizontal, Paperclip, Phone, Search, Send, Smile, Video, X, PanelRightOpen } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import { connectionClient, useMessagesSnapshot } from '../../services/connectionClient';
import { demoService } from '../../services';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversation: ConversationSummary; onSent(): void; onBack(): void }
export default function ChatView({ conversation: c, onSent, onBack }: Props) {
  const messages = useMessagesSnapshot(c.id);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [settings] = useState(demoService.getSettings());
  const end = useRef<HTMLDivElement>(null);
  const visibleMessages = useMemo(() => messages.filter((message) => !searchQuery.trim() || `${message.text} ${message.attachment?.name ?? ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase())), [messages, searchQuery]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4000); return () => window.clearTimeout(timer); }, [notice]);
  async function send(event: FormEvent) {
    event.preventDefault(); const message = draft.trim(); if (!message || sending) return;
    setSending(true);
    try { await connectionClient.sendMessage(c.id, message); setDraft(''); onSent(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Impossible d’envoyer le message.'); }
    finally { setSending(false); }
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === 'Enter' && !event.shiftKey && settings.preferences.enterToSend) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }
  const unavailable = (feature: string) => setNotice(`${feature} sera intégré dans une prochaine étape.`);
  return <section className="chat conversation-chat">
    <header className="chat-header"><button className="icon back" onClick={onBack} aria-label="Retour à la liste"><ArrowLeft/></button><Avatar name={c.name}/><span className="text"><strong>{c.name}</strong><small><i className="online-dot"/>{c.isGroup ? 'Groupe WhatsApp' : 'WhatsApp'}</small></span><div className="header-actions"><button className="icon" onClick={() => { setShowSearch((value) => !value); setSearchQuery(''); }} aria-label="Rechercher dans la conversation" title="Rechercher"><Search size={17}/></button><button className="icon" onClick={() => unavailable('Les appels vocaux')} aria-label="Appel vocal" title="Appels non disponibles"><Phone size={17}/></button><button className="icon" onClick={() => unavailable('Les appels vidéo')} aria-label="Appel vidéo" title="Appels non disponibles"><Video size={17}/></button><button className="icon" onClick={() => unavailable('Les informations détaillées du contact')} aria-label="Afficher les informations"><PanelRightOpen size={17}/></button><button className="icon" onClick={() => setMenuOpen((value) => !value)} aria-label="Plus d’options" title="Plus d’options"><MoreHorizontal size={18}/></button>{menuOpen && <div className="chat-menu"><button onClick={() => { setMenuOpen(false); unavailable('Le marquage comme non lu'); }}>Marquer comme non lu</button><button onClick={() => { setMenuOpen(false); unavailable('Les informations détaillées du contact'); }}>Afficher les informations</button></div>}</div></header>
    {showSearch && <div className="thread-search"><Search size={15}/><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Rechercher dans cette conversation…"/><span>{searchQuery ? `${visibleMessages.length} résultat(s)` : ''}</span><button className="icon" aria-label="Fermer la recherche" onClick={() => { setShowSearch(false); setSearchQuery(''); }}><X size={16}/></button></div>}
    <div className="messages">{visibleMessages.length ? visibleMessages.map((message) => <div key={message.id} className={`message-line ${message.mine ? 'outgoing' : ''}`}><div className={`bubble ${message.mine ? 'mine' : ''}`}>{message.author && <em>{message.author}</em>}{message.attachment && <div className="attachment-card"><span>{message.attachment.mimeType.startsWith('image/') ? <ImageIcon size={17}/> : <FileText size={17}/>}</span><div><strong>{message.attachment.name}</strong><small>{message.attachment.mimeType}</small></div></div>}{message.text && <span>{message.text}</span>}<time>{time(message.sentAt)}{message.mine && <span className="local-delivery"> · WhatsApp</span>}</time></div></div>) : <div className="empty-thread"><div className="thread-icon"><Avatar name={c.name}/></div><strong>{searchQuery ? 'Aucun message correspondant' : 'Aucun message chargé'}</strong><p>{searchQuery ? 'Essayez un autre terme.' : 'Les messages transmis par WhatsApp apparaîtront ici.'}</p></div>}<div ref={end}/></div>
    {notice && <div className="toast" role="status">{notice}</div>}
    <form className="composer" onSubmit={send}><button type="button" className="icon" onClick={() => setDraft((value) => `${value}🙂`)} aria-label="Ajouter un émoji" title="Ajouter 🙂"><Smile size={18}/></button><button type="button" className="icon" onClick={() => unavailable('Les pièces jointes')} aria-label="Joindre un fichier" title="Envoi de fichiers à venir"><Paperclip size={18}/></button><textarea rows={1} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={keyDown} placeholder="Écrire un message…" aria-label="Votre message"/><span className="composer-hint">{settings.preferences.enterToSend ? 'Entrée pour envoyer' : 'Maj + Entrée pour une ligne'}</span><button className="send" disabled={!draft.trim() || sending} aria-label="Envoyer le message" title="Envoyer sur WhatsApp"><Send size={17}/></button></form>
  </section>;
}
