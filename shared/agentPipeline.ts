import { canAccessModel, isChatCapableModel } from './billingLogic';
import { filterModelsByProviderFamily, type AIProviderFamilyId } from './providerFamilies';
import type { AIModelRecord, SubscriptionPlanRecord } from './types';

export type CodingAgentMode = 'single' | 'trio';

export type CodingAgentStageId = 'architect' | 'builder' | 'reviewer';

export type AgentToolName =
  | 'list_files'
  | 'read_file'
  | 'write_file'
  | 'edit_file'
  | 'delete_file'
  | 'verify_preview'
  | 'web_search'
  | 'fetch_url';

export interface AgentStepEvent {
  id: string;
  iteration: number;
  kind: 'plan' | 'tool' | 'verify' | 'answer';
  toolName?: AgentToolName;
  title: string;
  detail?: string;
  targetPath?: string;
  status: 'running' | 'done' | 'error';
  durationMs?: number;
}

export interface AgentStageEvent {
  stage: CodingAgentStageId;
  family: AIProviderFamilyId;
  roleLabel: string;
  modelId: string;
  modelName: string;
  status: 'running' | 'done' | 'skipped';
  summary?: string;
}

export interface CodingAgentTrioMember<TModel extends AIModelRecord = AIModelRecord> {
  stage: CodingAgentStageId;
  family: AIProviderFamilyId;
  roleLabel: string;
  model: TModel;
}

function pickBestFamilyModel<TModel extends AIModelRecord>(
  pool: TModel[],
  preferMidTier: boolean
): TModel | undefined {
  if (pool.length === 0) return undefined;
  const sorted = [...pool].sort((a, b) => {
    const costA = Math.max(0, a.providerInputCostPer1m) + Math.max(0, a.providerOutputCostPer1m) * 3;
    const costB = Math.max(0, b.providerInputCostPer1m) + Math.max(0, b.providerOutputCostPer1m) * 3;
    if (costA !== costB) return costA - costB;
    return a.displayName.localeCompare(b.displayName);
  });

  if (!preferMidTier) {
    return sorted[0];
  }
  // Prefer Tier 1 or Tier 2 coding-capable models without auto-overspending on Tier 3 ultra-flagships
  return (
    sorted.find((m) => m.minPlanTier === 2) ||
    sorted.find((m) => m.minPlanTier === 1) ||
    sorted[0]
  );
}

/**
 * Selects the 3-AI collaborative coding team (Gemini Architect -> Claude Builder -> ChatGPT Reviewer)
 * strictly from active, plan-accessible models in the catalog.
 */
export function selectCodingAgentTrio<TModel extends AIModelRecord>(params: {
  candidateModels: TModel[];
  fallbackModel: TModel;
  plan?: Pick<SubscriptionPlanRecord, 'allowedModelIds' | 'tierLevel' | 'isActive'>;
  isGuest?: boolean;
}): CodingAgentTrioMember<TModel>[] {
  const accessible = params.candidateModels.filter((m) => {
    if (!m.isActive || m.providerActive === false || !isChatCapableModel(m)) {
      return false;
    }
    if (params.isGuest) {
      return m.minPlanTier === 0;
    }
    if (params.plan) {
      return canAccessModel(params.plan, m).allowed;
    }
    return m.accessibleOnCurrentPlan !== false;
  });

  const pool = accessible.length > 0 ? accessible : [params.fallbackModel];
  const preferMidTier = !params.isGuest && Boolean(params.plan && params.plan.tierLevel >= 1);

  const geminiPool = filterModelsByProviderFamily(pool, 'gemini') as TModel[];
  const claudePool = filterModelsByProviderFamily(pool, 'claude') as TModel[];
  const chatgptPool = filterModelsByProviderFamily(pool, 'chatgpt') as TModel[];

  const architect = pickBestFamilyModel(geminiPool, false) || params.fallbackModel;
  const builder = pickBestFamilyModel(claudePool, preferMidTier) || params.fallbackModel;
  const reviewer = pickBestFamilyModel(chatgptPool, preferMidTier) || params.fallbackModel;

  return [
    {
      stage: 'architect',
      family: 'gemini',
      roleLabel: 'Gemini Architect',
      model: architect,
    },
    {
      stage: 'builder',
      family: 'claude',
      roleLabel: 'Claude Builder',
      model: builder,
    },
    {
      stage: 'reviewer',
      family: 'chatgpt',
      roleLabel: 'GPT Reviewer & Polish',
      model: reviewer,
    },
  ];
}
