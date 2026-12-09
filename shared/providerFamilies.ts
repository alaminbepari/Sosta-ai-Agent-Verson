import { isChatCapableModel } from './billingLogic';
import type { AIModelRecord } from './types';

export type BuiltInProviderFamilyId = 'chatgpt' | 'gemini' | 'claude' | 'grok';
export type AIProviderFamilyId = BuiltInProviderFamilyId | (string & {});
export type AdminModelGroupId = AIProviderFamilyId | 'image' | 'video';

export type ProviderFamilyVisibilityMap = Record<string, boolean>;

export interface AIProviderFamilyMeta {
  id: AIProviderFamilyId;
  label: string;
  shortLabel: string;
  subtitle: string;
  isBuiltIn?: boolean;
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

export const DEFAULT_PROVIDER_FAMILY: BuiltInProviderFamilyId = 'chatgpt';

export const DEFAULT_PROVIDER_FAMILY_VISIBILITY: ProviderFamilyVisibilityMap = {
  chatgpt: true,
  gemini: true,
  claude: true,
  grok: true,
};

export const AI_PROVIDER_FAMILIES: readonly AIProviderFamilyMeta[] = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    shortLabel: 'ChatGPT',
    subtitle: 'OpenAI GPT & reasoning models',
    isBuiltIn: true,
  },
  {
    id: 'gemini',
    label: 'Gemini',
    shortLabel: 'Gemini',
    subtitle: 'Google Gemini models',
    isBuiltIn: true,
  },
  {
    id: 'claude',
    label: 'Claude',
    shortLabel: 'Claude',
    subtitle: 'Anthropic Claude models',
    isBuiltIn: true,
  },
  {
    id: 'grok',
    label: 'Grok',
    shortLabel: 'Grok',
    subtitle: 'xAI Grok models',
    isBuiltIn: true,
  },
] as const;

const KNOWN_DYNAMIC_VENDOR_META: Record<
  string,
  { label: string; shortLabel: string; subtitle: string }
> = {
  deepseek: {
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    subtitle: 'DeepSeek reasoning & coding models via OpenRouter',
  },
  'meta-llama': {
    label: 'Meta Llama',
    shortLabel: 'Llama',
    subtitle: 'Meta Llama open-weight models via OpenRouter',
  },
  qwen: {
    label: 'Qwen',
    shortLabel: 'Qwen',
    subtitle: 'Alibaba Qwen models via OpenRouter',
  },
  mistralai: {
    label: 'Mistral',
    shortLabel: 'Mistral',
    subtitle: 'Mistral AI models via OpenRouter',
  },
  perplexity: {
    label: 'Perplexity',
    shortLabel: 'Perplexity',
    subtitle: 'Perplexity Sonar web-grounded models via OpenRouter',
  },
  cohere: {
    label: 'Cohere',
    shortLabel: 'Cohere',
    subtitle: 'Cohere Command models via OpenRouter',
  },
  moonshotai: {
    label: 'Kimi',
    shortLabel: 'Kimi',
    subtitle: 'Moonshot AI Kimi models via OpenRouter',
  },
  minimax: {
    label: 'MiniMax',
    shortLabel: 'MiniMax',
    subtitle: 'MiniMax models via OpenRouter',
  },
  'z-ai': {
    label: 'Z.AI GLM',
    shortLabel: 'GLM',
    subtitle: 'Zhipu GLM models via OpenRouter',
  },
  nvidia: {
    label: 'NVIDIA',
    shortLabel: 'NVIDIA',
    subtitle: 'NVIDIA Nemotron models via OpenRouter',
  },
  amazon: {
    label: 'Amazon Nova',
    shortLabel: 'Nova',
    subtitle: 'Amazon Nova models via OpenRouter',
  },
  microsoft: {
    label: 'Microsoft',
    shortLabel: 'Microsoft',
    subtitle: 'Microsoft Phi & MAI models via OpenRouter',
  },
  stepfun: {
    label: 'StepFun',
    shortLabel: 'StepFun',
    subtitle: 'StepFun models via OpenRouter',
  },
  bytedance: {
    label: 'ByteDance',
    shortLabel: 'ByteDance',
    subtitle: 'ByteDance Seed models via OpenRouter',
  },
  'bytedance-seed': {
    label: 'ByteDance Seed',
    shortLabel: 'Seed',
    subtitle: 'ByteDance Seed models via OpenRouter',
  },
  baidu: {
    label: 'Baidu ERNIE',
    shortLabel: 'ERNIE',
    subtitle: 'Baidu ERNIE models via OpenRouter',
  },
  nousresearch: {
    label: 'Nous Research',
    shortLabel: 'Nous',
    subtitle: 'Nous Hermes models via OpenRouter',
  },
  ai21: {
    label: 'AI21 Jamba',
    shortLabel: 'AI21',
    subtitle: 'AI21 Jamba models via OpenRouter',
  },
  'arcee-ai': {
    label: 'Arcee AI',
    shortLabel: 'Arcee',
    subtitle: 'Arcee AI models via OpenRouter',
  },
  liquid: {
    label: 'Liquid AI',
    shortLabel: 'Liquid',
    subtitle: 'Liquid LFM models via OpenRouter',
  },
  inception: {
    label: 'Inception',
    shortLabel: 'Inception',
    subtitle: 'Inception Mercury models via OpenRouter',
  },
  allenai: {
    label: 'AllenAI',
    shortLabel: 'AllenAI',
    subtitle: 'AllenAI Olmo models via OpenRouter',
  },
  ibm: {
    label: 'IBM Granite',
    shortLabel: 'Granite',
    subtitle: 'IBM Granite models via OpenRouter',
  },
  'ibm-granite': {
    label: 'IBM Granite',
    shortLabel: 'Granite',
    subtitle: 'IBM Granite models via OpenRouter',
  },
};

