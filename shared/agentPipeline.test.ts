import test from 'node:test';
import assert from 'node:assert/strict';
import type { AIModelRecord } from './types';
import { selectCodingAgentTrio } from './agentPipeline';

function makeModel(overrides: Partial<AIModelRecord> & { id: string; modelKey: string; displayName: string }): AIModelRecord {
  return {
    providerId: 'prov-openrouter',
    providerSlug: 'openrouter',
    providerName: 'OpenRouter',
    providerActive: true,
    providerConfigured: true,
    description: '',
    maxInputTokens: 128000,
    maxOutputTokens: 8192,
    creditCostBase: 0,
    creditCostPer1kTokens: 1,
    providerInputCostPer1m: 1,
    providerOutputCostPer1m: 5,
    minPlanTier: 0,
    capabilities: ['chat', 'coding', 'vision'],
    isActive: true,
    accessibleOnCurrentPlan: true,
    ...overrides,
  };
}

const MODELS: AIModelRecord[] = [
  makeModel({ id: 'mdl-or-gpt6-luna', modelKey: 'openai/gpt-6-luna', displayName: 'GPT-6 Luna', providerInputCostPer1m: 0.1, providerOutputCostPer1m: 0.5, minPlanTier: 0 }),
  makeModel({ id: 'mdl-or-gpt62-sol', modelKey: 'openai/gpt-6.2-sol', displayName: 'GPT-6.2 Sol', providerInputCostPer1m: 2, providerOutputCostPer1m: 10, minPlanTier: 2 }),
  makeModel({ id: 'mdl-or-gemini-31-flash-lite', modelKey: 'google/gemini-3.1-flash-lite', displayName: 'Gemini 3.1 Flash Lite', providerInputCostPer1m: 0.25, providerOutputCostPer1m: 1.5, minPlanTier: 0 }),
  makeModel({ id: 'mdl-or-claude-haiku', modelKey: 'anthropic/claude-haiku-5.5', displayName: 'Claude Haiku 5.5', providerInputCostPer1m: 0.1, providerOutputCostPer1m: 0.5, minPlanTier: 0 }),
  makeModel({ id: 'mdl-or-claude-sonnet', modelKey: 'anthropic/claude-sonnet-5.5', displayName: 'Claude Sonnet 5.5', providerInputCostPer1m: 2, providerOutputCostPer1m: 10, minPlanTier: 2 }),
];

test('selectCodingAgentTrio picks Gemini Architect -> Claude Builder -> GPT Reviewer within plan', () => {
  const freeTrio = selectCodingAgentTrio({
    candidateModels: MODELS,
    fallbackModel: MODELS[0],
    isGuest: true,
  });
  assert.equal(freeTrio.length, 3);
  assert.equal(freeTrio[0].family, 'gemini');
  assert.equal(freeTrio[0].model.id, 'mdl-or-gemini-31-flash-lite');
  assert.equal(freeTrio[1].family, 'claude');
  assert.equal(freeTrio[1].model.id, 'mdl-or-claude-haiku');
  assert.equal(freeTrio[2].family, 'chatgpt');
  assert.equal(freeTrio[2].model.id, 'mdl-or-gpt6-luna');

  const proTrio = selectCodingAgentTrio({
    candidateModels: MODELS,
    fallbackModel: MODELS[0],
    plan: { allowedModelIds: ['*'], tierLevel: 2, isActive: true },
    isGuest: false,
  });
  assert.equal(proTrio[1].model.id, 'mdl-or-claude-sonnet');
  assert.equal(proTrio[2].model.id, 'mdl-or-gpt62-sol');
});
