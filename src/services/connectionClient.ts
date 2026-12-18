import { useEffect, useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ConversationSummary, Message } from '../types';
import { isDesktopRuntime } from './desktopWindow';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';
export interface WhatsAppContact {
  id: string;
  name: string;
  phone: string;
  avatarUrl?: string;
  about?: string;
  pushName?: string;
  saved?: boolean;
  business?: boolean;
}
export interface ContactSyncSummary { total: number; saved: number; withPhoto: number; withAbout: number; added: number; addressBookRefreshed: boolean }
export type ContactSyncPhase = 'addressbook' | 'details' | 'pictures';
export interface ContactSyncState { running: boolean; phase?: ContactSyncPhase; done: number; total: number; summary?: ContactSyncSummary; error?: string }

export interface ConnectionSnapshot {
  status: ConnectionStatus;
  backendAvailable: boolean;
  qrDataUrl?: string;
  qrExpiresAt?: number;
  error?: string;
}

const offlineSnapshot: ConnectionSnapshot = {
  status: 'disconnected',
  backendAvailable: false,
  error: 'La connexion WhatsApp est disponible uniquement depuis l’application locale.',
};
let snapshot = offlineSnapshot;
let socket: Socket | undefined;
const subscribers = new Set<() => void>();
let contacts: WhatsAppContact[] = [];
const contactSubscribers = new Set<() => void>();
let conversations: ConversationSummary[] = [];
let activeConversationId: string | undefined;
const conversationSubscribers = new Set<() => void>();
const messagesByConversation = new Map<string, Message[]>();
const messageSubscribers = new Set<() => void>();
const emitContactsChange = () => contactSubscribers.forEach((subscriber) => subscriber());
const idleContactSync: ContactSyncState = { running: false, done: 0, total: 0 };
let contactSync: ContactSyncState = idleContactSync;
const contactSyncSubscribers = new Set<() => void>();
function setContactSync(next: ContactSyncState) {
  contactSync = next;
  contactSyncSubscribers.forEach((subscriber) => subscriber());
}
const emitConversationsChange = () => conversationSubscribers.forEach((subscriber) => subscriber());
const emitMessagesChange = () => messageSubscribers.forEach((subscriber) => subscriber());
const emitChange = () => subscribers.forEach((subscriber) => subscriber());
function setSnapshot(next: ConnectionSnapshot) {
  snapshot = next;
  emitChange();
}
function isLocalFrontend() {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return ((window.location.protocol === 'http:') && ['localhost', '127.0.0.1', '[::1]'].includes(host))
    || (window.location.protocol === 'tauri:' && host === 'localhost')
    || ((window.location.protocol === 'http:' || window.location.protocol === 'https:') && host === 'tauri.localhost');
}
function localBackendUrl() {
  const configured = import.meta.env.VITE_WAPP_BACKEND_URL?.trim() || 'http://127.0.0.1:3210';
  try {
    const url = new URL(configured);
    if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase())) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}
function allowedStatus(value: unknown): value is ConnectionStatus {
  return value === 'disconnected' || value === 'connecting' || value === 'connected' || value === 'disconnecting';
}
type SocketAck = { ok?: boolean; error?: string };
function emitAck<T extends object = {}>(event: string, payload: unknown, timeout = 45_000): Promise<T & SocketAck> {
  if (!socket?.connected) return Promise.reject(new Error('Le backend local ne répond pas.'));
  const client = socket as Socket<any, any>;
  return new Promise<T & SocketAck>((resolve, reject) => {
    client.timeout(timeout).emit(event, payload, (error: Error | null, response?: T & SocketAck) => {
      if (error) { reject(new Error('Le backend ne répond pas à la demande.')); return; }
      if (!response?.ok) { reject(new Error(response?.error || 'La demande a échoué.')); return; }
      resolve(response);
    });
  });
}