const VALID_FAMILY_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,48}$/;

function normalizeVendorSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return '';
  if (cleaned === 'openai') return 'chatgpt';
  if (cleaned === 'google') return 'gemini';
  if (cleaned === 'anthropic') return 'claude';
  if (cleaned === 'x-ai' || cleaned === 'xai') return 'grok';
  if (cleaned === 'meta') return 'meta-llama';
  if (cleaned === 'mistral') return 'mistralai';
  if (cleaned === 'moonshot') return 'moonshotai';
  return cleaned;
}

function formatVendorSlugLabel(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (part === 'ai' || part === 'llm' || part === 'ibm') return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export function isBuiltInProviderFamilyId(value: string): value is BuiltInProviderFamilyId {
  return value === 'chatgpt' || value === 'gemini' || value === 'claude' || value === 'grok';
}

export function isProviderFamilyId(value: string): value is AIProviderFamilyId {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === 'image' || normalized === 'video') return false;
  return VALID_FAMILY_SLUG_REGEX.test(normalized);
}

export function isAdminModelGroupId(value: string): value is AdminModelGroupId {
  const normalized = value.trim().toLowerCase();
  return normalized === 'image' || normalized === 'video' || isProviderFamilyId(normalized);
}

export function getProviderFamilyMeta(familyId: AIProviderFamilyId): AIProviderFamilyMeta {
  const normalized = normalizeVendorSlug(familyId);
  const builtIn = AI_PROVIDER_FAMILIES.find((f) => f.id === normalized);
  if (builtIn) return builtIn;

  const known = KNOWN_DYNAMIC_VENDOR_META[normalized];
  if (known) {
    return {
      id: normalized,
      label: known.label,
      shortLabel: known.shortLabel,
      subtitle: known.subtitle,
      isBuiltIn: false,
    };
  }

  const label = formatVendorSlugLabel(normalized || familyId) || 'Custom AI';
  return {
    id: normalized || familyId,
    label,
    shortLabel: label,
    subtitle: `${label} models via OpenRouter`,
    isBuiltIn: false,
  };
}

/**
 * Safely parses persisted JSON (or partial object) into a visibility map.
 * Preserves both the 4 built-in families (default true) and any dynamically added
 * provider families toggled by the admin.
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

  for (const [key, val] of Object.entries(parsed)) {
    const normalizedKey = key.trim().toLowerCase();
    if (isProviderFamilyId(normalizedKey) && typeof val === 'boolean') {
      base[normalizedKey] = val;
    }
  }
  return base;
}

/**
 * Classifies a chat model into its provider family:
 * - Built-in flagship families: 'chatgpt', 'gemini', 'claude', 'grok'
 * - Dynamic auto-detected vendor families from OpenRouter prefixes (e.g. 'deepseek',
 *   'meta-llama', 'qwen', 'mistralai', 'perplexity', 'cohere', 'moonshotai', etc.)
 *   or direct provider slugs.
 */
