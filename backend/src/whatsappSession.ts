import { access, rm } from 'node:fs/promises';
import { join } from 'node:path';
import makeWASocket, { DisconnectReason, WAMessageStatus, useMultiFileAuthState, type BaileysEventMap, type WAMessage, type WAMessageKey } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import type { Server, Socket } from 'socket.io';
import { authDirectory, prepareAuthDirectory } from './paths.js';
import { LocalStorage } from './storage.js';
import { dedupeContacts, isContactJid, mergeContact, phoneFromJid, summarizeContacts, type ContactSyncSummary, type StoredContact, type WhatsAppContact } from './contacts.js';

export type { ContactSyncSummary, WhatsAppContact } from './contacts.js';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';
interface PublicState { status: ConnectionStatus; error?: string }
export interface WhatsAppReaction { emoji: string; author: string; mine: boolean }
export interface WhatsAppMessage {
  id: string;
  conversationId: string;
  text: string;
  sentAt: number;
  mine: boolean;
  author?: string;
  attachment?: { name: string; mimeType: string; size: number; mediaId: string };
  status?: 'sent' | 'delivered' | 'read';
  quoted?: { id: string; text: string; author?: string };
  reactions?: WhatsAppReaction[];
  forwarded?: boolean;
  deleted?: boolean;
}
export interface WhatsAppConversation {
  id: string;
  name: string;
  isGroup: boolean;
  unread: number;
  timestamp: number;
  presence?: 'available' | 'composing' | 'recording' | 'unavailable';
  avatarUrl?: string;
  lastMessage?: WhatsAppMessage;
}
type WhatsAppSocket = ReturnType<typeof makeWASocket>;
const QR_LIFETIME_MS = 20_000;
const MAX_MESSAGES_PER_CHAT = 500;
const PICTURE_CONCURRENCY = 3;
const PICTURE_GAP_MS = 150;
const STATUS_BATCH_SIZE = 20;
const ADDRESSBOOK_REFRESH_TIMEOUT_MS = 20_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export const MAX_MEDIA_SIZE = 15 * 1024 * 1024;

