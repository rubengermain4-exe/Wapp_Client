import { access, rm } from 'node:fs/promises';
import { join } from 'node:path';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, type BaileysEventMap } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import type { Server, Socket } from 'socket.io';
import { authDirectory, prepareAuthDirectory } from './paths.js';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';
interface PublicState { status: ConnectionStatus; error?: string }
export interface WhatsAppContact { id: string; name: string; phone: string; }
export interface WhatsAppMessage {
  id: string;
  conversationId: string;
  text: string;
  sentAt: number;
  mine: boolean;
  author?: string;
  attachment?: { name: string; mimeType: string; size: number };
}
export interface WhatsAppConversation {
  id: string;
  name: string;
  isGroup: boolean;
  unread: number;
  timestamp: number;
  lastMessage?: WhatsAppMessage;
}
type WhatsAppSocket = ReturnType<typeof makeWASocket>;
const QR_LIFETIME_MS = 20_000;
const MAX_MESSAGES_PER_CHAT = 500;

function disconnectCode(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;
  const output = (error as { output?: { statusCode?: unknown } }).output;
  return typeof output?.statusCode === 'number' ? output.statusCode : undefined;
}
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function timestamp(value: unknown): number {
  if (typeof value === 'number') return value > 10_000_000_000 ? value : value * 1000;
  if (typeof value === 'bigint') return Number(value) * 1000;
  const record = asRecord(value);
  if (typeof record.toNumber === 'function') {
    try { return Number((record.toNumber as () => number)()) * 1000; } catch { return Date.now(); }
  }
  return Date.now();
}
function messageText(message: unknown): string {
  const root = asRecord(message);
  const content = asRecord(root.ephemeralMessage).message ?? root;
  const data = asRecord(content);
  const extended = asRecord(data.extendedTextMessage);
  const image = asRecord(data.imageMessage);
  const video = asRecord(data.videoMessage);
  const document = asRecord(data.documentMessage);
  const audio = asRecord(data.audioMessage);
  const conversation = data.conversation;
  for (const candidate of [conversation, extended.text, image.caption, video.caption, document.caption]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  if (Object.keys(image).length) return typeof image.caption === 'string' ? image.caption : '📷 Photo';
  if (Object.keys(video).length) return typeof video.caption === 'string' ? video.caption : '🎥 Vidéo';
  if (Object.keys(document).length) return typeof document.fileName === 'string' ? `📄 ${document.fileName}` : '📄 Document';
  if (Object.keys(audio).length) return audio.ptt ? '🎤 Message vocal' : '🎵 Audio';
  if (data.stickerMessage) return 'Autocollant';
  if (data.locationMessage || data.liveLocationMessage) return '📍 Position';
  if (data.contactMessage || data.contactsArrayMessage) return '👤 Contact';
  return '';
}
function messageAttachment(message: unknown) {
  const root = asRecord(message);
  const content = asRecord(asRecord(root.ephemeralMessage).message ?? root);
  const media = [
    ['imageMessage', 'image/jpeg', 'Image'], ['videoMessage', 'video/mp4', 'Vidéo'],
    ['audioMessage', 'audio/ogg', 'Audio'], ['documentMessage', 'application/octet-stream', 'Document'],
  ] as const;
  for (const [key, fallbackMime, fallbackName] of media) {
    const item = asRecord(content[key]);
    if (Object.keys(item).length) {
      const mimeType = typeof item.mimetype === 'string' ? item.mimetype : fallbackMime;
      const name = typeof item.fileName === 'string' ? item.fileName : fallbackName;
      const sizeValue = item.fileLength;
      const size = typeof sizeValue === 'number' ? sizeValue : Number(asRecord(sizeValue).low ?? 0);
      return { name, mimeType, size: Number.isFinite(size) ? size : 0 };
    }
  }
  return undefined;
}

export class WhatsAppSession {
  private socket: WhatsAppSocket | undefined;
  private status: ConnectionStatus = 'disconnected';
  private error: string | undefined;
  private qrDataUrl: string | undefined;
  private qrExpiresAt: number | undefined;
  private qrTimer: NodeJS.Timeout | undefined;
  private retryTimer: NodeJS.Timeout | undefined;
  private retryCount = 0;
  private shouldReconnect = false;
  private startPromise: Promise<void> | undefined;
  private readonly contacts = new Map<string, WhatsAppContact>();
  private readonly chats = new Map<string, WhatsAppConversation>();
  private readonly messages = new Map<string, Map<string, WhatsAppMessage>>();

  constructor(private readonly io: Server) {}

  private publicState(): PublicState { return { status: this.status, ...(this.error ? { error: this.error } : {}) }; }
  private setState(status: ConnectionStatus, error?: string) {
    this.status = status;
    this.error = error;
    this.io.emit('session:state', this.publicState());
  }
  private clearQr() {
    if (this.qrTimer) clearTimeout(this.qrTimer);
    this.qrTimer = undefined;
    this.qrDataUrl = undefined;
    this.qrExpiresAt = undefined;
    this.io.emit('session:qr-clear');
  }
  private emitChats() {
    const chats = [...this.chats.values()].sort((a, b) => b.timestamp - a.timestamp);
    this.io.emit('chats:snapshot', chats);
  }
  private emitMessages(conversationId: string) {
    const items = [...(this.messages.get(conversationId)?.values() ?? [])].sort((a, b) => a.sentAt - b.sentAt);
    this.io.emit('messages:snapshot', { conversationId, messages: items });
  }
  sendSnapshot(client: Socket) {
    client.emit('session:state', this.publicState());
    client.emit('contacts:snapshot', [...this.contacts.values()]);
    client.emit('chats:snapshot', [...this.chats.values()].sort((a, b) => b.timestamp - a.timestamp));
    if (this.qrDataUrl && this.qrExpiresAt && this.qrExpiresAt > Date.now()) {
      client.emit('session:qr', { dataUrl: this.qrDataUrl, expiresAt: this.qrExpiresAt });
    }
  }
  sendMessages(client: Socket, conversationId: string) {
    const items = [...(this.messages.get(conversationId)?.values() ?? [])].sort((a, b) => a.sentAt - b.sentAt);
    client.emit('messages:snapshot', { conversationId, messages: items });
  }

  async restoreIfPresent() {
    try {
      await access(join(authDirectory, 'creds.json'));
      await this.start();
    } catch {
      // Première exécution : aucune session locale.
    }
  }
  async start() {
    this.shouldReconnect = true;
    if (this.socket || this.startPromise) return this.startPromise;
    this.error = undefined;
    this.setState('connecting');
    this.startPromise = this.openSocket();
    try { await this.startPromise; }
    catch {
      this.shouldReconnect = false;
      this.setState('disconnected', 'Baileys n’a pas pu démarrer. Vérifiez le journal local du backend.');
    } finally { this.startPromise = undefined; }
  }

  async requestPairingCode(phoneNumber: string): Promise<string> {
    const phone = phoneNumber.replace(/[^0-9]/g, '');
    if (phone.length < 8 || phone.length > 15) throw new Error('Saisissez un numéro international valide avec son indicatif.');
    if (this.status === 'connected') throw new Error('WhatsApp est déjà connecté. Déconnectez la session avant de recommencer.');
    if (!this.socket) await this.start();
    const socket = this.socket;
    if (!socket) throw new Error('Impossible de démarrer la connexion WhatsApp. Réessayez.');
    // Baileys doit avoir initialisé le transport avant de demander le code compagnon.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (this.socket !== socket) throw new Error('La connexion a été interrompue. Réessayez.');
    try {
      const code = await socket.requestPairingCode(phone);
      this.clearQr();
      this.setState('connecting');
      return code;
    } catch (error) {
      throw new Error(error instanceof Error ? `WhatsApp n’a pas pu générer le code : ${error.message}` : 'WhatsApp n’a pas pu générer le code de liaison.');
    }
  }

  private async openSocket() {
    await prepareAuthDirectory();
    const { state, saveCreds } = await useMultiFileAuthState(authDirectory);
    const socket = makeWASocket({ auth: state, markOnlineOnConnect: false, syncFullHistory: true });
    this.socket = socket;
    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('contacts.upsert', (items) => this.upsertContacts(items));
    socket.ev.on('contacts.update', (items) => this.updateContacts(items));
    socket.ev.on('chats.upsert', (items) => this.upsertChats(items));
    socket.ev.on('chats.update', (items) => this.updateChats(items));
    socket.ev.on('messages.upsert', (event) => this.upsertMessages(event.messages));
    socket.ev.on('messaging-history.set', (history) => {
      if (Array.isArray(history.contacts)) this.upsertContacts(history.contacts);
      if (Array.isArray(history.chats)) this.upsertChats(history.chats);
      if (Array.isArray(history.messages)) this.upsertMessages(history.messages);
    });
    socket.ev.on('connection.update', (update) => {
      void this.handleConnectionUpdate(socket, update).catch(() => {
        if (this.socket === socket) this.setState('disconnected', 'Erreur pendant la mise à jour de la connexion.');
      });
    });
  }

  private upsertContacts(items: unknown) {
    if (!Array.isArray(items)) return;
    let changed = false;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !raw.id || raw.id.endsWith('@g.us') || raw.id === 'status@broadcast') continue;
      const previous = this.contacts.get(raw.id);
      const phonePart = raw.id.split('@')[0].split(':')[0];
      const phone = raw.id.endsWith('@s.whatsapp.net') || raw.id.endsWith('@c.us') ? phonePart : (previous?.phone ?? '');
      const candidate = [raw.name, raw.notify, raw.verifiedName].find((value) => typeof value === 'string' && value.trim());
      const name = typeof candidate === 'string' ? candidate.trim() : (previous?.name || phone || 'Contact sans nom');
      this.contacts.set(raw.id, { id: raw.id, name, phone });
      changed = true;
    }
    if (changed) {
      this.io.emit('contacts:snapshot', [...this.contacts.values()]);
      this.refreshChatNames();
    }
  }
  private updateContacts(items: unknown) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !raw.id) continue;
      const previous = this.contacts.get(raw.id);
      if (!previous) { this.upsertContacts([raw]); continue; }
      const candidate = [raw.name, raw.notify, raw.verifiedName].find((value) => typeof value === 'string' && value.trim());
      if (typeof candidate === 'string' && candidate.trim() !== previous.name) {
        this.contacts.set(raw.id, { ...previous, name: candidate.trim() });
      }
    }
    this.refreshChatNames();
  }
  private refreshChatNames() {
    for (const [id, chat] of this.chats) {
      const contact = this.contacts.get(id);
      if (contact && chat.name !== contact.name) this.chats.set(id, { ...chat, name: contact.name });
    }
    this.emitChats();
  }
  private upsertChats(items: unknown) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !raw.id || raw.id === 'status@broadcast') continue;
      const previous = this.chats.get(raw.id);
      const contact = this.contacts.get(raw.id);
      const isGroup = raw.id.endsWith('@g.us');
      const nameCandidate = [raw.name, contact?.name, previous?.name].find((value) => typeof value === 'string' && value.trim());
      const unread = typeof raw.unreadCount === 'number' ? raw.unreadCount : previous?.unread ?? 0;
      const chatTimestamp = raw.conversationTimestamp !== undefined ? timestamp(raw.conversationTimestamp) : previous?.timestamp ?? 0;
      this.chats.set(raw.id, { id: raw.id, name: typeof nameCandidate === 'string' ? nameCandidate : (isGroup ? 'Groupe WhatsApp' : raw.id.split('@')[0]), isGroup, unread, timestamp: chatTimestamp, ...(previous?.lastMessage ? { lastMessage: previous.lastMessage } : {}) });
    }
    this.emitChats();
  }
  private updateChats(items: unknown) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !raw.id) continue;
      const previous = this.chats.get(raw.id);
      if (!previous) { this.upsertChats([raw]); continue; }
      const next: WhatsAppConversation = { ...previous };
      if (typeof raw.unreadCount === 'number') next.unread = raw.unreadCount;
      if (raw.conversationTimestamp !== undefined) next.timestamp = timestamp(raw.conversationTimestamp);
      if (typeof raw.name === 'string' && raw.name.trim()) next.name = raw.name.trim();
      this.chats.set(raw.id, next);
    }
    this.emitChats();
  }
  private upsertMessages(items: unknown) {
    if (!Array.isArray(items)) return;
    const changed = new Set<string>();
    for (const item of items) {
      const raw = asRecord(item);
      const key = asRecord(raw.key);
      const jid = typeof key.remoteJid === 'string' ? key.remoteJid : '';
      const messageId = typeof key.id === 'string' ? key.id : '';
      if (!jid || !messageId || jid === 'status@broadcast') continue;
      const content = raw.message;
      const text = messageText(content);
      const sentAt = timestamp(raw.messageTimestamp);
      const mine = key.fromMe === true;
      const participant = typeof key.participant === 'string' ? key.participant : '';
      const contact = this.contacts.get(jid);
      const author = mine ? undefined : (typeof raw.pushName === 'string' && raw.pushName.trim() ? raw.pushName.trim() : (participant ? this.contacts.get(participant)?.name : undefined));
      const message: WhatsAppMessage = { id: messageId, conversationId: jid, text, sentAt, mine, ...(author ? { author } : {}), ...(messageAttachment(content) ? { attachment: messageAttachment(content) } : {}) };
      let chatMessages = this.messages.get(jid);
      if (!chatMessages) { chatMessages = new Map(); this.messages.set(jid, chatMessages); }
      chatMessages.set(messageId, message);
      while (chatMessages.size > MAX_MESSAGES_PER_CHAT) chatMessages.delete(chatMessages.keys().next().value as string);
      const previous = this.chats.get(jid);
      const isGroup = jid.endsWith('@g.us');
      this.chats.set(jid, { id: jid, name: previous?.name ?? contact?.name ?? (isGroup ? 'Groupe WhatsApp' : jid.split('@')[0]), isGroup, unread: previous?.unread ?? 0, timestamp: Math.max(previous?.timestamp ?? 0, sentAt), lastMessage: message });
      changed.add(jid);
    }
    if (changed.size) {
      this.emitChats();
      for (const jid of changed) this.emitMessages(jid);
    }
  }

  async sendText(conversationId: string, text: string) {
    if (this.status !== 'connected' || !this.socket) throw new Error('WhatsApp n’est pas connecté.');
    if (!conversationId || (!conversationId.endsWith('@s.whatsapp.net') && !conversationId.endsWith('@g.us') && !conversationId.endsWith('@lid'))) throw new Error('Identifiant de conversation invalide.');
    const content = text.trim();
    if (!content) throw new Error('Le message est vide.');
    const sent = await this.socket.sendMessage(conversationId, { text: content });
    if (sent) this.upsertMessages([sent]);
  }

  private async handleConnectionUpdate(socket: WhatsAppSocket, update: BaileysEventMap['connection.update']) {
    if (this.socket !== socket) return;
    if (update.qr) {
      const dataUrl = await QRCode.toDataURL(update.qr, { errorCorrectionLevel: 'M', margin: 2, width: 320 });
      if (this.socket !== socket) return;
      this.qrDataUrl = dataUrl;
      this.qrExpiresAt = Date.now() + QR_LIFETIME_MS;
      const expiresAt = this.qrExpiresAt;
      if (this.qrTimer) clearTimeout(this.qrTimer);
      this.qrTimer = setTimeout(() => {
        if (this.qrExpiresAt !== expiresAt) return;
        this.qrDataUrl = undefined; this.qrExpiresAt = undefined; this.io.emit('session:qr-clear');
      }, QR_LIFETIME_MS);
      this.qrTimer.unref();
      this.setState('connecting');
      this.io.emit('session:qr', { dataUrl, expiresAt });
    }
    if (update.connection === 'connecting') this.setState('connecting');
    if (update.connection === 'open') {
      this.retryCount = 0; this.error = undefined; this.clearQr(); this.setState('connected');
    }
    if (update.connection === 'close') {
      this.socket = undefined; this.clearQr();
      const code = disconnectCode(update.lastDisconnect?.error);
      if (code === DisconnectReason.loggedOut) {
        this.shouldReconnect = false;
        await rm(authDirectory, { recursive: true, force: true });
        this.contacts.clear(); this.chats.clear(); this.messages.clear();
        this.io.emit('contacts:snapshot', []); this.io.emit('chats:snapshot', []); this.io.emit('messages:clear');
        this.setState('disconnected', 'La session WhatsApp a été révoquée. Relancez l’association.');
      } else if (this.shouldReconnect) this.scheduleReconnect();
      else this.setState('disconnected');
    }
  }
  private scheduleReconnect() {
    if (!this.shouldReconnect || this.retryTimer) return;
    const delay = Math.min(1000 * (2 ** Math.min(this.retryCount, 5)), 30_000);
    this.retryCount += 1;
    this.setState('connecting', `Connexion interrompue; nouvelle tentative dans ${Math.ceil(delay / 1000)} s.`);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.openSocket().catch(() => this.scheduleReconnect());
    }, delay);
    this.retryTimer.unref();
  }
  async logout() {
    this.shouldReconnect = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined; this.setState('disconnecting'); this.clearQr();
    const socket = this.socket; this.socket = undefined;
    let remoteLogoutFailed = false;
    if (socket) {
      let logoutTimer: NodeJS.Timeout | undefined;
      try { await Promise.race([socket.logout(), new Promise<never>((_, reject) => { logoutTimer = setTimeout(() => reject(new Error('timeout')), 5000); })]); }
      catch { remoteLogoutFailed = true; }
      finally { if (logoutTimer) clearTimeout(logoutTimer); try { socket.end(undefined); } catch { /* socket déjà fermée */ } }
    }
    await rm(authDirectory, { recursive: true, force: true });
    this.contacts.clear(); this.chats.clear(); this.messages.clear();
    this.io.emit('contacts:snapshot', []); this.io.emit('chats:snapshot', []); this.io.emit('messages:clear');
    this.retryCount = 0;
    this.setState('disconnected', remoteLogoutFailed ? 'Session locale supprimée; vérifiez les appareils associés dans WhatsApp si le réseau était indisponible.' : undefined);
  }
  async shutdown() {
    this.shouldReconnect = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.qrTimer) clearTimeout(this.qrTimer);
    this.retryTimer = undefined; this.qrTimer = undefined;
    const socket = this.socket; this.socket = undefined;
    try { socket?.end(undefined); } catch { /* fermeture déjà en cours */ }
  }
}
