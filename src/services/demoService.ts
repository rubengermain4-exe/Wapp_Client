import type { BackupRecord, Contact, DemoConnection, Group, MediaItem, UserSettings } from '../types';
import { demoContacts, demoGroups, demoMedia, defaultSettings } from './demoData';
import { demoStore, saveSettings, setDemoConnection } from './demoStore';

const copy = <T,>(value: T): T => structuredClone(value);
const newId = () => globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}`;

export const demoService = {
  listContacts(): Contact[] { return copy(demoContacts); },
  listGroups(): Group[] { return copy(demoGroups); },
  listMedia(): MediaItem[] { return copy(demoMedia).sort((a, b) => b.date - a.date); },
  listBackups(): BackupRecord[] { return copy(demoStore.state.backups).sort((a, b) => b.createdAt - a.createdAt); },
  createBackup(): BackupRecord {
    const record: BackupRecord = { id: newId(), createdAt: Date.now(), size: '—', status: 'simulated', description: 'Action simulée dans le navigateur : aucune archive n’a été créée ou exportée.' };
    demoStore.state.backups.unshift(record);
    demoStore.save();
    return copy(record);
  },
  getSettings(): UserSettings { return copy(demoStore.state.settings ?? defaultSettings); },
  updateSettings(settings: UserSettings) { saveSettings(copy(settings)); },
  getConnection(): DemoConnection { return copy(demoStore.state.connection); },
  setConnection(status: DemoConnection['status']) { setDemoConnection(status); },
};
