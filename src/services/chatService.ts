import type { ConversationSummary, Message } from '../types';
import * as mock from '../data/mock';

// Contrat stable : une version Tauri (invoke + SQLite) remplacera memoryChatService.
export interface ChatService {
  listConversations(): Promise<ConversationSummary[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  sendMessage(conversationId: string, text: string): Promise<void>;
  markRead(conversationId: string): Promise<void>;
}

const conversations = mock.conversations.map(c => ({ ...c }));
const messages = [...mock.messages];
const of = (id: string) => messages.filter(x => x.conversationId === id).sort((a, b) => a.sentAt - b.sentAt);

export const memoryChatService: ChatService = {
  async listConversations() {
    return conversations.map(c => ({ ...c, last: of(c.id).at(-1) }))
      .sort((a, b) => (b.last?.sentAt ?? 0) - (a.last?.sentAt ?? 0));
  },
  async listMessages(id) { return of(id); },
  async sendMessage(conversationId, text) {
    messages.push({ id: crypto.randomUUID(), conversationId, text, sentAt: Date.now(), mine: true });
  },
  async markRead(id) {
    const c = conversations.find(x => x.id === id);
    if (c) c.unread = 0;
  },
};
