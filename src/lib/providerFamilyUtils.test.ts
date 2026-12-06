import test from 'node:test';
import assert from 'node:assert/strict';
import type { AIModelRecord } from '../../shared/types';
import {
  classifyModelProviderFamily,
  filterModelsByProviderFamily,
  resolveDefaultModelForFamily,
} from './providerFamilyUtils';

function makeModel(overrides: Partial<AIModelRecord>): AIModelRecord {
  return {
    id: 'mdl-test',
    providerId: 'prov-openrouter',
    providerName: 'OpenRouter',
    providerSlug: 'openrouter',
    modelKey: 'openrouter/free',
    displayName: 'Test Model',
    description: 'Test description',
    capabilities: ['chat', 'writing', 'coding'],
    creditCostBase: 0,
    creditCostPer1kTokens: 0,
    providerInputCostPer1m: 0,
    providerOutputCostPer1m: 0,
    maxInputTokens: 128000,
    maxOutputTokens: 4096,
    minPlanTier: 0,
    isActive: true,
    providerActive: true,
    providerConfigured: true,
    accessibleOnCurrentPlan: true,
    ...overrides,
  };
}

const sampleModels: AIModelRecord[] = [
  makeModel({
    id: 'mdl-or-gemma-4-31b',
    modelKey: 'google/gemma-4-31b-it:free',
    displayName: 'Gemma 4 31B',
  }),
  makeModel({
    id: 'mdl-or-free-router',
    modelKey: 'openrouter/free',
    displayName: 'Free Models Router',
  }),
  makeModel({
    id: 'mdl-or-nemotron-ultra',
    modelKey: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    displayName: 'Nemotron 3 Ultra',
  }),
  makeModel({
    id: 'mdl-or-gpt4o-mini',
    modelKey: 'openai/gpt-4o-mini',
    displayName: 'GPT-4o Mini',
    creditCostBase: 1,
  }),
  makeModel({
    id: 'mdl-or-gpt4o',
    modelKey: 'openai/gpt-4o',
    displayName: 'GPT-4o',
    creditCostBase: 4,
    accessibleOnCurrentPlan: false,
  }),
  makeModel({
    id: 'mdl-gemini-hydrogen',
    providerId: 'prov-google',
    providerSlug: 'google',
    providerName: 'Google Gemini',
    modelKey: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    creditCostBase: 1,
  }),
  makeModel({
    id: 'mdl-or-claude-sonnet',
    modelKey: 'anthropic/claude-sonnet-5.5',
    displayName: 'Claude Sonnet 5.5',
    creditCostBase: 5,
  }),
  makeModel({
    id: 'mdl-gemini-image',
    providerId: 'prov-google',
    providerSlug: 'google',
    modelKey: 'gemini-3.1-flash-lite-image',
    displayName: 'Gemini Flash Image',
    capabilities: ['image'],
  }),
];

test('classifyModelProviderFamily routes free OpenRouter models to free family first', () => {
  assert.equal(classifyModelProviderFamily(sampleModels[0]), 'free');
  assert.equal(classifyModelProviderFamily(sampleModels[1]), 'free');
  assert.equal(classifyModelProviderFamily(sampleModels[2]), 'free');
});

test('classifyModelProviderFamily accurately maps ChatGPT, Gemini, and Claude models and excludes image-only models', () => {
  assert.equal(classifyModelProviderFamily(sampleModels[3]), 'chatgpt');
  assert.equal(classifyModelProviderFamily(sampleModels[4]), 'chatgpt');
  assert.equal(classifyModelProviderFamily(sampleModels[5]), 'gemini');
  assert.equal(classifyModelProviderFamily(sampleModels[6]), 'claude');
  assert.equal(classifyModelProviderFamily(sampleModels[7]), null);
});

test('filterModelsByProviderFamily returns strictly that family and pins Free Models Router first', () => {
  const freeModels = filterModelsByProviderFamily(sampleModels, 'free');
  assert.deepEqual(
    freeModels.map((m) => m.id),
    ['mdl-or-free-router', 'mdl-or-gemma-4-31b', 'mdl-or-nemotron-ultra']
  );

  const gptModels = filterModelsByProviderFamily(sampleModels, 'chatgpt');
  assert.deepEqual(
    gptModels.map((m) => m.id),
    ['mdl-or-gpt4o-mini', 'mdl-or-gpt4o']
  );

  const geminiModels = filterModelsByProviderFamily(sampleModels, 'gemini');
  assert.deepEqual(
    geminiModels.map((m) => m.id),
    ['mdl-gemini-hydrogen']
  );

  const claudeModels = filterModelsByProviderFamily(sampleModels, 'claude');
  assert.deepEqual(
    claudeModels.map((m) => m.id),
    ['mdl-or-claude-sonnet']
  );
});

test('resolveDefaultModelForFamily keeps valid selection or falls back to first accessible model', () => {
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'free', 'mdl-or-gemma-4-31b')?.id,
    'mdl-or-gemma-4-31b'
  );
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'free', 'mdl-or-gpt4o')?.id,
    'mdl-or-free-router'
  );
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'chatgpt', 'mdl-or-free-router')?.id,
    'mdl-or-gpt4o-mini'
  );
});
