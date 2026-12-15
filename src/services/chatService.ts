import type { ConversationSummary, Message } from '../types';
import * as mock from '../data/mock';

export interface ChatService {
  listConversations(): Promise<ConversationSummary[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  sendMessage(conversationId: string, text: string): Promise<void>;
  markRead(conversationId: string): Promise<void>;
}

// Adaptateur mémoire vide en attendant le branchement du stockage réel.
export const memoryChatService: ChatService = {
  async listConversations() { return mock.conversations.map(c => ({ ...c })); },
  async listMessages(_id) { return []; },
  async sendMessage(_id, _text) { throw new Error('Aucune conversation réelle connectée.'); },
  async markRead(_id) {},
};
