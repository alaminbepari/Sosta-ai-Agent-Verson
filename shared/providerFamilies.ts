import { isChatCapableModel } from './billingLogic';
import type { AIModelRecord } from './types';

export type AIProviderFamilyId = 'free' | 'chatgpt' | 'gemini' | 'claude';
export type AdminModelGroupId = AIProviderFamilyId | 'media';

export type ProviderFamilyVisibilityMap = Record<AIProviderFamilyId, boolean>;

export interface AIProviderFamilyMeta {
  id: AIProviderFamilyId;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export interface AdminModelGroupSection {
  id: AdminModelGroupId;
  label: string;
  subtitle: string;
  isChatProviderFamily: boolean;
  models: AIModelRecord[];
  activeCount: number;
  totalCount: number;
}

export const DEFAULT_PROVIDER_FAMILY: AIProviderFamilyId = 'free';

export const DEFAULT_PROVIDER_FAMILY_VISIBILITY: ProviderFamilyVisibilityMap = {
  free: true,
  chatgpt: true,
  gemini: true,
  claude: true,
};

export const AI_PROVIDER_FAMILIES: readonly AIProviderFamilyMeta[] = [
  {
    id: 'free',
    label: 'Free Model',
    shortLabel: 'Free Model',
    subtitle: 'OpenRouter free models',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    shortLabel: 'ChatGPT',
    subtitle: 'OpenAI GPT lineup',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    shortLabel: 'Gemini',
    subtitle: 'Google Gemini models',
  },
  {
    id: 'claude',
    label: 'Claude',
    shortLabel: 'Claude',
    subtitle: 'Anthropic Claude models',
  },
] as const;

export function isProviderFamilyId(value: string): value is AIProviderFamilyId {
  return value === 'free' || value === 'chatgpt' || value === 'gemini' || value === 'claude';
}

export function getProviderFamilyMeta(familyId: AIProviderFamilyId): AIProviderFamilyMeta {
  return AI_PROVIDER_FAMILIES.find((f) => f.id === familyId) || AI_PROVIDER_FAMILIES[0];
}

/**
 * Safely parses persisted JSON (or partial object) into a complete 4-family visibility map.
 * Missing or invalid entries default to enabled (true).
 */
export function parseProviderFamilyVisibility(
  raw: string | Partial<ProviderFamilyVisibilityMap> | null | undefined
): ProviderFamilyVisibilityMap {
  const base: ProviderFamilyVisibilityMap = { ...DEFAULT_PROVIDER_FAMILY_VISIBILITY };
  if (!raw) return base;

  let parsed: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed = obj as Record<string, unknown>;
      }
    } catch {
      return base;
    }
  } else if (typeof raw === 'object') {
    parsed = raw as Record<string, unknown>;
  }

  if (!parsed) return base;

  for (const family of AI_PROVIDER_FAMILIES) {
    if (typeof parsed[family.id] === 'boolean') {
      base[family.id] = parsed[family.id] as boolean;
    }
  }
  return base;
}

/**
 * Classifies a chat model into one of the top-level provider families:
 * - 'free': OpenRouter zero-cost models (openrouter/free or *:free)
 * - 'chatgpt': OpenAI GPT models (direct or via OpenRouter)
 * - 'gemini': Google Gemini models (direct or via OpenRouter)
 * - 'claude': Anthropic Claude models (direct or via OpenRouter)
 */
export function classifyModelProviderFamily(
  model: Pick<AIModelRecord, 'id' | 'modelKey' | 'displayName' | 'capabilities'> & {
    providerSlug?: string;
  }
): AIProviderFamilyId | null {
  if (!isChatCapableModel(model)) return null;

  const key = (model.modelKey || '').trim().toLowerCase();
  const slug = (model.providerSlug || '').trim().toLowerCase();
  const name = (model.displayName || '').trim().toLowerCase();

  // OpenRouter free models always belong to the default 'free' family
  if (key === 'openrouter/free' || key.endsWith(':free') || model.id === 'mdl-or-free-router') {
    return 'free';
  }

  if (
    slug === 'openai' ||
    key.startsWith('openai/') ||
    key.startsWith('gpt-') ||
    /\bgpt\b|\bchatgpt\b/.test(name)
  ) {
    return 'chatgpt';
  }

  if (
    slug === 'google' ||
    key.startsWith('google/gemini') ||
    key.startsWith('gemini-') ||
    /\bgemini\b/.test(name)
  ) {
    return 'gemini';
  }

  if (
    slug === 'anthropic' ||
    key.startsWith('anthropic/') ||
    key.startsWith('claude-') ||
    /\bclaude\b/.test(name)
  ) {
    return 'claude';
  }

  return null;
}

