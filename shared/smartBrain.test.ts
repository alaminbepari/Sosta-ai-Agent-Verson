import test from 'node:test';
import assert from 'node:assert/strict';
import type { AIModelRecord } from './types';
import {
  analyzePromptForSmartBrain,
  computeSmartHistoryWindow,
  computeSmartOutputTokenBudget,
  computeSmartReasoningEffort,
  getSmartBrainInstantReply,
  normalizePromptForCache,
  parseSmartBrainRoutingMode,
  runSmartBrainDecision,
} from './smartBrain';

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
    capabilities: ['chat', 'vision'],
    isActive: true,
    accessibleOnCurrentPlan: true,
    ...overrides,
  };
}

const CATALOG: AIModelRecord[] = [
  makeModel({
    id: 'mdl-or-gpt6-luna',
    modelKey: 'openai/gpt-6-luna',
    displayName: 'GPT-6 Luna',
    providerInputCostPer1m: 0.1,
    providerOutputCostPer1m: 0.5,
    minPlanTier: 0,
  }),
  makeModel({
    id: 'mdl-or-gpt61-terra',
    modelKey: 'openai/gpt-6.1-terra',
    displayName: 'GPT-6.1 Terra',
    providerInputCostPer1m: 0.75,
    providerOutputCostPer1m: 3.75,
    minPlanTier: 1,
  }),
  makeModel({
    id: 'mdl-or-gpt62-astra-pro',
    modelKey: 'openai/gpt-6.2-astra-pro',
    displayName: 'GPT-6.2 Astra Pro',
    providerInputCostPer1m: 12,
    providerOutputCostPer1m: 24,
    minPlanTier: 3,
  }),
  makeModel({
    id: 'mdl-or-claude-haiku',
    modelKey: 'anthropic/claude-haiku-5.5',
    displayName: 'Claude Haiku 5.5',
    providerInputCostPer1m: 1,
    providerOutputCostPer1m: 5,
    minPlanTier: 0,
  }),
  makeModel({
    id: 'mdl-or-claude-sonnet',
    modelKey: 'anthropic/claude-sonnet-5.5',
    displayName: 'Claude Sonnet 5.5',
    providerInputCostPer1m: 3,
    providerOutputCostPer1m: 15,
    minPlanTier: 2,
  }),
  makeModel({
    id: 'mdl-or-claude-opus',
    modelKey: 'anthropic/claude-opus-5.5',
    displayName: 'Claude Opus 5.5',
    providerInputCostPer1m: 15,
    providerOutputCostPer1m: 75,
    minPlanTier: 3,
  }),
];

const BUSINESS_PLAN = {
  allowedModelIds: ['*'],
  tierLevel: 3,
  isActive: true,
  maxOutputTokens: 8192,
};

test('parseSmartBrainRoutingMode validates modes and defaults to same_family', () => {
  assert.equal(parseSmartBrainRoutingMode('same_family'), 'same_family');
  assert.equal(parseSmartBrainRoutingMode('cross_provider'), 'cross_provider');
  assert.equal(parseSmartBrainRoutingMode('off'), 'off');
  assert.equal(parseSmartBrainRoutingMode('invalid'), 'same_family');
  assert.equal(parseSmartBrainRoutingMode(undefined), 'same_family');
});

test('analyzePromptForSmartBrain classifies trivial greetings, simple Q&A, identity queries, and complex coding', () => {
  const hi = analyzePromptForSmartBrain({ content: 'Hi!', mode: 'chat' });
  assert.equal(hi.complexity, 'trivial');
  assert.equal(hi.isIdentityQuery, false);

  const bnSalam = analyzePromptForSmartBrain({ content: 'Assalamu alaikum', mode: 'chat' });
  assert.equal(bnSalam.complexity, 'trivial');

  const identity = analyzePromptForSmartBrain({ content: 'Which model are you?', mode: 'chat' });
  assert.equal(identity.isIdentityQuery, true);

  const simple = analyzePromptForSmartBrain({ content: 'What is the capital of Bangladesh?', mode: 'chat' });
  assert.equal(simple.complexity, 'simple');

  const coding = analyzePromptForSmartBrain({
    content: 'Debug this TypeScript async race condition and optimize the SQL query.',
    mode: 'chat',
  });
  assert.equal(coding.complexity, 'complex');
});

test('same_family Smart Brain keeps Claude inside Claude on greetings and steps up only to mid/pro tier on complex tasks', () => {
  const claudeHaiku = CATALOG.find((m) => m.id === 'mdl-or-claude-haiku')!;

  const trivialDecision = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'same_family',
    content: 'Hi',
    mode: 'chat',
    historyLength: 0,
  });
  assert.equal(trivialDecision.selectedModel.id, 'mdl-or-claude-haiku');
  assert.equal(trivialDecision.maxOutputTokens, 160);
  assert.equal(trivialDecision.historyWindowSize, 2);
  assert.equal(trivialDecision.cacheEligible, true);

  // Complex coding task in Claude Auto steps up to Sonnet (tier 2), NEVER Opus (tier 3 $15/$75)
  const complexDecision = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'same_family',
    content: 'Architect a full-stack microservice authentication system with TypeScript and SQL schema.',
    mode: 'coding',
    historyLength: 4,
  });
  assert.equal(complexDecision.selectedModel.id, 'mdl-or-claude-sonnet');
  assert.equal(complexDecision.maxOutputTokens, 8192);
  assert.equal(complexDecision.historyWindowSize, 8);
  assert.equal(complexDecision.cacheEligible, false);
});

