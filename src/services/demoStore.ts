import type { BackupRecord, Conversation, Message, UserSettings } from '../types';
import { defaultSettings, demoBackups, demoConversations, demoMessages } from './demoData';

const STORAGE_KEY = 'wapp-client-demo-v1';
interface PersistedState {
  conversations: Conversation[];
  messages: Message[];
  unread: Record<string, number>;
  settings: UserSettings;
  backups: BackupRecord[];
}

function loadState(): PersistedState {
  const fallback: PersistedState = {
    conversations: demoConversations.map((item) => ({ ...item })),
    messages: demoMessages.map((item) => ({ ...item })),
    unread: Object.fromEntries(demoConversations.map((item) => [item.id, item.unread])),
    settings: structuredClone(defaultSettings),
    backups: demoBackups.map((item) => ({ ...item })),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved) as Partial<PersistedState> & { connection?: unknown };
    const persisted: Partial<PersistedState> = {
      conversations: parsed.conversations,
      messages: parsed.messages,
      unread: parsed.unread,
      settings: parsed.settings,
      backups: parsed.backups,
    };
    return {
      ...fallback,
      ...persisted,
      settings: { ...fallback.settings, ...parsed.settings },
    };
  } catch {
    return fallback;
  }
}

export const demoStore = {
  state: loadState(),
  save() {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch { /* stockage navigateur indisponible */ }
  },
};

export function saveSettings(settings: UserSettings) {
  demoStore.state.settings = settings;
  demoStore.save();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('wapp-settings-change'));
}
