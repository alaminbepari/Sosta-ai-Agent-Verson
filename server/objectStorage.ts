import crypto from 'node:crypto';
import { parseBase64DataUrl } from './mediaUtils';

export interface ObjectStorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

const R2_PREFIX = 'r2://';

export function getObjectStorageConfig(
  env: Record<string, string | undefined> = process.env
): ObjectStorageConfig | null {
  const endpoint = (env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
  const bucket = (env.R2_BUCKET_NAME || '').trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY || '').trim();
  const region = (env.R2_REGION || 'auto').trim() || 'auto';

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
  } catch {
    return null;
  }

  return { endpoint, bucket, accessKeyId, secretAccessKey, region };
}

export function isObjectStorageConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(getObjectStorageConfig(env));
}

export function isObjectStorageRef(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(R2_PREFIX) && value.length > R2_PREFIX.length;
}

export function extractObjectKeyFromRef(ref: string): string | null {
  if (!isObjectStorageRef(ref)) return null;
  return ref.slice(R2_PREFIX.length).replace(/^\/+/, '');
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeRfc3986Path(pathStr: string): string {
  return pathStr
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    )
    .join('/');
}

export function signS3Request(params: {
  config: ObjectStorageConfig;
  method: 'GET' | 'PUT' | 'DELETE' | 'HEAD';
  objectKey: string;
  body?: Buffer;
  contentType?: string;
  extraHeaders?: Record<string, string>;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const service = 's3';

  const endpointUrl = new URL(params.config.endpoint);
  const basePath = endpointUrl.pathname.replace(/\/+$/, '');
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const canonicalUri = encodeRfc3986Path(`${basePath}/${params.config.bucket}/${cleanKey}`);
  const fullUrl = `${endpointUrl.origin}${canonicalUri}`;

  const payloadHash = params.body ? sha256Hex(params.body) : sha256Hex('');
  const headersToSign: Record<string, string> = {
    host: endpointUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headersToSign['content-type'] = params.contentType;
  }
  if (params.extraHeaders) {
    for (const [k, v] of Object.entries(params.extraHeaders)) {
      if (v) headersToSign[k.toLowerCase()] = v.trim();
    }
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '', // query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.config.region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.config.region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const finalHeaders: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (params.contentType) {
    finalHeaders['Content-Type'] = params.contentType;
  }
  if (params.extraHeaders) {
    for (const [k, v] of Object.entries(params.extraHeaders)) {
      if (v) finalHeaders[k] = v;
    }
  }

  return { url: fullUrl, headers: finalHeaders };
}

export function buildMediaObjectKey(params: {
  userId: string;
  kind: 'image' | 'video';
  itemId: string;
  mimeType: string;
}): string {
  const safeUser = params.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = params.itemId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = params.mimeType.includes('jpeg')
    ? 'jpg'
    : params.mimeType.includes('webp')
      ? 'webp'
      : params.mimeType.includes('mp4')
        ? 'mp4'
        : params.mimeType.includes('webm')
          ? 'webm'
          : params.kind === 'video'
            ? 'mp4'
            : 'png';
  return `media/${safeUser}/${params.kind}/${safeId}.${ext}`;
}

/**
 * Uploads a data URL to Cloudflare R2 / S3 when configured, returning an `r2://...` reference.
 * Returns null if R2 is not configured or the upload fails (allowing safe SQLite fallback).
 */
export async function uploadDataUrlToObjectStorage(params: {
  objectKey: string;
  dataUrl: string;
}): Promise<string | null> {
  const config = getObjectStorageConfig();
  if (!config) return null;

  const parsed = parseBase64DataUrl(params.dataUrl);
  if (!parsed) return null;

  const signed = signS3Request({
    config,
    method: 'PUT',
    objectKey: params.objectKey,
    body: parsed.buffer,
    contentType: parsed.mimeType,
  });

  try {
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: new Uint8Array(parsed.buffer),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return null;
    }
    return `${R2_PREFIX}${params.objectKey}`;
  } catch {
    return null;
  }
}

export async function fetchObjectFromStorage(params: {
  storageRef: string;
  rangeHeader?: string;
}): Promise<{
  status: number;
  buffer: Buffer;
  contentType?: string;
  contentRange?: string;
  contentLength?: string;
} | null> {
  const config = getObjectStorageConfig();
  const key = extractObjectKeyFromRef(params.storageRef);
  if (!config || !key) return null;

  const signed = signS3Request({
    config,
    method: 'GET',
    objectKey: key,
    extraHeaders: params.rangeHeader ? { range: params.rangeHeader } : undefined,
  });

  try {
    const res = await fetch(signed.url, {
      method: 'GET',
      headers: signed.headers,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok && res.status !== 206) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return {
      status: res.status,
      buffer: buf,
      contentType: res.headers.get('content-type') || undefined,
      contentRange: res.headers.get('content-range') || undefined,
      contentLength: res.headers.get('content-length') || undefined,
    };
  } catch {
    return null;
  }
}

export async function deleteObjectFromStorage(storageRef: string | null | undefined): Promise<void> {
  const config = getObjectStorageConfig();
  if (!config || !storageRef) return;
  const key = extractObjectKeyFromRef(storageRef);
  if (!key) return;

  const signed = signS3Request({
    config,
    method: 'DELETE',
    objectKey: key,
  });

  try {
    await fetch(signed.url, {
      method: 'DELETE',
      headers: signed.headers,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Best-effort cleanup
  }
}
