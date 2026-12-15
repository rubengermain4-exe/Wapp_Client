import type { Attachment, Conversation, ConversationSummary, Message } from '../types';
import { demoContacts, demoConversations, demoMessages } from './demoData';
import { demoStore } from './demoStore';

export interface ChatService {
  listConversations(): Promise<ConversationSummary[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  sendMessage(conversationId: string, text: string): Promise<void>;
  attachFile(conversationId: string, attachment: Attachment): Promise<void>;
  markRead(conversationId: string): Promise<void>;
  markUnread(conversationId: string): Promise<void>;
  ensureConversation(contactId: string): Promise<string | undefined>;
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;

// Adaptateur local remplaçable : les messages restent dans le navigateur, sans connexion WhatsApp.
export const memoryChatService: ChatService = {
  async listConversations() {
    return demoStore.state.conversations.map((conversation) => ({
      ...conversation,
      unread: demoStore.state.unread[conversation.id] ?? conversation.unread,
      last: demoStore.state.messages.filter((message) => message.conversationId === conversation.id).sort((a, b) => b.sentAt - a.sentAt)[0],
    })).sort((a, b) => (b.last?.sentAt ?? 0) - (a.last?.sentAt ?? 0));
  },
  async listMessages(conversationId) {
    return demoStore.state.messages.filter((message) => message.conversationId === conversationId).sort((a, b) => a.sentAt - b.sentAt).map((message) => ({ ...message }));
  },
  async sendMessage(conversationId, text) {
    const message = text.trim();
    if (!demoStore.state.conversations.some((conversation) => conversation.id === conversationId)) throw new Error('Conversation de démonstration introuvable.');
    if (!message) return;
    demoStore.state.messages.push({ id: newId(), conversationId, text: message, sentAt: Date.now(), mine: true });
    demoStore.state.unread[conversationId] = 0;
    demoStore.save();
  },
  async attachFile(conversationId, attachment) {
    if (!demoStore.state.conversations.some((conversation) => conversation.id === conversationId)) throw new Error('Conversation de démonstration introuvable.');
    demoStore.state.messages.push({ id: newId(), conversationId, text: attachment.name, attachment: { ...attachment }, sentAt: Date.now(), mine: true });
    demoStore.state.unread[conversationId] = 0;
    demoStore.save();
  },
  async markRead(conversationId) {
    demoStore.state.unread[conversationId] = 0;
    demoStore.save();
  },
  async markUnread(conversationId) {
    demoStore.state.unread[conversationId] = Math.max(1, demoStore.state.unread[conversationId] ?? 0);
    demoStore.save();
  },
  async ensureConversation(contactId) {
    const existing = demoStore.state.conversations.find((conversation) => conversation.contactId === contactId);
    if (existing) return existing.id;
    const contact = demoContacts.find((item) => item.id === contactId);
    if (!contact) return undefined;
    const conversation: Conversation = { id: `c-${contact.id}`, name: contact.name, contactId, isGroup: false, unread: 0, online: contact.online, about: contact.about };
    demoStore.state.conversations.push(conversation);
    demoStore.state.unread[conversation.id] = 0;
    demoStore.save();
    return conversation.id;
  },
};

export function resetDemoChatState() {
  demoStore.state.conversations = demoConversations.map((conversation) => ({ ...conversation }));
  demoStore.state.messages = demoMessages.map((message) => ({ ...message }));
  demoStore.state.unread = Object.fromEntries(demoConversations.map((conversation) => [conversation.id, conversation.unread]));
  demoStore.save();
}
