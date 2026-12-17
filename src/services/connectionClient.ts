import { useEffect, useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ConversationSummary, Message } from '../types';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';
export interface WhatsAppContact { id: string; name: string; phone: string; }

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
        if (activeConversationId) socket?.emit('messages:get', activeConversationId);
      });
      socket.on('disconnect', () => setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Connexion au backend local interrompue. Nouvelle tentative automatique…' }));
      socket.on('connect_error', () => setSnapshot({ status: 'disconnected', backendAvailable: false, error: 'Backend local indisponible. Démarrez-le avec « cd backend && npm ci && npm run dev ». ' }));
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
      socket.on('contacts:snapshot', (payload: unknown) => {
        if (!Array.isArray(payload)) return;
        contacts = payload.filter((item): item is WhatsAppContact => !!item && typeof item === 'object'
          && typeof (item as WhatsAppContact).id === 'string'
          && typeof (item as WhatsAppContact).name === 'string'
          && typeof (item as WhatsAppContact).phone === 'string');
        emitContactsChange();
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
  requestMessages(conversationId: string) { activeConversationId = conversationId; if (socket?.connected) socket.emit('messages:get', conversationId); },
  async sendMessage(conversationId: string, text: string) {
    if (!socket?.connected) throw new Error('Le backend local ne répond pas.');
    return await new Promise<void>((resolve, reject) => {
      socket!.timeout(15000).emit('message:send', { conversationId, text }, (error: Error | null, response?: { ok?: boolean; error?: string }) => {
        if (error) { reject(new Error('Le backend ne répond pas à la demande d’envoi.')); return; }
        if (!response?.ok) { reject(new Error(response?.error || 'Échec de l’envoi.')); return; }
        resolve();
      });
    });
  },
  subscribeContacts(listener: () => void) {
    contactSubscribers.add(listener);
    return () => contactSubscribers.delete(listener);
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

export function useConnectionSnapshot() {
  const state = useSyncExternalStore(connectionClient.subscribe, connectionClient.getSnapshot, connectionClient.getSnapshot);
  useEffect(() => { connectionClient.connect(); }, []);
  return state;
}