function disconnectCode(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;
  const output = (error as { output?: { statusCode?: unknown } }).output;
  return typeof output?.statusCode === 'number' ? output.statusCode : undefined;
}
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function messageContent(message: unknown): Record<string, unknown> {
  let current = asRecord(message);
  for (let depth = 0; depth < 6; depth += 1) {
    const wrapper = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'documentWithCaptionMessage'].find((key) => current[key]);
    if (!wrapper) break;
    current = asRecord(asRecord(current[wrapper]).message);
  }
  return current;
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
  const data = messageContent(message);
  const extended = asRecord(data.extendedTextMessage);
  const image = asRecord(data.imageMessage);
  const video = asRecord(data.videoMessage);
  const document = asRecord(data.documentMessage);
  const audio = asRecord(data.audioMessage);
  for (const candidate of [data.conversation, extended.text, image.caption, video.caption, document.caption]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  if (Object.keys(image).length) return typeof image.caption === 'string' ? image.caption : 'Photo';
  if (Object.keys(video).length) return typeof video.caption === 'string' ? video.caption : 'Vidéo';
  if (Object.keys(document).length) return typeof document.fileName === 'string' ? document.fileName : 'Document';
  if (Object.keys(audio).length) return audio.ptt ? 'Message vocal' : 'Audio';
  if (data.stickerMessage) return 'Autocollant';
  if (data.locationMessage || data.liveLocationMessage) return 'Position';
  if (data.contactMessage || data.contactsArrayMessage) return 'Contact';
  return '';
}
function messageAttachment(message: unknown, id: string) {
  const content = messageContent(message);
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
      return { name, mimeType, size: Number.isFinite(size) ? size : 0, mediaId: id };
    }
  }
  return undefined;
}
function messageStatus(value: unknown): WhatsAppMessage['status'] {
  if (value === WAMessageStatus.READ || value === WAMessageStatus.PLAYED) return 'read';
  if (value === WAMessageStatus.DELIVERY_ACK) return 'delivered';
  if (value === WAMessageStatus.SERVER_ACK || value === WAMessageStatus.PENDING) return 'sent';
  return undefined;
}
function validJid(jid: string) {
  return !!jid && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@g.us') || jid.endsWith('@lid'));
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
  private readonly contacts = new Map<string, StoredContact>();
  /** Autres identifiants (LID, numéro) d'un contact -> clé sous laquelle il est stocké. */
  private readonly aliasIndex = new Map<string, string>();
  private readonly chats = new Map<string, WhatsAppConversation>();
  private readonly messages = new Map<string, Map<string, WhatsAppMessage>>();
  private readonly rawMessages = new Map<string, WAMessage>();
  private readonly pictureQueue: string[] = [];
  private readonly pictureQueued = new Set<string>();
  private readonly pictureDone = new Set<string>();
  private pictureWorkers = 0;
  private emitTimer: NodeJS.Timeout | undefined;
  private contactSync: Promise<ContactSyncSummary> | undefined;
  private addressBookResync: Promise<void> | undefined;
  private readonly storagePromise = LocalStorage.open();
  private readonly mediaQueue: Array<{ key: string; message: WAMessage }> = [];
  private readonly mediaQueued = new Set<string>();
  private mediaWorkers = 0;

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
    client.emit('contacts:snapshot', this.contactList());
    this.emitChatsTo(client);
    if (this.qrDataUrl && this.qrExpiresAt && this.qrExpiresAt > Date.now()) {
      client.emit('session:qr', { dataUrl: this.qrDataUrl, expiresAt: this.qrExpiresAt });
    }
  }
  private emitChatsTo(client: Socket) {
    client.emit('chats:snapshot', [...this.chats.values()].sort((a, b) => b.timestamp - a.timestamp));
  }
  sendMessages(client: Socket, conversationId: string) {
    const items = [...(this.messages.get(conversationId)?.values() ?? [])].sort((a, b) => a.sentAt - b.sentAt);
    client.emit('messages:snapshot', { conversationId, messages: items });
  }

  async restoreIfPresent() {
    try {
      const storage = await this.storagePromise;
      for (const item of storage.load<StoredContact>('contacts')) { this.contacts.set(item.id, item.value); this.indexContact(item.value); }
      for (const item of storage.load<WhatsAppConversation>('chats')) this.chats.set(item.id, item.value);
      for (const item of storage.load<WhatsAppMessage>('messages')) {
        let bucket = this.messages.get(item.value.conversationId); if (!bucket) { bucket = new Map(); this.messages.set(item.value.conversationId, bucket); }
        bucket.set(item.value.id, item.value);
        while (bucket.size > MAX_MESSAGES_PER_CHAT) bucket.delete(bucket.keys().next().value as string);
      }
      this.refreshChatNames(); this.emitContacts(); this.emitChats();
      for (const jid of this.messages.keys()) this.emitMessages(jid);
    } catch (error) { console.error('[WApp storage] Restore failed:', error); }
    try { await access(join(authDirectory, 'creds.json')); await this.start(); }
    catch { /* Première exécution : aucune session locale. */ }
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
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (this.socket !== socket) throw new Error('La connexion a été interrompue. Réessayez.');
    try {
      const code = await socket.requestPairingCode(phone);
      this.clearQr(); this.setState('connecting'); return code;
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
    socket.ev.on('messages.update', (items) => this.updateMessages(items));
    socket.ev.on('message-receipt.update', (items) => this.updateReceipts(items));
    socket.ev.on('messages.reaction', (items) => this.updateReactions(items));
    socket.ev.on('messages.delete', (item) => this.deleteRemoteMessages(item));
    socket.ev.on('presence.update', (item) => this.updatePresence(item));
    socket.ev.on('connection.update', (update) => {
      void this.handleConnectionUpdate(socket, update).catch(() => {
        if (this.socket === socket) this.setState('disconnected', 'Erreur pendant la mise à jour de la connexion.');
      });
    });
  }

  private findContact(jid: string): StoredContact | undefined {
    const direct = this.contacts.get(jid);
    if (direct) return direct;
    const owner = this.aliasIndex.get(jid);
    return owner ? this.contacts.get(owner) : undefined;
  }
  private indexContact(contact: StoredContact) {
    if (contact.lid && contact.lid !== contact.id) this.aliasIndex.set(contact.lid, contact.id);
    const pn = contact.phone ? `${contact.phone}@s.whatsapp.net` : '';
    if (pn && pn !== contact.id) this.aliasIndex.set(pn, contact.id);
  }
  private contactList(): WhatsAppContact[] { return dedupeContacts(this.contacts.values()); }
  private emitContacts() { this.io.emit('contacts:snapshot', this.contactList()); }
  /** Regroupe les mises à jour rapprochées (centaines de contacts) en un seul envoi. */
  private scheduleEmit() {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => { this.emitTimer = undefined; this.emitContacts(); this.emitChats(); }, 300);
    this.emitTimer.unref();
  }
  private clearData() {
    this.contacts.clear(); this.aliasIndex.clear(); this.chats.clear(); this.messages.clear(); this.rawMessages.clear();
    this.resetPictureQueue(); this.pictureDone.clear();
  }

  // Photos de profil : file d'attente limitée (3 requêtes en parallèle, pause entre chaque) pour ne pas
  // inonder WhatsApp quand des centaines de contacts arrivent d'un coup.
  private queuePicture(jid: string, force = false) {
    if (!validJid(jid) || this.pictureQueued.has(jid) || (!force && this.pictureDone.has(jid))) return;
    this.pictureQueued.add(jid); this.pictureQueue.push(jid); this.pumpPictures();
  }
  private resetPictureQueue() { this.pictureQueue.length = 0; this.pictureQueued.clear(); }
  private pumpPictures() {
    while (this.socket && this.pictureWorkers < PICTURE_CONCURRENCY && this.pictureQueue.length) {
      const jid = this.pictureQueue.shift() as string;
      this.pictureWorkers += 1;
      void this.fetchPicture(jid).then((attempted) => {
        const release = setTimeout(() => {
          this.pictureWorkers -= 1; this.pictureQueued.delete(jid);
          if (attempted) this.pictureDone.add(jid);
          this.pumpPictures();
        }, PICTURE_GAP_MS);
        release.unref();
      });
    }
  }
  private async fetchPicture(jid: string): Promise<boolean> {
    const socket = this.socket;
    if (!socket) return false;
    try {
      const url = await socket.profilePictureUrl(jid, 'preview');
      if (this.socket !== socket) return false;
      if (url) this.applyAvatar(jid, url);
      return true;
    } catch (error) {
      if (this.socket !== socket) return false;
      // Photo absente ou masquée : cas normal. Seule une limite de débit impose de ralentir.
      if (/rate-overlimit|429/i.test(error instanceof Error ? error.message : '')) await sleep(8000);
      return true;
    }
  }
  private applyAvatar(jid: string, url: string) {
    const contact = this.findContact(jid);
    if (contact) this.contacts.set(contact.id, { ...contact, avatarUrl: url });
    for (const id of new Set([jid, contact?.id, contact?.lid])) {
      const chat = id ? this.chats.get(id) : undefined;
      if (chat) this.chats.set(chat.id, { ...chat, avatarUrl: url });
    }
    this.scheduleEmit();
  }

  private upsertContacts(items: unknown) {
    if (!Array.isArray(items)) return;
    let changed = false;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !isContactJid(raw.id)) continue;
      // Un contact connu sous son LID peut arriver sous son numéro (et inversement) : on complète la même fiche.
      const candidates = [raw.id, this.aliasIndex.get(raw.id), typeof raw.lid === 'string' ? raw.lid : undefined, typeof raw.phoneNumber === 'string' ? raw.phoneNumber : undefined];
      const key = candidates.find((candidate): candidate is string => !!candidate && this.contacts.has(candidate)) ?? raw.id;
      const normalized = key === raw.id ? raw : { ...raw, id: key, ...(raw.id.endsWith('@lid') ? { lid: raw.id } : { phoneNumber: raw.id }) };
      const next = mergeContact(this.contacts.get(key), normalized);
      this.contacts.set(key, next); this.indexContact(next);
      void this.storagePromise.then((storage) => storage.save('contacts', key, next)).catch((error) => console.error('[WApp storage] Contact save failed:', error));
      if (!next.avatarUrl || raw.imgUrl === 'changed') this.queuePicture(key, raw.imgUrl === 'changed');
      changed = true;
    }
    if (changed) { this.refreshChatNames(); this.scheduleEmit(); }
  }
  private updateContacts(items: unknown) { this.upsertContacts(items); }
  private refreshChatNames() {
    for (const [id, chat] of this.chats) {
      const name = this.chatName(id);
      const contact = this.findContact(id);
      if (name && chat.name !== name && (contact?.saved || contact?.pushName || chat.name === id.split('@')[0])) this.chats.set(id, { ...chat, name });
    }
  }
  /** Nom enregistré, sinon pseudo, sinon numéro : la fiche « numéro » et la fiche LID désignent la même personne. */
  private chatName(jid: string): string | undefined {
    const direct = this.findContact(jid);
    if (!direct) return undefined;
    const byPhone = direct.phone ? this.contacts.get(`${direct.phone}@s.whatsapp.net`) : undefined;
    const name = [byPhone, direct].find((contact) => contact?.saved)?.name ?? direct.name;
    return name === 'Contact sans nom' ? undefined : name;
  }
  /** Retient le pseudo et le numéro portés par un message, sans réécrire une fiche inchangée. */
  private learnSender(jid: string, key: Record<string, unknown>, pushName: unknown) {
    if (!isContactJid(jid)) return;
    const notify = key.fromMe !== true && typeof pushName === 'string' ? pushName.trim() : '';
    const phone = phoneFromJid(key.remoteJidAlt);
    const known = this.findContact(jid);
    if ((notify && known?.pushName !== notify) || (phone && !known?.phone)) {
      this.upsertContacts([{ id: jid, ...(notify ? { notify } : {}), ...(phone ? { phoneNumber: `${phone}@s.whatsapp.net` } : {}) }]);
    }
    void this.resolveLid(jid);
  }
  /** Un LID (@lid) est un identifiant interne : on demande à Baileys le numéro correspondant. */
  private async resolveLid(jid: string) {
    const socket = this.socket;
    if (!socket || !jid.endsWith('@lid') || this.findContact(jid)?.phone) return;
    try {
      const phone = phoneFromJid(await socket.signalRepository.lidMapping.getPNForLID(jid));
      if (phone && this.socket === socket) this.upsertContacts([{ id: jid, phoneNumber: `${phone}@s.whatsapp.net` }]);
    } catch { /* Correspondance inconnue : on garde l'affichage actuel. */ }
  }
  private upsertChats(items: unknown) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = asRecord(item);
      if (typeof raw.id !== 'string' || !raw.id || raw.id === 'status@broadcast') continue;
      const previous = this.chats.get(raw.id); const contact = this.findContact(raw.id); const isGroup = raw.id.endsWith('@g.us');
      const nameCandidate = [raw.name, contact?.name, previous?.name].find((value) => typeof value === 'string' && value.trim());
      const unread = typeof raw.unreadCount === 'number' ? raw.unreadCount : previous?.unread ?? 0;
      const chatTimestamp = raw.conversationTimestamp !== undefined ? timestamp(raw.conversationTimestamp) : previous?.timestamp ?? 0;
      const nextChat: WhatsAppConversation = { id: raw.id, name: typeof nameCandidate === 'string' ? nameCandidate : (isGroup ? 'Groupe WhatsApp' : raw.id.split('@')[0]), isGroup, unread, timestamp: chatTimestamp, ...(previous?.presence ? { presence: previous.presence } : {}), ...(previous?.avatarUrl ? { avatarUrl: previous.avatarUrl } : {}), ...(previous?.lastMessage ? { lastMessage: previous.lastMessage } : {}) };
      const chatId = raw.id; this.chats.set(chatId, nextChat);
      void this.storagePromise.then((storage) => storage.save('chats', chatId, nextChat)).catch((error) => console.error('[WApp storage] Chat save failed:', error));
      this.queuePicture(chatId);
      void this.resolveLid(chatId);
    }
    this.refreshChatNames(); this.emitChats();
  }
  private updateChats(items: unknown) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = asRecord(item); if (typeof raw.id !== 'string' || !raw.id) continue;
      const previous = this.chats.get(raw.id); if (!previous) { this.upsertChats([raw]); continue; }
      const next = { ...previous };
      if (typeof raw.unreadCount === 'number') next.unread = raw.unreadCount;
      if (raw.conversationTimestamp !== undefined) next.timestamp = timestamp(raw.conversationTimestamp);
      if (typeof raw.name === 'string' && raw.name.trim()) next.name = raw.name.trim();
      const chatId = raw.id; this.chats.set(chatId, next);
      void this.storagePromise.then((storage) => storage.save('chats', chatId, next)).catch((error) => console.error('[WApp storage] Chat update failed:', error));
    }
    this.emitChats();
  }
  private rawMessageKey(jid: string, id: string) { return `${jid}\u0000${id}`; }
  private upsertMessages(items: unknown) {
    if (!Array.isArray(items)) return;
    const changed = new Set<string>();
    for (const item of items) {
      const raw = asRecord(item); const key = asRecord(raw.key);
      const jid = typeof key.remoteJid === 'string' ? key.remoteJid : '';
      const messageId = typeof key.id === 'string' ? key.id : '';
      if (!jid || !messageId || jid === 'status@broadcast') continue;
      const content = raw.message; const data = messageContent(content);
      const protocol = asRecord(data.protocolMessage);
      if (protocol.key) { const target = asRecord(protocol.key); if (typeof target.id === 'string') this.deleteByKey(typeof target.remoteJid === 'string' ? target.remoteJid : jid, target.id); continue; }
      const sentAt = timestamp(raw.messageTimestamp); const mine = key.fromMe === true;
      const participant = typeof key.participant === 'string' ? key.participant : '';
      this.learnSender(jid, key, raw.pushName);
      const contact = this.findContact(jid);
      const author = mine ? undefined : (typeof raw.pushName === 'string' && raw.pushName.trim() ? raw.pushName.trim() : (participant ? this.findContact(participant)?.name : undefined));
      const context = asRecord(asRecord(data.extendedTextMessage).contextInfo ?? asRecord(data.imageMessage).contextInfo ?? asRecord(data.videoMessage).contextInfo ?? asRecord(data.documentMessage).contextInfo ?? asRecord(data.audioMessage).contextInfo);
      const stanzaId = typeof context.stanzaId === 'string' ? context.stanzaId : undefined;
      const quoted = stanzaId ? { id: stanzaId, text: typeof context.quotedMessage === 'object' ? messageText(context.quotedMessage) : '', ...(typeof context.participant === 'string' ? { author: this.findContact(context.participant)?.name ?? context.participant.split('@')[0] } : {}) } : undefined;
      const message: WhatsAppMessage = {
        id: messageId, conversationId: jid, text: messageText(content), sentAt, mine,
        ...(author ? { author } : {}),
        ...(messageAttachment(content, messageId) ? { attachment: messageAttachment(content, messageId) } : {}),
        ...(mine ? { status: messageStatus(raw.status) ?? 'sent' } : {}),
        ...(quoted ? { quoted } : {}),
        ...(context.isForwarded === true ? { forwarded: true } : {}),
      };
      let chatMessages = this.messages.get(jid); if (!chatMessages) { chatMessages = new Map(); this.messages.set(jid, chatMessages); }
      chatMessages.set(messageId, message); this.rawMessages.set(this.rawMessageKey(jid, messageId), item as WAMessage);
      void this.storagePromise.then((storage) => storage.save('messages', this.rawMessageKey(jid, messageId), message)).catch((error) => console.error('[WApp storage] Message save failed:', error));
      if (!mine && message.attachment) this.queueAutoMedia(this.rawMessageKey(jid, messageId), item as WAMessage);
      while (chatMessages.size > MAX_MESSAGES_PER_CHAT) {
        const oldest = chatMessages.keys().next().value as string; chatMessages.delete(oldest); this.rawMessages.delete(this.rawMessageKey(jid, oldest));
      }
      const previous = this.chats.get(jid); const isGroup = jid.endsWith('@g.us');
      const nextChat: WhatsAppConversation = { id: jid, name: this.chatName(jid) ?? previous?.name ?? contact?.name ?? (isGroup ? 'Groupe WhatsApp' : jid.split('@')[0]), isGroup, unread: previous?.unread ?? 0, timestamp: Math.max(previous?.timestamp ?? 0, sentAt), ...(previous?.presence ? { presence: previous.presence } : {}), lastMessage: message };
      this.chats.set(jid, nextChat);
      void this.storagePromise.then((storage) => storage.save('chats', jid, nextChat)).catch((error) => console.error('[WApp storage] Chat save failed:', error));
      changed.add(jid);
    }
    if (changed.size) { this.emitChats(); for (const jid of changed) this.emitMessages(jid); }
  }
  private queueAutoMedia(key: string, message: WAMessage) {
    if (this.mediaQueued.has(key)) return;
    this.mediaQueued.add(key); this.mediaQueue.push({ key, message }); this.pumpAutoMedia();
  }
  private pumpAutoMedia() {
    while (this.socket && this.mediaWorkers < 2 && this.mediaQueue.length) {
      const task = this.mediaQueue.shift()!; this.mediaWorkers += 1;
      void (async () => {
        try {
          const storage = await this.storagePromise;
          if (await storage.getMedia(task.key)) return;
          const socket = this.socket; if (!socket) return;
          const attachment = messageAttachment(task.message.message, task.message.key.id ?? 'media');
          if (!attachment || attachment.size > MAX_MEDIA_SIZE) return;
          const buffer = await socket.downloadMediaMessage(task.message, 'buffer', {});
          if (this.socket !== socket || buffer.byteLength > MAX_MEDIA_SIZE) return;
          await storage.saveMedia(task.key, attachment.name, attachment.mimeType, buffer);
          this.io.emit('media:downloaded', { conversationId: task.message.key.remoteJid, messageId: task.message.key.id });
        } catch (error) { console.warn('[WApp storage] Automatic media download failed:', error instanceof Error ? error.message : error); }
        finally { this.mediaQueued.delete(task.key); this.mediaWorkers -= 1; this.pumpAutoMedia(); }
      })();
    }
  }

  private updateMessages(items: unknown) {
    if (!Array.isArray(items)) return;
    const changed = new Set<string>();
    for (const item of items) {
      const raw = asRecord(item); const key = asRecord(raw.key);
      if (typeof key.remoteJid !== 'string' || typeof key.id !== 'string') continue;
      const previous = this.messages.get(key.remoteJid)?.get(key.id); if (!previous) continue;
      const update = asRecord(raw.update); const status = messageStatus(update.status);
      const deleted = !!asRecord(update.message).protocolMessage;
      this.messages.get(key.remoteJid)?.set(key.id, { ...previous, ...(status && previous.mine ? { status } : {}), ...(deleted ? { deleted: true, text: 'Ce message a été supprimé.', attachment: undefined } : {}) });
      if (deleted) this.rawMessages.delete(this.rawMessageKey(key.remoteJid, key.id));
      const updated = this.messages.get(key.remoteJid)?.get(key.id); if (updated) this.persistMessage(key.remoteJid, key.id, updated);
      changed.add(key.remoteJid);
    }
    for (const jid of changed) this.emitMessages(jid);
  }
  private updateReceipts(items: unknown) {
    if (!Array.isArray(items)) return;
    const changed = new Set<string>();
    for (const item of items) {
      const raw = asRecord(item); const key = asRecord(raw.key); const receipt = asRecord(raw.receipt);
      if (typeof key.remoteJid !== 'string' || typeof key.id !== 'string') continue;
      const previous = this.messages.get(key.remoteJid)?.get(key.id); if (!previous?.mine) continue;
      const nextStatus: WhatsAppMessage['status'] = receipt.readTimestamp || receipt.playedTimestamp ? 'read' : receipt.receiptTimestamp ? 'delivered' : undefined;
      if (!nextStatus || (previous.status === 'read' && nextStatus === 'delivered')) continue;
      const updated = { ...previous, status: nextStatus }; this.messages.get(key.remoteJid)?.set(key.id, updated); this.persistMessage(key.remoteJid, key.id, updated); changed.add(key.remoteJid);
    }
    for (const jid of changed) this.emitMessages(jid);
  }
  private updateReactions(items: unknown) {
    if (!Array.isArray(items)) return;
    const changed = new Set<string>();
    for (const item of items) {
      const raw = asRecord(item); const key = asRecord(raw.key); const reaction = asRecord(raw.reaction); const targetKey = asRecord(reaction.key);
      const jid = typeof key.remoteJid === 'string' ? key.remoteJid : '';
      const targetId = typeof key.id === 'string' ? key.id : '';
      const message = this.messages.get(jid)?.get(targetId); if (!message) continue;
      const authorId = typeof targetKey.participant === 'string' ? targetKey.participant : (typeof targetKey.remoteJid === 'string' ? targetKey.remoteJid : '');
      const emoji = typeof reaction.text === 'string' ? reaction.text : '';
      const reactions = (message.reactions ?? []).filter((entry) => entry.author !== authorId);
      if (emoji) reactions.push({ emoji, author: this.findContact(authorId)?.name ?? authorId.split('@')[0], mine: targetKey.fromMe === true });
      const updated = { ...message, reactions }; this.messages.get(jid)?.set(targetId, updated); this.persistMessage(jid, targetId, updated); changed.add(jid);
    }
    for (const jid of changed) this.emitMessages(jid);
  }
  private persistMessage(jid: string, id: string, message: WhatsAppMessage) {
    void this.storagePromise.then((storage) => storage.save('messages', this.rawMessageKey(jid, id), message)).catch((error) => console.error('[WApp storage] Message update failed:', error));
  }
  private deleteByKey(jid: string, id: string) {
    const message = this.messages.get(jid)?.get(id); if (!message) return;
    this.rawMessages.delete(this.rawMessageKey(jid, id));
    const updated = { ...message, text: 'Ce message a été supprimé.', attachment: undefined, deleted: true };
    this.messages.get(jid)?.set(id, updated); this.persistMessage(jid, id, updated);
    this.emitMessages(jid);
  }
  private deleteRemoteMessages(item: unknown) {
    const raw = asRecord(item);
    if (Array.isArray(raw.keys)) for (const keyValue of raw.keys) { const key = asRecord(keyValue); if (typeof key.remoteJid === 'string' && typeof key.id === 'string') this.deleteByKey(key.remoteJid, key.id); }
    else if (raw.all === true && typeof raw.jid === 'string') { this.messages.delete(raw.jid); this.emitMessages(raw.jid); }
  }
  private updatePresence(item: unknown) {
    const raw = asRecord(item); if (typeof raw.id !== 'string') return;
    const presences = asRecord(raw.presences); const values = Object.values(presences).map((value) => asRecord(value).lastKnownPresence);
    const presence = values.includes('composing') ? 'composing' : values.includes('recording') ? 'recording' : values.includes('available') ? 'available' : 'unavailable';
    const previous = this.chats.get(raw.id); if (previous) this.chats.set(raw.id, { ...previous, presence });
    this.io.emit('chat:presence', { conversationId: raw.id, presence });
    if (previous) this.emitChats();
  }

  async sendText(conversationId: string, text: string, replyToId?: string) {
    const socket = this.requireSocket(conversationId); const content = text.trim();
    if (!content) throw new Error('Le message est vide.');
    const quoted = replyToId ? this.rawMessages.get(this.rawMessageKey(conversationId, replyToId)) : undefined;
    if (replyToId && !quoted) throw new Error('Le message cité n’est plus disponible dans la mémoire du backend.');
    const sent = await socket.sendMessage(conversationId, { text: content }, quoted ? { quoted } : undefined);
    if (sent) this.upsertMessages([sent]);
  }
  async sendMedia(conversationId: string, fileName: string, mimeType: string, buffer: Buffer, caption = '', voice = false) {
    const socket = this.requireSocket(conversationId);
    if (!buffer.length || buffer.length > MAX_MEDIA_SIZE) throw new Error('Le fichier doit peser au maximum 15 Mo.');
    const safeName = fileName.replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 180) || 'fichier';
    const type = mimeType.split(';')[0].toLowerCase();
    const media = type.startsWith('image/') ? { image: buffer, mimetype: type, caption: caption.trim() || undefined }
      : type.startsWith('video/') ? { video: buffer, mimetype: type, caption: caption.trim() || undefined }
      : type.startsWith('audio/') ? { audio: buffer, mimetype: type, ptt: voice }
      : { document: buffer, mimetype: type || 'application/octet-stream', fileName: safeName, caption: caption.trim() || undefined };
    const sent = await socket.sendMessage(conversationId, media);
    if (sent) this.upsertMessages([sent]);
  }
  async getMedia(conversationId: string, messageId: string) {
    const stored = await (await this.storagePromise).getMedia(this.rawMessageKey(conversationId, messageId));
    if (stored) return stored;
    const socket = this.requireSocket(conversationId);
    const message = this.rawMessages.get(this.rawMessageKey(conversationId, messageId));
    if (!message || !messageAttachment(message.message, messageId)) throw new Error('Le média n’est plus disponible dans la mémoire de la session.');
    const buffer = await socket.downloadMediaMessage(message, 'buffer', {});
    if (buffer.byteLength > MAX_MEDIA_SIZE) throw new Error('Ce média dépasse la limite de téléchargement locale de 15 Mo.');
    const attachment = messageAttachment(message.message, messageId)!;
    await (await this.storagePromise).saveMedia(this.rawMessageKey(conversationId, messageId), attachment.name, attachment.mimeType, buffer);
    return { data: buffer, name: attachment.name, mimeType: attachment.mimeType };
  }
  async reply(conversationId: string, messageId: string, text: string) { return this.sendText(conversationId, text, messageId); }
  async deleteMessage(conversationId: string, messageId: string) {
    const socket = this.requireSocket(conversationId); const message = this.rawMessages.get(this.rawMessageKey(conversationId, messageId));
    if (!message) throw new Error('Message introuvable ou plus disponible.');
    await socket.sendMessage(conversationId, { delete: message.key });
    this.deleteByKey(conversationId, messageId);
  }
  async forwardMessage(fromConversationId: string, messageId: string, toConversationId: string) {
    const socket = this.requireSocket(toConversationId); if (!validJid(fromConversationId)) throw new Error('Conversation source invalide.');
    const message = this.rawMessages.get(this.rawMessageKey(fromConversationId, messageId));
    if (!message) throw new Error('Message source introuvable ou plus disponible.');
    const sent = await socket.sendMessage(toConversationId, { forward: message }); if (sent) this.upsertMessages([sent]);
  }
  async react(conversationId: string, messageId: string, emoji: string) {
    const socket = this.requireSocket(conversationId); const message = this.rawMessages.get(this.rawMessageKey(conversationId, messageId));
    if (!message) throw new Error('Message introuvable ou plus disponible.');
    if (emoji.length > 16) throw new Error('Réaction emoji invalide.');
    await socket.sendMessage(conversationId, { react: { text: emoji, key: message.key } });
  }
  async sendTyping(conversationId: string, composing: boolean) {
    const socket = this.requireSocket(conversationId);
    await socket.sendPresenceUpdate(composing ? 'composing' : 'paused', conversationId);
  }
  async subscribePresence(conversationId: string) {
    if (conversationId.endsWith('@g.us')) return;
    await this.requireSocket(conversationId).presenceSubscribe(conversationId);
  }
  async markRead(conversationId: string) {
    const socket = this.requireSocket(conversationId);
    const keys = [...(this.messages.get(conversationId)?.values() ?? [])].filter((message) => !message.mine).map((message) => this.rawMessages.get(this.rawMessageKey(conversationId, message.id))?.key).filter((key): key is WAMessageKey => !!key);
    if (keys.length) await socket.readMessages(keys);
  }
  /**
   * Redemande à WhatsApp tout le carnet d'adresses, puis complète chaque contact (numéro, statut, photo).
   * Une seule synchronisation à la fois : un second appel rejoint celle en cours.
   */
  async syncContacts(): Promise<ContactSyncSummary> {
    if (this.contactSync) return this.contactSync;
    const socket = this.requireConnectedSocket();
    this.contactSync = this.runContactSync(socket).finally(() => { this.contactSync = undefined; });
    return this.contactSync;
  }
  private requireConnectedSocket() {
    if (this.status !== 'connected' || !this.socket) throw new Error('WhatsApp n’est pas connecté.');
    return this.socket;
  }
  private assertStillConnected(socket: WhatsAppSocket) {
    if (this.socket !== socket || this.status !== 'connected') throw new Error('La connexion WhatsApp a été interrompue pendant la synchronisation. Relancez-la une fois reconnecté.');
  }
  private reportSyncProgress(phase: 'addressbook' | 'details' | 'pictures', done = 0, total = 0) {
    this.io.emit('contacts:sync-progress', { phase, done, total });
  }
  /**
   * WhatsApp peut ne jamais terminer une resynchronisation App State (réseau lent,
   * réponse absente ou collection non disponible). On borne l'attente et on continue
   * avec les contacts déjà reçus par contacts.upsert / messaging-history.set.
   *
   * Une resynchronisation encore en cours n'est pas relancée en parallèle.
   */
  private async refreshAddressBook(socket: WhatsAppSocket): Promise<boolean> {
    if (this.addressBookResync) return false;

    const refresh = socket.resyncAppState(['critical_unblock_low'], false);
    this.addressBookResync = refresh;
    void refresh.then(
      () => { if (this.addressBookResync === refresh) this.addressBookResync = undefined; },
      () => { if (this.addressBookResync === refresh) this.addressBookResync = undefined; },
    );

    let timeout: NodeJS.Timeout | undefined;
    const timedOut = new Promise<false>((resolve) => {
      timeout = setTimeout(() => resolve(false), ADDRESSBOOK_REFRESH_TIMEOUT_MS);
      timeout.unref();
    });

    try {
      return await Promise.race([refresh.then(() => true as const, () => false as const), timedOut]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  private async runContactSync(socket: WhatsAppSocket): Promise<ContactSyncSummary> {
    const before = this.contactList().length;

    // 1. Carnet d'adresses. WhatsApp ne renvoie que les changements récents tant qu'une version locale existe :
    // on efface la version de la collection des contacts pour obtenir le carnet complet.
    this.reportSyncProgress('addressbook');
    const addressBookRefreshed = await this.refreshAddressBook(socket);
    this.assertStillConnected(socket);

    // 2. Numéro des contacts connus uniquement par leur identifiant LID.
    for (const contact of [...this.contacts.values()]) {
      if (contact.phone || !contact.id.endsWith('@lid')) continue;
      try {
        const phone = phoneFromJid(await socket.signalRepository.lidMapping.getPNForLID(contact.id));
        if (phone) { const next = { ...contact, phone }; this.contacts.set(contact.id, next); this.indexContact(next); }
      } catch { /* correspondance LID/numéro inconnue : le contact garde son identifiant */ }
    }

    // 3. Statut « À propos », par lots.
    const jids = [...this.contacts.keys()];
    this.reportSyncProgress('details', 0, jids.length);
    for (let index = 0; index < jids.length; index += STATUS_BATCH_SIZE) {
      this.assertStillConnected(socket);
      try {
        const results = await socket.fetchStatus(...jids.slice(index, index + STATUS_BATCH_SIZE));
        for (const entry of results ?? []) {
          const status = asRecord(asRecord(entry).status).status;
          const about = typeof status === 'string' ? status.trim() : '';
          const contact = this.findContact(entry.id);
          if (contact && about) this.contacts.set(contact.id, { ...contact, about });
        }
      } catch { /* statut masqué ou lot refusé : on continue avec les suivants */ }
      this.reportSyncProgress('details', Math.min(index + STATUS_BATCH_SIZE, jids.length), jids.length);
      this.scheduleEmit();
      await sleep(300);
    }

    // 4. Photos de profil, via la file limitée en débit. Les liens de photo expirent : on les redemande tous.
    const targets = [...this.contacts.keys()].filter(validJid);
    for (const jid of targets) this.queuePicture(jid, true);
    while (this.pictureQueue.length > 0 || this.pictureWorkers > 0) {
      this.assertStillConnected(socket);
      this.reportSyncProgress('pictures', Math.max(0, targets.length - this.pictureQueue.length - this.pictureWorkers), targets.length);
      await sleep(400);
    }

    this.refreshChatNames(); this.emitContacts(); this.emitChats();
    const list = this.contactList();
    return summarizeContacts(list, Math.max(0, list.length - before), addressBookRefreshed);
  }

  private requireSocket(conversationId: string) {
    if (this.status !== 'connected' || !this.socket) throw new Error('WhatsApp n’est pas connecté.');
    if (!validJid(conversationId)) throw new Error('Identifiant de conversation invalide.');
    return this.socket;
  }

  private async handleConnectionUpdate(socket: WhatsAppSocket, update: BaileysEventMap['connection.update']) {
    if (this.socket !== socket) return;
    if (update.qr) {
      const dataUrl = await QRCode.toDataURL(update.qr, { errorCorrectionLevel: 'M', margin: 2, width: 320 });
      if (this.socket !== socket) return;
      this.qrDataUrl = dataUrl; this.qrExpiresAt = Date.now() + QR_LIFETIME_MS; const expiresAt = this.qrExpiresAt;
      if (this.qrTimer) clearTimeout(this.qrTimer);
      this.qrTimer = setTimeout(() => { if (this.qrExpiresAt !== expiresAt) return; this.qrDataUrl = undefined; this.qrExpiresAt = undefined; this.io.emit('session:qr-clear'); }, QR_LIFETIME_MS);
      this.qrTimer.unref(); this.setState('connecting'); this.io.emit('session:qr', { dataUrl, expiresAt });
    }
    if (update.connection === 'connecting') this.setState('connecting');
    if (update.connection === 'open') { this.retryCount = 0; this.error = undefined; this.clearQr(); this.setState('connected'); for (const jid of new Set([...this.contacts.keys(), ...this.chats.keys()])) this.queuePicture(jid); }
    if (update.connection === 'close') {
      this.socket = undefined; this.resetPictureQueue(); this.clearQr(); const code = disconnectCode(update.lastDisconnect?.error);
      if (code === DisconnectReason.loggedOut) {
        this.shouldReconnect = false; await rm(authDirectory, { recursive: true, force: true });
        this.clearData();
        this.io.emit('contacts:snapshot', []); this.io.emit('chats:snapshot', []); this.io.emit('messages:clear'); this.setState('disconnected', 'La session WhatsApp a été révoquée. Relancez l’association.');
      } else if (this.shouldReconnect) this.scheduleReconnect(); else this.setState('disconnected');
    }
  }
  private scheduleReconnect() {
    if (!this.shouldReconnect || this.retryTimer) return;
    const delay = Math.min(1000 * (2 ** Math.min(this.retryCount, 5)), 30_000); this.retryCount += 1;
    this.setState('connecting', `Connexion interrompue; nouvelle tentative dans ${Math.ceil(delay / 1000)} s.`);
    this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.openSocket().catch(() => this.scheduleReconnect()); }, delay);
    this.retryTimer.unref();
  }
  async logout() {
    this.shouldReconnect = false; if (this.retryTimer) clearTimeout(this.retryTimer); this.retryTimer = undefined;
    this.setState('disconnecting'); this.clearQr(); const socket = this.socket; this.socket = undefined; let remoteLogoutFailed = false;
    if (socket) {
      let logoutTimer: NodeJS.Timeout | undefined;
      try { await Promise.race([socket.logout(), new Promise<never>((_, reject) => { logoutTimer = setTimeout(() => reject(new Error('timeout')), 5000); })]); }
      catch { remoteLogoutFailed = true; }
      finally { if (logoutTimer) clearTimeout(logoutTimer); try { socket.end(undefined); } catch { /* socket déjà fermée */ } }
    }
    await rm(authDirectory, { recursive: true, force: true }); this.clearData();
    this.io.emit('contacts:snapshot', []); this.io.emit('chats:snapshot', []); this.io.emit('messages:clear'); this.retryCount = 0;
    this.setState('disconnected', remoteLogoutFailed ? 'Session locale supprimée; vérifiez les appareils associés dans WhatsApp si le réseau était indisponible.' : undefined);
  }
  async shutdown() {
    this.shouldReconnect = false; if (this.retryTimer) clearTimeout(this.retryTimer); if (this.qrTimer) clearTimeout(this.qrTimer); if (this.emitTimer) clearTimeout(this.emitTimer);
    this.retryTimer = undefined; this.qrTimer = undefined; this.emitTimer = undefined; const socket = this.socket; this.socket = undefined;
    try { socket?.end(undefined); } catch { /* fermeture déjà en cours */ }
  }
}