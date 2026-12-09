import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
  clearSmartBrainCache,
  clearSmartBrainMemoryCache,
  getSmartBrainCachedReply,
  setSmartBrainCacheDb,
  setSmartBrainCachedReply,
} from './smartBrainCache';

test('smartBrainCache persists across in-memory clears via SQLite and enforces 24h TTL', () => {
  const memDb = new Database(':memory:');
  setSmartBrainCacheDb(memDb);

  const now = 1_700_000_000_000;
  setSmartBrainCachedReply({
    modelId: 'mdl-or-gpt6-luna',
    modelName: 'GPT-6 Luna',
    mode: 'chat',
    prompt: 'What is the capital of Bangladesh?',
    fullText: 'Dhaka is the capital of Bangladesh.',
    inputTokens: 18,
    outputTokens: 9,
    nowMs: now,
  });

  const l1Hit = getSmartBrainCachedReply({
    modelId: 'mdl-or-gpt6-luna',
    mode: 'chat',
    prompt: '  what is the capital of bangladesh?! ',
    nowMs: now + 60_000,
  });
  assert.ok(l1Hit);
  assert.equal(l1Hit.fullText, 'Dhaka is the capital of Bangladesh.');

  // Simulate process restart by clearing only L1 in-memory Map, keeping SQLite intact
  clearSmartBrainMemoryCache();
  const hydratedAt12h = getSmartBrainCachedReply({
    modelId: 'mdl-or-gpt6-luna',
    mode: 'chat',
    prompt: 'what is the capital of bangladesh',
    nowMs: now + 12 * 60 * 60 * 1000,
  });
  assert.ok(hydratedAt12h);
  assert.equal(hydratedAt12h.fullText, 'Dhaka is the capital of Bangladesh.');

  // Expired after >24 hours
  clearSmartBrainMemoryCache();
  const expiredAt25h = getSmartBrainCachedReply({
    modelId: 'mdl-or-gpt6-luna',
    mode: 'chat',
    prompt: 'what is the capital of bangladesh',
    nowMs: now + 25 * 60 * 60 * 1000,
  });
  assert.equal(expiredAt25h, null);

  clearSmartBrainCache();
  memDb.close();
});
