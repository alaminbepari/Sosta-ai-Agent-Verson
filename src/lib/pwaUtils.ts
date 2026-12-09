export type PWAPlatform = 'ios' | 'android' | 'desktop';

export interface PWADeviceContext {
  platform: PWAPlatform;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
}

export function detectPWAContext(
  userAgent: string,
  matchStandalone: boolean,
  navigatorStandalone?: boolean
): PWADeviceContext {
  const ua = (userAgent || '').toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = !isIOS && /android/.test(ua);
  const isStandalone = Boolean(matchStandalone || navigatorStandalone === true);
  const platform: PWAPlatform = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  return {
    platform,
    isIOS,
    isAndroid,
    isStandalone,
  };
}

export function resolveInstallAction(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): 'hidden' | 'native-prompt' | 'ios-guide' | 'manual-guide' {
  if (params.isInstalled) return 'hidden';
  if (params.hasDeferredPrompt) return 'native-prompt';
  if (params.isIOS) return 'ios-guide';
  return 'manual-guide';
}
