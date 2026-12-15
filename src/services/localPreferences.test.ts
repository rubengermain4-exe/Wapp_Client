import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLocalPreferences, saveLocalPreferences } from './localPreferences';

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('préférences locales WApp', () => {
  it('utilise des valeurs neutres lorsque le stockage navigateur est absent', () => {
    vi.stubGlobal('window', undefined);
    expect(getLocalPreferences()).toEqual({ displayName: '', theme: 'dark', compactMode: false });
    expect(saveLocalPreferences({ displayName: '', theme: 'light', compactMode: true })).toBe(false);
  });

  it('ne migre de l’ancien magasin que le thème et la densité réels, puis supprime les données fictives', () => {
    const storage = createStorage({
      'wapp-client-demo-v1': JSON.stringify({ conversations: [{ name: 'Nom fictif' }], messages: [{ text: 'Message inventé' }], settings: { profile: { name: 'Profil fictif' }, theme: 'light', preferences: { compactMode: true } } }),
    });
    vi.stubGlobal('window', { localStorage: storage, dispatchEvent: vi.fn() });

    expect(getLocalPreferences()).toEqual({ displayName: '', theme: 'light', compactMode: true });
    expect(storage.values.has('wapp-client-demo-v1')).toBe(false);
  });

  it('enregistre seulement les préférences réellement appliquées et annonce leur changement', () => {
    const storage = createStorage();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { localStorage: storage, dispatchEvent });
    const preferences = { displayName: 'R', theme: 'light' as const, compactMode: true };

    expect(saveLocalPreferences(preferences)).toBe(true);
    expect(storage.getItem('wapp-client-ui-preferences-v1')).toBe(JSON.stringify(preferences));
    expect(dispatchEvent).toHaveBeenCalledOnce();
    expect(getLocalPreferences()).toEqual(preferences);
  });

  it('ne signale pas une sauvegarde réussie si localStorage refuse l’écriture', () => {
    const storage = createStorage();
    storage.setItem = () => { throw new Error('quota'); };
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { localStorage: storage, dispatchEvent });

    expect(saveLocalPreferences({ displayName: '', theme: 'dark', compactMode: false })).toBe(false);
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
});
