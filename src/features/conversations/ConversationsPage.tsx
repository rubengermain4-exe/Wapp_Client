import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, ShieldCheck } from 'lucide-react';
import ConversationList from './ConversationList';
import ChatView from './ChatView';
import { useConnectionSnapshot, useConversationsSnapshot } from '../../services/connectionClient';
import type { ConversationSummary } from '../../types';

export default function ConversationsPage() {
  const conversations = useConversationsSnapshot();
  const connection = useConnectionSnapshot();
  const [selectedId, setSelectedId] = useState<string>();
  const selected = useMemo(() => conversations.find((chat) => chat.id === selectedId), [conversations, selectedId]);
  useEffect(() => {
    if (selectedId && !conversations.some((chat) => chat.id === selectedId)) setSelectedId(undefined);
    if (!selectedId && conversations.length) setSelectedId(conversations[0].id);
  }, [conversations, selectedId]);
  const selectedConversation: ConversationSummary | undefined = selected;
  return <main className={`chats ${selectedConversation ? 'open' : ''}`}>
    <ConversationList conversations={conversations} selectedId={selectedId} onSelect={setSelectedId} connected={connection.status === 'connected'}/>
    {selectedConversation ? <ChatView conversation={selectedConversation} onBack={() => setSelectedId(undefined)} onSent={() => undefined}/> : <section className="chat welcome">
      <div className="welcome-top"><span className="secure"><ShieldCheck size={14}/> ESPACE LOCAL</span><span className="welcome-safe"><i/> {connection.status === 'connected' ? 'WhatsApp connecté' : 'En attente de connexion'}</span></div>
      <div className="welcome-content"><div className="logo-orbit"><img src="/logo.png" alt="WApp Client"/></div><span className="eyebrow"><MessageCircle size={14}/> MESSAGERIE WHATSAPP</span><h2>{connection.status === 'connected' ? 'Vos conversations apparaîtront ici.' : 'Connectez votre compte WhatsApp.'}</h2><p>Les discussions et les messages reçus par le backend local seront affichés dans cet espace.</p><div className="message-sync-note" role="status"><strong>{conversations.length} conversation{conversations.length > 1 ? 's' : ''} synchronisée{conversations.length > 1 ? 's' : ''}</strong><span>La disponibilité de l’historique dépend des données transmises par WhatsApp à la session liée.</span></div></div>
      <div className="welcome-footer">WAPP CLIENT <span>•</span> MESSAGERIE LOCALE</div>
    </section>}
  </main>;
}
