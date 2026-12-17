import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { WhatsAppSession } from './whatsappSession.js';

process.umask(0o077);
const host = '127.0.0.1';
const port = Number(process.env.WAPP_PORT || 3210);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('WAPP_PORT doit être compris entre 1024 et 65535.');
const defaultOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000', 'tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'];
const allowedOrigins = new Set([...defaultOrigins, ...(process.env.WAPP_ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)]);
const httpServer = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ ok: true, service: 'wapp-local-backend' }));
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
  maxHttpBufferSize: 64 * 1024,
});
const session = new WhatsAppSession(io);
io.on('connection', (client) => {
  client.on('session:get', () => session.sendSnapshot(client));
  client.on('chats:get', () => session.sendSnapshot(client));
  client.on('messages:get', (conversationId: unknown) => { if (typeof conversationId === 'string') session.sendMessages(client, conversationId); });
  client.on('message:send', async (payload: unknown, acknowledge?: (result: { ok: boolean; error?: string }) => void) => {
    const data = payload && typeof payload === 'object' ? payload as { conversationId?: unknown; text?: unknown } : {};
    if (typeof data.conversationId !== 'string' || typeof data.text !== 'string') { acknowledge?.({ ok: false, error: 'Données de message invalides.' }); return; }
    try { await session.sendText(data.conversationId, data.text); acknowledge?.({ ok: true }); }
    catch (error) { acknowledge?.({ ok: false, error: error instanceof Error ? error.message : 'Échec de l’envoi du message.' }); }
  });
  client.on('session:pair-by-phone', async (phoneNumber: unknown, acknowledge?: (result: { ok: boolean; code?: string; error?: string }) => void) => {
    if (typeof phoneNumber !== 'string') { acknowledge?.({ ok: false, error: 'Numéro de téléphone invalide.' }); return; }
    try {
      const code = await session.requestPairingCode(phoneNumber);
      acknowledge?.({ ok: true, code });
    } catch (error) {
      acknowledge?.({ ok: false, error: error instanceof Error ? error.message : 'Échec de la génération du code.' });
    }
  });
  client.on('session:start', () => { void session.start(); });
  client.on('session:logout', () => { void session.logout().catch(() => client.emit('session:error', { message: 'La déconnexion locale a échoué.' })); });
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
    io.close(() => { clearTimeout(forceExit); process.exit(0); });
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
