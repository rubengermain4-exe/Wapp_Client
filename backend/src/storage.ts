import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';

const ROOT = process.env.WAPP_DATA_DIR?.trim()
  ? join(process.env.WAPP_DATA_DIR.trim(), 'Storage')
  : process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'WAppClient', 'Storage')
    : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'wapp-client', 'Storage');
const MEDIA_ROOT = join(ROOT, 'Media');
const LIMIT_BYTES = 1024 * 1024 * 1024;

type Kind = 'contacts' | 'chats' | 'messages';
function hashId(value: string, key: Buffer) { return createHmac('sha256', key).update(value).digest('hex'); }
function encrypt(value: unknown, key: Buffer): Buffer {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), body]);
}
function decrypt<T>(blob: Uint8Array, key: Buffer): T {
  const data = Buffer.from(blob);
  if (data.length < 30 || data[0] !== 1) throw new Error('Enregistrement WApp chiffré invalide.');
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(1, 13));
  decipher.setAuthTag(data.subarray(13, 29));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(29)), decipher.final()]).toString('utf8')) as T;
}
function protectWindowsKey(key: Buffer, decryptMode = false): Buffer {
  const script = decryptMode
    ? "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))"
    : "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))";
  const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { input: key.toString('base64'), encoding: 'utf8', windowsHide: true });
  return Buffer.from(output.trim(), 'base64');
}

export class LocalStorage {
  private readonly db: DatabaseSync;
  private readonly key: Buffer;
  private constructor(key: Buffer) {
    this.key = key;
    this.db = new DatabaseSync(join(ROOT, 'wapp.db'));
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, payload BLOB NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(kind,id));
      CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, category TEXT NOT NULL, filename TEXT NOT NULL, path TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);`);
  }
  static async open() {
    await mkdir(MEDIA_ROOT, { recursive: true });
    const keyPath = join(ROOT, 'master.key');
    let key: Buffer;
    try {
      const stored = await readFile(keyPath);
      key = process.platform === 'win32' ? protectWindowsKey(stored, true) : stored;
      if (key.length !== 32) throw new Error('Clé de stockage invalide.');
    } catch (error) {
      // Une clé existante illisible ne doit jamais être remplacée : cela rendrait les données irrécupérables.
      try { await stat(keyPath); throw new Error('Impossible de déchiffrer la clé locale WApp. Les données existantes sont conservées.', { cause: error }); }
      catch (statError) { if (statError instanceof Error && statError.message.startsWith('Impossible')) throw statError; }
      key = randomBytes(32);
      const stored = process.platform === 'win32' ? protectWindowsKey(key) : key;
      await writeFile(keyPath, stored, { mode: 0o600, flag: 'wx' });
    }
    return new LocalStorage(key);
  }
  save(kind: Kind, id: string, value: unknown) {
    const safeId = hashId(id, this.key);
    this.db.prepare('INSERT INTO records(kind,id,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at')
      .run(kind, safeId, encrypt({ originalId: id, value }, this.key), Date.now());
  }
  load<T>(kind: Kind): Array<{ id: string; value: T }> {
    const rows = this.db.prepare('SELECT payload FROM records WHERE kind=?').all(kind) as Array<{ payload: Uint8Array }>;
    return rows.map((row) => { const item = decrypt<{ originalId: string; value: T }>(row.payload, this.key); return { id: item.originalId, value: item.value }; });
  }
  delete(kind: Kind, id: string) { this.db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind, hashId(id, this.key)); }
  async saveMedia(id: string, name: string, mimeType: string, data: Buffer) {
    if (data.length > 15 * 1024 * 1024) throw new Error('Média supérieur à 15 Mo : téléchargement ignoré.');
    await this.enforceQuota(data.length);
    const category = mimeType.startsWith('image/') ? 'Images' : mimeType.startsWith('video/') ? 'Videos' : mimeType.startsWith('audio/') ? 'Audio' : 'Documents';
    const dir = join(MEDIA_ROOT, category); await mkdir(dir, { recursive: true });
    const safeId = hashId(id, this.key); const path = join(dir, `${safeId}.wmedia`);
    await writeFile(path, encrypt({ name: name.replace(/[\\/\0-\x1f]/g, '_').slice(0, 180), mimeType, data: data.toString('base64') }, this.key));
    this.db.prepare('INSERT OR REPLACE INTO media(id,category,filename,path,size,created_at) VALUES(?,?,?,?,?,?)')
      .run(safeId, category, `${safeId}.wmedia`, path, data.length, Date.now());
    return path;
  }
  async getMedia(id: string): Promise<{ data: Buffer; name: string; mimeType: string } | undefined> {
    const safeId = hashId(id, this.key);
    const row = this.db.prepare('SELECT path FROM media WHERE id=?').get(safeId) as { path: string } | undefined;
    if (!row) return undefined;
    const item = decrypt<{ data: string; name: string; mimeType: string }>(await readFile(row.path), this.key);
    return { data: Buffer.from(item.data, 'base64'), name: item.name, mimeType: item.mimeType };
  }
  async stats() {
    const row = this.db.prepare('SELECT COALESCE(SUM(size),0) AS used, COUNT(*) AS count FROM media').get() as { used: number; count: number };
    return { usedBytes: row.used, limitBytes: LIMIT_BYTES, mediaCount: row.count, directory: ROOT };
  }
  private async enforceQuota(incoming: number) {
    const rows = this.db.prepare('SELECT id,path,size FROM media ORDER BY created_at ASC').all() as Array<{ id: string; path: string; size: number }>;
    let used = rows.reduce((sum, item) => sum + item.size, 0);
    for (const item of rows) {
      if (used + incoming <= LIMIT_BYTES) break;
      await unlink(item.path).catch(() => undefined); this.db.prepare('DELETE FROM media WHERE id=?').run(item.id); used -= item.size;
    }
    if (used + incoming > LIMIT_BYTES) throw new Error('Stockage WApp saturé : impossible d’ajouter ce média.');
  }
  close() { this.db.close(); }
}