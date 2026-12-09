import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPWAContext, resolveInstallAction } from './pwaUtils.ts';

test('detectPWAContext accurately identifies iOS, Android, Desktop, and standalone modes', () => {
  const iosSafari = detectPWAContext(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15',
    false,
    false
  );
  assert.deepEqual(iosSafari, {
    platform: 'ios',
    isIOS: true,
    isAndroid: false,
    isStandalone: false,
  });

  const iosInstalled = detectPWAContext(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)',
    false,
    true
  );
  assert.equal(iosInstalled.isStandalone, true);

  const androidChrome = detectPWAContext(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
    false
  );
  assert.deepEqual(androidChrome, {
    platform: 'android',
    isIOS: false,
    isAndroid: true,
    isStandalone: false,
  });

  const desktopInstalled = detectPWAContext(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0',
    true
  );
  assert.equal(desktopInstalled.platform, 'desktop');
  assert.equal(desktopInstalled.isStandalone, true);
});

test('resolveInstallAction hides button in standalone and picks native prompt or guided instructions cleanly', () => {
  assert.equal(
    resolveInstallAction({ isInstalled: true, hasDeferredPrompt: true, isIOS: false }),
    'hidden'
  );
  assert.equal(
    resolveInstallAction({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    'native-prompt'
  );
  assert.equal(
    resolveInstallAction({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    'ios-guide'
  );
  assert.equal(
    resolveInstallAction({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    'manual-guide'
  );
});
