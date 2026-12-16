import { access, rm } from 'node:fs/promises';
import { join } from 'node:path';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, type BaileysEventMap } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import type { Server, Socket } from 'socket.io';
import { authDirectory, prepareAuthDirectory } from './paths.js';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';
interface PublicState { status: ConnectionStatus; error?: string }
export interface WhatsAppContact { id: string; name: string; phone: string; }
type WhatsAppSocket = ReturnType<typeof makeWASocket>;
const QR_LIFETIME_MS = 20_000;

function disconnectCode(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;
  const output = (error as { output?: { statusCode?: unknown } }).output;
  return typeof output?.statusCode === 'number' ? output.statusCode : undefined;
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
  sendSnapshot(client: Socket) {
    client.emit('session:state', this.publicState());
    client.emit('contacts:snapshot', [...this.contacts.values()]);
    if (this.qrDataUrl && this.qrExpiresAt && this.qrExpiresAt > Date.now()) {
      client.emit('session:qr', { dataUrl: this.qrDataUrl, expiresAt: this.qrExpiresAt });
    }
  }

  async restoreIfPresent() {
    try {
      await access(join(authDirectory, 'creds.json'));
      await this.start();
    } catch {
      // Première exécution : aucune session locale, le démarrage attend le clic de l’utilisateur.
    }
  }

  async start() {
    this.shouldReconnect = true;
    if (this.socket || this.startPromise) return this.startPromise;
    this.error = undefined;
    this.setState('connecting');
    this.startPromise = this.openSocket();
    try {
      await this.startPromise;
    } catch {
      this.shouldReconnect = false;
      this.setState('disconnected', 'Baileys n’a pas pu démarrer. Vérifiez le journal local du backend.');
    } finally {
      this.startPromise = undefined;
    }
  }

  private async openSocket() {
    await prepareAuthDirectory();
    const { state, saveCreds } = await useMultiFileAuthState(authDirectory);
    const socket = makeWASocket({ auth: state, markOnlineOnConnect: false, syncFullHistory: false });
    this.socket = socket;
    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('contacts.upsert', (contacts) => this.upsertContacts(contacts));
    socket.ev.on('contacts.update', (contacts) => this.updateContacts(contacts));
    socket.ev.on('messaging-history.set', (history) => {
      if (Array.isArray(history.contacts)) this.upsertContacts(history.contacts);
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
      if (!item || typeof item !== 'object') continue;
      const raw = item as { id?: unknown; name?: unknown; notify?: unknown; verifiedName?: unknown; } ;
      if (typeof raw.id !== 'string' || !raw.id || raw.id.endsWith('@g.us') || raw.id === 'status@broadcast') continue;
      const previous = this.contacts.get(raw.id);
      const phonePart = raw.id.split('@')[0].split(':')[0];
      const phone = raw.id.endsWith('@s.whatsapp.net') || raw.id.endsWith('@c.us') ? phonePart : (previous?.phone ?? '');
      const candidate = [raw.name, raw.notify, raw.verifiedName].find((value) => typeof value === 'string' && value.trim());
      const name = typeof candidate === 'string' ? candidate.trim() : (previous?.name || phone || 'Contact sans nom');
      this.contacts.set(raw.id, { id: raw.id, name, phone });
      changed = true;
    }
    if (changed) this.io.emit('contacts:snapshot', [...this.contacts.values()]);
  }

  private updateContacts(items: unknown) {
    if (!Array.isArray(items)) return;
    let changed = false;
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const raw = item as { id?: unknown; name?: unknown; notify?: unknown; verifiedName?: unknown; };
      if (typeof raw.id !== 'string' || !raw.id) continue;
      const previous = this.contacts.get(raw.id);
      if (!previous) { this.upsertContacts([raw]); changed = true; continue; }
      const candidate = [raw.name, raw.notify, raw.verifiedName].find((value) => typeof value === 'string' && value.trim());
      if (typeof candidate === 'string' && candidate.trim() !== previous.name) {
        this.contacts.set(raw.id, { ...previous, name: candidate.trim() });
        changed = true;
      }
    }
    if (changed) this.io.emit('contacts:snapshot', [...this.contacts.values()]);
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
        this.qrDataUrl = undefined;
        this.qrExpiresAt = undefined;
        this.io.emit('session:qr-clear');
      }, QR_LIFETIME_MS);
      this.qrTimer.unref();
      this.setState('connecting');
      this.io.emit('session:qr', { dataUrl, expiresAt });
    }
    if (update.connection === 'connecting') this.setState('connecting');
    if (update.connection === 'open') {
      this.retryCount = 0;
      this.error = undefined;
      this.clearQr();
      this.setState('connected');
    }
    if (update.connection === 'close') {
      this.socket = undefined;
      this.clearQr();
      const code = disconnectCode(update.lastDisconnect?.error);
      if (code === DisconnectReason.loggedOut) {
        this.shouldReconnect = false;
        await rm(authDirectory, { recursive: true, force: true });
        this.setState('disconnected', 'La session WhatsApp a été révoquée. Relancez l’association.');
      } else if (this.shouldReconnect) {
        this.scheduleReconnect();
      } else {
        this.setState('disconnected');
      }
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
    this.retryTimer = undefined;
    this.setState('disconnecting');
    this.clearQr();
    const socket = this.socket;
    this.socket = undefined;
    let remoteLogoutFailed = false;
    if (socket) {
      let logoutTimer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([socket.logout(), new Promise<never>((_, reject) => { logoutTimer = setTimeout(() => reject(new Error('timeout')), 5000); })]);
      } catch {
        remoteLogoutFailed = true;
      } finally {
        if (logoutTimer) clearTimeout(logoutTimer);
        try { socket.end(undefined); } catch { /* la socket peut déjà être fermée */ }
      }
    }
    await rm(authDirectory, { recursive: true, force: true });
    this.contacts.clear();
    this.io.emit('contacts:snapshot', []);
    this.retryCount = 0;
    this.setState('disconnected', remoteLogoutFailed ? 'Session locale supprimée; vérifiez les appareils associés dans WhatsApp si le réseau était indisponible.' : undefined);
  }

  async shutdown() {
    this.shouldReconnect = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.qrTimer) clearTimeout(this.qrTimer);
    this.retryTimer = undefined;
    this.qrTimer = undefined;
    const socket = this.socket;
    this.socket = undefined;
    try { socket?.end(undefined); } catch { /* fermeture déjà en cours */ }
  }
}
