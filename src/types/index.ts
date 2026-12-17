export interface LocalPreferences {
  displayName: string;
  theme: 'dark' | 'light';
  compactMode: boolean;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email: string;
  about: string;
  online: boolean;
  lastSeen: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  members: string[];
  isAdmin: boolean;
  groupId: string;
}

export interface Conversation {
  id: string;
  name: string;
  contactId?: string;
  groupId?: string;
  isGroup: boolean;
  unread: number;
  online?: boolean;
  presence?: 'available' | 'composing' | 'recording' | 'unavailable';
  avatarUrl?: string;
  about?: string;
}

export interface Attachment {
  name: string;
  mimeType: string;
  size: number;
  mediaId?: string;
}

export interface MessageReaction {
  emoji: string;
  author: string;
  mine: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  text: string;
  sentAt: number;
  mine: boolean;
  author?: string;
  attachment?: Attachment;
  status?: 'sent' | 'delivered' | 'read';
  quoted?: { id: string; text: string; author?: string };
  reactions?: MessageReaction[];
  forwarded?: boolean;
  deleted?: boolean;
}

export interface ConversationSummary extends Conversation {
  last?: Message;
}

export type MediaKind = 'image' | 'video' | 'audio' | 'document';

export interface MediaItem {
  id: string;
  kind: MediaKind;
  name: string;
  date: number;
  size: string;
  description: string;
  src?: string;
  source: string;
}

export interface BackupRecord {
  id: string;
  createdAt: number;
  size: string;
  status: 'simulated' | 'completed' | 'failed';
  description: string;
}

export interface UserSettings {
  profile: {
    name: string;
    status: string;
    about: string;
  };
  theme: 'dark' | 'light';
  notifications: {
    messages: boolean;
    groups: boolean;
    sound: boolean;
  };
  privacy: {
    lastSeen: 'everyone' | 'contacts' | 'nobody';
    photo: 'everyone' | 'contacts' | 'nobody';
    readReceipts: boolean;
  };
  preferences: {
    language: string;
    enterToSend: boolean;
    compactMode: boolean;
  };
}