export function classifyModelProviderFamily(
  model: Pick<AIModelRecord, 'id' | 'modelKey' | 'displayName' | 'capabilities'> & {
    providerSlug?: string;
    assignedFamilyId?: string | null;
  }
): AIProviderFamilyId | null {
  if (!isChatCapableModel(model)) return null;

  if (model.assignedFamilyId) {
    const explicit = normalizeVendorSlug(model.assignedFamilyId);
    if (explicit && isProviderFamilyId(explicit)) {
      return explicit;
    }
  }

  const key = (model.modelKey || '').trim().toLowerCase();
  const slug = (model.providerSlug || '').trim().toLowerCase();
  const name = (model.displayName || '').trim().toLowerCase();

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

  if (
    slug === 'xai' ||
    slug === 'x-ai' ||
    key.startsWith('x-ai/') ||
    key.startsWith('grok-') ||
    /\bgrok\b/.test(name)
  ) {
    return 'grok';
  }

  // Dynamic OpenRouter vendor prefix (e.g. "deepseek/deepseek-r1" -> "deepseek")
  const slashIdx = key.indexOf('/');
  if (slashIdx > 0) {
    const prefix = normalizeVendorSlug(key.slice(0, slashIdx));
    if (prefix && isProviderFamilyId(prefix)) {
      return prefix;
    }
  }

  // Keyword heuristics for direct or unprefixed model IDs
  if (/\bdeepseek\b/.test(key) || /\bdeepseek\b/.test(name)) return 'deepseek';
  if (/\bllama\b/.test(key) || /\bllama\b/.test(name)) return 'meta-llama';
  if (/\bqwen\b/.test(key) || /\bqwen\b/.test(name)) return 'qwen';
  if (/\bmistral\b|\bmixtral\b|\bcodestral\b/.test(key) || /\bmistral\b/.test(name)) {
    return 'mistralai';
  }
  if (/\bsonar\b|\bperplexity\b/.test(key) || /\bperplexity\b/.test(name)) return 'perplexity';
  if (/\bcommand\b|\bcohere\b/.test(key) || /\bcohere\b/.test(name)) return 'cohere';
  if (/\bkimi\b|\bmoonshot\b/.test(key) || /\bkimi\b/.test(name)) return 'moonshotai';
  if (/\bminimax\b/.test(key) || /\bminimax\b/.test(name)) return 'minimax';

  if (slug && slug !== 'openrouter' && slug !== 'custom') {
    const normalizedSlug = normalizeVendorSlug(slug);
    if (normalizedSlug && isProviderFamilyId(normalizedSlug)) {
      return normalizedSlug;
    }
  }

  return 'openrouter-other';
}

/**
 * Returns every admin catalog group a model belongs to.
 */
export function getModelAdminGroupIds(
  model: Pick<AIModelRecord, 'id' | 'modelKey' | 'displayName' | 'capabilities'> & {
    providerSlug?: string;
    assignedFamilyId?: string | null;
  }
): AdminModelGroupId[] {
  const groups: AdminModelGroupId[] = [];
  const family = classifyModelProviderFamily(model);
  if (family) {
    groups.push(family);
  }
  const caps = Array.isArray(model.capabilities) ? model.capabilities : [];
  if (caps.includes('image')) {
    groups.push('image');
  }
  if (caps.includes('video')) {
    groups.push('video');
  }
  return groups;
}

/**
 * Returns true if the model should be visible to end-users given the admin's
 * provider-family visibility toggles. Dynamically added families default to visible (true).
 */
export function isModelVisibleForFamilySettings(
  model: Pick<AIModelRecord, 'id' | 'modelKey' | 'displayName' | 'capabilities'> & {
    providerSlug?: string;
    assignedFamilyId?: string | null;
  },
  visibility?: Partial<ProviderFamilyVisibilityMap> | null
): boolean {
  const family = classifyModelProviderFamily(model);
  if (!family) return true;
  const resolved = parseProviderFamilyVisibility(visibility);
  return resolved[family] !== false;
}

