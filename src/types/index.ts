export interface Conversation { id: string; name: string; isGroup: boolean; unread: number; online?: boolean }
export interface Message { id: string; conversationId: string; text: string; sentAt: number; mine: boolean; author?: string }
export type ConversationSummary = Conversation & { last?: Message };

export type MediaKind = 'image' | 'video' | 'document' | 'audio';
export type ConnectionStatus = 'disconnected' | 'waiting' | 'connected';
export interface Attachment { name: string; mimeType: string; size: number }
export interface Conversation { contactId?: string; groupId?: string; about?: string }
export interface Message { attachment?: Attachment }
export interface Contact { id: string; name: string; phone: string; email: string; about: string; online: boolean; lastSeen: string }
export interface Group { id: string; name: string; description: string; createdAt: string; members: string[]; isAdmin: boolean; groupId: string }
export interface MediaItem { id: string; kind: MediaKind; name: string; date: number; size: string; description: string; src?: string; source: string }
export interface BackupRecord { id: string; createdAt: number; size: string; status: 'simulated'; description: string }
export interface UserSettings {
  profile: { name: string; status: string; about: string };
  theme: 'dark' | 'light';
  notifications: { messages: boolean; groups: boolean; sound: boolean };
  privacy: { lastSeen: 'everyone' | 'contacts' | 'nobody'; photo: 'everyone' | 'contacts' | 'nobody'; readReceipts: boolean };
  preferences: { language: 'fr' | 'en'; enterToSend: boolean; compactMode: boolean };
}
export interface DemoConnection { status: ConnectionStatus; updatedAt: number }
