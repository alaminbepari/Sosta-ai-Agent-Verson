import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_KEY = 'sostaai-chunk-reload-ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk')
  );
}

export async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  options?: {
    retries?: number;
    delayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    skipReload?: boolean;
  }
): Promise<T> {
  const retries = Math.max(0, options?.retries ?? 2);
  const delayMs = Math.max(50, options?.delayMs ?? 450);
  const wait = options?.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (err) {
      lastErr = err;
      if (!isChunkLoadError(err) || attempt === retries) {
        break;
      }
      await wait(delayMs * (attempt + 1));
    }
  }

  if (!options?.skipReload && isChunkLoadError(lastErr) && typeof window !== 'undefined') {
    try {
      const lastReloadTs = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      const now = Date.now();
      if (!Number.isFinite(lastReloadTs) || now - lastReloadTs > CHUNK_RELOAD_COOLDOWN_MS) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
        window.location.reload();
        await wait(3000);
      }
    } catch {
      // Ignore sessionStorage restrictions and fall through to ErrorBoundary
    }
  }

  throw lastErr;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(() => retryDynamicImport(importer));
}
