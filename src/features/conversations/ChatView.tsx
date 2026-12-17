import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, CheckCheck, Download, FileAudio2, FileText, Image as ImageIcon, MoreHorizontal, Paperclip, PanelRightOpen, Phone, Play, Reply, Search, Send, Smile, StopCircle, Trash2, Video, X, Forward } from 'lucide-react';
import type { ConversationSummary, Message } from '../../types';
import { connectionClient, useConversationsSnapshot, useMessagesSnapshot } from '../../services/connectionClient';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props { conversation: ConversationSummary; onSent(): void; onBack(): void }
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const MAX_MEDIA_SIZE = 15 * 1024 * 1024;
function formatBytes(size: number) {
  if (!Number.isFinite(size) || size <= 0) return 'Taille inconnue';
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} Ko` : `${(size / (1024 * 1024)).toFixed(1)} Mo`;
}
function presenceLabel(presence: ConversationSummary['presence'], group: boolean) {
  if (presence === 'composing') return 'écrit…';
  if (presence === 'recording') return 'enregistre un audio…';
  if (presence === 'available') return 'en ligne';
  return group ? 'Groupe WhatsApp' : 'WhatsApp';
}
function AttachmentPreview({ conversationId, message }: { conversationId: string; message: Message }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const attachment = message.attachment;
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl); }, [objectUrl]);
  if (!attachment) return null;
  const isImage = attachment.mimeType.startsWith('image/');
  const isVideo = attachment.mimeType.startsWith('video/');
  const isAudio = attachment.mimeType.startsWith('audio/');
  async function load() {
    if (!attachment?.mediaId || loading) return;
    setLoading(true); setError('');
    try { const blob = await connectionClient.getMedia(conversationId, attachment.mediaId); setObjectUrl(URL.createObjectURL(blob)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Téléchargement impossible.'); }
    finally { setLoading(false); }
  }
  return <div className="media-attachment">
    {objectUrl && isImage && <img className="message-media-image" src={objectUrl} alt={attachment.name}/>}
    {objectUrl && isVideo && <video className="message-media-video" src={objectUrl} controls preload="metadata"/>}
    {objectUrl && isAudio && <audio className="message-media-audio" src={objectUrl} controls preload="metadata"/>}
    <div className="attachment-card">
      <span>{isImage ? <ImageIcon size={17}/> : isVideo ? <Video size={17}/> : isAudio ? <FileAudio2 size={17}/> : <FileText size={17}/>}</span>
      <div><strong title={attachment.name}>{attachment.name}</strong><small>{attachment.mimeType} · {formatBytes(attachment.size)}</small></div>
      {objectUrl && <a className="attachment-download" href={objectUrl} download={attachment.name} aria-label={`Télécharger ${attachment.name}`} title="Télécharger"><Download size={15}/></a>}
      {!objectUrl && <button className="attachment-download" type="button" onClick={() => void load()} disabled={loading || !attachment.mediaId} aria-label={isImage || isVideo ? 'Prévisualiser le média' : 'Télécharger le fichier'} title={isImage || isVideo ? 'Prévisualiser' : 'Télécharger'}>{loading ? <span className="mini-spinner"/> : isImage || isVideo ? <Play size={15}/> : <Download size={15}/>}</button>}
    </div>
    {error && <small className="media-error">{error}</small>}
  </div>;
}

export default function ChatView({ conversation: c, onSent, onBack }: Props) {
  const messages = useMessagesSnapshot(c.id);
  const conversations = useConversationsSnapshot();
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [transferProgress, setTransferProgress] = useState<number>();
  const [replyTo, setReplyTo] = useState<Message>();
  const [actionMessage, setActionMessage] = useState<string>();
  const [forwardMessage, setForwardMessage] = useState<Message>();
  const [recording, setRecording] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const mediaRecorder = useRef<MediaRecorder>();
  const recordingStream = useRef<MediaStream>();
  const typingTimer = useRef<number>();
  const typingSent = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const visibleMessages = useMemo(() => messages.filter((message) => !searchQuery.trim() || `${message.text} ${message.attachment?.name ?? ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase())), [messages, searchQuery]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 5000); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => { void connectionClient.markRead(c.id).catch(() => undefined); }, [c.id, messages.length]);
  useEffect(() => () => {
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (typingSent.current) connectionClient.sendTyping(c.id, false);
    mediaRecorder.current?.stop();
    recordingStream.current?.getTracks().forEach((track) => track.stop());
  }, [c.id]);
  function updateDraft(value: string) {
    setDraft(value);
    if (!typingSent.current && value.trim()) { typingSent.current = true; connectionClient.sendTyping(c.id, true); }
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => { typingSent.current = false; connectionClient.sendTyping(c.id, false); }, 1500);
  }
  async function send(event: FormEvent) {
    event.preventDefault(); const text = draft.trim(); if (!text || sending) return;
    setSending(true);
    try { await connectionClient.sendMessage(c.id, text, replyTo?.id); setDraft(''); setReplyTo(undefined); onSent(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Impossible d’envoyer le message.'); }
    finally { setSending(false); }
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }
  async function sendFile(file: File, voice = false) {
    if (file.size > MAX_MEDIA_SIZE) { setNotice('Le fichier dépasse la limite de 15 Mo.'); return; }
    setSending(true); setTransferProgress(0); setNotice(`${voice ? 'Envoi du message vocal' : `Envoi de ${file.name}`}…`);
    try {
      await connectionClient.sendMedia(c.id, file, voice ? '' : draft.trim(), voice, setTransferProgress);
      if (!voice) setDraft('');
      setNotice('Média envoyé sur WhatsApp.'); onSent();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Échec du transfert du média.'); }
    finally { setTransferProgress(undefined); setSending(false); if (typingSent.current) { typingSent.current = false; connectionClient.sendTyping(c.id, false); } }
  }
  async function startRecording() {
    if (recording) { mediaRecorder.current?.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setNotice('L’enregistrement vocal n’est pas pris en charge par ce navigateur.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); recordingStream.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus') ? 'audio/ogg;codecs=opus' : MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined); mediaRecorder.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/webm'; const extension = type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([new Blob(chunks, { type })], `message-vocal-${Date.now()}.${extension}`, { type });
        stream.getTracks().forEach((track) => track.stop()); recordingStream.current = undefined; setRecording(false);
        if (file.size) void sendFile(file, true);
      };
      recorder.start(); setRecording(true); setNotice('Enregistrement en cours. Cliquez sur le bouton rouge pour terminer et envoyer.');
    } catch (error) { setNotice(error instanceof Error ? `Microphone indisponible : ${error.message}` : 'Accès au microphone refusé.'); }
  }
  async function removeMessage(message: Message) {
    if (!window.confirm('Demander à WhatsApp de supprimer ce message ? La suppression dépend des règles et délais WhatsApp.')) return;
    try { await connectionClient.deleteMessage(c.id, message.id); setActionMessage(undefined); setNotice('Demande de suppression transmise à WhatsApp.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'WhatsApp n’a pas permis la suppression.'); }
  }
  async function react(message: Message, emoji: string) {
    try { await connectionClient.react(c.id, message.id, emoji); setActionMessage(undefined); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Réaction impossible.'); }
  }
  async function forwardTo(message: Message, target: ConversationSummary) {
    try { await connectionClient.forwardMessage(c.id, message.id, target.id); setForwardMessage(undefined); setNotice(`Message transféré vers ${target.name}.`); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Transfert impossible.'); }
  }
  return <section className="chat conversation-chat">
    <header className="chat-header"><button className="icon back" onClick={onBack} aria-label="Retour à la liste"><ArrowLeft/></button><Avatar name={c.name} src={c.avatarUrl}/><span className="text"><strong>{c.name}</strong><small>{c.presence === 'available' ? <i className="online-dot"/> : <i className={c.presence === 'composing' || c.presence === 'recording' ? 'typing-dot' : 'offline-dot'}/>} {presenceLabel(c.presence, c.isGroup)}</small></span><div className="header-actions"><button className="icon" onClick={() => { setShowSearch((value) => !value); setSearchQuery(''); }} aria-label="Rechercher dans la conversation" title="Rechercher"><Search size={17}/></button><button className="icon" onClick={() => setNotice('Les appels WhatsApp ne sont pas disponibles via Baileys.')} aria-label="Appel vocal" title="Appels non pris en charge"><Phone size={17}/></button><button className="icon" onClick={() => setNotice('Les appels WhatsApp ne sont pas disponibles via Baileys.')} aria-label="Appel vidéo" title="Appels non pris en charge"><Video size={17}/></button><button className="icon" onClick={() => setNotice('Les informations détaillées du contact ne sont pas encore synchronisées.')} aria-label="Afficher les informations"><PanelRightOpen size={17}/></button><button className="icon" onClick={() => setMenuOpen((value) => !value)} aria-label="Plus d’options" title="Plus d’options"><MoreHorizontal size={18}/></button>{menuOpen && <div className="chat-menu"><button onClick={() => { setMenuOpen(false); setNotice('Les messages affichés proviennent de la session WhatsApp réelle.'); }}>À propos de cette conversation</button></div>}</div></header>
    {showSearch && <div className="thread-search"><Search size={15}/><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Rechercher dans cette conversation…"/><span>{searchQuery ? `${visibleMessages.length} résultat(s)` : ''}</span><button className="icon" aria-label="Fermer la recherche" onClick={() => { setShowSearch(false); setSearchQuery(''); }}><X size={16}/></button></div>}
    <div className="messages">{visibleMessages.length ? visibleMessages.map((message) => <div key={message.id} className={`message-line ${message.mine ? 'outgoing' : ''}`}><div className={`bubble ${message.mine ? 'mine' : ''}`}>
      {message.author && <em>{message.author}</em>}
      {message.quoted && <div className="quoted-message"><strong>{message.quoted.author || 'Message cité'}</strong><span>{message.quoted.text || 'Média'}</span></div>}
      {message.forwarded && <small className="forwarded-label"><Forward size={12}/> Transféré</small>}
      {message.attachment && <AttachmentPreview conversationId={c.id} message={message}/>}
      {message.text && !message.deleted && <span>{message.text}</span>}
      {message.deleted && <em className="deleted-label">Ce message a été supprimé.</em>}
      <div className="bubble-footer"><time>{time(message.sentAt)}{message.mine && <span className={`delivery-status ${message.status === 'read' ? 'read' : ''}`} title={message.status === 'read' ? 'Lu' : message.status === 'delivered' ? 'Remis' : 'Envoyé'}>{message.mine && <CheckCheck size={13}/>}</span>}</time>
        <div className="message-actions"><button type="button" onClick={() => { setReplyTo(message); setActionMessage(undefined); }} aria-label="Répondre" title="Répondre"><Reply size={13}/></button><button type="button" onClick={() => { setForwardMessage(message); setActionMessage(undefined); }} aria-label="Transférer" title="Transférer"><Forward size={13}/></button><button type="button" onClick={() => setActionMessage(actionMessage === message.id ? undefined : message.id)} aria-label="Réagir" title="Réagir"><Smile size={13}/></button>{message.mine && !message.deleted && <button type="button" onClick={() => void removeMessage(message)} aria-label="Supprimer" title="Supprimer"><Trash2 size={13}/></button>}</div>
      </div>
      {!!message.reactions?.length && <div className="message-reactions">{message.reactions.map((reaction, index) => <span key={`${reaction.author}-${index}`} title={reaction.author}>{reaction.emoji}</span>)}</div>}
      {actionMessage === message.id && <div className="reaction-picker">{REACTIONS.map((emoji) => <button key={emoji} type="button" onClick={() => void react(message, emoji)} aria-label={`Réagir ${emoji}`}>{emoji}</button>)}</div>}
      {forwardMessage?.id === message.id && <div className="forward-picker"><strong>Transférer vers</strong>{conversations.filter((target) => target.id !== c.id).map((target) => <button type="button" key={target.id} onClick={() => void forwardTo(message, target)}><Avatar name={target.name} src={target.avatarUrl}/><span>{target.name}</span></button>)}<button type="button" className="forward-cancel" onClick={() => setForwardMessage(undefined)}>Annuler</button></div>}
    </div></div>) : <div className="empty-thread"><div className="thread-icon"><Avatar name={c.name} src={c.avatarUrl}/></div><strong>{searchQuery ? 'Aucun message correspondant' : 'Aucun message chargé'}</strong><p>{searchQuery ? 'Essayez un autre terme.' : 'Les messages transmis par WhatsApp apparaîtront ici.'}</p></div>}<div ref={end}/></div>
    {transferProgress !== undefined && <div className="transfer-progress" role="status"><span>{notice} {transferProgress}%</span><progress max={100} value={transferProgress}/></div>}
    {notice && <div className="toast" role="status">{notice}</div>}
    {replyTo && <div className="reply-composer"><span><strong>Réponse à {replyTo.author || (replyTo.mine ? 'vous' : c.name)}</strong><small>{replyTo.text || replyTo.attachment?.name || 'Média'}</small></span><button type="button" className="icon" onClick={() => setReplyTo(undefined)} aria-label="Annuler la réponse"><X size={15}/></button></div>}
    <input ref={fileInput} className="visually-hidden" type="file" accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void sendFile(file); event.currentTarget.value = ''; }}/>
    <form className="composer" onSubmit={send}><button type="button" className="icon" onClick={() => updateDraft(`${draft}🙂`)} aria-label="Ajouter un émoji" title="Ajouter 🙂"><Smile size={18}/></button><button type="button" className="icon" onClick={() => fileInput.current?.click()} aria-label="Joindre un fichier" title="Joindre photo, vidéo, audio ou document"><Paperclip size={18}/></button><textarea rows={1} value={draft} onChange={(event) => updateDraft(event.target.value)} onKeyDown={keyDown} placeholder="Écrire un message…" aria-label="Votre message"/><span className="composer-hint">Maj + Entrée pour une ligne</span><button type="button" className={`icon voice-button ${recording ? 'recording' : ''}`} onClick={() => void startRecording()} disabled={sending} aria-label={recording ? 'Terminer et envoyer le vocal' : 'Enregistrer un message vocal'} title={recording ? 'Terminer et envoyer' : 'Enregistrer un vocal'}>{recording ? <StopCircle size={18}/> : <span className="mic-icon">●</span>}</button><button className="send" disabled={(!draft.trim() && !recording) || sending || recording} aria-label="Envoyer le message" title="Envoyer sur WhatsApp"><Send size={17}/></button></form>
  </section>;
}
