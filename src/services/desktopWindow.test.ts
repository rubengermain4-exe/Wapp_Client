import { describe, expect, it } from 'vitest';
import { isDesktopRuntime, syncDesktopWindowTheme, THEME_WINDOW_COLORS } from './desktopWindow';

describe('desktopWindow', () => {
  it('detects non-Tauri runtime safely in test/browser environment', () => {
    expect(isDesktopRuntime()).toBe(false);
  });

  it('defines matching dark and light palette entries', () => {
    expect(THEME_WINDOW_COLORS.dark.hex).toBe('#0a0d0c');
    expect(THEME_WINDOW_COLORS.light.hex).toBe('#f5f6f8');
  });

  it('syncs dark and light themes without throwing outside Tauri', async () => {
    await expect(syncDesktopWindowTheme('dark')).resolves.toBeUndefined();
    await expect(syncDesktopWindowTheme('light')).resolves.toBeUndefined();
  });
});
