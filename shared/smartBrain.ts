import { canAccessModel, isChatCapableModel } from './billingLogic';
import {
  classifyModelProviderFamily,
  filterModelsByProviderFamily,
  type AIProviderFamilyId,
} from './providerFamilies';
import type { AIModelRecord, SubscriptionPlanRecord, WorkspaceMode } from './types';

export type SmartBrainRoutingMode = 'same_family' | 'cross_provider' | 'off';

export type PromptComplexityTier = 'trivial' | 'simple' | 'standard' | 'complex';

export type SmartReasoningEffort = 'low' | 'medium' | 'high';

export interface PromptAnalysisResult {
  complexity: PromptComplexityTier;
  isIdentityQuery: boolean;
  wantsDetailedOutput: boolean;
  requiresVision: boolean;
}

export interface SmartBrainDecision<TModel extends AIModelRecord = AIModelRecord> {
  selectedModel: TModel;
  switchedModel: boolean;
  complexity: PromptComplexityTier;
  isIdentityQuery: boolean;
  maxOutputTokens: number;
  historyWindowSize: number;
  reasoningEffort: SmartReasoningEffort;
  cacheEligible: boolean;
  instantReply: string | null;
  reason: string;
}

const TRIVIAL_GREETING_PATTERN =
  /^(hi+|hey+|hello+|yo+|sup|hlo|hlw|assalamu\s*alaikum|as-?salamu\s*alaykum|salam|walaikum\s*assalam|good\s*(morning|afternoon|evening|night)|gm|gn|thanks?|thank\s*you|thx|ty|ok+|okay|cool|nice|great|awesome|bye+|goodbye|see\s*ya|kemon\s*ac[ho]|kmn\s*ac[ho]|ki\s*khobor|ki\s*obostha|valo\s*ac[ho]|dhonnobad|ধন্যবাদ|হাই|হ্যালো|সালাম|আসসালামু\s*আলাইকুম|কেমন\s*আছো|কেমন\s*আছেন|ভালো\s*আছো|ওকে|ঠিক\s*আছে)[!?.…\s]*$/i;

const MODEL_IDENTITY_PATTERN =
  /\b(who\s+are\s+you|what\s+(model|ai)\s+are\s+you|which\s+(model|ai|version)|are\s+you\s+(claude|gpt|chatgpt|gemini|grok|openai|anthropic)|your\s+(name|model|version)|tmi\s+ke|tumi\s+ke|apni\s+ke|kon\s+model|কোন\s+মডেল|তুমি\s+কে|আপনি\s+কে)\b/i;

const DETAILED_OUTPUT_PATTERN =
  /\b(detailed|in[- ]depth|comprehensive|exhaustive|step[- ]by[- ]step|long\s+(essay|article|guide|story|explanation)|full\s+(code|implementation|guide|report|tutorial)|complete\s+(code|guide|tutorial|app)|write\s+a\s+\d{3,}\s*word|বিস্তারিত|ডিটেইল|বড়\s+করে|পুরো\s+কোড)\b/i;

