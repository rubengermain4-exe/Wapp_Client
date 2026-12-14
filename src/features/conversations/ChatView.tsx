import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Paperclip, Phone, SendHorizontal, Smile, Video } from 'lucide-react';
import type { ConversationSummary, Message } from '../../types';
import { chatService } from '../../services';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversation: ConversationSummary; onSent(): void; onBack(): void }

export default function ChatView({ conversation: c, onSent, onBack }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const load = () => chatService.listMessages(c.id).then(setMessages);
  useEffect(() => { load(); }, [c.id]);
  useEffect(() => { end.current?.scrollIntoView(); }, [messages]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 2000);
    return () => clearTimeout(t);
  }, [notice]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    await chatService.sendMessage(c.id, draft.trim());
    setDraft('');
    await load();
    onSent();
  }
  const later = (what: string) => () => setNotice(`${what} : disponible dans une prochaine version.`);

  return (
    <section className="chat">
      <header>
        <button className="icon back" onClick={onBack} aria-label="Retour"><ArrowLeft size={20} /></button>
        <Avatar name={c.name} />
        <span className="text"><strong>{c.name}</strong><small>{c.isGroup ? 'Groupe' : c.online ? 'En ligne' : 'Hors ligne'}</small></span>
        <button className="icon" onClick={later('Appel vidéo')} aria-label="Appel vidéo"><Video size={19} /></button>
        <button className="icon" onClick={later('Appel vocal')} aria-label="Appel vocal"><Phone size={18} /></button>
      </header>
      <div className="messages">
        {messages.map(m => (
          <p key={m.id} className={m.mine ? 'bubble mine' : 'bubble'}>
            {m.author && <em>{m.author}</em>}{m.text}<time>{time(m.sentAt)}</time>
          </p>
        ))}
        <div ref={end} />
      </div>
      {notice && <div className="toast" role="status">{notice}</div>}
      <form onSubmit={send}>
        <button type="button" className="icon" onClick={() => setDraft(d => d + '🙂')} aria-label="Ajouter un émoji"><Smile size={20} /></button>
        <button type="button" className="icon" onClick={later('Pièces jointes')} aria-label="Joindre un fichier"><Paperclip size={20} /></button>
        <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Écrire un message" />
        <button className="send" disabled={!draft.trim()} aria-label="Envoyer"><SendHorizontal size={19} /></button>
      </form>
    </section>
  );
}
