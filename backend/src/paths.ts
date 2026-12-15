import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { chmod, mkdir } from 'node:fs/promises';

function userDataDirectory() {
  if (process.env.WAPP_DATA_DIR?.trim()) return resolve(process.env.WAPP_DATA_DIR.trim());
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'WAppClient');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'WAppClient');
  return join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'wapp-client');
}

export const authDirectory = join(userDataDirectory(), 'auth');

export async function prepareAuthDirectory() {
  await mkdir(authDirectory, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') await chmod(authDirectory, 0o700);
}
