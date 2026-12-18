import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import { MAX_MEDIA_SIZE, WhatsAppSession } from './whatsappSession.js';

process.umask(0o077);
const host = '127.0.0.1';
const port = Number(process.env.WAPP_PORT || 3210);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('WAPP_PORT doit être compris entre 1024 et 65535.');
const shutdownToken = (process.env.WAPP_SHUTDOWN_TOKEN || '').trim();
function validShutdownToken(headerValue: string | string[] | undefined): boolean {
  if (shutdownToken.length < 16 || typeof headerValue !== 'string') return false;
  const expected = Buffer.from(shutdownToken, 'utf8');
  const provided = Buffer.from(headerValue.trim(), 'utf8');
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
const defaultOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000', 'tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'];
const allowedOrigins = new Set([...defaultOrigins, ...(process.env.WAPP_ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)]);
const httpServer = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ ok: true, service: 'wapp-local-backend' })); return;
  }
  if (request.method === 'POST' && request.url === '/__shutdown' && shutdownToken.length >= 16) {
    if (!validShutdownToken(request.headers['x-wapp-shutdown-token'])) {
      response.writeHead(403, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify({ error: 'forbidden' })); return;
    }
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ ok: true, shuttingDown: true }));
    setTimeout(shutdown, 20);
    return;
  }
  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify({ error: 'not_found' }));
});
const io = new Server(httpServer, {
  cors: { origin: [...allowedOrigins], methods: ['GET', 'POST'], credentials: false },
  allowRequest: (request, callback) => {
    const origin = request.headers.origin;
    callback(null, typeof origin === 'string' && allowedOrigins.has(origin));
  },
  maxHttpBufferSize: 20 * 1024 * 1024,
});
const session = new WhatsAppSession(io);
type Ack<T extends object = {}> = (result: { ok: boolean; error?: string } & Partial<T>) => void;
type UploadState = { conversationId: string; fileName: string; mimeType: string; size: number; caption: string; voice: boolean; bytes: number; chunks: Buffer[] };
function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' ? value as Record<string, unknown> : {}; }
function fail(acknowledge: Ack | undefined, error: unknown, fallback: string) {
  acknowledge?.({ ok: false, error: error instanceof Error ? error.message : fallback });
}
const uploads = new Map<string, Map<string, UploadState>>();

