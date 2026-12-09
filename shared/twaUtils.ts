export const DEFAULT_ANDROID_PACKAGE_NAME = 'com.sostaai.app';
export const DEFAULT_ANDROID_SHA256_FINGERPRINTS = [
  'BC:E7:B0:E0:F6:6C:84:C1:A1:77:4F:7F:57:A3:01:C0:27:76:87:F3:E7:FD:F9:DB:DC:C4:F5:DC:43:AA:BE:6C',
] as const;

export interface AssetLinksEntry {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

export type AndroidShortcutView =
  | 'chat'
  | 'writing'
  | 'coding'
  | 'file'
  | 'images'
  | 'videos'
  | 'settings'
  | 'subscription';

const ALLOWED_SHORTCUT_VIEWS = new Set<AndroidShortcutView>([
  'chat',
  'writing',
  'coding',
  'file',
  'images',
  'videos',
  'settings',
  'subscription',
]);

/**
 * Normalizes an Android APK / Play App Signing SHA-256 certificate fingerprint
 * into the canonical colon-separated uppercase format expected by Android Digital Asset Links.
 */
export function normalizeSha256Fingerprint(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const hexOnly = raw.trim().replace(/[:\s-]/g, '').toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hexOnly)) {
    return null;
  }
  const pairs: string[] = [];
  for (let i = 0; i < 64; i += 2) {
    pairs.push(hexOnly.slice(i, i + 2));
  }
  return pairs.join(':');
}

/**
 * Builds the /.well-known/assetlinks.json payload required by Android Trusted Web Activity (TWA)
 * to launch fullscreen without the Chrome address bar.
 */
export function buildAssetLinksPayload(params: {
  packageName?: string | null;
  fingerprintsRaw?: string | null;
  includeDefaultFingerprint?: boolean;
}): AssetLinksEntry[] {
  const pkg = (params.packageName || '').trim() || DEFAULT_ANDROID_PACKAGE_NAME;
  const validPkg = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)
    ? pkg
    : DEFAULT_ANDROID_PACKAGE_NAME;

  const rawList = (params.fingerprintsRaw || '')
    .split(/[\n,;]+/)
    .map((entry) => normalizeSha256Fingerprint(entry))
    .filter((fp): fp is string => Boolean(fp));

  const defaults =
    params.includeDefaultFingerprint === false
      ? []
      : [...DEFAULT_ANDROID_SHA256_FINGERPRINTS];

  const uniqueFingerprints = Array.from(new Set([...rawList, ...defaults]));

  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: validPkg,
        sha256_cert_fingerprints: uniqueFingerprints,
      },
    },
  ];
}

export interface AndroidLaunchIntent {
  view: AndroidShortcutView | null;
  sharedDraft: string | null;
  hasIntent: boolean;
}

/**
 * Parses Android TWA home-screen shortcut (?view=...) and Web Share Target (?share=1&title=...&text=...&url=...)
 * query parameters into structured workspace actions.
 */
export function parseAndroidLaunchIntent(search: string): AndroidLaunchIntent {
  if (!search) {
    return { view: null, sharedDraft: null, hasIntent: false };
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const rawView = (params.get('view') || '').trim().toLowerCase() as AndroidShortcutView;
  const view = ALLOWED_SHORTCUT_VIEWS.has(rawView) ? rawView : null;

  const isShare = params.get('share') === '1';
  const title = (params.get('title') || '').trim();
  const text = (params.get('text') || '').trim();
  const url = (params.get('url') || '').trim();

  let sharedDraft: string | null = null;
  if (isShare || title || text || url) {
    const parts: string[] = [];
    if (title) parts.push(title);
    if (text && text !== title) parts.push(text);
    if (url && !text.includes(url)) parts.push(url);
    const combined = parts.join('\n\n').trim().slice(0, 8000);
    if (combined) {
      sharedDraft = combined;
    }
  }

  return {
    view,
    sharedDraft,
    hasIntent: Boolean(view || sharedDraft || isShare),
  };
}

/**
 * Removes consumed Android TWA shortcut / Share Target query params while preserving unrelated params and hash.
 */
export function stripAndroidLaunchParams(href: string): string {
  try {
    const parsed = new URL(href);
    parsed.searchParams.delete('view');
    parsed.searchParams.delete('share');
    parsed.searchParams.delete('title');
    parsed.searchParams.delete('text');
    parsed.searchParams.delete('url');
    return parsed.pathname + (parsed.search ? parsed.search : '') + parsed.hash;
  } catch {
    return '/';
  }
}

/**
 * Detects whether the current session is running inside an Android Trusted Web Activity (TWA)
 * or installed standalone PWA shell.
 */
export function isTrustedWebActivityContext(params: {
  referrer?: string;
  isStandalone?: boolean;
}): boolean {
  const ref = (params.referrer || '').trim().toLowerCase();
  if (ref.startsWith('android-app://')) {
    return true;
  }
  return Boolean(params.isStandalone);
}