function sortFamilyModels(models: AIModelRecord[]): AIModelRecord[] {
  return [...models].sort((a, b) => {
    if (a.minPlanTier !== b.minPlanTier) return a.minPlanTier - b.minPlanTier;
    if (a.creditCostPer1kTokens !== b.creditCostPer1kTokens) {
      return a.creditCostPer1kTokens - b.creditCostPer1kTokens;
    }
    if (a.creditCostBase !== b.creditCostBase) {
      return a.creditCostBase - b.creditCostBase;
    }
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Returns only the chat-capable models belonging to the selected provider family.
 */
export function filterModelsByProviderFamily(
  models: AIModelRecord[],
  family: AIProviderFamilyId
): AIModelRecord[] {
  const filtered = models.filter((m) => classifyModelProviderFamily(m) === family);
  return sortFamilyModels(filtered);
}

/**
 * Discovers all provider families present across models, keeping the 4 built-in
 * flagship families (ChatGPT, Gemini, Claude, Grok) first, followed by any
 * dynamically added vendor families (DeepSeek, Meta Llama, Qwen, Mistral, etc.)
 * sorted alphabetically by display label.
 */
export function getAllProviderFamiliesForModels(models: AIModelRecord[]): AIProviderFamilyMeta[] {
  const dynamicIds = new Set<string>();
  for (const model of models) {
    const fam = classifyModelProviderFamily(model);
    if (fam && !isBuiltInProviderFamilyId(fam)) {
      dynamicIds.add(fam);
    }
  }
  const dynamicMetas = Array.from(dynamicIds)
    .map((id) => getProviderFamilyMeta(id))
    .sort((a, b) => a.label.localeCompare(b.label));

  return [...AI_PROVIDER_FAMILIES, ...dynamicMetas];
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
  const allFamilies = getAllProviderFamiliesForModels(chatModels);
  return allFamilies.filter((family) => {
    if (resolved[family.id] === false) return false;
    return filterModelsByProviderFamily(chatModels, family.id).length > 0;
  });
}

export const AUTO_MODEL_OPTION_ID = '__auto__';

/**
 * Picks the most economical (lowest credit cost) active & accessible model
 * within the chosen provider family.
 */
export function resolveEconomicalModelForFamily(
  models: AIModelRecord[],
  family: AIProviderFamilyId,
  options?: {
    isGuest?: boolean;
    requireVision?: boolean;
  }
): AIModelRecord | null {
  const familyModels = filterModelsByProviderFamily(models, family);
  if (familyModels.length === 0) return null;

  const accessiblePool = options?.isGuest
    ? familyModels.filter((m) => m.minPlanTier === 0)
    : familyModels.filter((m) => m.accessibleOnCurrentPlan !== false);
  const basePool = accessiblePool.length > 0 ? accessiblePool : familyModels;

  const capabilityPool = options?.requireVision
    ? basePool.filter((m) => m.capabilities.includes('vision'))
    : basePool;
  const finalPool = capabilityPool.length > 0 ? capabilityPool : basePool;

  const sortedByLowestCost = [...finalPool].sort((a, b) => {
    const usdA = Math.max(0, a.providerInputCostPer1m) + Math.max(0, a.providerOutputCostPer1m);
    const usdB = Math.max(0, b.providerInputCostPer1m) + Math.max(0, b.providerOutputCostPer1m);
    if (usdA !== usdB) return usdA - usdB;
    const costA = Math.max(0, a.creditCostPer1kTokens) + Math.max(0, a.creditCostBase);
    const costB = Math.max(0, b.creditCostPer1kTokens) + Math.max(0, b.creditCostBase);
    if (costA !== costB) return costA - costB;
    if (a.minPlanTier !== b.minPlanTier) return a.minPlanTier - b.minPlanTier;
    return a.displayName.localeCompare(b.displayName);
  });

  return sortedByLowestCost[0] || null;
}

/**
 * Picks the best default model when switching to a provider family.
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

  return resolveEconomicalModelForFamily(models, family) || familyModels[0];
}

/**
 * Groups the complete admin model catalog into distinct provider sections
 * (ChatGPT, Gemini, Claude, Grok + any auto-added vendor providers like DeepSeek,
 * Meta Llama, Qwen, Mistral) plus Image Models and Video Models.
 */
export function groupModelsForAdminCatalog(models: AIModelRecord[]): AdminModelGroupSection[] {
  const allFamilies = getAllProviderFamiliesForModels(models);
  const buckets: Record<string, AIModelRecord[]> = {
    image: [],
    video: [],
  };
  for (const fam of allFamilies) {
    buckets[fam.id] = [];
  }

  for (const model of models) {
    const groupIds = getModelAdminGroupIds(model);
    for (const groupId of groupIds) {
      if (!buckets[groupId]) {
        buckets[groupId] = [];
      }
      buckets[groupId].push(model);
    }
  }

  const sections: AdminModelGroupSection[] = allFamilies.map((family) => {
    const list = sortFamilyModels(buckets[family.id] || []);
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

  const imageList = sortFamilyModels(buckets.image);
  sections.push({
    id: 'image',
    label: 'Image Models',
    subtitle: 'GPT Image, Gemini Nano Banana & image-capable models',
    isChatProviderFamily: false,
    models: imageList,
    activeCount: imageList.filter((m) => m.isActive).length,
    totalCount: imageList.length,
  });

  const videoList = sortFamilyModels(buckets.video);
  sections.push({
    id: 'video',
    label: 'Video Models',
    subtitle: 'Gemini Omni Video & video-capable generation models',
    isChatProviderFamily: false,
    models: videoList,
    activeCount: videoList.filter((m) => m.isActive).length,
    totalCount: videoList.length,
  });

  return sections;
}
