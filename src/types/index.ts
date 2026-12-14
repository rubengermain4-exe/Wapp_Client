export interface Conversation { id: string; name: string; isGroup: boolean; unread: number; online?: boolean }
export interface Message { id: string; conversationId: string; text: string; sentAt: number; mine: boolean; author?: string }
export type ConversationSummary = Conversation & { last?: Message };
