import type { LocalPreferences } from '../types';

const STORAGE_KEY = 'wapp-client-ui-preferences-v1';
const LEGACY_DEMO_KEY = 'wapp-client-demo-v1';
const DEFAULTS: LocalPreferences = { displayName: '', theme: 'dark', compactMode: false };

function consumeLegacyPreferences(): Partial<LocalPreferences> {
  if (typeof window === 'undefined') return {};
  const migrated: Partial<LocalPreferences> = {};
  try { window.sessionStorage.removeItem('wapp-open-conversation'); } catch { /* sessionStorage indisponible */ }
  try {
    const raw = window.localStorage.getItem(LEGACY_DEMO_KEY);
    if (raw) {
      const legacy = JSON.parse(raw) as { settings?: { theme?: unknown; preferences?: { compactMode?: unknown } } };
      if (legacy.settings?.theme === 'dark' || legacy.settings?.theme === 'light') migrated.theme = legacy.settings.theme;
      if (typeof legacy.settings?.preferences?.compactMode === 'boolean') migrated.compactMode = legacy.settings.preferences.compactMode;
    }
  } catch {
    // L’ancien état n’est pas fiable; il est supprimé sans être réutilisé.
  }
  try { window.localStorage.removeItem(LEGACY_DEMO_KEY); } catch { /* stockage navigateur indisponible */ }
  return migrated;
}

function sanitize(value: Partial<LocalPreferences>, fallback: LocalPreferences): LocalPreferences {
  return {
    displayName: typeof value.displayName === 'string' ? value.displayName.slice(0, 48) : fallback.displayName,
    theme: value.theme === 'light' || value.theme === 'dark' ? value.theme : fallback.theme,
    compactMode: typeof value.compactMode === 'boolean' ? value.compactMode : fallback.compactMode,
  };
}

export function getLocalPreferences(): LocalPreferences {
  const migrated = consumeLegacyPreferences();
  if (typeof window === 'undefined') return { ...DEFAULTS, ...migrated };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS, ...migrated };
    return sanitize(JSON.parse(raw) as Partial<LocalPreferences>, { ...DEFAULTS, ...migrated });
  } catch {
    return { ...DEFAULTS, ...migrated };
  }
}

export function saveLocalPreferences(value: LocalPreferences): boolean {
  if (typeof window === 'undefined') return false;
  const safe = sanitize(value, DEFAULTS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event('wapp-preferences-change'));
  return true;
}
