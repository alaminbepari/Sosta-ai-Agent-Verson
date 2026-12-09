import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANDROID_PACKAGE_NAME,
  DEFAULT_ANDROID_SHA256_FINGERPRINTS,
  buildAssetLinksPayload,
  isTrustedWebActivityContext,
  normalizeSha256Fingerprint,
  parseAndroidLaunchIntent,
  stripAndroidLaunchParams,
} from './twaUtils';

const SAMPLE_HEX_64 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const SAMPLE_COLON_FP =
  'A1:B2:C3:D4:E5:F6:07:18:29:3A:4B:5C:6D:7E:8F:90:A1:B2:C3:D4:E5:F6:07:18:29:3A:4B:5C:6D:7E:8F:90';
const SECOND_COLON_FP =
  '11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00';

test('normalizeSha256Fingerprint canonicalizes valid SHA-256 hex strings and rejects invalid ones', () => {
  assert.equal(normalizeSha256Fingerprint(SAMPLE_HEX_64), SAMPLE_COLON_FP);
  assert.equal(normalizeSha256Fingerprint(`  ${SAMPLE_COLON_FP.toLowerCase()}  `), SAMPLE_COLON_FP);
  assert.equal(
    normalizeSha256Fingerprint(SAMPLE_COLON_FP.replace(/:/g, '-')),
    SAMPLE_COLON_FP
  );
  assert.equal(normalizeSha256Fingerprint(''), null);
  assert.equal(normalizeSha256Fingerprint('ZZZZ'), null);
  assert.equal(normalizeSha256Fingerprint(SAMPLE_HEX_64.slice(0, 62)), null);
});

test('buildAssetLinksPayload returns valid Digital Asset Links structure with deduplicated fingerprints', () => {
  const defaultPayload = buildAssetLinksPayload({});
  assert.equal(defaultPayload.length, 1);
  assert.deepEqual(defaultPayload[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(defaultPayload[0].target.namespace, 'android_app');
  assert.equal(defaultPayload[0].target.package_name, DEFAULT_ANDROID_PACKAGE_NAME);
  assert.deepEqual(defaultPayload[0].target.sha256_cert_fingerprints, [
    ...DEFAULT_ANDROID_SHA256_FINGERPRINTS,
  ]);

  const multiPayload = buildAssetLinksPayload({
    packageName: 'com.zelora.mobile',
    fingerprintsRaw: `${SAMPLE_HEX_64}, invalid-fp\n${SAMPLE_COLON_FP}; ${SECOND_COLON_FP}`,
    includeDefaultFingerprint: false,
  });
  assert.equal(multiPayload[0].target.package_name, 'com.zelora.mobile');
  assert.deepEqual(multiPayload[0].target.sha256_cert_fingerprints, [
    SAMPLE_COLON_FP,
    SECOND_COLON_FP,
  ]);

  const invalidPkgFallback = buildAssetLinksPayload({
    packageName: 'not a package!',
    fingerprintsRaw: SAMPLE_COLON_FP,
  });
  assert.equal(invalidPkgFallback[0].target.package_name, DEFAULT_ANDROID_PACKAGE_NAME);
  assert.equal(invalidPkgFallback[0].target.sha256_cert_fingerprints.includes(SAMPLE_COLON_FP), true);
  assert.equal(
    invalidPkgFallback[0].target.sha256_cert_fingerprints.includes(
      DEFAULT_ANDROID_SHA256_FINGERPRINTS[0]
    ),
    true
  );
});

test('parseAndroidLaunchIntent parses shortcut views and Web Share Target parameters cleanly', () => {
  assert.deepEqual(parseAndroidLaunchIntent(''), {
    view: null,
    sharedDraft: null,
    hasIntent: false,
  });

  assert.deepEqual(parseAndroidLaunchIntent('?view=images'), {
    view: 'images',
    sharedDraft: null,
    hasIntent: true,
  });

  assert.deepEqual(parseAndroidLaunchIntent('?view=subscription'), {
    view: 'subscription',
    sharedDraft: null,
    hasIntent: true,
  });

  assert.deepEqual(parseAndroidLaunchIntent('?view=admin'), {
    view: null,
    sharedDraft: null,
    hasIntent: false,
  });

  const share = parseAndroidLaunchIntent(
    '?share=1&title=Android+Note&text=Summarize+this&url=https%3A%2F%2Fexample.com'
  );
  assert.equal(share.hasIntent, true);
  assert.equal(share.view, null);
  assert.equal(share.sharedDraft, 'Android Note\n\nSummarize this\n\nhttps://example.com');

  const dedupedShare = parseAndroidLaunchIntent(
    '?share=1&title=Check&text=Check&url=https%3A%2F%2Fexample.com'
  );
  assert.equal(dedupedShare.sharedDraft, 'Check\n\nhttps://example.com');
});

test('stripAndroidLaunchParams removes consumed TWA params while preserving unrelated query and hash', () => {
  assert.equal(
    stripAndroidLaunchParams('https://zelora.ai/?view=images&ref=home#top'),
    '/?ref=home#top'
  );
  assert.equal(
    stripAndroidLaunchParams(
      'https://zelora.ai/?share=1&title=Hi&text=Body&url=https%3A%2F%2Fa.co'
    ),
    '/'
  );
});

test('isTrustedWebActivityContext detects android-app referrer and standalone display mode', () => {
  assert.equal(
    isTrustedWebActivityContext({ referrer: 'android-app://com.zelora.ai' }),
    true
  );
  assert.equal(isTrustedWebActivityContext({ isStandalone: true }), true);
  assert.equal(
    isTrustedWebActivityContext({ referrer: 'https://google.com', isStandalone: false }),
    false
  );
});
