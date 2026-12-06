export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'zelora_theme';

export function parseStoredTheme(raw: unknown): AppTheme | null {
  if (raw === 'dark' || raw === 'light') {
    return raw;
  }
  return null;
}

export function resolveInitialTheme(
  storedValue: unknown,
  fallback: AppTheme = 'light'
): AppTheme {
  return parseStoredTheme(storedValue) ?? fallback;
}

export function readPersistedTheme(fallback: AppTheme = 'light'): AppTheme {
  if (typeof window === 'undefined') return fallback;
  try {
    return resolveInitialTheme(window.localStorage.getItem(THEME_STORAGE_KEY), fallback);
  } catch {
    return fallback;
  }
}

export function savePersistedTheme(theme: AppTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}