export const connectionClient = {
  getSnapshot: () => snapshot,
  subscribe(listener: () => void) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
  },
  connect() {
    if (!isLocalFrontend()) {
      if (snapshot !== offlineSnapshot) setSnapshot(offlineSnapshot);
      return;
    }
    const url = localBackendUrl();
    if (!url) {
      setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Le backend doit écouter uniquement sur localhost.' });
      return;
    }
    if (!socket) {
      socket = io(url, { autoConnect: false, timeout: 3000, reconnection: true, reconnectionAttempts: Infinity, reconnectionDelay: 700, reconnectionDelayMax: 5000 });
      socket.on('connect', () => {
        setSnapshot({ status: 'disconnected', backendAvailable: true });
        socket?.emit('session:get');
        if (activeConversationId) { socket?.emit('messages:get', activeConversationId); socket?.emit('presence:subscribe', activeConversationId); }
      });
      socket.on('disconnect', () => {
        if (contactSync.running) setContactSync({ ...idleContactSync, error: 'La connexion au backend local a été interrompue pendant la synchronisation des contacts.' });
        setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Connexion au backend local interrompue. Nouvelle tentative automatique…' });
      });
      socket.on('connect_error', () => setSnapshot({
        status: 'disconnected',
        backendAvailable: false,
        error: isDesktopRuntime()
          ? 'Démarrage du service local WhatsApp… Reconnexion automatique.'
          : 'Backend local indisponible. Démarrez-le avec « cd backend && npm ci && npm run dev ». ',
      }));
      socket.on('chats:snapshot', (payload: unknown) => {
        if (!Array.isArray(payload)) return;
        conversations = payload.filter((item) => !!item && typeof item === 'object'
          && typeof (item as ConversationSummary).id === 'string'
          && typeof (item as ConversationSummary).name === 'string'
          && typeof (item as ConversationSummary).isGroup === 'boolean')
          .map((item) => {
            const chat = item as ConversationSummary & { lastMessage?: Message };
            return { ...chat, last: chat.lastMessage };
          });
        emitConversationsChange();
      });
      socket.on('messages:snapshot', (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as { conversationId?: unknown; messages?: unknown };
        if (typeof data.conversationId !== 'string' || !Array.isArray(data.messages)) return;
        messagesByConversation.set(data.conversationId, data.messages.filter((item): item is Message => !!item && typeof item === 'object' && typeof (item as Message).id === 'string'));
        emitMessagesChange();
      });
      socket.on('messages:clear', () => { messagesByConversation.clear(); emitMessagesChange(); });
      socket.on('chat:presence', (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as { conversationId?: unknown; presence?: unknown };
        if (typeof data.conversationId !== 'string' || !['available', 'composing', 'recording', 'unavailable'].includes(String(data.presence))) return;
        conversations = conversations.map((chat) => chat.id === data.conversationId ? { ...chat, presence: data.presence as ConversationSummary['presence'] } : chat);
        emitConversationsChange();
      });
      socket.on('contacts:snapshot', (payload: unknown) => {
        if (!Array.isArray(payload)) return;
        contacts = payload.filter((item): item is WhatsAppContact => !!item && typeof item === 'object'
          && typeof (item as WhatsAppContact).id === 'string'
          && typeof (item as WhatsAppContact).name === 'string'
          && typeof (item as WhatsAppContact).phone === 'string');
        emitContactsChange();
      });
      socket.on('contacts:sync-progress', (payload: unknown) => {
        if (!contactSync.running || !payload || typeof payload !== 'object') return;
        const data = payload as { phase?: unknown; done?: unknown; total?: unknown };
        if (data.phase !== 'addressbook' && data.phase !== 'details' && data.phase !== 'pictures') return;
        setContactSync({ running: true, phase: data.phase, done: typeof data.done === 'number' ? data.done : 0, total: typeof data.total === 'number' ? data.total : 0 });
      });
      socket.on('contacts:sync-complete', (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as { summary?: ContactSyncSummary };
        setContactSync({ ...idleContactSync, summary: data.summary });
      });
      socket.on('contacts:sync-failed', (payload: unknown) => {
        const data = payload && typeof payload === 'object' ? payload as { error?: unknown } : {};
        setContactSync({ ...idleContactSync, error: typeof data.error === 'string' ? data.error : 'La synchronisation des contacts a échoué.' });
      });
      socket.on('session:state', (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as { status?: unknown; error?: unknown };
        if (!allowedStatus(data.status)) return;
        const keepQr = data.status === 'connecting' ? snapshot.qrDataUrl : undefined;
        setSnapshot({ status: data.status, backendAvailable: true, qrDataUrl: keepQr, qrExpiresAt: keepQr ? snapshot.qrExpiresAt : undefined, error: typeof data.error === 'string' ? data.error : undefined });
      });
      socket.on('session:qr', (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as { dataUrl?: unknown; expiresAt?: unknown };
        if (typeof data.dataUrl !== 'string' || !data.dataUrl.startsWith('data:image/png;base64,')) return;
        setSnapshot({ status: 'connecting', backendAvailable: true, qrDataUrl: data.dataUrl, qrExpiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined });
      });
      socket.on('session:qr-clear', () => setSnapshot({ ...snapshot, qrDataUrl: undefined, qrExpiresAt: undefined }));
      socket.on('session:error', (payload: unknown) => {
        const message = payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string' ? payload.message : 'Erreur du backend local.';
        setSnapshot({ ...snapshot, error: message });
      });
    }
    if (!socket.connected) socket.connect();
  },
  getContactsSnapshot: () => contacts,
  getConversationsSnapshot: () => conversations,
  subscribeConversations(listener: () => void) { conversationSubscribers.add(listener); return () => conversationSubscribers.delete(listener); },
  getMessagesSnapshot: (conversationId: string) => messagesByConversation.get(conversationId) ?? EMPTY_MESSAGES,
  subscribeMessages(listener: () => void) { messageSubscribers.add(listener); return () => messageSubscribers.delete(listener); },
  requestMessages(conversationId: string) {
    activeConversationId = conversationId;
    if (socket?.connected) { socket.emit('messages:get', conversationId); socket.emit('presence:subscribe', conversationId); }
  },
  async sendMessage(conversationId: string, text: string, replyToId?: string) {
    await emitAck('message:send', { conversationId, text, ...(replyToId ? { replyToId } : {}) });
  },
  async sendMedia(conversationId: string, file: File, caption = '', voice = false, onProgress?: (percent: number) => void) {
    const maxSize = 15 * 1024 * 1024;
    if (!file.size || file.size > maxSize) throw new Error('Le fichier doit peser au maximum 15 Mo.');
    const start = await emitAck<{ uploadId?: string; chunkSize?: number }>('media:start', {
      conversationId, fileName: file.name || 'message-vocal', mimeType: file.type || 'application/octet-stream', size: file.size, caption, voice,
    });
    if (!start.uploadId || !start.chunkSize) throw new Error('Le backend n’a pas initialisé le transfert.');
    const chunkSize = start.chunkSize;
    try {
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const bytes = new Uint8Array(await file.slice(offset, Math.min(file.size, offset + chunkSize)).arrayBuffer());
        await emitAck('media:chunk', { uploadId: start.uploadId, chunk: bytes }, 30_000);
        onProgress?.(Math.min(94, Math.round((Math.min(file.size, offset + bytes.length) / file.size) * 94)));
      }
      onProgress?.(96);
      await emitAck('media:finish', { uploadId: start.uploadId }, 120_000);
      onProgress?.(100);
    } catch (error) {
      socket?.emit('media:abort', start.uploadId);
      throw error;
    }
  },
  async getMedia(conversationId: string, messageId: string): Promise<Blob> {
    const result = await emitAck<{ data?: unknown; mimeType?: string }>('media:get', { conversationId, messageId }, 120_000);
    if (!(result.data instanceof ArrayBuffer) && !(result.data instanceof Uint8Array)) throw new Error('Le backend a renvoyé un média illisible.');
    const bytes = result.data instanceof ArrayBuffer ? result.data : new Uint8Array(result.data).slice().buffer;
    return new Blob([bytes], { type: result.mimeType || 'application/octet-stream' });
  },
  async deleteMessage(conversationId: string, messageId: string) {
    await emitAck('message:delete', { conversationId, messageId });
  },
  async forwardMessage(fromConversationId: string, messageId: string, toConversationId: string) {
    await emitAck('message:forward', { fromConversationId, messageId, toConversationId });
  },
  async react(conversationId: string, messageId: string, emoji: string) {
    await emitAck('message:react', { conversationId, messageId, emoji });
  },
  async markRead(conversationId: string) {
    await emitAck('message:read', conversationId);
  },
  sendTyping(conversationId: string, composing: boolean) {
    if (socket?.connected) socket.emit('presence:typing', { conversationId, composing });
  },
  subscribeContacts(listener: () => void) {
    contactSubscribers.add(listener);
    return () => contactSubscribers.delete(listener);
  },
  getContactSyncSnapshot: () => contactSync,
  subscribeContactSync(listener: () => void) {
    contactSyncSubscribers.add(listener);
    return () => contactSyncSubscribers.delete(listener);
  },
  clearContactSyncNotice() {
    if (!contactSync.running) setContactSync(idleContactSync);
  },
  async syncContacts() {
    if (contactSync.running) return;
    setContactSync({ running: true, phase: 'addressbook', done: 0, total: 0 });
    try {
      // Le backend confirme seulement le démarrage. La fin arrive via
      // contacts:sync-complete / contacts:sync-failed, sans bloquer l'ACK Socket.IO.
      await emitAck<{ started?: boolean }>('contacts:sync', {}, 10_000);
    } catch (error) {
      setContactSync({ ...idleContactSync, error: error instanceof Error ? error.message : 'La synchronisation des contacts a échoué.' });
    }
  },
  async pairByPhone(phoneNumber: string): Promise<string> {
    if (!socket?.connected) throw new Error('Le backend local ne répond pas encore.');
    return await new Promise<string>((resolve, reject) => {
      socket!.timeout(30000).emit('session:pair-by-phone', phoneNumber, (error: Error | null, response?: { ok?: boolean; code?: string; error?: string }) => {
        if (error) { reject(new Error('Le backend ne répond pas à la demande de code.')); return; }
        if (!response?.ok || !response.code) { reject(new Error(response?.error || 'Impossible de générer le code de liaison.')); return; }
        resolve(response.code);
      });
    });
  },
  start() {
    if (!socket?.connected) {
      setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Le backend local ne répond pas encore.' });
      return;
    }
    socket.emit('session:start');
  },
  logout() {
    if (!socket?.connected) {
      setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Le backend local ne répond pas; la session n’a pas été modifiée.' });
      return;
    }
    socket.emit('session:logout');
  },
};