io.on('connection', (client: Socket) => {
  client.on('session:get', () => session.sendSnapshot(client));
  client.on('storage:get', async (acknowledge?: (result: { ok: boolean; stats?: unknown; error?: string }) => void) => {
    try { const { LocalStorage } = await import('./storage.js'); const storage = await LocalStorage.open(); const stats = await storage.stats(); storage.close(); acknowledge?.({ ok: true, stats }); }
    catch (error) { acknowledge?.({ ok: false, error: error instanceof Error ? error.message : 'Stockage indisponible.' }); }
  });
  client.on('chats:get', () => session.sendSnapshot(client));
  client.on('messages:get', (conversationId: unknown) => { if (typeof conversationId === 'string') session.sendMessages(client, conversationId); });
  client.on('message:send', async (payload: unknown, acknowledge?: Ack) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.text !== 'string' || (data.replyToId !== undefined && typeof data.replyToId !== 'string')) { acknowledge?.({ ok: false, error: 'Données de message invalides.' }); return; }
    try { await session.sendText(data.conversationId, data.text, data.replyToId as string | undefined); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'Échec de l’envoi du message.'); }
  });
  client.on('media:start', (payload: unknown, acknowledge?: Ack<{ uploadId?: string; chunkSize?: number }>) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.fileName !== 'string' || typeof data.mimeType !== 'string' || typeof data.size !== 'number' || !Number.isInteger(data.size) || data.size < 1 || data.size > MAX_MEDIA_SIZE) {
      acknowledge?.({ ok: false, error: 'Fichier invalide. La taille maximale est de 15 Mo.' }); return;
    }
    const id = randomUUID();
    const state: UploadState = { conversationId: data.conversationId, fileName: data.fileName.slice(0, 180), mimeType: data.mimeType.slice(0, 150), size: data.size, caption: typeof data.caption === 'string' ? data.caption.slice(0, 4000) : '', voice: data.voice === true, bytes: 0, chunks: [] };
    const socketUploads = uploads.get(client.id) ?? new Map<string, UploadState>();
    socketUploads.set(id, state); uploads.set(client.id, socketUploads);
    acknowledge?.({ ok: true, uploadId: id, chunkSize: 256 * 1024 });
  });
  client.on('media:chunk', (payload: unknown, acknowledge?: Ack<{ received: number; total: number }>) => {
    const data = record(payload); const uploadId = data.uploadId;
    if (typeof uploadId !== 'string') { acknowledge?.({ ok: false, error: 'Identifiant de transfert invalide.' }); return; }
    const state = uploads.get(client.id)?.get(uploadId);
    const chunkValue = data.chunk;
    const chunk = Buffer.isBuffer(chunkValue) ? chunkValue : chunkValue instanceof Uint8Array ? Buffer.from(chunkValue) : undefined;
    if (!state || !chunk || chunk.length < 1 || chunk.length > 256 * 1024 || state.bytes + chunk.length > state.size) { acknowledge?.({ ok: false, error: 'Bloc de transfert invalide ou expiré.' }); return; }
    state.chunks.push(chunk); state.bytes += chunk.length;
    acknowledge?.({ ok: true, received: state.bytes, total: state.size });
  });
  client.on('media:finish', async (payload: unknown, acknowledge?: Ack) => {
    const data = record(payload); const uploadId = data.uploadId;
    if (typeof uploadId !== 'string') { acknowledge?.({ ok: false, error: 'Identifiant de transfert invalide.' }); return; }
    const socketUploads = uploads.get(client.id); const state = socketUploads?.get(uploadId);
    if (!state || state.bytes !== state.size) { acknowledge?.({ ok: false, error: 'Transfert incomplet. Réessayez l’envoi.' }); return; }
    socketUploads?.delete(uploadId);
    try { await session.sendMedia(state.conversationId, state.fileName, state.mimeType, Buffer.concat(state.chunks, state.size), state.caption, state.voice); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'WhatsApp n’a pas pu envoyer la pièce jointe.'); }
    finally { state.chunks.length = 0; }
  });
  client.on('media:abort', (uploadId: unknown) => { if (typeof uploadId === 'string') uploads.get(client.id)?.delete(uploadId); });
  client.on('media:get', async (payload: unknown, acknowledge?: Ack<{ data?: Buffer; name?: string; mimeType?: string }>) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.messageId !== 'string') { acknowledge?.({ ok: false, error: 'Demande de média invalide.' }); return; }
    try { const media = await session.getMedia(data.conversationId, data.messageId); acknowledge?.({ ok: true, ...media }); }
    catch (error) { fail(acknowledge, error, 'Le téléchargement du média a échoué.'); }
  });
  client.on('message:delete', async (payload: unknown, acknowledge?: Ack) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.messageId !== 'string') { acknowledge?.({ ok: false, error: 'Demande de suppression invalide.' }); return; }
    try { await session.deleteMessage(data.conversationId, data.messageId); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'WhatsApp n’a pas permis la suppression.'); }
  });
  client.on('message:forward', async (payload: unknown, acknowledge?: Ack) => {
    const data = record(payload);
    if (typeof data.fromConversationId !== 'string' || typeof data.messageId !== 'string' || typeof data.toConversationId !== 'string') { acknowledge?.({ ok: false, error: 'Demande de transfert invalide.' }); return; }
    try { await session.forwardMessage(data.fromConversationId, data.messageId, data.toConversationId); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'WhatsApp n’a pas permis le transfert.'); }
  });
  client.on('message:react', async (payload: unknown, acknowledge?: Ack) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.messageId !== 'string' || typeof data.emoji !== 'string') { acknowledge?.({ ok: false, error: 'Réaction invalide.' }); return; }
    try { await session.react(data.conversationId, data.messageId, data.emoji); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'WhatsApp n’a pas permis cette réaction.'); }
  });
  client.on('message:read', async (conversationId: unknown, acknowledge?: Ack) => {
    if (typeof conversationId !== 'string') { acknowledge?.({ ok: false, error: 'Conversation invalide.' }); return; }
    try { await session.markRead(conversationId); acknowledge?.({ ok: true }); }
    catch (error) { fail(acknowledge, error, 'Les messages n’ont pas pu être marqués comme lus.'); }
  });
  client.on('presence:typing', async (payload: unknown) => {
    const data = record(payload);
    if (typeof data.conversationId !== 'string' || typeof data.composing !== 'boolean') return;
    try { await session.sendTyping(data.conversationId, data.composing); } catch { /* typing best-effort, pas de simulation d’état */ }
  });
  client.on('presence:subscribe', async (conversationId: unknown) => {
    if (typeof conversationId !== 'string') return;
    try { await session.subscribePresence(conversationId); } catch { /* disponibilité soumise aux réglages WhatsApp du correspondant */ }
  });
  client.on('contacts:sync', (_payload: unknown, acknowledge?: Ack<{ started: boolean }>) => {
    // Accusé de réception immédiat : la synchronisation peut durer longtemps
    // (résolution des numéros et récupération des photos).
    acknowledge?.({ ok: true, started: true });
    void session.syncContacts()
      .then((summary) => client.emit('contacts:sync-complete', { summary }))
      .catch((error: unknown) => client.emit('contacts:sync-failed', {
        error: error instanceof Error ? error.message : 'La synchronisation des contacts a échoué.',
      }));
  });
  client.on('session:pair-by-phone', async (phoneNumber: unknown, acknowledge?: Ack<{ code?: string }>) => {
    if (typeof phoneNumber !== 'string') { acknowledge?.({ ok: false, error: 'Numéro de téléphone invalide.' }); return; }
    try { const code = await session.requestPairingCode(phoneNumber); acknowledge?.({ ok: true, code }); }
    catch (error) { fail(acknowledge, error, 'Échec de la génération du code.'); }
  });
  client.on('session:start', () => { void session.start(); });
  client.on('session:logout', () => { void session.logout().catch(() => client.emit('session:error', { message: 'La déconnexion locale a échoué.' })); });
  client.on('disconnect', () => { uploads.delete(client.id); });
});
httpServer.listen(port, host, () => {
  console.info(`WApp local backend listening on http://${host}:${port}`);
  void session.restoreIfPresent();
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  void session.shutdown().finally(() => {
    const forceExit = setTimeout(() => process.exit(0), 1500);
    httpServer.closeAllConnections?.();
    io.close(() => { clearTimeout(forceExit); process.exit(0); });
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
if (process.env.WAPP_SUPERVISED === '1') {
  const parentPid = Number(process.env.WAPP_PARENT_PID);
  if (Number.isInteger(parentPid) && parentPid > 1) {
    const parentWatch = setInterval(() => {
      try {
        process.kill(parentPid, 0);
      } catch {
        clearInterval(parentWatch);
        shutdown();
      }
    }, 1500);
    parentWatch.unref();
  }
}
