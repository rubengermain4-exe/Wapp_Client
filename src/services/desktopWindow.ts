import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { LocalPreferences } from '../types';

export type AppTheme = LocalPreferences['theme'];

export const THEME_WINDOW_COLORS: Record<AppTheme, { hex: string; rgba: { r: number; g: number; b: number; a: number } }> = {
  dark: { hex: '#07152b', rgba: { r: 7, g: 21, b: 43, a: 255 } },
  light: { hex: '#f1f5fa', rgba: { r: 241, g: 245, b: 250, a: 255 } },
};

export function isDesktopRuntime(): boolean {
  try {
    return typeof window !== 'undefined' && isTauri();
  } catch {
    return false;
  }
}

export async function syncDesktopWindowTheme(theme: AppTheme): Promise<void> {
  const palette = THEME_WINDOW_COLORS[theme] ?? THEME_WINDOW_COLORS.dark;

  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', palette.hex);
  }

  if (!isDesktopRuntime()) return;

  try {
    const appWindow = getCurrentWindow();
    await Promise.allSettled([
      appWindow.setTheme(theme),
      appWindow.setBackgroundColor(palette.hex),
    ]);
  } catch {
    // Best-effort native titlebar sync; CSS theme remains authoritative.
  }
}