const EMPTY_MESSAGES: Message[] = [];

export function useConversationsSnapshot() {
  const state = useSyncExternalStore(connectionClient.subscribeConversations, connectionClient.getConversationsSnapshot, connectionClient.getConversationsSnapshot);
  useEffect(() => { connectionClient.connect(); }, []);
  return state;
}

export function useMessagesSnapshot(conversationId: string) {
  const getSnapshot = () => connectionClient.getMessagesSnapshot(conversationId);
  const state = useSyncExternalStore(connectionClient.subscribeMessages, getSnapshot, getSnapshot);
  useEffect(() => { connectionClient.connect(); connectionClient.requestMessages(conversationId); }, [conversationId]);
  return state;
}

export function useContactsSnapshot() {
  const state = useSyncExternalStore(connectionClient.subscribeContacts, connectionClient.getContactsSnapshot, connectionClient.getContactsSnapshot);
  useEffect(() => { connectionClient.connect(); }, []);
  return state;
}

export function useContactSyncState() {
  return useSyncExternalStore(connectionClient.subscribeContactSync, connectionClient.getContactSyncSnapshot, connectionClient.getContactSyncSnapshot);
}

export function useConnectionSnapshot() {
  const state = useSyncExternalStore(connectionClient.subscribe, connectionClient.getSnapshot, connectionClient.getSnapshot);
  useEffect(() => { connectionClient.connect(); }, []);
  return state;
}