const COMPLEX_TASK_PATTERN =
  /(```|\b(algorithm|architect|architecture|debug|refactor|optimize|typescript|javascript|python|sql|docker|kubernetes|microservices|regex|differential|integral|theorem|proof|vulnerability|security\s+audit|system\s+design|full[- ]stack|database\s+schema|state\s+machine|recursive|dynamic\s+programming|compare\s+and\s+contrast|financial\s+model|business\s+plan|research\s+paper|bug\s+fix|stack\s*trace|exception|error:|traceback|html|css|tailwind|react|tsx|jsx|svg|landing\s+page|dashboard|portfolio|website|web\s*app|component|calculator|pomodoro|interactive)\b)/i;

export function parseSmartBrainRoutingMode(raw: unknown): SmartBrainRoutingMode {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'cross_provider' || value === 'off' || value === 'same_family') {
    return value;
  }
  return 'same_family';
}

export function normalizePromptForCache(prompt: string): string {
  return prompt
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[!?.]+$/g, '');
}

/**
 * Classifies a user prompt into trivial / simple / standard / complex in <0.1ms with zero API calls.
 */
export function analyzePromptForSmartBrain(params: {
  content: string;
  mode: WorkspaceMode;
  hasAttachments?: boolean;
  hasImageAttachment?: boolean;
}): PromptAnalysisResult {
  const trimmed = (params.content || '').trim();
  const charLen = trimmed.length;
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const isIdentityQuery = MODEL_IDENTITY_PATTERN.test(trimmed);
  const wantsDetailedOutput = DETAILED_OUTPUT_PATTERN.test(trimmed);
  const requiresVision = Boolean(params.hasImageAttachment);

  if (
    !params.hasAttachments &&
    charLen <= 48 &&
    wordCount <= 6 &&
    !isIdentityQuery &&
    TRIVIAL_GREETING_PATTERN.test(trimmed)
  ) {
    return {
      complexity: 'trivial',
      isIdentityQuery,
      wantsDetailedOutput: false,
      requiresVision,
    };
  }

  const hasHeavyTaskSignal =
    Boolean(params.hasAttachments) ||
    charLen >= 650 ||
    wordCount >= 110 ||
    COMPLEX_TASK_PATTERN.test(trimmed) ||
    wantsDetailedOutput;

  const isComplexScopedModeTask =
    (params.mode === 'coding' || params.mode === 'file') &&
    (charLen >= 220 || wordCount >= 35 || hasHeavyTaskSignal);

  if (hasHeavyTaskSignal || isComplexScopedModeTask) {
    return {
      complexity: 'complex',
      isIdentityQuery,
      wantsDetailedOutput,
      requiresVision,
    };
  }

  if (charLen <= 160 && wordCount <= 28) {
    return {
      complexity: 'simple',
      isIdentityQuery,
      wantsDetailedOutput: false,
      requiresVision,
    };
  }

  return {
    complexity: 'standard',
    isIdentityQuery,
    wantsDetailedOutput,
    requiresVision,
  };
}

/**
 * Returns an instant zero-API-cost response for pure greetings/thanks/acknowledgements
 * when Smart Brain is enabled so trivial turns cost $0.00 upstream.
 */
export function getSmartBrainInstantReply(params: {
  content: string;
  mode: WorkspaceMode;
  hasAttachments?: boolean;
  isVoiceMode?: boolean;
  routingMode: SmartBrainRoutingMode;
  regenerate?: boolean;
  historyLength?: number;
}): string | null {
  if (
    params.routingMode === 'off' ||
    params.regenerate ||
    params.hasAttachments ||
    params.isVoiceMode ||
    params.mode !== 'chat'
  ) {
    return null;
  }

  const trimmed = (params.content || '').trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  if (!trimmed || trimmed.length > 48 || wordCount > 6) {
    return null;
  }
  if (MODEL_IDENTITY_PATTERN.test(trimmed) || !TRIVIAL_GREETING_PATTERN.test(trimmed)) {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (/(assalamu|salam|সালাম|আসসালামু)/i.test(lower)) {
    return 'Wa alaikum assalam! How can I help you today?';
  }
  if (/(kemon|kmn|ki\s*khobor|ki\s*obostha|valo\s*ac|কেমন|ভালো)/i.test(lower)) {
    return "I'm doing great, thank you! How can I help you today?";
  }
  if (/(thanks?|thank\s*you|thx|ty|dhonnobad|ধন্যবাদ)/i.test(lower)) {
    return "You're welcome! Let me know whenever you need anything else.";
  }
  if (/(bye+|goodbye|see\s*ya)/i.test(lower)) {
    return 'Goodbye! Come back anytime you need help.';
  }
  if (/(good\s*morning|\bgm\b)/i.test(lower)) {
    return 'Good morning! What can I help you with today?';
  }
  if (/good\s*afternoon/i.test(lower)) {
    return 'Good afternoon! How can I help you today?';
  }
  if (/good\s*evening/i.test(lower)) {
    return 'Good evening! What can I help you with today?';
  }
  if (/(good\s*night|\bgn\b)/i.test(lower)) {
    return 'Good night! Feel free to reach out anytime.';
  }
  if (/(ok+|okay|cool|nice|great|awesome|ওকে|ঠিক\s*আছে)/i.test(lower)) {
    return (params.historyLength ?? 0) > 0
      ? 'Got it! Let me know what you would like to work on next.'
      : 'Hello! How can I help you today?';
  }
  return 'Hello! How can I help you today?';
}

export function computeSmartReasoningEffort(
  complexity: PromptComplexityTier
): SmartReasoningEffort {
  if (complexity === 'trivial' || complexity === 'simple') return 'low';
  if (complexity === 'standard') return 'medium';
  return 'high';
}

/**
 * Dynamically tightens output token ceilings for short/trivial questions so AI models
 * do not waste 4x-5x more expensive output tokens rambling on simple prompts.
 */
export function computeSmartOutputTokenBudget(params: {
  planMaxOutputTokens: number;
  modelMaxOutputTokens: number;
  complexity: PromptComplexityTier;
  mode?: WorkspaceMode;
  wantsDetailedOutput?: boolean;
  isVoiceMode?: boolean;
  smartBrainEnabled?: boolean;
}): number {
  const hardCeiling = Math.max(
    256,
    Math.min(
      Math.floor(params.planMaxOutputTokens || 1024),
      Math.floor(params.modelMaxOutputTokens || 4096)
    )
  );

  if (params.isVoiceMode) {
    return Math.min(hardCeiling, 280);
  }

  if (params.smartBrainEnabled === false || params.wantsDetailedOutput) {
    return hardCeiling;
  }

  if (params.complexity === 'trivial') {
    return Math.min(hardCeiling, 160);
  }
  if (params.mode === 'coding') {
    if (params.complexity === 'simple') {
      return Math.min(hardCeiling, 1536);
    }
    return hardCeiling;
  }
  if (params.complexity === 'simple') {
    return Math.min(hardCeiling, 450);
  }
  if (params.complexity === 'standard') {
    return Math.min(hardCeiling, 1024);
  }

  return hardCeiling;
}

/**
 * Adjusts sliding conversation history window by prompt complexity to eliminate
 * wasted input tokens on short acknowledgements and greetings.
 */
export function computeSmartHistoryWindow(params: {
  complexity: PromptComplexityTier;
  isGuest?: boolean;
  smartBrainEnabled?: boolean;
}): number {
  const baseLimit = params.isGuest ? 6 : 8;
  if (params.smartBrainEnabled === false) {
    return baseLimit;
  }
  if (params.complexity === 'trivial') {
    return 2;
  }
  if (params.complexity === 'simple') {
    return Math.min(baseLimit, 4);
  }
  return baseLimit;
}

function getCombinedModelUsdRate(model: Pick<AIModelRecord, 'providerInputCostPer1m' | 'providerOutputCostPer1m'>): number {
  // Output tokens dominate cost (~3x weight)
  return Math.max(0, model.providerInputCostPer1m) + Math.max(0, model.providerOutputCostPer1m) * 3;
}

function sortByLowestUsdCost<TModel extends AIModelRecord>(models: TModel[]): TModel[] {
  return [...models].sort((a, b) => {
    const costA = getCombinedModelUsdRate(a);
    const costB = getCombinedModelUsdRate(b);
    if (costA !== costB) return costA - costB;
    if (a.minPlanTier !== b.minPlanTier) return a.minPlanTier - b.minPlanTier;
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Selects the optimal model, output token budget, and history window using zero-cost local rules.
 *
 * Guarantees:
 * - Manual model selection (`autoMode === false`) is NEVER overridden.
 * - `same_family` mode strictly keeps ChatGPT->ChatGPT, Claude->Claude, Gemini->Gemini, Grok->Grok.
 * - On complex turns in Auto mode, steps up at most to mid/pro tier (minPlanTier <= 2) so Auto
 *   never accidentally burns credits on $12-$24/1M Business-only ultra-flagship models.
 * - `cross_provider` mode routes only trivial/simple non-identity, attachment-free chat prompts
 *   to the cheapest enabled accessible model globally; everything else stays in the chosen family.
 */
export function runSmartBrainDecision<TModel extends AIModelRecord>(params: {
  requestedModel: TModel;
  candidateModels: TModel[];
  plan?: Pick<SubscriptionPlanRecord, 'allowedModelIds' | 'tierLevel' | 'isActive' | 'maxOutputTokens'>;
  isGuest?: boolean;
  autoMode: boolean;
  routingMode: SmartBrainRoutingMode;
  content: string;
  mode: WorkspaceMode;
  hasAttachments?: boolean;
  hasImageAttachment?: boolean;
  isVoiceMode?: boolean;
  historyLength?: number;
  regenerate?: boolean;
}): SmartBrainDecision<TModel> {
  const analysis = analyzePromptForSmartBrain({
    content: params.content,
    mode: params.mode,
    hasAttachments: params.hasAttachments,
    hasImageAttachment: params.hasImageAttachment,
  });

  const smartEnabled = params.routingMode !== 'off';
  const planMaxOut = params.isGuest ? 1024 : (params.plan?.maxOutputTokens ?? 1024);

  let selectedModel = params.requestedModel;
  let reason = 'manual-model';

  if (smartEnabled && params.autoMode) {
    const requestedFamily: AIProviderFamilyId | null = classifyModelProviderFamily(
      params.requestedModel
    );

    const accessibleChatModels = params.candidateModels.filter((m) => {
      if (!m.isActive || m.providerActive === false) return false;
      if (!isChatCapableModel(m)) return false;
      if (params.isGuest) {
        return m.minPlanTier === 0;
      }
      if (params.plan) {
        return canAccessModel(params.plan, m).allowed;
      }
      return m.accessibleOnCurrentPlan !== false;
    });

    const filterVision = (pool: TModel[]) => {
      if (!analysis.requiresVision) return pool;
      const visionPool = pool.filter((m) => m.capabilities.includes('vision'));
      return visionPool.length > 0 ? visionPool : pool;
    };

    const allowCrossProvider =
      params.routingMode === 'cross_provider' &&
      !analysis.isIdentityQuery &&
      !params.hasAttachments &&
      (analysis.complexity === 'trivial' ||
        analysis.complexity === 'simple' ||
        (analysis.complexity === 'standard' &&
          (params.mode === 'chat' || params.mode === 'writing')));

    if (allowCrossProvider && accessibleChatModels.length > 0) {
      const globalCheapest = sortByLowestUsdCost(filterVision(accessibleChatModels))[0];
      if (globalCheapest) {
        selectedModel = globalCheapest;
        reason = `cross-provider-${analysis.complexity}`;
      }
    } else if (requestedFamily) {
      const familyPool = filterVision(
        filterModelsByProviderFamily(accessibleChatModels, requestedFamily) as TModel[]
      );
      if (familyPool.length > 0) {
        const sortedLowest = sortByLowestUsdCost(familyPool);
        if (analysis.complexity === 'complex') {
          // Step up only to mid/pro models (minPlanTier <= 2) — never auto-spend on Tier 3 $12-$24/1M models
          const autoStepUpPool = sortedLowest.filter((m) => m.minPlanTier <= 2);
          const targetPool = autoStepUpPool.length > 0 ? autoStepUpPool : sortedLowest;
          // Prefer a mid-tier model (tier 1 or 2) if available on user's plan, otherwise stay on economical
          const midTierModel =
            targetPool.find((m) => m.minPlanTier === 1) ||
            targetPool.find((m) => m.minPlanTier === 2) ||
            targetPool[0];
          selectedModel = midTierModel;
          reason = `same-family-complex-stepup`;
        } else {
          selectedModel = sortedLowest[0];
          reason = `same-family-${analysis.complexity}-saver`;
        }
      }
    }
  } else if (!smartEnabled) {
    reason = 'smart-brain-off';
  }

  const maxOutputTokens = computeSmartOutputTokenBudget({
    planMaxOutputTokens: planMaxOut,
    modelMaxOutputTokens: selectedModel.maxOutputTokens,
    complexity: analysis.complexity,
    mode: params.mode,
    wantsDetailedOutput: analysis.wantsDetailedOutput,
    isVoiceMode: params.isVoiceMode,
    smartBrainEnabled: smartEnabled,
  });

  const historyWindowSize = computeSmartHistoryWindow({
    complexity: analysis.complexity,
    isGuest: params.isGuest,
    smartBrainEnabled: smartEnabled,
  });

  const reasoningEffort = computeSmartReasoningEffort(analysis.complexity);

  const instantReply = getSmartBrainInstantReply({
    content: params.content,
    mode: params.mode,
    hasAttachments: params.hasAttachments,
    isVoiceMode: params.isVoiceMode,
    routingMode: params.routingMode,
    regenerate: params.regenerate,
    historyLength: params.historyLength,
  });

  const normalizedLen = normalizePromptForCache(params.content).length;
  const cacheEligible =
    smartEnabled &&
    !params.regenerate &&
    !params.hasAttachments &&
    !params.isVoiceMode &&
    (params.historyLength ?? 0) === 0 &&
    normalizedLen >= 2 &&
    normalizedLen <= 220 &&
    (analysis.complexity === 'trivial' || analysis.complexity === 'simple');

  return {
    selectedModel,
    switchedModel: selectedModel.id !== params.requestedModel.id,
    complexity: analysis.complexity,
    isIdentityQuery: analysis.isIdentityQuery,
    maxOutputTokens,
    historyWindowSize,
    reasoningEffort,
    cacheEligible,
    instantReply,
    reason,
  };
}
