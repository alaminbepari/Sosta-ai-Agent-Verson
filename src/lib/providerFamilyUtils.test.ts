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
    modelKey: 'openai/gpt-6-luna',
    displayName: 'Test Model',
    description: 'Test description',
    capabilities: ['chat', 'writing', 'coding'],
    creditCostBase: 0,
    creditCostPer1kTokens: 400,
    providerInputCostPer1m: 0.1,
    providerOutputCostPer1m: 0.5,
    maxInputTokens: 200000,
    maxOutputTokens: 16384,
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
    id: 'mdl-or-gpt6-luna',
    modelKey: 'openai/gpt-6-luna',
    displayName: 'GPT-6 Luna',
    minPlanTier: 0,
    creditCostPer1kTokens: 400,
  }),
  makeModel({
    id: 'mdl-or-gpt62-astra',
    modelKey: 'openai/gpt-6.2-astra',
    displayName: 'GPT-6.2 Astra',
    minPlanTier: 2,
    creditCostPer1kTokens: 18000,
    accessibleOnCurrentPlan: false,
  }),
  makeModel({
    id: 'mdl-or-gemini-4-hydrogen',
    modelKey: 'google/gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    minPlanTier: 0,
    creditCostPer1kTokens: 3000,
  }),
  makeModel({
    id: 'mdl-or-claude-sonnet',
    modelKey: 'anthropic/claude-sonnet-5.5',
    displayName: 'Claude Sonnet 5.5',
    minPlanTier: 1,
    creditCostPer1kTokens: 6000,
  }),
  makeModel({
    id: 'mdl-or-grok-420',
    modelKey: 'x-ai/grok-4.20',
    displayName: 'Grok 4.20',
    minPlanTier: 0,
    creditCostPer1kTokens: 1800,
  }),
  makeModel({
    id: 'mdl-or-grok-47',
    modelKey: 'x-ai/grok-4.7',
    displayName: 'Grok 4.7',
    minPlanTier: 2,
    creditCostPer1kTokens: 4800,
    accessibleOnCurrentPlan: false,
  }),
  makeModel({
    id: 'mdl-or-nano-banana-21',
    modelKey: 'google/gemini-nano-banana-2.1',
    displayName: 'Nano Banana 2.1',
    capabilities: ['image'],
  }),
];

test('classifyModelProviderFamily accurately maps ChatGPT, Gemini, Claude, and Grok models and excludes image-only models', () => {
  assert.equal(classifyModelProviderFamily(sampleModels[0]), 'chatgpt');
  assert.equal(classifyModelProviderFamily(sampleModels[1]), 'chatgpt');
  assert.equal(classifyModelProviderFamily(sampleModels[2]), 'gemini');
  assert.equal(classifyModelProviderFamily(sampleModels[3]), 'claude');
  assert.equal(classifyModelProviderFamily(sampleModels[4]), 'grok');
  assert.equal(classifyModelProviderFamily(sampleModels[5]), 'grok');
  assert.equal(classifyModelProviderFamily(sampleModels[6]), null);
});

test('filterModelsByProviderFamily returns strictly that family ordered by tier and cost', () => {
  assert.deepEqual(
    filterModelsByProviderFamily(sampleModels, 'chatgpt').map((m) => m.id),
    ['mdl-or-gpt6-luna', 'mdl-or-gpt62-astra']
  );

  assert.deepEqual(
    filterModelsByProviderFamily(sampleModels, 'gemini').map((m) => m.id),
    ['mdl-or-gemini-4-hydrogen']
  );

  assert.deepEqual(
    filterModelsByProviderFamily(sampleModels, 'claude').map((m) => m.id),
    ['mdl-or-claude-sonnet']
  );

  assert.deepEqual(
    filterModelsByProviderFamily(sampleModels, 'grok').map((m) => m.id),
    ['mdl-or-grok-420', 'mdl-or-grok-47']
  );
});

test('resolveDefaultModelForFamily keeps valid selection or falls back to first accessible model', () => {
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'grok', 'mdl-or-grok-47')?.id,
    'mdl-or-grok-47'
  );
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'grok', 'mdl-or-gpt6-luna')?.id,
    'mdl-or-grok-420'
  );
  assert.equal(
    resolveDefaultModelForFamily(sampleModels, 'chatgpt', 'mdl-or-claude-sonnet')?.id,
    'mdl-or-gpt6-luna'
  );
});

test('dynamic vendor prefixes auto-create provider families and appear in visible families and admin catalog', async () => {
  const {
    getProviderFamilyMeta,
    getVisibleProviderFamilies,
    groupModelsForAdminCatalog,
    parseProviderFamilyVisibility,
  } = await import('./providerFamilyUtils');

  const deepseekModel = makeModel({
    id: 'mdl-or-deepseek-r1',
    modelKey: 'deepseek/deepseek-r1',
    displayName: 'DeepSeek R1',
  });
  const llamaModel = makeModel({
    id: 'mdl-or-llama-4',
    modelKey: 'meta-llama/llama-4-maverick',
    displayName: 'Llama 4 Maverick',
  });
  const customVendorModel = makeModel({
    id: 'mdl-or-acme-1',
    modelKey: 'acme-labs/nova-1',
    displayName: 'Nova 1',
  });

  assert.equal(classifyModelProviderFamily(deepseekModel), 'deepseek');
  assert.equal(classifyModelProviderFamily(llamaModel), 'meta-llama');
  assert.equal(classifyModelProviderFamily(customVendorModel), 'acme-labs');
  assert.equal(getProviderFamilyMeta('deepseek').label, 'DeepSeek');
  assert.equal(getProviderFamilyMeta('meta-llama').label, 'Meta Llama');
  assert.equal(getProviderFamilyMeta('acme-labs').label, 'Acme Labs');

  const extended = [...sampleModels, deepseekModel, llamaModel, customVendorModel];
  const visible = getVisibleProviderFamilies(extended);
  assert.ok(visible.some((f) => f.id === 'deepseek'));
  assert.ok(visible.some((f) => f.id === 'meta-llama'));
  assert.ok(visible.some((f) => f.id === 'acme-labs'));

  // Admin can also disable a dynamic provider family via visibility map
  const visHidden = parseProviderFamilyVisibility({ deepseek: false });
  assert.equal(visHidden.deepseek, false);
  const visibleAfterHide = getVisibleProviderFamilies(extended, visHidden);
  assert.ok(!visibleAfterHide.some((f) => f.id === 'deepseek'));

  const sections = groupModelsForAdminCatalog(extended);
  assert.ok(sections.some((s) => s.id === 'deepseek' && s.totalCount === 1));
  assert.ok(sections.some((s) => s.id === 'meta-llama' && s.totalCount === 1));
});