/**
 * Returns true if the model should be visible to end-users given the admin's
 * provider-family visibility toggles. Non-chat studio models (image/video) are
 * governed by their own studio toggles and model isActive flag.
 */
export function isModelVisibleForFamilySettings(
  model: Pick<AIModelRecord, 'id' | 'modelKey' | 'displayName' | 'capabilities'> & {
    providerSlug?: string;
  },
  visibility?: Partial<ProviderFamilyVisibilityMap> | null
): boolean {
  const family = classifyModelProviderFamily(model);
  if (!family) return true;
  const resolved = parseProviderFamilyVisibility(visibility);
  return resolved[family] !== false;
}

/**
 * Returns only the chat-capable models belonging to the selected top-level provider family.
 */
export function filterModelsByProviderFamily(
  models: AIModelRecord[],
  family: AIProviderFamilyId
): AIModelRecord[] {
  const filtered = models.filter((m) => classifyModelProviderFamily(m) === family);

  if (family === 'free') {
    return [...filtered].sort((a, b) => {
      if (a.id === 'mdl-or-free-router') return -1;
      if (b.id === 'mdl-or-free-router') return 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }

  return filtered;
}

/**
 * Returns only provider families that are enabled by the admin AND have at least
 * one active chat model available for users.
 */
export function getVisibleProviderFamilies(
  chatModels: AIModelRecord[],
  visibility?: Partial<ProviderFamilyVisibilityMap> | null
): AIProviderFamilyMeta[] {
  const resolved = parseProviderFamilyVisibility(visibility);
  return AI_PROVIDER_FAMILIES.filter((family) => {
    if (!resolved[family.id]) return false;
    return filterModelsByProviderFamily(chatModels, family.id).length > 0;
  });
}

/**
 * Picks the best default model when switching to a provider family (keeps currentModelId if
 * it already belongs to the chosen family, otherwise prefers the first plan-accessible model).
 */
export function resolveDefaultModelForFamily(
  models: AIModelRecord[],
  family: AIProviderFamilyId,
  currentModelId?: string
): AIModelRecord | null {
  const familyModels = filterModelsByProviderFamily(models, family);
  if (familyModels.length === 0) return null;

  if (currentModelId) {
    const existing = familyModels.find((m) => m.id === currentModelId);
    if (existing) return existing;
  }

  if (family === 'free') {
    const router = familyModels.find((m) => m.id === 'mdl-or-free-router');
    if (router) return router;
  }

  const accessible = familyModels.find((m) => m.accessibleOnCurrentPlan !== false);
  return accessible || familyModels[0];
}

/**
 * Groups the complete admin model catalog into clean provider-family sections
 * (Free Model, ChatGPT, Gemini, Claude) plus a Media & Studio section for image/video models.
 */
export function groupModelsForAdminCatalog(models: AIModelRecord[]): AdminModelGroupSection[] {
  const buckets: Record<AdminModelGroupId, AIModelRecord[]> = {
    free: [],
    chatgpt: [],
    gemini: [],
    claude: [],
    media: [],
  };

  for (const model of models) {
    const family = classifyModelProviderFamily(model);
    if (family) {
      buckets[family].push(model);
    } else {
      buckets.media.push(model);
    }
  }

  // Pin Free Models Router at top of the Free Model group for admin clarity
  buckets.free.sort((a, b) => {
    if (a.id === 'mdl-or-free-router') return -1;
    if (b.id === 'mdl-or-free-router') return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  const sections: AdminModelGroupSection[] = AI_PROVIDER_FAMILIES.map((family) => {
    const list = buckets[family.id];
    return {
      id: family.id,
      label: family.label,
      subtitle: family.subtitle,
      isChatProviderFamily: true,
      models: list,
      activeCount: list.filter((m) => m.isActive).length,
      totalCount: list.length,
    };
  });

  if (buckets.media.length > 0) {
    sections.push({
      id: 'media',
      label: 'Image & Video Studio',
      subtitle: 'Visual generation models',
      isChatProviderFamily: false,
      models: buckets.media,
      activeCount: buckets.media.filter((m) => m.isActive).length,
      totalCount: buckets.media.length,
    });
  }

  return sections;
}