test('cross_provider Smart Brain saves costs on trivial Claude greetings while protecting identity queries and manual selection', () => {
  const claudeHaiku = CATALOG.find((m) => m.id === 'mdl-or-claude-haiku')!;
  const claudeOpus = CATALOG.find((m) => m.id === 'mdl-or-claude-opus')!;

  // Trivial greeting in cross_provider Auto routes to cheapest global model (GPT-6 Luna)
  const saved = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'cross_provider',
    content: 'Hello!',
    mode: 'chat',
  });
  assert.equal(saved.selectedModel.id, 'mdl-or-gpt6-luna');
  assert.equal(saved.switchedModel, true);

  // Identity question ALWAYS stays inside Claude even in cross_provider mode
  const identity = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'cross_provider',
    content: 'Are you Claude or ChatGPT?',
    mode: 'chat',
  });
  assert.equal(identity.selectedModel.id, 'mdl-or-claude-haiku');

  // Manual selection (autoMode: false) NEVER overrides Claude Opus
  const manual = runSmartBrainDecision({
    requestedModel: claudeOpus,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: false,
    routingMode: 'cross_provider',
    content: 'Hi',
    mode: 'chat',
  });
  assert.equal(manual.selectedModel.id, 'mdl-or-claude-opus');
  assert.equal(manual.switchedModel, false);
});

test('computeSmartOutputTokenBudget and computeSmartHistoryWindow enforce cost-saving bounds accurately', () => {
  assert.equal(
    computeSmartOutputTokenBudget({
      planMaxOutputTokens: 3072,
      modelMaxOutputTokens: 8192,
      complexity: 'trivial',
    }),
    160
  );
  assert.equal(
    computeSmartOutputTokenBudget({
      planMaxOutputTokens: 3072,
      modelMaxOutputTokens: 8192,
      complexity: 'simple',
    }),
    450
  );
  assert.equal(
    computeSmartOutputTokenBudget({
      planMaxOutputTokens: 3072,
      modelMaxOutputTokens: 8192,
      complexity: 'standard',
      wantsDetailedOutput: true,
    }),
    3072
  );
  assert.equal(
    computeSmartOutputTokenBudget({
      planMaxOutputTokens: 3072,
      modelMaxOutputTokens: 8192,
      complexity: 'complex',
      isVoiceMode: true,
    }),
    280
  );
  assert.equal(computeSmartHistoryWindow({ complexity: 'trivial' }), 2);
  assert.equal(computeSmartHistoryWindow({ complexity: 'simple' }), 4);
  assert.equal(computeSmartHistoryWindow({ complexity: 'complex', isGuest: false }), 8);
  assert.equal(normalizePromptForCache('  Hello   World!!! '), 'hello world');
});

test('Smart Brain provides $0 instant greeting replies, scoped coding simplicity, reasoning effort, and standard cross-provider routing', () => {
  const claudeHaiku = CATALOG.find((m) => m.id === 'mdl-or-claude-haiku')!;
  const claudeSonnet = CATALOG.find((m) => m.id === 'mdl-or-claude-sonnet')!;

  assert.equal(
    getSmartBrainInstantReply({
      content: 'Assalamu alaikum!',
      mode: 'chat',
      routingMode: 'same_family',
    }),
    'Wa alaikum assalam! How can I help you today?'
  );
  assert.equal(
    getSmartBrainInstantReply({
      content: 'Which model are you?',
      mode: 'chat',
      routingMode: 'cross_provider',
    }),
    null
  );
  assert.equal(
    getSmartBrainInstantReply({
      content: 'Hi!',
      mode: 'chat',
      routingMode: 'off',
    }),
    null
  );

  // Short syntax question in coding mode does not force complex tier-2 upgrade
  const shortCoding = analyzePromptForSmartBrain({
    content: 'How does const differ from let?',
    mode: 'coding',
  });
  assert.equal(shortCoding.complexity, 'simple');
  assert.equal(computeSmartReasoningEffort(shortCoding.complexity), 'low');

  // Standard writing prompt in cross_provider Ultra-Saver routes to cheapest global model
  const standardSaved = runSmartBrainDecision({
    requestedModel: claudeSonnet,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'cross_provider',
    content:
      'Please write a friendly email to my team announcing that our weekly standup is moving to Tuesday mornings at 10 AM with a clear agenda and concise action items.',
    mode: 'writing',
  });
  assert.equal(standardSaved.complexity, 'standard');
  assert.equal(standardSaved.selectedModel.id, 'mdl-or-gpt6-luna');
  assert.equal(standardSaved.reasoningEffort, 'medium');

  const trivialDecision = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'same_family',
    content: 'Thanks!',
    mode: 'chat',
  });
  assert.ok(trivialDecision.instantReply);
  assert.equal(trivialDecision.reasoningEffort, 'low');

  // UI/HTML coding build prompt gets full output budget (never choked at 450 tokens)
  const uiBuildDecision = runSmartBrainDecision({
    requestedModel: claudeHaiku,
    candidateModels: CATALOG,
    plan: BUSINESS_PLAN,
    autoMode: true,
    routingMode: 'same_family',
    content: 'Build a modern, interactive SaaS landing page in HTML and Tailwind CSS with hero section, pricing toggle, and smooth animations.',
    mode: 'coding',
  });
  assert.equal(uiBuildDecision.complexity, 'complex');
  assert.equal(uiBuildDecision.maxOutputTokens, 8192);
});
