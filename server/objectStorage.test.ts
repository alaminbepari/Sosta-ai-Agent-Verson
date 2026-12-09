import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMediaObjectKey,
  extractObjectKeyFromRef,
  getObjectStorageConfig,
  isObjectStorageConfigured,
  isObjectStorageRef,
  signS3Request,
} from './objectStorage';

test('getObjectStorageConfig validates required R2 env vars and endpoint URL', () => {
  assert.equal(isObjectStorageConfigured({}), false);
  assert.equal(
    isObjectStorageConfigured({
      R2_ENDPOINT: 'not-a-url',
      R2_BUCKET_NAME: 'media',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
    }),
    false
  );

  const cfg = getObjectStorageConfig({
    R2_ENDPOINT: 'https://account123.r2.cloudflarestorage.com/',
    R2_BUCKET_NAME: 'sostaai-media',
    R2_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
    R2_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  });
  assert.ok(cfg);
  assert.equal(cfg.endpoint, 'https://account123.r2.cloudflarestorage.com');
  assert.equal(cfg.region, 'auto');
});

test('isObjectStorageRef and buildMediaObjectKey format keys safely', () => {
  assert.equal(isObjectStorageRef('r2://media/usr-1/image/img-1.png'), true);
  assert.equal(isObjectStorageRef('data:image/png;base64,abc'), false);
  assert.equal(extractObjectKeyFromRef('r2://media/usr-1/image/img-1.png'), 'media/usr-1/image/img-1.png');

  const key = buildMediaObjectKey({
    userId: 'usr-123',
    kind: 'video',
    itemId: 'vid-abc',
    mimeType: 'video/mp4',
  });
  assert.equal(key, 'media/usr-123/video/vid-abc.mp4');
});

test('signS3Request produces deterministic AWS4-HMAC-SHA256 Authorization headers', () => {
  const cfg = getObjectStorageConfig({
    R2_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
    R2_BUCKET_NAME: 'sostaai-media',
    R2_ACCESS_KEY_ID: 'AKIAEXAMPLE',
    R2_SECRET_ACCESS_KEY: 'secretExampleKey',
  })!;

  const signed = signS3Request({
    config: cfg,
    method: 'PUT',
    objectKey: 'media/usr-1/image/test.png',
    body: Buffer.from('png-bytes'),
    contentType: 'image/png',
    now: new Date('2026-12-07T12:00:00.000Z'),
  });

  assert.equal(
    signed.url,
    'https://account123.r2.cloudflarestorage.com/sostaai-media/media/usr-1/image/test.png'
  );
  assert.equal(signed.headers['x-amz-date'], '20261207T120000Z');
  assert.ok(signed.headers.Authorization.startsWith('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261207/auto/s3/aws4_request,'));
  assert.ok(signed.headers.Authorization.includes('SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date'));
});
