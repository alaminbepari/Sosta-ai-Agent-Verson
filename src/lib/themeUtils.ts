export type AppTheme = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'zelora_theme';
export const THEME_PREFERENCE_STORAGE_KEY = 'sostaai_theme_mode';

export function getSystemTheme(): AppTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function parseStoredTheme(raw: unknown): AppTheme | null {
  if (raw === 'dark' || raw === 'light') {
    return raw;
  }
  return null;
}

export function parseStoredThemePreference(raw: unknown): ThemePreference | null {
  if (raw === 'system' || raw === 'light' || raw === 'dark') {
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

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemTheme: AppTheme = getSystemTheme()
): AppTheme {
  return preference === 'system' ? systemTheme : preference;
}

export function readThemePreference(fallback: ThemePreference = 'system'): ThemePreference {
  if (typeof window === 'undefined') return fallback;
  try {
    return (
      parseStoredThemePreference(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)) ??
      fallback
    );
  } catch {
    return fallback;
  }
}

export function saveThemePreference(preference: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, preference);
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function readPersistedTheme(fallback?: AppTheme): AppTheme {
  const system = fallback ?? getSystemTheme();
  return resolveEffectiveTheme(readThemePreference('system'), system);
}

export function savePersistedTheme(theme: AppTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  const bgColor = isDark ? '#212121' : '#ffffff';
  const root = document.documentElement;

  root.classList.toggle('dark', isDark);
  root.style.colorScheme = theme;
  root.style.backgroundColor = bgColor;
  if (document.body) {
    document.body.style.backgroundColor = bgColor;
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', bgColor);
  }
  const metaNavButton = document.querySelector('meta[name="msapplication-navbutton-color"]');
  if (metaNavButton) {
    metaNavButton.setAttribute('content', bgColor);
  }
  const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaColorScheme) {
    metaColorScheme.setAttribute('content', theme);
  }
  const metaStatusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (metaStatusBar) {
    metaStatusBar.setAttribute('content', isDark ? 'black-translucent' : 'default');
  }
}
