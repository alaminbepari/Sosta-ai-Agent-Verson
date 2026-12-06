import test from 'node:test';
import assert from 'node:assert/strict';
import type { AIModelRecord } from './types';
import {
  DEFAULT_PROVIDER_FAMILY_VISIBILITY,
  getVisibleProviderFamilies,
  groupModelsForAdminCatalog,
  isModelVisibleForFamilySettings,
  parseProviderFamilyVisibility,
} from './providerFamilies';

function makeModel(overrides: Partial<AIModelRecord>): AIModelRecord {
  return {
    id: 'mdl-test',
    providerId: 'prov-openrouter',
    providerName: 'OpenRouter',
    providerSlug: 'openrouter',
    modelKey: 'openrouter/free',
    displayName: 'Test Model',
    description: 'Test',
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

const catalog: AIModelRecord[] = [
  makeModel({
    id: 'mdl-or-gemma-4-31b',
    modelKey: 'google/gemma-4-31b-it:free',
    displayName: 'Gemma 4 31B',
    isActive: true,
  }),
  makeModel({
    id: 'mdl-or-free-router',
    modelKey: 'openrouter/free',
    displayName: 'Free Models Router',
    isActive: true,
  }),
  makeModel({
    id: 'mdl-or-gpt4o',
    modelKey: 'openai/gpt-4o',
    displayName: 'GPT-4o',
    isActive: true,
  }),
  makeModel({
    id: 'mdl-or-gpt5-luna',
    modelKey: 'openai/gpt-5.6-luna',
    displayName: 'GPT-5.6 Luna',
    isActive: false,
  }),
  makeModel({
    id: 'mdl-gemini-hydrogen',
    providerId: 'prov-google',
    providerName: 'Google Gemini',
    providerSlug: 'google',
    modelKey: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    isActive: true,
  }),
  makeModel({
    id: 'mdl-or-claude-sonnet',
    modelKey: 'anthropic/claude-sonnet-5.5',
    displayName: 'Claude Sonnet 5.5',
    isActive: true,
  }),
  makeModel({
    id: 'mdl-imagen-4',
    providerId: 'prov-google',
    providerName: 'Google Gemini',
    providerSlug: 'google',
    modelKey: 'imagen-4.0-generate-001',
    displayName: 'Imagen 4',
    capabilities: ['image'],
    isActive: true,
  }),
];

test('parseProviderFamilyVisibility handles valid JSON, partial objects, and corrupt strings safely', () => {
  assert.deepEqual(parseProviderFamilyVisibility(undefined), DEFAULT_PROVIDER_FAMILY_VISIBILITY);
  assert.deepEqual(parseProviderFamilyVisibility('not-json'), DEFAULT_PROVIDER_FAMILY_VISIBILITY);
  assert.deepEqual(
    parseProviderFamilyVisibility(JSON.stringify({ claude: false, chatgpt: true })),
    { free: true, chatgpt: true, gemini: true, claude: false }
  );
  assert.deepEqual(parseProviderFamilyVisibility({ free: false, gemini: false }), {
    free: false,
    chatgpt: true,
    gemini: false,
    claude: true,
  });
});

test('isModelVisibleForFamilySettings hides chat models from disabled families while preserving image models', () => {
  const vis = { free: true, chatgpt: true, gemini: true, claude: false };
  const claudeModel = catalog.find((m) => m.id === 'mdl-or-claude-sonnet')!;
  const gptModel = catalog.find((m) => m.id === 'mdl-or-gpt4o')!;
  const imageModel = catalog.find((m) => m.id === 'mdl-imagen-4')!;

  assert.equal(isModelVisibleForFamilySettings(claudeModel, vis), false);
  assert.equal(isModelVisibleForFamilySettings(gptModel, vis), true);
  assert.equal(isModelVisibleForFamilySettings(imageModel, vis), true);
});

test('getVisibleProviderFamilies excludes disabled families and families with zero active models', () => {
  const activeModels = catalog.filter((m) => m.isActive);
  const allVisible = getVisibleProviderFamilies(activeModels, DEFAULT_PROVIDER_FAMILY_VISIBILITY);
  assert.deepEqual(
    allVisible.map((f) => f.id),
    ['free', 'chatgpt', 'gemini', 'claude']
  );

  // Disabling claude removes claude from user switcher
  const noClaude = getVisibleProviderFamilies(activeModels, { claude: false });
  assert.deepEqual(
    noClaude.map((f) => f.id),
    ['free', 'chatgpt', 'gemini']
  );

  // Removing all GPT models automatically hides chatgpt even if toggle is true
  const withoutGpt = activeModels.filter((m) => m.id !== 'mdl-or-gpt4o');
  const autoHidden = getVisibleProviderFamilies(withoutGpt, DEFAULT_PROVIDER_FAMILY_VISIBILITY);
  assert.deepEqual(
    autoHidden.map((f) => f.id),
    ['free', 'gemini', 'claude']
  );
});

test('groupModelsForAdminCatalog separates Free, ChatGPT, Gemini, Claude, and Media with accurate counts', () => {
  const groups = groupModelsForAdminCatalog(catalog);
  assert.deepEqual(
    groups.map((g) => g.id),
    ['free', 'chatgpt', 'gemini', 'claude', 'media']
  );

  const freeGroup = groups.find((g) => g.id === 'free')!;
  assert.equal(freeGroup.models[0].id, 'mdl-or-free-router');
  assert.equal(freeGroup.activeCount, 2);
  assert.equal(freeGroup.totalCount, 2);

  const gptGroup = groups.find((g) => g.id === 'chatgpt')!;
  assert.equal(gptGroup.activeCount, 1);
  assert.equal(gptGroup.totalCount, 2);

  const mediaGroup = groups.find((g) => g.id === 'media')!;
  assert.equal(mediaGroup.isChatProviderFamily, false);
  assert.equal(mediaGroup.totalCount, 1);
});
