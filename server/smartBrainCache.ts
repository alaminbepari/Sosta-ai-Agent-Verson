import type Database from 'better-sqlite3';
import { normalizePromptForCache } from '../shared/smartBrain';
import { db as defaultDb } from './db';

export interface CachedSmartBrainResponse {
  fullText: string;
  inputTokens: number;
  outputTokens: number;
  modelId: string;
  modelName: string;
  cachedAt: number;
}

const MAX_MEMORY_ENTRIES = 500;
const MAX_DB_ENTRIES = 2000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours across restarts

const cacheStore = new Map<string, CachedSmartBrainResponse>();
let activeDb: Database.Database = defaultDb;
let schemaInitializedFor = new WeakSet<Database.Database>();

export function setSmartBrainCacheDb(customDb: Database.Database): void {
  activeDb = customDb;
  cacheStore.clear();
}

function ensurePersistentTable(database: Database.Database): void {
  if (schemaInitializedFor.has(database)) return;
  database.exec(`
    CREATE TABLE IF NOT EXISTS smart_brain_cache (
      cache_key TEXT PRIMARY KEY,
      model_id TEXT NOT NULL,
      model_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      full_text TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      hit_count INTEGER NOT NULL DEFAULT 0,
      cached_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_smart_brain_cache_time ON smart_brain_cache(cached_at DESC);
  `);
  schemaInitializedFor.add(database);
}

function buildCacheKey(params: {
  modelId: string;
  mode: string;
  prompt: string;
}): string {
  const norm = normalizePromptForCache(params.prompt);
  return `${params.modelId}|${params.mode}|${norm}`;
}

export function getSmartBrainCachedReply(params: {
  modelId: string;
  mode: string;
  prompt: string;
  nowMs?: number;
}): CachedSmartBrainResponse | null {
  const key = buildCacheKey(params);
  const now = params.nowMs ?? Date.now();
  const entry = cacheStore.get(key);
  if (entry) {
    if (now - entry.cachedAt > CACHE_TTL_MS) {
      cacheStore.delete(key);
    } else {
      cacheStore.delete(key);
      cacheStore.set(key, entry);
      try {
        ensurePersistentTable(activeDb);
        activeDb
          .prepare('UPDATE smart_brain_cache SET hit_count = hit_count + 1 WHERE cache_key = ?')
          .run(key);
      } catch {
        // Non-fatal telemetry update
      }
      return entry;
    }
  }

  try {
    ensurePersistentTable(activeDb);
    const row = activeDb
      .prepare(
        `SELECT model_id, model_name, full_text, input_tokens, output_tokens, cached_at
         FROM smart_brain_cache WHERE cache_key = ?`
      )
      .get(key) as
      | {
          model_id: string;
          model_name: string;
          full_text: string;
          input_tokens: number;
          output_tokens: number;
          cached_at: number;
        }
      | undefined;

    if (!row) return null;
    if (now - row.cached_at > CACHE_TTL_MS) {
      activeDb.prepare('DELETE FROM smart_brain_cache WHERE cache_key = ?').run(key);
      return null;
    }

    activeDb
      .prepare('UPDATE smart_brain_cache SET hit_count = hit_count + 1 WHERE cache_key = ?')
      .run(key);

    const hydrated: CachedSmartBrainResponse = {
      fullText: row.full_text,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      modelId: row.model_id,
      modelName: row.model_name,
      cachedAt: row.cached_at,
    };
    cacheStore.set(key, hydrated);
    return hydrated;
  } catch {
    return null;
  }
}

export function setSmartBrainCachedReply(params: {
  modelId: string;
  modelName: string;
  mode: string;
  prompt: string;
  fullText: string;
  inputTokens: number;
  outputTokens: number;
  nowMs?: number;
}): void {
  const text = (params.fullText || '').trim();
  if (!text || text.length > 4000) return;

  const key = buildCacheKey(params);
  const cachedAt = params.nowMs ?? Date.now();
  const inputTokens = Math.max(0, Math.round(params.inputTokens));
  const outputTokens = Math.max(0, Math.round(params.outputTokens));

  if (cacheStore.has(key)) {
    cacheStore.delete(key);
  }
  cacheStore.set(key, {
    fullText: text,
    inputTokens,
    outputTokens,
    modelId: params.modelId,
    modelName: params.modelName,
    cachedAt,
  });

  if (cacheStore.size > MAX_MEMORY_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey) {
      cacheStore.delete(oldestKey);
    }
  }

  try {
    ensurePersistentTable(activeDb);
    activeDb
      .prepare(
        `INSERT INTO smart_brain_cache (
           cache_key, model_id, model_name, mode, full_text, input_tokens, output_tokens, hit_count, cached_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           model_name = excluded.model_name,
           full_text = excluded.full_text,
           input_tokens = excluded.input_tokens,
           output_tokens = excluded.output_tokens,
           cached_at = excluded.cached_at`
      )
      .run(
        key,
        params.modelId,
        params.modelName,
        params.mode,
        text,
        inputTokens,
        outputTokens,
        cachedAt
      );

    // Prune expired or overflowing rows beyond MAX_DB_ENTRIES
    activeDb
      .prepare('DELETE FROM smart_brain_cache WHERE cached_at < ?')
      .run(cachedAt - CACHE_TTL_MS);
    const total = (
      activeDb.prepare('SELECT COUNT(*) as c FROM smart_brain_cache').get() as { c: number }
    ).c;
    if (total > MAX_DB_ENTRIES) {
      activeDb
        .prepare(
          `DELETE FROM smart_brain_cache WHERE cache_key IN (
             SELECT cache_key FROM smart_brain_cache ORDER BY cached_at ASC LIMIT ?
           )`
        )
        .run(total - MAX_DB_ENTRIES);
    }
  } catch {
    // Non-fatal persistence fallback
  }
}

export function clearSmartBrainMemoryCache(): void {
  cacheStore.clear();
}

export function clearSmartBrainCache(): void {
  cacheStore.clear();
  try {
    ensurePersistentTable(activeDb);
    activeDb.prepare('DELETE FROM smart_brain_cache').run();
  } catch {
    // Ignore when DB is closed
  }
}
