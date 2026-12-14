import { useCallback, useEffect, useState } from 'react';
import type { ConversationSummary } from '../../types';
import { chatService } from '../../services';
import ConversationList from './ConversationList';
import ChatView from './ChatView';

export default function ConversationsPage() {
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string>();
  const refresh = useCallback(async () => setItems(await chatService.listConversations()), []);
  useEffect(() => { refresh(); }, [refresh]);

  async function open(id: string) {
    setActiveId(id);
    await chatService.markRead(id);
    await refresh();
  }
  const active = items.find(c => c.id === activeId);

  return (
    <main className={`chats ${active ? 'open' : ''}`}>
      <ConversationList items={items} activeId={activeId} onOpen={open} />
      {active
        ? <ChatView key={active.id} conversation={active} onSent={refresh} onBack={() => setActiveId(undefined)} />
        : <section className="chat empty"><img src="/logo.png" alt="" width={72} /><h2>WApp Client</h2><p>Choisissez une discussion pour commencer.</p></section>}
    </main>
  );
}
